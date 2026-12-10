"""The word deck (deck.tsv) and the answer judge: transcript -> pinyin -> compare with the card."""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path

from pypinyin import Style, lazy_pinyin

DECK_FILE = Path(__file__).resolve().parent / "deck.tsv"
TONE_MARKS = {"̄": 1, "́": 2, "̌": 3, "̀": 4}
HAN = re.compile(r"[㐀-鿿]")
# Tone sandhi: these two change tone with the next syllable, so their tone is never held against you.
WILD_TONE = {"一", "不"}


@dataclass(frozen=True)
class Word:
    hanzi: str
    pinyin: str
    meaning: str
    level: int
    order: int
    syllables: tuple[str, ...] = field(default=())


def syllable_to_num(s: str) -> str:
    """'guān' -> 'guan1', 'ma' -> 'ma5', 'nǚ' -> 'nv3', 'nǎr' -> 'nar3'."""
    tone = 5
    out: list[str] = []
    for ch in unicodedata.normalize("NFD", s.lower()):
        if ch in TONE_MARKS:
            tone = TONE_MARKS[ch]
        elif ch == "̈" and out and out[-1] == "u":  # ü = u + combining diaeresis
            out[-1] = "v"
        else:
            out.append(ch)
    return "".join(out) + str(tone)


def erhua(syl: str) -> list[str]:
    """'nar3' -> ['na3', 'er5']: the speech model writes 儿 as its own character, read as 'er'."""
    base, tone = syl[:-1], syl[-1]
    if base.endswith("r") and base != "er":
        return [base[:-1] + tone, "er5"]
    return [syl]


def load_deck(path: Path = DECK_FILE) -> list[Word]:
    words: list[Word] = []
    for line in path.read_text("utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        hanzi, pinyin, meaning, level = line.split("\t")
        syl = tuple(y for x in pinyin.split() for y in erhua(syllable_to_num(x)))
        words.append(Word(hanzi, pinyin, meaning, int(level), len(words), syl))
    if len({w.hanzi for w in words}) != len(words):
        raise ValueError("deck.tsv has a duplicate hanzi")
    return words


DECK = load_deck()
BY_HANZI = {w.hanzi: w for w in DECK}


def heard_syllables(text: str) -> list[tuple[str, str]]:
    """Chinese characters of a transcript -> [(char, 'xxxN')], pinyin chosen in phrase context."""
    han = "".join(HAN.findall(text))
    if not han:
        return []
    py = lazy_pinyin(han, style=Style.TONE3, neutral_tone_with_five=True, v_to_u=False)
    if len(py) != len(han):
        return []
    return [(c, p.replace("ü", "v")) for c, p in zip(han, py, strict=True)]


def _split(s: str) -> tuple[str, int]:
    return (s[:-1], int(s[-1])) if s and s[-1].isdigit() else (s, 5)


def judge(word: Word, text: str) -> dict:
    """Verdict for what was heard on a card:
    correct  the characters, or the same syllables and tones, appear in the transcript
    tone     the right syllables, with at least one tone off
    wrong    anything else
    silent   nothing was transcribed
    """
    heard = heard_syllables(text)
    heard_py = " ".join(p for _, p in heard)
    if not heard:
        return {"verdict": "wrong" if text.strip() else "silent", "heard_pinyin": heard_py}
    han = "".join(c for c, _ in heard)
    if word.hanzi in han:
        return {"verdict": "correct", "heard_pinyin": heard_py, "match": "hanzi"}
    target, n, best = word.syllables, len(word.syllables), "wrong"
    for i in range(len(heard) - n + 1):
        window = heard[i:i + n]
        if not all(_split(t)[0] == _split(h)[0] for t, (_, h) in zip(target, window, strict=True)):
            continue
        tones_ok = all(
            _split(t)[1] == 5 or _split(h)[1] == 5 or _split(t)[1] == _split(h)[1]
            or (k < len(word.hanzi) and word.hanzi[k] in WILD_TONE)
            for k, (t, (_, h)) in enumerate(zip(target, window, strict=True))
        )
        if tones_ok:
            return {"verdict": "correct", "heard_pinyin": heard_py, "match": "pinyin"}
        best = "tone"
    return {"verdict": best, "heard_pinyin": heard_py}
