# Architecture

```
 browser ──► Vercel: Next.js web app ──► Cloudflare Worker ──► quick tunnel ──► API on a home machine ──► PostgreSQL
            (pages, BFF route handlers)   (workers.dev, key      (cloudflared,      (FastAPI on 127.0.0.1,
                                           check, allowlist)      outbound only)     speech model on CPU)
```

Locally the middle two hops disappear: the web app calls `http://127.0.0.1:8106` directly.

## The web app (`src/`)

- **Pages.** `/` (landing), `/privacy`, `/terms`, `/signin`, and the app itself at `/app` (practice) and
  `/app/words` (every word and when it is due). The marketing pages are static. `src/proxy.ts` sends visitors
  without a session cookie from `/app` to `/signin`; it is only a fast path, every API call is checked again.
- **Backend for frontend.** The browser only ever talks to its own origin. Route handlers in `src/app/api` do
  the rest:
  - `api/auth/google` starts Google sign-in (state, nonce, PKCE verifier in a short-lived httpOnly cookie) and
    `api/auth/google/callback` finishes it by handing the code to the API, which exchanges it with Google.
  - `api/v1/[...path]` forwards an allowlisted set of calls to the API, adding the session token from the
    httpOnly cookie, the shared `X-Proxy-Key`, and the visitor's IP for rate limiting. Writes must come from the
    same origin.
  - `api/auth/signout` ends the session on the API and clears the cookie.
- **Listening** (`src/components/learn/useListener.ts`). An AudioWorklet copies microphone blocks out of the
  audio thread; `src/lib/endpointer.ts` finds where speech starts and stops (an energy detector that calibrates
  on the room first and keeps 300 ms of pre-roll); `src/lib/resample.ts` turns the utterance into 16 kHz mono.
  One utterance is one `POST /api/v1/answers/check`. Nothing is recorded between answers.

## The API (`backend/`)

- **Sign-in.** The API exchanges Google's code (with the PKCE verifier, so a stolen code is useless), verifies
  the ID token's signature against Google's keys, its audience, issuer, nonce and `email_verified`, then creates
  a session: a row in `sessions` plus an HS256 JWT naming it (`sid`). Sessions last 30 days. Signing out or
  "sign out everywhere" revokes rows, so a copied token stops working at once.
- **Judging an answer.** The speech model (Qwen3-ASR-0.6B, OpenVINO INT8, about 0.2 s on a laptop CPU) writes
  down what it heard in hanzi. `pypinyin` turns that into tone-numbered syllables, compared with the card's:
  same syllables and tones is correct, same syllables with a tone off is "check the tone" (a retry when strict
  tones is on), anything else is wrong. 一 and 不 accept any tone because their tone changes with the next
  syllable, and erhua (哪儿) is split into its two syllables.
- **The schedule** (`backend/app/schedule.py`) is a Leitner system per learner: boxes 0 to 7 come back after
  1, 1, 3, 7, 14, 30, 60 and 120 days; a word in box 4 or above counts as mastered. Only the first answer of a
  day moves a word, so practising a word again the same day can't fast-track it. A round is `daily_goal` words:
  words due today first, then new words in deck order, then the weakest words. "Today" is the learner's own
  day, in the time zone their browser reports.
- **Data.** PostgreSQL tables `users`, `sessions`, `cards` (one row per learner and word), `rounds`, `answers`
  and `audit_log`, all created by `backend/migrations/`. Deleting an account cascades through all of them.

## Public access

The API never listens on a public interface. `TUNNEL=1` starts `cloudflared` (an outbound-only Cloudflare quick
tunnel) next to it and writes the tunnel's changing URL into the `TUNNEL_URL` secret of a Cloudflare Worker
(`edge/worker.js`). The Worker is the API's permanent address: it accepts only allowlisted paths and requests
carrying the proxy key, strips forwarding headers, and passes the rest through. See
[self-hosting.md](self-hosting.md).

## Tests

| Command | What runs |
| --- | --- |
| `npm test` | 19 unit tests: pinyin marks, the endpointer, the resampler, safe redirects, PKCE |
| `npm run test:api` | 76 API tests against a real PostgreSQL: sign-in, sessions, schedule, rate limits, privacy |
| `npm run test:asr` | 24 recorded answers replayed through the real speech model |
| `npm run test:e2e` | 20 browser tests on a production build, with a fake microphone playing recorded answers |
| `npm run test:e2e:record` | The same, slowed down, joined into `docs/video/e2e-tests.mp4` |
