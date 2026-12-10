"""Replays recorded clips through the real speech model and the judge (like a listening exam with an answer key).

The clips are synthetic (see fixtures/listening.json); their verdicts pin today's behaviour, so a change to the
model, the audio preparation or the judge that flips any of them shows up here. Run with `uv run pytest -m asr`.
"""
import json
import wave
from pathlib import Path

import numpy as np
import pytest

from app.asr import QwenAsr, prepare
from app.config import ROOT
from app.deck import BY_HANZI, judge

FIX = Path(__file__).parent / "fixtures"
CASES = json.loads((FIX / "listening.json").read_text("utf-8"))["cases"]
MODEL = ROOT / "models" / "qwen3-asr-0.6b-int8"

pytestmark = [pytest.mark.asr,
              pytest.mark.skipif(not (MODEL / "openvino_tokenizer.xml").exists(), reason="speech model not installed")]


@pytest.fixture(scope="module")
def asr():
    return QwenAsr(MODEL)


def clip(name: str) -> np.ndarray:
    with wave.open(str(FIX / "audio" / name)) as w:
        assert w.getframerate() == 16000 and w.getnchannels() == 1
        pcm = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype("<f4") / 32768
    return prepare(pcm.astype("<f4").tobytes())


@pytest.mark.parametrize("case", CASES, ids=[f"{c['said']}->{c['card']}" for c in CASES])
def test_listening(asr, case):
    text = asr.transcribe(clip(case["clip"]))
    assert judge(BY_HANZI[case["card"]], text)["verdict"] == case["verdict"], f"heard {text!r}"
