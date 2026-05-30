import fnmatch
import time
from typing import Any

from fastapi.encoders import jsonable_encoder

from app.core.config import settings


class CacheService:
    def __init__(self) -> None:
        self._store: dict[str, tuple[float | None, Any]] = {}

    def key(self, *parts: object) -> str:
        clean_parts = [str(part).strip(":") for part in parts if part is not None]
        return ":".join([settings.cache_key_prefix, *clean_parts])

    def ping(self) -> bool:
        return True

    def get_json(self, key: str) -> Any | None:
        entry = self._store.get(key)
        if entry is None:
            return None

        expires_at, value = entry
        if expires_at is not None and expires_at <= time.monotonic():
            self._store.pop(key, None)
            return None
        return value

    def set_json(self, key: str, value: Any, ttl_seconds: int | None = None) -> None:
        ttl = ttl_seconds or settings.cache_ttl_seconds
        expires_at = time.monotonic() + ttl if ttl > 0 else None
        self._store[key] = (expires_at, jsonable_encoder(value))

    def delete(self, *keys: str) -> None:
        for key in keys:
            self._store.pop(key, None)

    def delete_pattern(self, pattern: str) -> int:
        keys = [key for key in self._store if fnmatch.fnmatch(key, pattern)]
        for key in keys:
            self._store.pop(key, None)
        return len(keys)

    def dbsize(self) -> int:
        self._purge_expired()
        return len(self._store)

    def _purge_expired(self) -> None:
        now = time.monotonic()
        expired = [key for key, (expires_at, _value) in self._store.items() if expires_at is not None and expires_at <= now]
        for key in expired:
            self._store.pop(key, None)


cache = CacheService()
