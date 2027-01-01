#!/usr/bin/env bash
# Gerekenleri bir kez kurar (~600 MB indirir); tekrar çalıştırmak zararsızdır.
set -euo pipefail
K="${YTKLIP_HOME:-$HOME/.cache/youtube-klip}"
mkdir -p "$K/turbo"
command -v ffmpeg >/dev/null && command -v ffprobe >/dev/null || {
  echo "ffmpeg yok. Linux: apt-get install -y ffmpeg | Mac: brew install ffmpeg" >&2; exit 1; }
if [ ! -f "$K/.paket" ]; then
  python3 -m venv "$K/venv"
  "$K/venv/bin/pip" -q install --disable-pip-version-check \
    "opencv-python-headless>=4.9" "sherpa-onnx>=2.0.4,<3" numpy
  touch "$K/.paket"
fi
B=https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models
[ -f "$K/silero_vad.onnx" ] || { curl -fsSL --retry 3 "$B/silero_vad.onnx" -o "$K/vad.tmp"; mv "$K/vad.tmp" "$K/silero_vad.onnx"; }
# .tamam en son yazılır: yarım kalan indirme hazır sanılmasın.
if [ ! -f "$K/turbo/.tamam" ]; then
  curl -fsSL --retry 3 "$B/sherpa-onnx-whisper-turbo.tar.bz2" -o "$K/turbo.tar.bz2"
  tar xjf "$K/turbo.tar.bz2" -C "$K/turbo" --strip-components=1
  rm -f "$K/turbo.tar.bz2"; touch "$K/turbo/.tamam"
fi
echo "Hazır. Python: $K/venv/bin/python"
