# Test fixtures

`audio/*.wav` are short Mandarin clips, 16 kHz mono, named by their tone-numbered pinyin. They were synthesized
with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0, voice `zm_yunxi`), so they carry no
one's real voice and can ship with the repo.

`listening.json` is the answer key: each case plays a clip on a card and pins the verdict the app gives today.
A synthetic voice is not a perfect speaker. Some clips really do get a tone wrong (`gui1` for 贵), which makes
them useful: they exercise the `tone` and `wrong` paths as well as `correct`.

Used by `backend/tests/test_listening.py` (`npm run test:asr`) and the end-to-end tests, which feed the clips
into a fake microphone (`tests/e2e/mic.ts`).
