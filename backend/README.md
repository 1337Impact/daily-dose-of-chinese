# Daily Dose of Chinese API

FastAPI service behind the web app: Google sign-in and 30-day sessions, each learner's schedule in PostgreSQL,
and a local speech model that judges spoken answers. It listens on 127.0.0.1 only; see
[docs/self-hosting.md](../docs/self-hosting.md) for reaching it from the internet.

## Run it

```sh
cd backend
uv sync                      # Python 3.12+, installs into .venv
./scripts/get_model.sh       # Qwen3-ASR-0.6B as OpenVINO INT8 in models/ (about 1 GB)
cp .env.example .env         # then fill in the secrets and DATABASE_URL
.venv/bin/python -m app.serve
curl http://127.0.0.1:8106/health
```

Interactive docs are at http://127.0.0.1:8106/docs outside production (send `X-Proxy-Key`).

## Layout

| Path | What it does |
| --- | --- |
| `app/main.py` | Routes, the request gate (proxy key, rate limits, size caps, security headers, access log) |
| `app/auth.py` | Google code exchange and ID token checks, sessions (JWT plus a revocable row), audit log |
| `app/schedule.py` | Rounds, the Leitner boxes, streaks, export |
| `app/deck.py`, `app/deck.tsv` | The 204 words and how an answer is judged (syllables, tones, sandhi, erhua) |
| `app/asr.py` | The speech model, loaded in the background, with a bounded queue |
| `app/ratelimit.py` | Sliding-window limits |
| `app/tunnel.py` | Optional Cloudflare tunnel supervisor that keeps the edge Worker pointed at this API |
| `migrations/` | SQL, applied in order on start |

## API

Every `/v1` request needs `X-Proxy-Key`. Signed-in routes take `Authorization: Bearer <session token>`.
Errors look like `{"error": "Human readable.", "code": "machine_code"}`.

| Method and path | |
| --- | --- |
| `GET /health` | Liveness and whether the model is loaded (no key needed) |
| `GET /v1/status` | Model status, whether Google and dev sign-in are on, session length |
| `POST /v1/auth/google` | `{code, code_verifier, redirect_uri, nonce}` from the web app's callback; returns a session |
| `POST /v1/auth/logout`, `/v1/auth/logout-all` | End this session, or every session |
| `GET /v1/me`, `PATCH /v1/me`, `DELETE /v1/me` | Profile, stats and settings; delete the account and everything in it |
| `GET /v1/me/export` | Everything stored about you, as JSON |
| `GET /v1/round`, `POST /v1/round` | Today's round; start another one |
| `POST /v1/answers/check?word=` | Body: 16 kHz mono float32 PCM, at most 12 s. Returns what was heard and a verdict |
| `POST /v1/answers` | Record the result of a card |
| `GET /v1/words` | Every word with its box and next due date |

## Tests

```sh
.venv/bin/pytest -m "not asr"   # 76 tests: auth, sessions, schedule, limits, privacy (needs TEST_DATABASE_URL)
.venv/bin/pytest -m asr         # 24 recorded answers replayed through the real model
.venv/bin/ruff check
```
