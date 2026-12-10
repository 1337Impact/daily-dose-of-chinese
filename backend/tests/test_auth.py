"""Proxy key, Google sign-in, JWT sessions (30 days), sign-out and expiry."""
from datetime import UTC, datetime, timedelta

import jwt
import pytest

from app import auth
from app.config import ConfigError, Settings, load_settings
from tests.conftest import JWT_SECRET, PROXY_KEY, REDIRECT, login

GOOD = {"code": "4/0AQ-code-from-google", "code_verifier": "v" * 43, "redirect_uri": REDIRECT, "nonce": "n" * 32}


def audit_events(pool):
    with pool.connection() as c:
        return [r["event"] for r in c.execute("SELECT event FROM audit_log ORDER BY id")]


# ---------------------------------------------------------------- proxy key

def test_health_is_public(client):
    r = client.get("/health", headers={"X-Proxy-Key": ""})
    assert r.status_code == 200 and r.json()["ok"] is True


@pytest.mark.parametrize("key", [None, "", "wrong", PROXY_KEY[:-1]])
def test_api_requires_the_proxy_key(client, key):
    headers = {"X-Proxy-Key": key} if key is not None else {"X-Proxy-Key": ""}
    r = client.post("/v1/auth/dev", json={"email": "a@example.com"}, headers=headers)
    assert r.status_code == 403
    assert r.json()["code"] == "forbidden"


def test_security_headers(client):
    r = client.get("/v1/status")
    assert r.headers["cache-control"] == "no-store"
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
    assert "x-request-id" in r.headers
    assert "server" not in {k.lower() for k in r.headers}


# ---------------------------------------------------------------- Google

def test_google_sign_in_creates_user_session_and_audit(client, google, pool):
    r = client.post("/v1/auth/google", json=GOOD)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["user"]["email"] == "learner@example.com"
    # the server sent the PKCE verifier and its own secret to Google
    assert google.requests[0]["code_verifier"] == GOOD["code_verifier"]
    assert google.requests[0]["client_secret"] == "secret"
    me = client.get("/v1/me", headers={"Authorization": f"Bearer {body['token']}"})
    assert me.status_code == 200 and me.json()["user"]["name"] == "Lee Learner"
    assert audit_events(pool) == ["login"]


def test_google_sign_in_again_reuses_the_account(client):
    a = client.post("/v1/auth/google", json=GOOD).json()
    b = client.post("/v1/auth/google", json=GOOD).json()
    assert a["user"]["id"] == b["user"]["id"]
    assert a["token"] != b["token"]


@pytest.mark.parametrize(("claims", "why"), [
    ({"nonce": "x" * 32}, "nonce"),
    ({"email_verified": False}, "verified"),
    ({"aud": "someone-else.apps.googleusercontent.com"}, "audience"),
    ({"iss": "https://evil.example.com"}, "issuer"),
    ({"exp": 1000, "iat": 900}, "expired"),
])
def test_google_id_token_is_verified(client, google, pool, claims, why):
    google.claims = claims
    r = client.post("/v1/auth/google", json=GOOD)
    assert r.status_code == 401, why
    assert r.json()["code"] == "google_failed"
    assert audit_events(pool) == ["login_failed"]


def test_google_token_signed_by_another_key_is_rejected(client, google):
    from cryptography.hazmat.primitives.asymmetric import rsa

    google.key_for_verify = google.key
    google.get_signing_key_from_jwt = lambda _t: type("K", (), {"key": rsa.generate_private_key(
        public_exponent=65537, key_size=2048).public_key()})()
    assert client.post("/v1/auth/google", json=GOOD).status_code == 401


def test_google_rejected_code(client, google):
    google.status = 400
    r = client.post("/v1/auth/google", json=GOOD)
    assert r.status_code == 401 and "invalid_grant" in r.json()["error"]


def test_redirect_uri_must_be_allowlisted(client, google):
    r = client.post("/v1/auth/google", json={**GOOD, "redirect_uri": "https://evil.example.com/cb"})
    assert r.status_code == 400 and r.json()["code"] == "bad_redirect"
    assert google.requests == []


def test_bad_login_body_is_rejected(client):
    assert client.post("/v1/auth/google", json={**GOOD, "code_verifier": "short"}).status_code == 422
    assert client.post("/v1/auth/google", json={**GOOD, "extra": 1}).status_code == 422


# ---------------------------------------------------------------- sessions

def test_session_token_lasts_30_days(client):
    r = client.post("/v1/auth/dev", json={"email": "a@example.com"})
    claims = jwt.decode(r.json()["token"], JWT_SECRET, algorithms=["HS256"], audience="daily-dose-web")
    assert claims["exp"] - claims["iat"] == 30 * 86400
    assert claims["iss"] == "daily-dose-api"


