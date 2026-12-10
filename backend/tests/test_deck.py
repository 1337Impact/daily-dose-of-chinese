import re

import pytest

from app.deck import BY_HANZI, DECK, erhua, judge, syllable_to_num

SYLLABLE = re.compile(r"^[a-z]+[1-5]$")


@pytest.mark.parametrize(("marked", "num"), [
    ("guān", "guan1"), ("ma", "ma5"), ("nǚ", "nv3"), ("nǎr", "nar3"), ("lǜ", "lv4"), ("shéi", "shei2"),
])
def test_syllable_to_num(marked, num):
    assert syllable_to_num(marked) == num


def test_erhua_splits_r_but_not_er():
    assert erhua("nar3") == ["na3", "er5"]
    assert erhua("er2") == ["er2"]


def test_deck_is_well_formed():
    assert len(DECK) >= 200
    assert len(BY_HANZI) == len(DECK)
    for w in DECK:
        assert w.meaning and 1 <= w.level <= 3, w
        assert all(SYLLABLE.match(s) for s in w.syllables), w


def test_the_reel_words_come_first():
    assert [w.hanzi for w in DECK[:9]] == ["贵", "吗", "也", "多", "能", "想", "知道", "懂", "没关系"]


@pytest.mark.parametrize(("word", "heard", "verdict"), [
    ("吗", "吗？", "correct"),             # same character
    ("吗", "妈", "correct"),               # neutral tone matches any tone
    ("贵", "跪", "correct"),               # homophone, same tone
    ("贵", "鬼", "tone"),                  # right syllable, wrong tone
    ("贵", "鬼。跪。", "correct"),          # a corrected second try in the same breath counts
    ("没关系", "没关系。", "correct"),
    ("知道", "我知道", "correct"),          # inside a longer phrase
    ("不客气", "不客气", "correct"),
    ("一点儿", "一点二", "correct"),        # erhua read as er; 一 has no fixed tone
    ("哪儿", "哪儿？", "correct"),
    ("能", "嗯", "wrong"),
    ("也", "hello", "wrong"),              # no Chinese at all
    ("也", "", "silent"),
])
def test_judge(word, heard, verdict):
    assert judge(BY_HANZI[word], heard)["verdict"] == verdict


def test_judge_reports_heard_pinyin():
    assert judge(BY_HANZI["贵"], "鬼")["heard_pinyin"] == "gui3"
