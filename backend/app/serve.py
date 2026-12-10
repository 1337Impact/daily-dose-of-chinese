"""Entry point: `python -m app.serve`. Loads settings, migrates the database, loads the speech model and
serves the API on 127.0.0.1:PORT. With TUNNEL=1 it also keeps the public tunnel up (see tunnel.py)."""
from __future__ import annotations

import asyncio
import logging
import os

import uvicorn

from . import auth
from .asr import QwenAsr
from .config import load_settings
from .db import make_pool, migrate
from .logs import setup_logging
from .main import create_app

log = logging.getLogger("dd.serve")


async def housekeeping(pool) -> None:
    """Retention cleanup on start and every 6 hours."""
    while True:
        try:
            with pool.connection() as conn:
                log.info("retention cleanup", extra={"deleted": auth.cleanup(conn)})
        except Exception:  # noqa: BLE001
            log.exception("retention cleanup failed")
        await asyncio.sleep(6 * 3600)


async def main() -> None:
    setup_logging(os.environ.get("LOG_LEVEL", "INFO"))
    settings = load_settings()
    pool = make_pool(settings.database_url)
    migrate(pool)
    recognizer = QwenAsr(settings.asr_model_dir, settings.asr_device, settings.asr_max_queue)
    app = create_app(settings, pool, recognizer)
    port = int(os.environ.get("PORT", "8106"))
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, access_log=False, log_config=None,
                                           proxy_headers=False, server_header=False))
    log.info("API on http://127.0.0.1:%s (env=%s, google=%s, dev_login=%s)", port, settings.env,
             settings.google_enabled, settings.dev_login)
    tasks = [asyncio.create_task(server.serve()), asyncio.create_task(housekeeping(pool))]
    if os.environ.get("TUNNEL") == "1":
        from .tunnel import run_tunnel

        tasks.append(asyncio.create_task(run_tunnel(port)))
    done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
    for t in pending:
        t.cancel()
    for t in done:
        t.result()


if __name__ == "__main__":
    asyncio.run(main())
