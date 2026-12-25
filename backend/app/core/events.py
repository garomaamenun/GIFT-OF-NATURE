"""Lightweight in-memory Server-Sent Events (SSE) broadcaster for live content updates."""

import asyncio
import json
from typing import Iterable

DEFAULT_CONTENT_KEYS: tuple[list[str], ...] = (
    ["courses"],
    ["course"],
    ["lessons"],
    ["lesson"],
    ["categories"],
    ["portfolio"],
    ["dashboard"],
)


class ContentEventBroker:
    """Tracks connected SSE subscribers and broadcasts content invalidation events."""

    def __init__(self) -> None:
        self._subscribers: set[tuple[asyncio.AbstractEventLoop, asyncio.Queue[str]]] = set()

    def subscribe(self) -> tuple[asyncio.AbstractEventLoop, asyncio.Queue[str]]:
        loop = asyncio.get_running_loop()
        queue: asyncio.Queue[str] = asyncio.Queue(maxsize=64)
        entry = (loop, queue)
        self._subscribers.add(entry)
        return entry

    def unsubscribe(self, entry: tuple[asyncio.AbstractEventLoop, asyncio.Queue[str]]) -> None:
        self._subscribers.discard(entry)

    def publish(self, keys: Iterable[list[str]] | None = None) -> None:
        payload = json.dumps(
            {
                "keys": list(keys) if keys is not None else list(DEFAULT_CONTENT_KEYS),
            }
        )
        for loop, queue in list(self._subscribers):
            if loop.is_closed():
                self._subscribers.discard((loop, queue))
                continue

            def _put(q: asyncio.Queue[str] = queue, msg: str = payload) -> None:
                if q.full():
                    try:
                        q.get_nowait()
                    except asyncio.QueueEmpty:
                        pass
                try:
                    q.put_nowait(msg)
                except asyncio.QueueFull:
                    pass

            try:
                loop.call_soon_threadsafe(_put)
            except RuntimeError:
                self._subscribers.discard((loop, queue))


content_broker = ContentEventBroker()


def notify_content_updated(keys: Iterable[list[str]] | None = None) -> None:
    """Broadcast a content invalidation event to all connected public/admin clients."""
    from app.core.cache import public_cache

    if keys is None:
        public_cache.clear()
    else:
        key_list = list(keys)
        namespaces = {k[0] for k in key_list if k}
        public_cache.invalidate_namespaces(namespaces)
        content_broker.publish(key_list)
        return
    content_broker.publish(keys)
