"""Daily Dose of Chinese API.

Only the web app's server talks to this API. Every /v1 request must carry the shared X-Proxy-Key (checked in
constant time); without it the API answers 403 before touching the database. Signed-in calls also carry the
user's session JWT (Authorization: Bearer). The visitor's IP arrives in X-Client-IP and is trusted only next
to a valid proxy key; it is used for rate limits and stored only as a salted hash.
"""

import asyncio
import hmac
import ipaddress
import logging
import time
import uuid
from collections.abc import Iterator
from contextlib import asynccontextmanager
from typing import Annotated, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from psycopg import Connection
from psycopg_pool import ConnectionPool
from pydantic import BaseModel, ConfigDict, Field, field_validator

from . import auth, schedule
from .asr import SAMPLE_RATE, Busy, Recognizer, Unavailable, prepare
from .config import Settings
from .deck import BY_HANZI, judge
from .ratelimit import Limited, RateLimiter

log = logging.getLogger("dd.api")
MAX_AUDIO_BYTES = SAMPLE_RATE * 4 * 12  # 12 s of float32 PCM
MIN_AUDIO_BYTES = int(SAMPLE_RATE * 4 * 0.2)
MAX_JSON_BYTES = 16 * 1024


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, headers: dict | None = None):
        super().__init__(message)
        self.status, self.code, self.message, self.headers = status, code, message, headers


# ---------------------------------------------------------------- request bodies

class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class GoogleLogin(Strict):
    code: str = Field(min_length=10, max_length=2048)
    code_verifier: str = Field(min_length=43, max_length=128, pattern=r"^[A-Za-z0-9\-._~]+$")
    redirect_uri: str = Field(max_length=500)
    nonce: str = Field(min_length=16, max_length=128)


class DevLogin(Strict):
    email: str = Field(max_length=200, pattern=r"^[^@\s]+@[^@\s]+$")
    name: str = Field(default="Test learner", max_length=100)


class SettingsPatch(Strict):
    timezone: str | None = Field(default=None, max_length=64)
    daily_goal: int | None = Field(default=None, ge=5, le=30)
    strict_tones: bool | None = None
    auto_next: bool | None = None

    @field_validator("timezone")
    @classmethod
    def known_zone(cls, v: str | None) -> str | None:
        if v is None:
            return v
        try:
            ZoneInfo(v)
        except (ZoneInfoNotFoundError, ValueError):
            raise ValueError("unknown time zone") from None
        return v


class Answer(Strict):
    word: str = Field(min_length=1, max_length=8)
    ok: bool
    verdict: Literal["correct", "tone", "wrong", "silent", "revealed", "manual"]
    heard: str = Field(default="", max_length=200)


# ---------------------------------------------------------------- app factory

