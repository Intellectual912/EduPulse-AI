"""Process-local limits for the single-worker EduPulse demonstration."""

from collections import deque
from contextlib import contextmanager
from dataclasses import dataclass
from threading import Lock
from time import monotonic
from uuid import uuid4

from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse


class CapacityExceeded(Exception):
    pass


@dataclass
class SessionEntry:
    service: object
    touched: float
    active: int = 0


class SessionStore:
    """Expire idle entries on access and reserve capacity before constructing a session."""

    def __init__(self, capacity=64, idle_seconds=1800, *, clock=monotonic):
        if capacity < 1 or idle_seconds < 1:
            raise ValueError("Session capacity and idle time must be positive.")
        self.capacity = capacity
        self.idle_seconds = idle_seconds
        self._clock = clock
        self._lock = Lock()
        self._entries: dict[str, SessionEntry] = {}
        self._starting = 0

    def _prune(self, now):
        expired = [key for key, entry in self._entries.items()
                   if not entry.active and now - entry.touched >= self.idle_seconds]
        for key in expired:
            del self._entries[key]

    def create(self, factory):
        with self._lock:
            self._prune(self._clock())
            if len(self._entries) + self._starting >= self.capacity:
                raise CapacityExceeded
            self._starting += 1
        try:
            service = factory()
            key = str(uuid4())
        except BaseException:
            with self._lock:
                self._starting -= 1
            raise
        with self._lock:
            self._entries[key] = SessionEntry(service, self._clock())
            self._starting -= 1
        return key, service

    @contextmanager
    def lease(self, key):
        with self._lock:
            self._prune(self._clock())
            entry = self._entries.get(key)
            if entry is not None:
                entry.active += 1
        try:
            yield entry.service if entry is not None else None
        finally:
            if entry is not None:
                with self._lock:
                    entry.touched = self._clock()
                    entry.active -= 1

    def __len__(self):
        with self._lock:
            self._prune(self._clock())
            return len(self._entries)


class GenerationBudget:
    """Shared admission limit for textbook answers and practice generation."""

    def __init__(self, concurrent=2, per_minute=12, *, clock=monotonic):
        self._concurrent = concurrent
        self._per_minute = per_minute
        self._clock = clock
        self._active = 0
        self._starts = deque()
        self._lock = Lock()

    @contextmanager
    def slot(self):
        with self._lock:
            now = self._clock()
            while self._starts and now - self._starts[0] >= 60:
                self._starts.popleft()
            if self._active >= self._concurrent or len(self._starts) >= self._per_minute:
                raise CapacityExceeded
            self._active += 1
            self._starts.append(now)
        try:
            yield
        finally:
            with self._lock:
                self._active -= 1


class ApiBodyLimit:
    """Bound API bodies and keep responses out of shared caches."""

    def __init__(self, app, max_bytes=16384):
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not scope["path"].startswith("/api/"):
            await self.app(scope, receive, send)
            return

        detail = "API request body exceeds 16 KiB."

        async def uncached_send(message):
            if message["type"] == "http.response.start":
                headers = [(name, value) for name, value in message.get("headers", [])
                           if name.lower() != b"cache-control"]
                message["headers"] = [*headers, (b"cache-control", b"no-store")]
            await send(message)

        lengths = [value for name, value in scope["headers"] if name == b"content-length"]
        if lengths and (not lengths[0].isdigit() or len(lengths[0]) > 10 or int(lengths[0]) > self.max_bytes):
            await JSONResponse({"detail": detail}, status_code=413)(scope, receive, uncached_send)
            return

        received = 0

        async def bounded_receive():
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > self.max_bytes:
                    raise HTTPException(413, detail)
            return message

        await self.app(scope, bounded_receive, uncached_send)
