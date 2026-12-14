// Voice-over for Reels: text -> mono 16-bit PCM at 44.1 kHz (a Buffer), via one of:
//   VOICE_PROVIDER=elevenlabs  most natural, "cinematic" narration. Needs ELEVENLABS_API_KEY (+ ELEVENLABS_VOICE_ID).
//   VOICE_PROVIDER=piper       free, offline, runs on your machine. `npm run setup:voice` installs it + a voice.
//   VOICE_PROVIDER=none        no voice: captions + music/sound only.
// Default: elevenlabs if a key is set, else piper if installed, else none.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, spawnSync } = require("child_process");

const RATE = 44100;
const FFMPEG = process.env.FFMPEG_PATH || (() => { try { return require("ffmpeg-static"); } catch { return "ffmpeg"; } })();
const ROOT = path.join(__dirname, "..");
const VOICES = process.env.VOICES_DIR || path.join(process.env.DATA_DIR || path.join(ROOT, "data"), "voices");
const PIPER = process.env.PIPER_BIN || [path.join(VOICES, "venv", "bin", "piper"), "piper"].find((p) => p === "piper" || fs.existsSync(p));
const PIPER_MODEL = process.env.PIPER_VOICE || path.join(VOICES, "en_US-lessac-high.onnx");

function provider() {
  const p = (process.env.VOICE_PROVIDER || "").toLowerCase();
  if (p) return p;
  if (process.env.ELEVENLABS_API_KEY) return "elevenlabs";
  if (fs.existsSync(PIPER_MODEL) && spawnSync(PIPER, ["--help"], { stdio: "ignore" }).status === 0) return "piper";
  return "none";
}

function run(cmd, args, input) {
  return new Promise((ok, fail) => {
    const p = spawn(cmd, args);
    const out = [], err = [];
    p.stdout.on("data", (d) => out.push(d));
    p.stderr.on("data", (d) => err.push(d));
    p.on("error", fail);
    p.stdin.on("error", () => {}); // reported via the exit code + stderr
    p.on("close", (c) => (c === 0 ? ok(Buffer.concat(out)) : fail(new Error(`${path.basename(cmd)}: ${Buffer.concat(err).toString().slice(-400)}`))));
    if (input != null) p.stdin.end(input); else p.stdin.end();
  });
}

// any audio file -> raw PCM s16le mono 44.1k, slightly trimmed of leading/trailing silence
const toPcm = (file) => run(FFMPEG, ["-v", "error", "-i", file, "-af", "silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse", "-ac", "1", "-ar", String(RATE), "-f", "s16le", "-"]);

async function elevenlabs(text, tmp) {
  const voice = process.env.ELEVENLABS_VOICE_ID || "21m00Tcm4TlvDq8ikWAM"; // "Rachel", a premade female narrator. Better: an Indian-English female voice from the Voice Library, or a clone of your own voice
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY, "content-type": "application/json" },
    // lower stability = more expressive, storyteller delivery
    body: JSON.stringify({ text, model_id: process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2", voice_settings: { stability: 0.4, similarity_boost: 0.8, style: 0.45, use_speaker_boost: true, speed: 1.05 } }),
  });
  if (!r.ok) throw new Error(`ElevenLabs: ${r.status} ${(await r.text()).slice(0, 200)}`);
  fs.writeFileSync(tmp + ".mp3", Buffer.from(await r.arrayBuffer()));
  return toPcm(tmp + ".mp3");
}

async function piper(text, tmp) {
  await run(PIPER, ["-m", PIPER_MODEL, "-f", tmp + ".wav", "--length-scale", process.env.PIPER_SPEED || "0.92", "--sentence-silence", "0.15"], text);
  return toPcm(tmp + ".wav");
}

// Returns [{ pcm: Buffer|null, seconds }] for each text, in order.
async function speakAll(texts) {
  const p = provider();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "voice-"));
  try {
    const out = [];
    for (let i = 0; i < texts.length; i++) {
      const text = (texts[i] || "").trim();
      if (!text || p === "none") { out.push({ pcm: null, seconds: 0 }); continue; }
      const pcm = await (p === "elevenlabs" ? elevenlabs : piper)(text, path.join(dir, String(i)));
      out.push({ pcm, seconds: pcm.length / 2 / RATE });
    }
    return { provider: p, clips: out };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

module.exports = { speakAll, provider, RATE };
