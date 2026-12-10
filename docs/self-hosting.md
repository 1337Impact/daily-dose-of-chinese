# Self-hosting

The web app runs on Vercel (or any Node host). The API, the speech model and the database run on a machine you
own, which does not need a public IP or open ports.

## 1. Database

```sh
sudo -u postgres psql <<'SQL'
CREATE ROLE daily_dose LOGIN PASSWORD 'choose-a-long-password';
CREATE DATABASE daily_dose OWNER daily_dose;
CREATE DATABASE daily_dose_test OWNER daily_dose;   -- for npm run test:api
CREATE DATABASE daily_dose_e2e OWNER daily_dose;    -- for npm run test:e2e
SQL
```

## 2. Google sign-in

In [Google Cloud Console](https://console.cloud.google.com/apis/credentials):

1. Configure the OAuth consent screen: External, app name, support email, and the scopes `openid`, `email`
   and `profile` (no sensitive scopes, so no review is needed). Publish it to production so anyone can sign in.
2. Create credentials, "OAuth client ID", type "Web application", with these redirect URIs:
   - `https://<your-site>/api/auth/google/callback`
   - `http://localhost:3000/api/auth/google/callback` (for development)
3. Put the client id in both `.env.local` (web) and `backend/.env.production` (API). The secret goes in the
   API's file only.

## 3. The API

```sh
cd backend && uv sync && ./scripts/get_model.sh
cp .env.example .env.production   # APP_ENV=production, DEV_LOGIN unset, fresh secrets,
                                  # GOOGLE_REDIRECT_URIS=https://<your-site>/api/auth/google/callback
```

Run it with whatever keeps services alive on your machine (a systemd unit, a process manager), with the env
file loaded and the working directory set to `backend/`: `.venv/bin/python -m app.serve`. It listens on
127.0.0.1 only. It needs about 1 GB of memory with the model loaded.

## 4. A public address for the API

You need a Cloudflare account (free) and an API token with "Workers Scripts: Edit", plus
[`cloudflared`](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/).

1. Add `CF_API_TOKEN`, `CF_ACCOUNT_ID` and `CF_WORKER=daily-dose-api` to `backend/.env.production`.
2. Deploy the Worker and give it the proxy key: `npm run edge:deploy -- backend/.env.production`. It prints the
   Worker's address, like `https://daily-dose-api.<you>.workers.dev`.
3. Set `TUNNEL=1` (and `CLOUDFLARED` if the binary is not on PATH) and restart the API. It starts a quick tunnel
   and points the Worker at it, again after every restart.
4. Check: `curl https://daily-dose-api.<you>.workers.dev/health` answers, and
   `curl https://daily-dose-api.<you>.workers.dev/v1/me` is refused with 403.

Prefer your own domain? A named Cloudflare tunnel, or any reverse proxy with TLS, works as well: point
`BACKEND_URL` at it and keep the proxy key check.

## 5. The web app on Vercel

1. Import the repository in Vercel (framework: Next.js; the root of the repo).
2. Environment variables (Production):

   | Name | Value |
   | --- | --- |
   | `BACKEND_URL` | the Worker address from step 4 |
   | `BACKEND_PROXY_KEY` | the API's `PROXY_KEY` |
   | `GOOGLE_CLIENT_ID` | from step 2 |
   | `NEXT_PUBLIC_SITE_URL` | `https://<your-site>` |
   | `NEXT_PUBLIC_GITHUB_REPO` | optional, `owner/repo` for the header link |

3. Deploy, then add the deployed address to the Google client's redirect URIs and to `GOOGLE_REDIRECT_URIS`
   if it changed.

Never set `DEV_LOGIN` on Vercel; the app ignores it in production anyway.
