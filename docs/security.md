# Security and privacy

## Sign-in and sessions

- Google sign-in only, as an OAuth authorization-code flow with PKCE (S256), a random `state` checked in
  constant time, and a `nonce` bound into the ID token. The client secret lives only on the API.
- The ID token is verified against Google's published keys: signature (RS256), audience, issuer, expiry, nonce
  and `email_verified`.
- A session is a database row plus an HS256 JWT (`iss`, `aud`, `sub`, `sid`, `exp`) that lasts 30 days. Every
  request checks both, so signing out, "sign out everywhere" and deleting the account take effect immediately.
- The token sits in an httpOnly, SameSite=Lax cookie (`__Host-` prefixed and Secure on https). Page scripts
  can't read it.
- Writes through the web app must come from the site's own origin (checked on `Origin`), which blocks cross-site
  requests. Redirects after sign-in only go to paths on this site (`src/lib/safe-next.ts`).

## The API gateway

- The API binds to 127.0.0.1. From outside it is reachable only through the Cloudflare Worker, which needs the
  shared proxy key, accepts only `/health` and `/v1/...` paths, and drops client forwarding headers.
- The API checks the proxy key again (constant time) on every `/v1` request and on `/docs`, which is also
  turned off entirely in production. The visitor IP sent by the web app is trusted only with a valid key.
- Only the web app's allowlisted calls are forwarded (`src/app/api/v1/[...path]/route.ts`); dev sign-in and
  status endpoints are not.

## Rate limits and size caps

| Bucket | Limit |
| --- | --- |
| Any request, per visitor IP | 300 per minute |
| Sign-in attempts, per visitor IP | 20 per 10 minutes |
| API calls, per signed-in learner | 240 per minute |
| Spoken answers, per learner | 60 per minute and 2,000 per day |

Over the limit, the API answers 429 with `Retry-After`. The speech model has a bounded queue and answers 503 when
it is full rather than piling up work. Bodies are capped before they are read: 12 seconds of audio for an
answer, 16 KB for JSON.

## Headers

The web app sends a strict Content-Security-Policy (`default-src 'self'`, no framing), HSTS,
`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and a Permissions-Policy that
allows the microphone only on this site. App and API responses are `no-store`.

## What is kept

- **Voice:** never stored. Each answer is judged in memory and dropped; it is not logged and never leaves the
  machine running the API.
- **Account:** Google's id for you, your email, name and picture, your time zone and settings.
- **Learning:** each word's box and due date, your rounds, and each answer's result and what the model heard.
- **Security records:** sessions (browser name and a salted hash of the IP) and an audit log of sign-ins,
  sign-outs and deletions. The audit log is kept 90 days; ended sessions are deleted 30 days after they end.
- **Export and delete:** Settings has "Download my data" (everything above, as JSON) and "Delete account", which
  removes every row at once.

## Secrets

`JWT_SECRET`, `PROXY_KEY` and `IP_HASH_SALT` must be at least 32 random characters; the API refuses to start
otherwise, and in production it also refuses dev sign-in, missing Google credentials and non-https redirect
URIs. Rotating `PROXY_KEY` means updating the API, the Worker (`npm run edge:deploy`) and the web app together.

Found a problem? See [SECURITY.md](../SECURITY.md).
