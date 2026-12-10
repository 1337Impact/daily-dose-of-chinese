"""In-memory sliding-window rate limiter (the API runs as a single process).

`hit(bucket, key)` records one request and raises Limited when the key went over its budget.
Old timestamps are dropped lazily, and idle keys are swept every few thousand hits.
"""
from __future__ import annotations

import math
import threading
import time
from collections import deque


class Limited(Exception):
    def __init__(self, bucket: str, retry_after: int):
        super().__init__(f"rate limit {bucket}")
        self.bucket, self.retry_after = bucket, retry_after


class RateLimiter:
    def __init__(self, limits: dict[str, tuple[int, int]], clock=time.monotonic):
        self.limits = limits
        self.clock = clock
        self.hits: dict[tuple[str, str], deque[float]] = {}
        self.lock = threading.Lock()
        self.count = 0

    def hit(self, bucket: str, key: str) -> None:
        limit, window = self.limits[bucket]
        now = self.clock()
        with self.lock:
            q = self.hits.setdefault((bucket, key), deque())
            while q and q[0] <= now - window:
                q.popleft()
            if len(q) >= limit:
                raise Limited(bucket, max(1, math.ceil(q[0] + window - now)))
            q.append(now)
            self.count += 1
            if self.count % 5000 == 0:
                self._sweep(now)

    def _sweep(self, now: float) -> None:
        longest = max(w for _, w in self.limits.values())
        for k in [k for k, q in self.hits.items() if not q or q[-1] <= now - longest]:
            del self.hits[k]

    def reset(self) -> None:
        with self.lock:
            self.hits.clear()
