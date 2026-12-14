"""Speak many short segments with one loaded Piper voice, each with its own delivery.
stdin: JSON [{"text": "...", "length_scale": 0.95, "noise_scale": 0.7, "noise_w_scale": 0.9}, ...]
writes OUT_DIR/seg-<i>.wav (16-bit mono at the voice's sample rate).
Usage: python piper_say.py MODEL.onnx OUT_DIR < segments.json"""
import json, sys, wave
from piper_tts import PiperVoice, SynthesisConfig

model, out_dir = sys.argv[1], sys.argv[2]
voice = PiperVoice.load(model)
for i, seg in enumerate(json.load(sys.stdin)):
    cfg = SynthesisConfig(length_scale=seg.get("length_scale"), noise_scale=seg.get("noise_scale"), noise_w_scale=seg.get("noise_w_scale"))
    with wave.open(f"{out_dir}/seg-{i}.wav", "wb") as w:
        first = True
        for chunk in voice.synthesize(seg["text"], syn_config=cfg):
            if first:
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(chunk.sample_rate); first = False
            w.writeframes(chunk.audio_int16_bytes)
        if first:  # nothing spoken
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(22050)
