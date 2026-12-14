#!/usr/bin/env bash
# Installs the free, offline Piper voice for Reel narration into data/voices/ (not committed).
# Usage: npm run setup:voice            (default voice: en_US-lessac-high, a clear female narrator)
#        VOICE=en_GB-alba-medium npm run setup:voice     (any voice from huggingface.co/rhasspy/piper-voices)
set -euo pipefail
DIR="${VOICES_DIR:-${DATA_DIR:-$(dirname "$0")/../data}/voices}"
VOICE="${VOICE:-en_US-lessac-high}"
mkdir -p "$DIR"
if [ ! -x "$DIR/venv/bin/piper" ]; then
  python3 -m venv "$DIR/venv"
  "$DIR/venv/bin/pip" install --quiet --upgrade pip piper-tts faster-whisper
fi
# English voice + the female Hindi voice for Hindi Reels (set VOICE_HI= to skip it)
VOICE_HI="${VOICE_HI-hi_IN-priyamvada-medium}"
for V in "$VOICE" $VOICE_HI; do
  LANG_CODE="${V%%-*}"; NAME="$(echo "$V" | cut -d- -f2)"; QUALITY="$(echo "$V" | cut -d- -f3)"
  BASE="https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/${LANG_CODE%%_*}/$LANG_CODE/$NAME/$QUALITY/$V"
  for ext in onnx onnx.json; do
    [ -s "$DIR/$V.$ext" ] || curl -fL --progress-bar -o "$DIR/$V.$ext" "$BASE.$ext"
  done
  echo "Voice ready: $DIR/$V.onnx"
done
[ "$VOICE" = "en_US-lessac-high" ] || echo "Add to .env: PIPER_VOICE=$DIR/$VOICE.onnx"
