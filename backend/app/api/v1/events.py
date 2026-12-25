import asyncio
import json

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

from app.core.events import content_broker

router = APIRouter(prefix="/events", tags=["Events"])


@router.get("/stream")
async def stream_content_events(request: Request):
    """Public SSE stream that notifies clients immediately when admin updates content."""

    async def event_generator():
        entry = content_broker.subscribe()
        _, queue = entry
        try:
            # Initial handshake so clients know the stream is connected
            yield f"event: connected\ndata: {json.dumps({'ok': True})}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    payload = await asyncio.wait_for(queue.get(), timeout=25.0)
                    yield f"event: content_updated\ndata: {payload}\n\n"
                except asyncio.TimeoutError:
                    # Keep-alive comment prevents proxies/browsers from closing idle SSE streams
                    yield ": heartbeat\n\n"
        finally:
            content_broker.unsubscribe(entry)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
