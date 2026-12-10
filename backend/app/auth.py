"""Sign-in and sessions.

Google: the web app runs the OAuth authorization-code flow with PKCE and hands us the code. We exchange it
with Google (the client secret never leaves this server), verify the ID token's signature against Google's
keys, its audience, issuer, expiry and nonce, and require a verified email.

Sessions: each sign-in creates a row in `sessions` and returns an HS256 JWT carrying the session id (sid),
valid for SESSION_DAYS (30). Every request checks the signature, issuer, audience and expiry, then that the
session row exists, is not revoked and has not expired, so signing out works immediately.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import logging
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import httpx
import jwt
from psycopg import Connection

log = logging.getLogger("dd.auth")
ISSUER = "daily-dose-api"
AUDIENCE = "daily-dose-web"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"  # noqa: S105 (a URL, not a secret)
GOOGLE_CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs"
GOOGLE_ISSUERS = ("https://accounts.google.com", "accounts.google.com")


class AuthError(Exception):
    """Anything that should end in 401 (or 400 for a bad sign-in request)."""


@dataclass
class GoogleIdentity:
    sub: str
    email: str
    name: str | None
    picture: str | None


class GoogleOAuth:
    def __init__(self, client_id: str, client_secret: str, http: httpx.Client | None = None, jwks=None):
        self.client_id, self.client_secret = client_id, client_secret
        self.http = http or httpx.Client(timeout=10)
        self.jwks = jwks or jwt.PyJWKClient(GOOGLE_CERTS_URL, cache_keys=True, lifespan=3600)

    def exchange(self, code: str, code_verifier: str, redirect_uri: str, nonce: str) -> GoogleIdentity:
        try:
            r = self.http.post(GOOGLE_TOKEN_URL, data={
                "code": code, "client_id": self.client_id, "client_secret": self.client_secret,
                "redirect_uri": redirect_uri, "grant_type": "authorization_code", "code_verifier": code_verifier,
            })
        except httpx.HTTPError as e:
            raise AuthError(f"could not reach Google: {e.__class__.__name__}") from None
        if r.status_code != 200:
            is_json = r.headers.get("content-type", "").startswith("application/json")
            err = r.json().get("error", "unknown") if is_json else r.status_code
            raise AuthError(f"Google rejected the sign-in code ({err})")
        token = r.json().get("id_token")
        if not token:
            raise AuthError("Google returned no ID token")
        return self.verify_id_token(token, nonce)

    def verify_id_token(self, token: str, nonce: str) -> GoogleIdentity:
        try:
            key = self.jwks.get_signing_key_from_jwt(token).key
            claims = jwt.decode(token, key, algorithms=["RS256"], audience=self.client_id, issuer=GOOGLE_ISSUERS,
                                options={"require": ["exp", "iat", "sub", "aud", "iss"]}, leeway=30)
        except jwt.PyJWTError as e:
            raise AuthError(f"invalid Google ID token: {e}") from None
        if not nonce or not hmac.compare_digest(str(claims.get("nonce", "")), nonce):
            raise AuthError("sign-in nonce mismatch")
        if not claims.get("email") or claims.get("email_verified") is not True:
            raise AuthError("your Google account's email is not verified")
        return GoogleIdentity(claims["sub"], claims["email"].lower(), claims.get("name"), claims.get("picture"))


def hash_ip(ip: str | None, salt: str) -> str | None:
    if not ip:
        return None
    return hashlib.sha256(f"{salt}:{ip}".encode()).hexdigest()[:24]


def audit(conn: Connection, event: str, user_id=None, ip_hash: str | None = None, **detail) -> None:
    conn.execute("INSERT INTO audit_log (event, user_id, ip_hash, detail) VALUES (%s, %s, %s, %s::jsonb)",
                 (event, user_id, ip_hash, json.dumps(detail, default=str)))
    log.info("audit %s user=%s %s", event, user_id, detail or "")


def upsert_user(conn: Connection, ident: GoogleIdentity) -> dict:
    return conn.execute(
        """INSERT INTO users (google_sub, email, name, picture, last_login_at) VALUES (%s, %s, %s, %s, now())
           ON CONFLICT (google_sub) DO UPDATE SET email = EXCLUDED.email, name = EXCLUDED.name,
             picture = EXCLUDED.picture, last_login_at = now()
           RETURNING *""", (ident.sub, ident.email, ident.name, ident.picture)).fetchone()


def create_session(conn: Connection, user_id, secret: str, days: int, user_agent: str | None,
                   ip_hash: str | None) -> tuple[str, datetime]:
    now = datetime.now(UTC).replace(microsecond=0)
    expires = now + timedelta(days=days)
    sid = conn.execute(
        "INSERT INTO sessions (user_id, expires_at, user_agent, ip_hash) VALUES (%s, %s, %s, %s) RETURNING id",
        (user_id, expires, (user_agent or "")[:300], ip_hash)).fetchone()["id"]
    token = jwt.encode({"iss": ISSUER, "aud": AUDIENCE, "sub": str(user_id), "sid": str(sid),
                        "iat": now, "exp": expires}, secret, algorithm="HS256")
    return token, expires


def decode_token(token: str, secret: str) -> dict:
    try:
        claims = jwt.decode(token, secret, algorithms=["HS256"], audience=AUDIENCE, issuer=ISSUER,
                            options={"require": ["exp", "iat", "sub", "sid", "iss", "aud"]})
        uuid.UUID(claims["sub"])
        uuid.UUID(claims["sid"])
    except (jwt.PyJWTError, ValueError, TypeError) as e:
        raise AuthError(f"invalid session token: {e.__class__.__name__}") from None
    return claims


def load_session_user(conn: Connection, claims: dict) -> tuple[dict, dict]:
    row = conn.execute(
        """SELECT s.id AS sid, s.expires_at, s.revoked_at, s.last_seen_at, u.*
           FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = %s AND s.user_id = %s""",
        (claims["sid"], claims["sub"])).fetchone()
    if row is None:
        raise AuthError("session not found")
    if row["revoked_at"] is not None:
        raise AuthError("session was signed out")
    now = datetime.now(UTC)
    if row["expires_at"] <= now:
        raise AuthError("session expired")
    if now - row["last_seen_at"] > timedelta(minutes=10):
        conn.execute("UPDATE sessions SET last_seen_at = now() WHERE id = %s", (row["sid"],))
    session = {"id": row["sid"], "expires_at": row["expires_at"]}
    user = {k: row[k] for k in ("id", "google_sub", "email", "name", "picture", "timezone", "daily_goal",
                                "strict_tones", "auto_next", "created_at")}
    return user, session


def cleanup(conn: Connection) -> dict:
    """Retention (see the privacy policy): security log 90 days; sessions 30 days after they ended."""
    audit_rows = conn.execute("DELETE FROM audit_log WHERE at < now() - interval '90 days'").rowcount
    sessions = conn.execute(
        """DELETE FROM sessions WHERE COALESCE(LEAST(revoked_at, expires_at), expires_at)
           < now() - interval '30 days'""").rowcount
    return {"audit_log": audit_rows, "sessions": sessions}


def revoke(conn: Connection, session_id) -> None:
    conn.execute("UPDATE sessions SET revoked_at = now() WHERE id = %s AND revoked_at IS NULL", (session_id,))


def revoke_all(conn: Connection, user_id) -> int:
    return conn.execute("UPDATE sessions SET revoked_at = now() WHERE user_id = %s AND revoked_at IS NULL",
                        (user_id,)).rowcount