def create_app(settings: Settings, pool: ConnectionPool, recognizer: Recognizer,
               limiter: RateLimiter | None = None, google: auth.GoogleOAuth | None = None) -> FastAPI:
    limiter = limiter or RateLimiter(settings.limits)
    if google is None and settings.google_enabled:
        google = auth.GoogleOAuth(settings.google_client_id, settings.google_client_secret)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        yield
        pool.close()

    app = FastAPI(title="Daily Dose of Chinese API", version="0.1.0", lifespan=lifespan,
                  docs_url=None if settings.production else "/docs", redoc_url=None,
                  openapi_url=None if settings.production else "/openapi.json")
    app.state.settings, app.state.limiter = settings, limiter

    # ------------------------------------------------------------ middleware

    @app.middleware("http")
    async def gate(request: Request, call_next):
        rid = uuid.uuid4().hex[:12]
        t = time.perf_counter()
        request.state.rid, request.state.user_id = rid, None
        path = request.url.path
        trusted = hmac.compare_digest(request.headers.get("x-proxy-key", ""), settings.proxy_key)
        ip = client_ip(request, trusted)
        request.state.ip = ip
        request.state.ip_hash = auth.hash_ip(ip, settings.ip_salt)
        try:
            if path.startswith("/v1") or path in ("/docs", "/openapi.json"):
                if not trusted:
                    raise ApiError(403, "forbidden", "This API only answers the Daily Dose of Chinese web app.")
                limiter.hit("ip", ip)
                size = request.headers.get("content-length")
                cap = MAX_AUDIO_BYTES if path == "/v1/answers/check" else MAX_JSON_BYTES
                if size and (not size.isdigit() or int(size) > cap):
                    raise ApiError(413, "too_large", "Request body is too large.")
            response = await call_next(request)
        except ApiError as e:
            response = error_response(e)
        except Limited as e:
            response = error_response(ApiError(429, "rate_limited", "Too many requests. Slow down a little.",
                                               {"Retry-After": str(e.retry_after)}))
        ms = round((time.perf_counter() - t) * 1000)
        response.headers["X-Request-Id"] = rid
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Frame-Options"] = "DENY"
        if path != "/health":
            log.info("request", extra={"rid": rid, "method": request.method, "path": path,
                                       "status": response.status_code, "ms": ms, "user": request.state.user_id,
                                       "ip": request.state.ip_hash})
        return response

    @app.exception_handler(ApiError)
    async def api_error(_r: Request, e: ApiError):
        return error_response(e)

    @app.exception_handler(Limited)
    async def limited(_r: Request, e: Limited):
        return error_response(ApiError(429, "rate_limited", "Too many requests. Slow down a little.",
                                       {"Retry-After": str(e.retry_after)}))

    @app.exception_handler(HTTPException)
    async def http_error(_r: Request, e: HTTPException):
        return error_response(ApiError(e.status_code, "http_error", str(e.detail)))

    @app.exception_handler(RequestValidationError)
    async def invalid(_r: Request, e: RequestValidationError):
        first = e.errors()[0] if e.errors() else {}
        where = ".".join(str(x) for x in first.get("loc", [])[1:])
        return error_response(ApiError(422, "invalid", f"{where}: {first.get('msg', 'invalid request')}".strip(": ")))

    @app.exception_handler(Exception)
    async def crashed(r: Request, e: Exception):
        log.exception("unhandled error", extra={"rid": getattr(r.state, "rid", None)})
        return error_response(ApiError(500, "server_error", "Something went wrong on our side."))

    # ------------------------------------------------------------ dependencies

    def db() -> Iterator[Connection]:
        with pool.connection() as conn:  # commits on success, rolls back on error
            yield conn

    Db = Annotated[Connection, Depends(db)]

    def signed_in(request: Request, conn: Db) -> tuple[dict, dict]:
        header = request.headers.get("authorization", "")
        if not header.lower().startswith("bearer "):
            raise ApiError(401, "signed_out", "Sign in to continue.")
        try:
            claims = auth.decode_token(header[7:].strip(), settings.jwt_secret)
            user, session = auth.load_session_user(conn, claims)
        except auth.AuthError as e:
            log.info("rejected session: %s", e, extra={"rid": request.state.rid})
            raise ApiError(401, "signed_out", "Your session ended. Sign in again.") from None
        request.state.user_id = str(user["id"])
        limiter.hit("user", str(user["id"]))
        return user, session

    Auth = Annotated[tuple[dict, dict], Depends(signed_in)]

    def login_response(conn: Connection, request: Request, user: dict, how: str) -> dict:
        token, expires = auth.create_session(conn, user["id"], settings.jwt_secret, settings.session_days,
                                             request.headers.get("x-client-ua"), request.state.ip_hash)
        auth.audit(conn, "login", user["id"], request.state.ip_hash, method=how)
        request.state.user_id = str(user["id"])
        return {"token": token, "expires_at": expires.isoformat(), "user": public_user(user)}

    # ------------------------------------------------------------ routes

    @app.get("/health")
    def health():
        return {"ok": True, "asr_ready": bool(recognizer.status().get("ready"))}

    @app.get("/v1/status")
    def status():
        return {"asr": recognizer.status(), "google": settings.google_enabled, "dev_login": dev_login_on(settings),
                "session_days": settings.session_days}

    @app.post("/v1/auth/google")
    def login_google(body: GoogleLogin, request: Request, conn: Db):
        limiter.hit("auth_ip", request.state.ip)
        if google is None:
            raise ApiError(503, "google_off", "Google sign-in is not configured on this server.")
        if body.redirect_uri not in settings.google_redirect_uris:
            auth.audit(conn, "login_failed", None, request.state.ip_hash, reason="redirect_uri not allowed")
            raise ApiError(400, "bad_redirect", "This sign-in page is not allowed.")
        try:
            ident = google.exchange(body.code, body.code_verifier, body.redirect_uri, body.nonce)
        except auth.AuthError as e:
            auth.audit(conn, "login_failed", None, request.state.ip_hash, reason=str(e))
            conn.commit()
            raise ApiError(401, "google_failed", f"Google sign-in failed: {e}") from None
        user = auth.upsert_user(conn, ident)
        return login_response(conn, request, user, "google")

    @app.post("/v1/auth/dev")
    def login_dev(body: DevLogin, request: Request, conn: Db):
        if not dev_login_on(settings):
            raise ApiError(404, "not_found", "Not found.")
        limiter.hit("auth_ip", request.state.ip)
        ident = auth.GoogleIdentity("dev:" + body.email.lower(), body.email.lower(), body.name, None)
        return login_response(conn, request, auth.upsert_user(conn, ident), "dev")

    @app.post("/v1/auth/logout")
    def logout(a: Auth, request: Request, conn: Db):
        user, session = a
        auth.revoke(conn, session["id"])
        auth.audit(conn, "logout", user["id"], request.state.ip_hash)
        return {"ok": True}

    @app.post("/v1/auth/logout-all")
    def logout_all(a: Auth, request: Request, conn: Db):
        n = auth.revoke_all(conn, a[0]["id"])
        auth.audit(conn, "logout_all", a[0]["id"], request.state.ip_hash, sessions=n)
        return {"ok": True, "sessions": n}

    @app.get("/v1/me")
    def me(a: Auth, conn: Db):
        user, session = a
        return {"user": public_user(user), "stats": schedule.stats(conn, user),
                "session": {"expires_at": session["expires_at"].isoformat()}}

    @app.patch("/v1/me")
    def update_me(body: SettingsPatch, a: Auth, conn: Db):
        fields = body.model_dump(exclude_none=True)
        user = a[0]
        if fields:
            cols = ", ".join(f"{k} = %({k})s" for k in fields)  # keys come from the model, never from input
            user = conn.execute(f"UPDATE users SET {cols} WHERE id = %(id)s RETURNING *",  # noqa: S608
                                {**fields, "id": user["id"]}).fetchone()
        return {"user": public_user(user)}

    @app.get("/v1/me/export")
    def export_me(a: Auth, conn: Db):
        data = schedule.export(conn, a[0])
        return JSONResponse(jsonable_encoder(data), headers={
            "Content-Disposition": 'attachment; filename="daily-dose-of-chinese-data.json"'})

    @app.delete("/v1/me")
    def delete_me(a: Auth, request: Request, conn: Db):
        auth.audit(conn, "account_deleted", None, request.state.ip_hash)
        conn.execute("DELETE FROM users WHERE id = %s", (a[0]["id"],))
        return {"ok": True}

    @app.get("/v1/round")
    def get_round(a: Auth, conn: Db):
        return schedule.round_state(conn, a[0])

    @app.post("/v1/round")
    def start_round(a: Auth, conn: Db):
        return schedule.round_state(conn, a[0], schedule.new_round(conn, a[0]))

    @app.post("/v1/answers/check")
    async def check(request: Request, a: Auth, word: Annotated[str, Query(min_length=1, max_length=8)]):
        user = a[0]
        limiter.hit("check_user", str(user["id"]))
        limiter.hit("check_user_day", str(user["id"]))
        w = BY_HANZI.get(word)
        if w is None:
            raise ApiError(404, "unknown_word", "That word is not in the deck.")
        raw = bytearray()
        async for chunk in request.stream():
            raw += chunk
            if len(raw) > MAX_AUDIO_BYTES:
                raise ApiError(413, "too_large", "Answers can be at most 12 seconds long.")
        if len(raw) < MIN_AUDIO_BYTES:
            raise ApiError(400, "too_short", "That recording was too short.")
        audio = prepare(bytes(raw))
        if float(abs(audio).max()) < 0.01:
            return {"text": "", "verdict": "silent", "heard_pinyin": "", "ms": 0}
        t = time.perf_counter()
        try:
            text = await asyncio.to_thread(recognizer.transcribe, audio)
        except Busy:
            raise ApiError(503, "busy", "Lots of answers being checked right now. Try again in a moment.",
                           {"Retry-After": "2"}) from None
        except Unavailable as e:
            raise ApiError(503, "asr_unavailable", f"Speech recognition is not ready: {e}") from None
        ms = round((time.perf_counter() - t) * 1000)
        res = judge(w, text)
        log.info("checked answer", extra={"rid": request.state.rid, "user": str(user["id"]), "word": word,
                                          "heard": text, "verdict": res["verdict"], "asr_ms": ms})
        return {"text": text, **res, "ms": ms}

    @app.post("/v1/answers")
    def answer(body: Answer, a: Auth, conn: Db):
        if body.word not in BY_HANZI:
            raise ApiError(404, "unknown_word", "That word is not in the deck.")
        try:
            schedule.record(conn, a[0], body.word, body.ok, body.verdict, body.heard)
        except LookupError as e:
            raise ApiError(409, "not_in_round", str(e)) from None
        return schedule.round_state(conn, a[0])

    @app.get("/v1/words")
    def words(a: Auth, conn: Db):
        return {"words": schedule.words_progress(conn, a[0]), "stats": schedule.stats(conn, a[0])}

    return app


# ---------------------------------------------------------------- helpers

def dev_login_on(settings: Settings) -> bool:
    return settings.dev_login and not settings.production


def client_ip(request: Request, trusted: bool) -> str:
    if trusted:
        fwd = request.headers.get("x-client-ip", "").strip()
        try:
            return str(ipaddress.ip_address(fwd))
        except ValueError:
            pass
    return request.client.host if request.client else "unknown"


def public_user(u: dict) -> dict:
    return {"id": str(u["id"]), "email": u["email"], "name": u["name"], "picture": u["picture"],
            "timezone": u["timezone"], "daily_goal": u["daily_goal"], "strict_tones": u["strict_tones"],
            "auto_next": u["auto_next"]}


def error_response(e: ApiError) -> JSONResponse:
    return JSONResponse({"error": e.message, "code": e.code}, status_code=e.status, headers=e.headers)
