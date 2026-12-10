"""Speech recognition: Qwen3-ASR-0.6B (INT8) through OpenVINO GenAI, on this machine.

One model instance, one utterance at a time (an utterance takes about 0.2 s on a laptop CPU).
A bounded queue keeps a burst of requests from piling up: past `max_queue` waiting, callers get Busy.
"""
from __future__ import annotations

import logging
import threading
import time
from pathlib import Path
from typing import Protocol

import numpy as np

log = logging.getLogger("dd.asr")
SAMPLE_RATE = 16000


class Busy(RuntimeError):
    pass


class Unavailable(RuntimeError):
    pass


class Recognizer(Protocol):
    def transcribe(self, audio: np.ndarray) -> str: ...
    def status(self) -> dict: ...


class QwenAsr:
    def __init__(self, model_dir: Path, device: str = "CPU", max_queue: int = 6):
        self.model_dir, self.device, self.max_queue = model_dir, device, max_queue
        self.pipe = None
        self.cfg = None
        self.error: str | None = None
        self.ready = threading.Event()
        self.lock = threading.Lock()
        self.waiting = 0
        self.wait_lock = threading.Lock()
        threading.Thread(target=self._load, name="asr-load", daemon=True).start()

    def _load(self) -> None:
        try:
            import openvino_genai as ov_genai

            t = time.time()
            self.pipe = ov_genai.ASRPipeline(str(self.model_dir), self.device)
            self.cfg = self.pipe.get_generation_config()
            self.cfg.language = "Chinese"  # force Mandarin output, even for a mumbled syllable
            self.cfg.max_new_tokens = 32  # a card answer is a few characters; caps runaway repeats
            self.pipe.generate(np.zeros(SAMPLE_RATE, np.float32).tolist(), self.cfg)
            log.info("speech model %s on %s ready in %.1fs", self.model_dir.name, self.device, time.time() - t)
        except Exception as e:  # noqa: BLE001
            log.exception("speech model failed to load")
            self.error = str(e)
        self.ready.set()

    def status(self) -> dict:
        return {"ready": self.pipe is not None, "error": self.error, "model": self.model_dir.name,
                "device": self.device}

    def transcribe(self, audio: np.ndarray) -> str:
        if not self.ready.wait(120) or self.pipe is None:
            raise Unavailable(self.error or "speech model is still loading")
        with self.wait_lock:
            if self.waiting >= self.max_queue:
                raise Busy("too many answers being checked right now")
            self.waiting += 1
        try:
            with self.lock:
                r = self.pipe.generate(audio.tolist(), self.cfg)
        finally:
            with self.wait_lock:
                self.waiting -= 1
        return (r.texts[0] if r.texts else "").strip()


def prepare(raw: bytes) -> np.ndarray:
    """Little-endian float32 PCM at 16 kHz -> clean, peak-normalised float32 array."""
    audio = np.frombuffer(raw[: len(raw) // 4 * 4], dtype="<f4").astype(np.float32)
    audio = np.clip(np.nan_to_num(audio), -1.0, 1.0)
    peak = float(np.abs(audio).max()) if audio.size else 0.0
    # Lift quiet microphones to a moderate level. Pushing short syllables near full scale makes the model
    # less sure of them (吗 heard as 那 at a 0.9 peak, as 妈 at 0.5), so stop at half scale.
    if 0.01 <= peak < 0.5:
        audio = audio * (0.5 / peak)
    return audio
