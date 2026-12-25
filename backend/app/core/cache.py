"""Lightweight thread-safe in-memory TTL cache for public read endpoints.

Automatically invalidated whenever admin content mutations call
``app.core.events.notify_content_updated``.
"""

from collections import OrderedDict
import threading
import time
from typing import Any

from app.core.config import get_settings


class _TTLCache:
    def __init__(self, max_size: int = 256) -> None:
        self._max_size = max_size
        self._lock = threading.Lock()
        self._store: OrderedDict[tuple[str, str], tuple[float, Any]] = OrderedDict()

    def get(self, namespace: str, key: str) -> tuple[bool, Any]:
        if get_settings().app_env.lower() == "test":
            return False, None
        now = time.monotonic()
        full_key = (namespace, key)
        with self._lock:
            entry = self._store.get(full_key)
            if entry is None:
                return False, None
            expires_at, value = entry
            if expires_at <= now:
                del self._store[full_key]
                return False, None
            self._store.move_to_end(full_key)
            return True, value

    def set(self, namespace: str, key: str, value: Any, ttl_seconds: float = 60.0) -> None:
        if get_settings().app_env.lower() == "test":
            return
        full_key = (namespace, key)
        expires_at = time.monotonic() + ttl_seconds
        with self._lock:
            self._store[full_key] = (expires_at, value)
            self._store.move_to_end(full_key)
            while len(self._store) > self._max_size:
                self._store.popitem(last=False)

    def invalidate_namespaces(self, namespaces: set[str] | None = None) -> None:
        with self._lock:
            if not namespaces:
                self._store.clear()
                return
            to_delete = [k for k in self._store if k[0] in namespaces]
            for k in to_delete:
                del self._store[k]

    def clear(self) -> None:
        with self._lock:
            self._store.clear()


public_cache = _TTLCache(max_size=256)
