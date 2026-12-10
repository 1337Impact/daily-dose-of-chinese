"""Shared fixtures: a real Postgres test database (TEST_DATABASE_URL), a fake speech recognizer and a fake
Google (our own RSA key, served through httpx's MockTransport), so the auth code runs unchanged."""
from __future__ import annotations

import json
import os
import time
from pathlib import Path

import httpx
import jwt
import numpy as np
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

from app import auth
from app.config import Settings
from app.db import make_pool, migrate
from app.main import create_app
from app.ratelimit import RateLimiter

BACKEND = Path(__file__).resolve().parent.parent
PROXY_KEY = "test-proxy-key-0123456789abcdefghijklmnopqrstuvwxyz"
JWT_SECRET = "test-jwt-secret-0123456789abcdefghijklmnopqrstuvwxyz"
CLIENT_ID = "test-client.apps.googleusercontent.com"
REDIRECT = "https://dailydose.test/api/auth/google/callback"


def _test_db_url() -> str:
    url = os.environ.get("TEST_DATABASE_URL")
    if not url:
        f = BACKEND / ".env"
        if f.exists():
            for line in f.read_text().splitlines():
                if line.startswith("TEST_DATABASE_URL="):
                    url = line.split("=", 1)[1].strip()
    if not url:
        pytest.skip("set TEST_DATABASE_URL to a throwaway Postgres database", allow_module_level=True)
    return url


class FakeRecognizer:
    def __init__(self):
        self.text = ""
        self.calls = 0

    def transcribe(self, audio: np.ndarray) -> str:
        self.calls += 1
        return self.text

    def status(self) -> dict:
        return {"ready": True, "error": None, "model": "fake", "device": "test"}


class FakeGoogle:
    """Signs ID tokens with a local RSA key and answers Google's token endpoint."""

    def __init__(self):
        self.key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        self.claims: dict = {}
        self.status = 200
        self.requests: list[dict] = []

    def id_token(self, **over) -> str:
        now = int(time.time())
        claims = {"iss": "https://accounts.google.com", "aud": CLIENT_ID, "sub": "google-123",
                  "email": "Learner@Example.com", "email_verified": True, "name": "Lee Learner",
                  "picture": "https://example.com/p.png", "iat": now, "exp": now + 3600, "nonce": "n" * 32}
        claims.update(self.claims)
        claims.update(over)
        return jwt.encode(claims, self.key, algorithm="RS256", headers={"kid": "test"})

    def handler(self, request: httpx.Request) -> httpx.Response:
        form = dict(x.split("=", 1) for x in request.content.decode().split("&"))
        self.requests.append(form)
        if self.status != 200:
            return httpx.Response(self.status, json={"error": "invalid_grant"})
        return httpx.Response(200, json={"id_token": self.id_token(), "access_token": "x"})

    def get_signing_key_from_jwt(self, _token):
        return type("K", (), {"key": self.key.public_key()})()


@pytest.fixture(scope="session")
def pool():
    p = make_pool(_test_db_url(), max_size=4)
    with p.connection() as c:
        c.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public;")
    migrate(p)
    yield p
    p.close()


@pytest.fixture
def settings() -> Settings:
    return Settings(env="test", database_url="unused", jwt_secret=JWT_SECRET, proxy_key=PROXY_KEY,
                    ip_salt="salt", google_client_id=CLIENT_ID, google_client_secret="secret",
                    google_redirect_uris=(REDIRECT,), dev_login=True)


@pytest.fixture
def recognizer() -> FakeRecognizer:
    return FakeRecognizer()


@pytest.fixture
def google() -> FakeGoogle:
    return FakeGoogle()


@pytest.fixture
def make_client(pool, settings, recognizer, google):
    def make(**over) -> TestClient:
        s = Settings(**{**settings.__dict__, **over})
        oauth = auth.GoogleOAuth(CLIENT_ID, "secret", http=httpx.Client(transport=httpx.MockTransport(google.handler)),
                                 jwks=google)
        app = create_app(s, pool, recognizer, RateLimiter(s.limits), oauth)
        return TestClient(app, headers={"X-Proxy-Key": PROXY_KEY, "X-Client-IP": "203.0.113.7"})
    return make


@pytest.fixture
def client(make_client, pool) -> TestClient:
    with pool.connection() as c:
        c.execute("TRUNCATE users, sessions, cards, rounds, answers, audit_log RESTART IDENTITY CASCADE")
    return make_client()


def login(client: TestClient, email: str = "a@example.com") -> dict:
    r = client.post("/v1/auth/dev", json={"email": email, "name": "Tester"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def pcm(seconds: float = 1.0, amp: float = 0.3) -> bytes:
    t = np.arange(int(16000 * seconds)) / 16000
    return (amp * np.sin(2 * np.pi * 220 * t)).astype("<f4").tobytes()


def dumps(x) -> str:
    return json.dumps(x, ensure_ascii=False)
