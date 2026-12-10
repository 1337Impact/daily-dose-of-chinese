"""Public address for the API while it runs on a home machine.

cloudflared opens a quick tunnel (a random https://*.trycloudflare.com URL that changes on every restart) to
the local API. A Cloudflare Worker on workers.dev (edge/worker.js) gives the API a permanent address and
forwards to whatever the tunnel URL is right now: this module starts cloudflared, reads the URL it announces
and pushes it into the Worker's TUNNEL_URL secret through the Cloudflare API.

Env: TUNNEL=1, CLOUDFLARED (path to the binary), CF_API_TOKEN, CF_ACCOUNT_ID, CF_WORKER.
"""
from __future__ import annotations

import asyncio
import logging
import os
import re

import httpx

log = logging.getLogger("dd.tunnel")
URL_RE = re.compile(r"https://[a-z0-9-]+\.trycloudflare\.com")
CF_API = "https://api.cloudflare.com/client/v4"


def push_tunnel_url(url: str, token: str, account: str, worker: str) -> None:
    r = httpx.put(f"{CF_API}/accounts/{account}/workers/scripts/{worker}/secrets",
                  headers={"Authorization": f"Bearer {token}"},
                  json={"name": "TUNNEL_URL", "text": url, "type": "secret_text"}, timeout=30)
    if r.status_code >= 300:
        raise RuntimeError(f"Cloudflare API {r.status_code}: {r.text[:300]}")


async def run_tunnel(port: int) -> None:
    binary = os.environ.get("CLOUDFLARED", "cloudflared")
    token, account, worker = (os.environ.get(k, "") for k in ("CF_API_TOKEN", "CF_ACCOUNT_ID", "CF_WORKER"))
    backoff = 5
    while True:
        proc = await asyncio.create_subprocess_exec(
            binary, "tunnel", "--no-autoupdate", "--url", f"http://127.0.0.1:{port}",
            stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.PIPE)
        pushed = None
        try:
            assert proc.stderr is not None
            async for line in proc.stderr:
                m = URL_RE.search(line.decode(errors="replace"))
                if m and m.group(0) != pushed:
                    url = m.group(0)
                    log.info("tunnel up at %s", url)
                    if token and account and worker:
                        try:
                            await asyncio.to_thread(push_tunnel_url, url, token, account, worker)
                            pushed = url
                            backoff = 5
                            log.info("worker %s now forwards to the tunnel", worker)
                        except Exception as e:  # noqa: BLE001
                            log.error("could not update the worker: %s", e)
        finally:
            if proc.returncode is None:
                proc.terminate()
                await proc.wait()
        log.warning("cloudflared exited (%s); restarting in %ss", proc.returncode, backoff)
        await asyncio.sleep(backoff)
        backoff = min(backoff * 2, 120)
