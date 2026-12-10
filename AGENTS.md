## This is Next.js 16

This version has breaking changes: APIs, conventions and file structure may differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code, and heed deprecation notices. Notably: `middleware.ts` is now `src/proxy.ts`, Cache Components are on (`cacheComponents: true`), so anything that reads the request or the clock belongs behind `await connection()`, in a Client Component after mount, or under `"use cache"`.

## House rules

- No em dashes or en dashes anywhere: copy, code, comments, commit messages. Use a comma, colon or parentheses.
- The browser never talks to the API directly. Every call goes through the allowlisted proxy in `src/app/api/v1/[...path]/route.ts`, which adds `X-Proxy-Key`; a new endpoint needs a line in its allowlist and a test in `tests/e2e/security.spec.ts`.
- Voice stays private: audio is judged in memory and dropped. Never write it to disk, a log or a database, and never send it to a third party. The privacy policy (`src/app/privacy/page.tsx`) says so; update it in the same change if anything about data handling moves.
- The speech model runs on our own machine (`backend/app/asr.py`). No cloud speech APIs.
- Words are keyed by their hanzi (`backend/app/deck.tsv`); never rename or reorder a published word's hanzi, it is the key in every learner's schedule. Add new words at the end.
- Changing how answers are judged (`backend/app/deck.py`) or heard (`src/lib/endpointer.ts`, `backend/app/asr.py`): run the listening replays (`npm run test:asr`) and the e2e round (`npm run test:e2e`).
- Secrets live in `.env.local`, `backend/.env` and `backend/.env.production`, which git ignores. Only the `.env.example` files are committed.