@pytest.mark.parametrize("token", [
    "not-a-jwt",
    jwt.encode({"sub": "x"}, JWT_SECRET, algorithm="HS256"),
    jwt.encode({"iss": "daily-dose-api", "aud": "daily-dose-web", "sub": "00000000-0000-0000-0000-000000000000",
                "sid": "00000000-0000-0000-0000-000000000000", "iat": 1, "exp": 4102444800}, "another-secret-" * 4,
               algorithm="HS256"),
])
def test_bad_tokens_are_rejected(client, token):
    r = client.get("/v1/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 401 and r.json()["code"] == "signed_out"


def test_alg_none_is_rejected(client):
    h = login(client)
    claims = jwt.decode(h["Authorization"][7:], options={"verify_signature": False})
    forged = jwt.encode(claims, None, algorithm="none")
    assert client.get("/v1/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


def test_expired_token_is_rejected(client):
    h = login(client)
    claims = jwt.decode(h["Authorization"][7:], options={"verify_signature": False})
    claims["exp"] = int((datetime.now(UTC) - timedelta(seconds=5)).timestamp())
    old = jwt.encode(claims, JWT_SECRET, algorithm="HS256")
    assert client.get("/v1/me", headers={"Authorization": f"Bearer {old}"}).status_code == 401


def test_session_expiry_in_database_wins(client, pool):
    h = login(client)
    with pool.connection() as c:
        c.execute("UPDATE sessions SET expires_at = now() - interval '1 second'")
    assert client.get("/v1/me", headers=h).status_code == 401


def test_logout_revokes_the_session(client, pool):
    h = login(client)
    assert client.post("/v1/auth/logout", headers=h).status_code == 200
    assert client.get("/v1/me", headers=h).status_code == 401
    assert audit_events(pool) == ["login", "logout"]


def test_logout_everywhere(client):
    a, b = login(client), login(client)
    r = client.post("/v1/auth/logout-all", headers=a)
    assert r.json()["sessions"] == 2
    assert client.get("/v1/me", headers=b).status_code == 401


def test_delete_account_removes_everything(client, pool, recognizer):
    h = login(client)
    rnd = client.get("/v1/round", headers=h).json()
    client.post("/v1/answers", headers=h, json={"word": rnd["cards"][0]["word"], "ok": True, "verdict": "correct"})
    assert client.delete("/v1/me", headers=h).status_code == 200
    with pool.connection() as c:
        for table in ("users", "sessions", "cards", "rounds", "answers"):
            assert c.execute(f"SELECT COUNT(*) AS n FROM {table}").fetchone()["n"] == 0, table  # noqa: S608
    assert client.get("/v1/me", headers=h).status_code == 401


def test_ip_is_stored_hashed(client, pool):
    login(client)
    with pool.connection() as c:
        row = c.execute("SELECT ip_hash FROM sessions").fetchone()
    assert row["ip_hash"] and "203.0.113.7" not in row["ip_hash"]
    assert row["ip_hash"] == auth.hash_ip("203.0.113.7", "salt")


# ---------------------------------------------------------------- dev login and config

def test_dev_login_is_off_unless_enabled(make_client):
    c = make_client(dev_login=False)
    assert c.post("/v1/auth/dev", json={"email": "a@example.com"}).status_code == 404


def test_production_refuses_unsafe_config():
    base = {"APP_ENV": "production", "DATABASE_URL": "postgresql://x", "JWT_SECRET": "j" * 40, "PROXY_KEY": "p" * 40,
            "GOOGLE_CLIENT_ID": "id", "GOOGLE_CLIENT_SECRET": "s", "GOOGLE_REDIRECT_URIS": "https://a.example/cb"}
    assert load_settings(base).production
    with pytest.raises(ConfigError, match="DEV_LOGIN"):
        load_settings({**base, "DEV_LOGIN": "1"})
    with pytest.raises(ConfigError, match="JWT_SECRET"):
        load_settings({**base, "JWT_SECRET": "short"})
    with pytest.raises(ConfigError, match="https"):
        load_settings({**base, "GOOGLE_REDIRECT_URIS": "http://a.example/cb"})
    with pytest.raises(ConfigError, match="GOOGLE_CLIENT_ID"):
        load_settings({**base, "GOOGLE_CLIENT_ID": ""})


def test_docs_are_hidden_in_production(make_client):
    c = make_client(env="production", dev_login=False)
    assert c.get("/docs").status_code == 404
    assert c.get("/openapi.json").status_code == 404
    assert Settings().session_days == 30
