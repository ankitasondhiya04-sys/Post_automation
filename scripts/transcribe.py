"""Word-level transcript of a voice-over, so a Reel can be cut to a recorded voice.
Usage: python transcribe.py AUDIO [language] > words.json
Prints {"language": "en", "words": [{"w": "Imagine", "start": 0.12, "end": 0.48}, ...]}
Needs: pip install faster-whisper (the model downloads once from huggingface.co)."""
import json, os, subprocess, sys
import numpy as np
from faster_whisper import WhisperModel

audio = sys.argv[1]
lang = sys.argv[2] if len(sys.argv) > 2 and sys.argv[2] != "auto" else None
model = WhisperModel(os.environ.get("WHISPER_MODEL", "small"), device="cpu", compute_type="int8")
# decode with ffmpeg (16 kHz mono float), so any format works and PyAV versions don't matter
pcm = subprocess.run([os.environ.get("FFMPEG_PATH", "ffmpeg"), "-v", "error", "-i", audio, "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], check=True, capture_output=True).stdout
samples = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768
segments, info = model.transcribe(samples, language=lang, word_timestamps=True, vad_filter=False)
words = [{"w": w.word.strip(), "start": round(w.start, 3), "end": round(w.end, 3)} for s in segments for w in (s.words or [])]
json.dump({"language": info.language, "words": words}, sys.stdout, ensure_ascii=False)
