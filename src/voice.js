// Voice-over for Reels: narration text -> mono 16-bit PCM at 44.1 kHz, via one of:
//   VOICE_PROVIDER=elevenlabs  most realistic. Needs ELEVENLABS_API_KEY (+ ELEVENLABS_VOICE_ID).
//   VOICE_PROVIDER=piper       free, offline. `npm run setup:voice` installs it + a female voice.
//   VOICE_PROVIDER=none        no voice: captions + sound only.
// Default: elevenlabs if a key is set, else piper if installed, else none.
//
// Delivery cues: narration may contain [curious] [serious] [excited] [softly] [whispers] [pause].
// They make the voice sound human instead of read-out:
//   ElevenLabs v3 gets them as audio tags (it acts them out); older ElevenLabs models get pauses only.
//   Piper speaks phrase by phrase, and each cue changes pace, expressiveness and pitch, with real pauses.
// Captions never show the cues (see spokenText).
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, spawnSync } = require("child_process");

const RATE = 44100;
const FFMPEG = process.env.FFMPEG_PATH || (() => { try { return require("ffmpeg-static"); } catch { return "ffmpeg"; } })();
const ROOT = path.join(__dirname, "..");
const VOICES = process.env.VOICES_DIR || path.join(process.env.DATA_DIR || path.join(ROOT, "data"), "voices");
const PIPER = process.env.PIPER_BIN || [path.join(VOICES, "venv", "bin", "piper"), "piper"].find((p) => p === "piper" || fs.existsSync(p));
const PIPER_PY = process.env.PIPER_PYTHON || (PIPER === "piper" ? "python3" : path.join(path.dirname(PIPER), "python"));
const PIPER_MODEL = process.env.PIPER_VOICE || path.join(VOICES, "en_US-lessac-high.onnx");
// Hindi Reels: a female Hindi voice ("priyamvada"); npm run setup:voice downloads it
const PIPER_MODEL_HI = process.env.PIPER_VOICE_HI || path.join(VOICES, "hi_IN-priyamvada-medium.onnx");
const piperModel = (lang) => (lang === "hi" ? PIPER_MODEL_HI : PIPER_MODEL);
const SPEED = Number(process.env.PIPER_SPEED || 0.93); // <1 = faster

const CUES = ["curious", "serious", "excited", "softly", "whispers", "pause"];
const CUE_RE = /\[(\w+)\]/g;
const spokenText = (t = "") => String(t).replace(CUE_RE, "").replace(/\s{2,}/g, " ").trim();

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

// any audio file -> raw PCM s16le mono 44.1k, trimmed of leading/trailing silence, optional pitch shift (semitones)
// keepTiming: decode as-is (a recorded voice-over whose word timings must not shift)
function toPcm(file, semitones = 0, { keepTiming = false } = {}) {
  const trim = keepTiming ? "anull" : "silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse";
  const f = Math.pow(2, semitones / 12);
  const pitch = semitones ? `,asetrate=${Math.round(RATE * f)},aresample=${RATE},atempo=${(1 / f).toFixed(4)}` : "";
  return run(FFMPEG, ["-v", "error", "-i", file, "-af", `aresample=${RATE},${trim}${pitch}`, "-ac", "1", "-ar", String(RATE), "-f", "s16le", "-"]);
}
const silence = (sec) => Buffer.alloc(Math.round(sec * RATE) * 2);

// "[curious] What if... the data is wrong? [pause] Nobody notices." -> phrases with a mood and the pause after them
function phrases(text) {
  const out = [];
  let mood = null;
  for (const part of String(text).split(/(\[\w+\])/)) {
    const cue = part.match(/^\[(\w+)\]$/);
    if (cue) {
      const c = cue[1].toLowerCase();
      if (c === "pause") { if (out.length) out[out.length - 1].pauseAfter += 0.45; }
      else if (CUES.includes(c)) mood = c;
      continue;
    }
    // split into sentences, keep "..." as a dramatic pause
    // "।" (Hindi full stop) ends a sentence too
    for (const m of part.matchAll(/[^.!?…।]+(?:\.\.\.|…|[.!?।]+)?/g)) {
      const s = m[0].trim();
      if (!/[\p{L}\p{N}]/u.test(s)) continue;
      const trailing = /(\.\.\.|…)$/.test(s);
      out.push({ text: s.replace(/(\.\.\.|…)$/, ","), mood, question: /\?$/.test(s), pauseAfter: trailing ? 0.42 : /[!?]$/.test(s) ? 0.3 : 0.22 });
    }
  }
  if (out.length) out[out.length - 1].pauseAfter = 0;
  return out;
}

