"""Settings, read once from the environment (see backend/.env.example)."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class ConfigError(RuntimeError):
    pass


def _bool(v: str | None) -> bool:
    return (v or "").strip().lower() in {"1", "true", "yes", "on"}


def _list(v: str | None) -> tuple[str, ...]:
    return tuple(x.strip() for x in (v or "").split(",") if x.strip())


@dataclass(frozen=True)
class Settings:
    env: str = "development"  # production | development | test
    database_url: str = ""
    jwt_secret: str = ""
    proxy_key: str = ""
    ip_salt: str = ""
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uris: tuple[str, ...] = ()
    session_days: int = 30
    dev_login: bool = False
    asr_model_dir: Path = ROOT / "models" / "qwen3-asr-0.6b-int8"
    asr_device: str = "CPU"
    asr_max_queue: int = 6
    # requests per window: (count, seconds)
    limits: dict[str, tuple[int, int]] = field(default_factory=lambda: {
        "ip": (300, 60),           # everything, per visitor IP
        "auth_ip": (20, 600),      # sign-in attempts per visitor IP
        "user": (240, 60),         # API calls per signed-in user
        "check_user": (60, 60),    # spoken answers per user per minute
        "check_user_day": (2000, 86400),
    })

    @property
    def production(self) -> bool:
        return self.env == "production"

    @property
    def google_enabled(self) -> bool:
        return bool(self.google_client_id and self.google_client_secret)


def load_settings(environ: dict[str, str] | None = None) -> Settings:
    e = os.environ if environ is None else environ
    s = Settings(
        env=e.get("APP_ENV", "development"),
        database_url=e.get("DATABASE_URL", ""),
        jwt_secret=e.get("JWT_SECRET", ""),
        proxy_key=e.get("PROXY_KEY", ""),
        ip_salt=e.get("IP_HASH_SALT", "") or e.get("JWT_SECRET", ""),
        google_client_id=e.get("GOOGLE_CLIENT_ID", ""),
        google_client_secret=e.get("GOOGLE_CLIENT_SECRET", ""),
        google_redirect_uris=_list(e.get("GOOGLE_REDIRECT_URIS")),
        session_days=int(e.get("SESSION_DAYS", "30")),
        dev_login=_bool(e.get("DEV_LOGIN")),
        asr_model_dir=Path(e.get("ASR_MODEL_DIR", str(ROOT / "models" / "qwen3-asr-0.6b-int8"))),
        asr_device=e.get("ASR_DEVICE", "CPU"),
        asr_max_queue=int(e.get("ASR_MAX_QUEUE", "6")),
    )
    validate(s)
    return s


def validate(s: Settings) -> None:
    problems = []
    if not s.database_url:
        problems.append("DATABASE_URL is required")
    if len(s.jwt_secret) < 32:
        problems.append("JWT_SECRET must be at least 32 characters "
                        "(python -c 'import secrets;print(secrets.token_urlsafe(48))')")
    if len(s.proxy_key) < 32:
        problems.append("PROXY_KEY must be at least 32 characters")
    if not 1 <= s.session_days <= 90:
        problems.append("SESSION_DAYS must be between 1 and 90")
    if s.production:
        if s.dev_login:
            problems.append("DEV_LOGIN must be off when APP_ENV=production")
        if not s.google_enabled:
            problems.append("GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are required in production")
        if not s.google_redirect_uris:
            problems.append("GOOGLE_REDIRECT_URIS is required in production")
        bad = [u for u in s.google_redirect_uris if not u.startswith("https://")]
        if bad:
            problems.append(f"redirect URIs must be https in production: {bad}")
    if problems:
        raise ConfigError("; ".join(problems))
