#!/usr/bin/env bash
# Installs everything into ~/.cache/ne-olurdu-3d (safe to run again). About 700 MB.
set -euo pipefail
H="${NEOLURDU_HOME:-$HOME/.cache/ne-olurdu-3d}"
mkdir -p "$H/voices"
command -v ffmpeg >/dev/null || { echo "ffmpeg gerekli (Linux: apt install ffmpeg, Mac: brew install ffmpeg)"; exit 1; }
# Blender's Python module only ships for one Python version (bpy 5.3 -> 3.13)
PY="$(command -v python3.13 || true)"
if [ ! -x "$H/venv/bin/python" ]; then
  if [ -n "$PY" ]; then "$PY" -m venv "$H/venv"; else
    command -v uv >/dev/null || { echo "Python 3.13 ya da uv gerekli: https://docs.astral.sh/uv/"; exit 1; }
    uv venv --seed --python 3.13 "$H/venv"; fi
fi
"$H/venv/bin/python" -c "import bpy, piper_tts, PIL, numpy" 2>/dev/null || "$H/venv/bin/python" -m pip install -q "bpy==5.3.1" numpy pillow piper-tts==1.9.3
for v in fahrettin fettah; do
  [ -f "$H/voices/$v/tokens.txt" ] && continue
  t="$(mktemp -d)"
  curl -fsSL "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-tr_TR-$v-medium.tar.bz2" -o "$t/v.tbz"
  mkdir -p "$t/x" && tar xjf "$t/v.tbz" -C "$t/x" --strip-components=1
  rm -rf "$H/voices/$v" && mv "$t/x" "$H/voices/$v"
  rm -rf "$t"
done
echo "Hazır. Python: $H/venv/bin/python"