// how each mood is spoken by Piper: pace (length_scale), expressiveness (noise), pitch in semitones
const MOODS = {
  null: { ls: 1.0, ns: 0.72, nw: 0.85, st: 0 },
  curious: { ls: 1.04, ns: 0.8, nw: 0.95, st: 0.6 },
  serious: { ls: 1.1, ns: 0.55, nw: 0.7, st: -0.8 },
  excited: { ls: 0.88, ns: 0.85, nw: 1.0, st: 1.0 },
  softly: { ls: 1.12, ns: 0.5, nw: 0.7, st: -0.4 },
  whispers: { ls: 1.12, ns: 0.45, nw: 0.65, st: -0.6 },
};

async function piperSpeak(texts, dir, lang) {
  const model = piperModel(lang);
  if (!fs.existsSync(model)) throw new Error(`No ${lang === "hi" ? "Hindi" : "English"} Piper voice at ${model}. Run: npm run setup:voice`);
  // every phrase of every narration in one Python run (the voice model loads once)
  const all = texts.map((t) => phrases(t));
  const segs = all.flat().map((p) => {
    const m = MOODS[p.mood] || MOODS.null;
    return { text: p.text, length_scale: +(m.ls * SPEED * (p.question ? 1.03 : 1)).toFixed(3), noise_scale: m.ns, noise_w_scale: m.nw };
  });
  if (segs.length) await run(PIPER_PY, [path.join(ROOT, "scripts", "piper_say.py"), model, dir], JSON.stringify(segs));
  let k = 0;
  const clips = [];
  for (const list of all) {
    const bufs = [], timeline = [];
    let t = 0;
    for (const p of list) {
      const m = MOODS[p.mood] || MOODS.null;
      const pcm = await toPcm(path.join(dir, `seg-${k++}.wav`), m.st + (p.question ? 0.5 : 0));
      const sec = pcm.length / 2 / RATE;
      timeline.push({ text: spokenText(p.text), start: t, end: t + sec });
      bufs.push(pcm, silence(p.pauseAfter));
      t += sec + p.pauseAfter;
    }
    clips.push(list.length ? { pcm: Buffer.concat(bufs), seconds: t, phrases: timeline } : { pcm: null, seconds: 0, phrases: [] });
  }
  return clips;
}

async function elevenlabs(text, tmp, lang) {
  // eleven_v3 speaks Hindi with the same voice; ELEVENLABS_VOICE_ID_HI lets you pick a native Hindi voice instead
  const voice = (lang === "hi" && process.env.ELEVENLABS_VOICE_ID_HI) || process.env.ELEVENLABS_VOICE_ID || "21m00Tcm4TlvDq8ikWAM"; // "Rachel", a premade female narrator. Better: an Indian-English female voice from the Voice Library, or a clone of your own voice
  const model = process.env.ELEVENLABS_MODEL || "eleven_v3";
  // v3 performs audio tags like [curious] / [whispers]; older models get SSML pauses and no tags
  const input = model.includes("v3")
    ? text.replace(/\[pause\]/gi, "...")
    : text.replace(/\[pause\]/gi, ' <break time="0.5s" /> ').replace(CUE_RE, "");
  const settings = model.includes("v3") ? { stability: 0.5 } : { stability: 0.4, similarity_boost: 0.8, style: 0.45, use_speaker_boost: true };
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({ text: input, model_id: model, voice_settings: settings }),
  });
  if (!r.ok) throw new Error(`ElevenLabs: ${r.status} ${(await r.text()).slice(0, 200)}`);
  fs.writeFileSync(tmp + ".mp3", Buffer.from(await r.arrayBuffer()));
  const pcm = await toPcm(tmp + ".mp3");
  const seconds = pcm.length / 2 / RATE;
  return { pcm, seconds, phrases: [{ text: spokenText(text), start: 0, end: seconds }] };
}

// Returns { provider, clips: [{ pcm|null, seconds, phrases: [{text, start, end}] }] } for each narration, in order.
async function speakAll(texts, { lang = "en" } = {}) {
  const p = provider();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "voice-"));
  try {
    texts = texts.map((t) => (t || "").trim());
    if (p === "none") return { provider: p, clips: texts.map(() => ({ pcm: null, seconds: 0, phrases: [] })) };
    if (p === "piper") return { provider: p, clips: await piperSpeak(texts, dir, lang) };
    const clips = [];
    for (let i = 0; i < texts.length; i++) clips.push(texts[i] ? await elevenlabs(texts[i], path.join(dir, String(i)), lang) : { pcm: null, seconds: 0, phrases: [] });
    return { provider: p, clips };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

module.exports = { speakAll, provider, spokenText, phrases, toPcm, RATE };
