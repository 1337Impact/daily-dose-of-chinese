<p align="center">
  <img alt="Daily Dose of Chinese" src="docs/img/og.png">
</p>

<h1 align="center">Daily Dose of Chinese</h1>

<p align="center">Ten Mandarin words a day, said out loud. A hanzi appears, you say it, and a speech model running on our own machine checks your syllables and tones in a fraction of a second. The words you miss come back tomorrow.</p>

<p align="center">
  <img alt="A card answered with the right sounds but a tone off" src="docs/screenshots/app-tone.png" width="49%">
  <img alt="The end of a round: 8 of 10, with every word listed" src="docs/screenshots/app-done.png" width="49%">
</p>

## Tech stack

- Next.js 16 (App Router, Cache Components), React 19 and TypeScript, plain CSS, no UI kit. A landing page, privacy policy and terms, and the app at `/app`
- The microphone, in the browser: an AudioWorklet, an endpointer that calibrates on the room (`src/lib/endpointer.ts`) and a 16 kHz resampler. One utterance is one request, and audio is never stored
- A FastAPI service (`backend/`) with [Qwen3-ASR-0.6B](https://huggingface.co/Qwen/Qwen3-ASR-0.6B) on OpenVINO INT8: about 0.2 s per answer on a laptop CPU, no cloud speech API. Answers are judged by syllable and tone with `pypinyin`, forgiving the tone sandhi of 一 and 不
- PostgreSQL for each learner's schedule: a Leitner system (1, 3, 7, 14, 30, 60, 120 days) counted in the learner's own time zone
- Google sign-in (authorization code with PKCE, checked on the API), 30-day sessions as JWTs backed by revocable rows, rate limits per IP and per learner, and a Cloudflare Worker that gives the home-hosted API a public address only the web app can use. See [docs/security.md](docs/security.md)
- Tests: 19 unit, 76 API, 24 recorded answers replayed through the real model, and 20 browser tests that answer a whole round by voice through a fake microphone ([watch them](docs/video/e2e-tests.mp4))

## Cloning & running

1. Clone: `git clone https://github.com/1337Impact/daily-dose-of-chinese.git && cd daily-dose-of-chinese && npm install`
2. Set up PostgreSQL and the API: see [backend/README.md](backend/README.md) (`uv sync`, `./scripts/get_model.sh`, `cp .env.example .env`, then `.venv/bin/python -m app.serve`)
3. Point the web app at it: `cp .env.example .env.local`, set `BACKEND_PROXY_KEY` to the API's `PROXY_KEY`, and `DEV_LOGIN=1` to sign in without Google
4. Run: `npm run dev`, open http://localhost:3000/app and click "Continue as a test learner"
5. Use real Google sign-in: create an OAuth client ([docs/self-hosting.md](docs/self-hosting.md#2-google-sign-in)) and set `GOOGLE_CLIENT_ID` here and in `backend/.env`
6. Replay the listening tests after touching how answers are heard or judged: `npm run test:asr`
7. Run the browser tests: `npm run build && npm run test:e2e` (or `npm run test:e2e:record` to remake the video)
8. Before pushing: `npm run check && npm run build`

Putting it online (Vercel for the site, your own machine for the API and database) is in [docs/self-hosting.md](docs/self-hosting.md), and how the pieces fit is in [docs/architecture.md](docs/architecture.md).

## Screenshots

| | |
| --- | --- |
| ![Landing page](docs/screenshots/landing.png) | ![Sign in](docs/screenshots/signin.png) |
| ![A new card, listening](docs/screenshots/app-card.png) | ![Correct](docs/screenshots/app-correct.png) |
| ![Not quite: heard a different word](docs/screenshots/app-wrong.png) | ![Your words](docs/screenshots/app-words.png) |
| ![Settings](docs/screenshots/app-settings.png) | ![Landing page, dark](docs/screenshots/landing-dark.png) |

<p align="center"><img alt="On a phone" src="docs/screenshots/app-mobile.png" width="260"> <img alt="The landing page on a phone" src="docs/screenshots/landing-mobile.png" width="260"></p>

## Roadmap

- [ ] HSK 1 to 3 decks beyond the first 204 words, and picking a deck
- [ ] listening cards: hear a word, pick the hanzi
- [ ] record real voices for the listening tests, to sit next to the synthetic ones
- [ ] a named Cloudflare tunnel on a custom domain instead of the quick tunnel
- Voice recordings are never kept, on purpose. Every answer is judged in memory and dropped.

## License

MIT, see [LICENSE](LICENSE). The speech model, fonts and test recordings keep their own licenses (see [NOTICE](NOTICE)).
