#!/usr/bin/env bash
# Puts the speech model, Qwen3-ASR-0.6B as OpenVINO INT8, into backend/models/.
#   ASR_MODEL_SOURCE=/path/to/qwen3-asr-0.6b-int8  hard-links (or copies) an existing export instead
# Otherwise it exports the model from Hugging Face with optimum-intel, in a separate venv
# (.venv-export, torch on CPU). The export takes a few minutes and about 4 GB of RAM.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=models/qwen3-asr-0.6b-int8
if [ -f "$OUT/openvino_tokenizer.xml" ]; then echo "model present: $OUT"; exit 0; fi
mkdir -p models
if [ -n "${ASR_MODEL_SOURCE:-}" ] && [ -f "$ASR_MODEL_SOURCE/openvino_tokenizer.xml" ]; then
  cp -al "$ASR_MODEL_SOURCE" "$OUT" 2>/dev/null || cp -a "$ASR_MODEL_SOURCE" "$OUT"
  echo "linked $ASR_MODEL_SOURCE -> $OUT"; exit 0
fi
if [ ! -x .venv-export/bin/optimum-cli ]; then
  uv venv --python 3.12 -q .venv-export
  VIRTUAL_ENV=.venv-export uv pip install --torch-backend cpu "optimum-intel[openvino]" \
    "openvino==2026.5.*" "openvino-tokenizers==2026.5.*" qwen-asr nncf
fi
.venv-export/bin/optimum-cli export openvino --trust-remote-code --model Qwen/Qwen3-ASR-0.6B \
  --task automatic-speech-recognition-with-past --weight-format int8 "$OUT"
echo "exported -> $OUT"
