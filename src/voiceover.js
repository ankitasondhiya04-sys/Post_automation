// Cut a recorded voice-over (your own voice, or an ElevenLabs file) into the Reel's scenes.
// The recording is transcribed with word timings (scripts/transcribe.py), each scene's narration is
// found in the transcript, and the audio is sliced there. Captions then use the real word timings.
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { RATE, toPcm, spokenText } = require("./voice");

const ROOT = path.join(__dirname, "..");
const WHISPER_PY = process.env.WHISPER_PYTHON || process.env.PIPER_PYTHON || "python3";

const norm = (w) => String(w).toLowerCase().normalize("NFC").replace(/[^\p{L}\p{N}]+/gu, "");
const tokens = (text) => spokenText(text).split(/\s+/).map(norm).filter(Boolean);

function transcribe(file, lang) {
  return new Promise((ok, fail) => {
    const p = spawn(WHISPER_PY, ["-I", path.join(ROOT, "scripts", "transcribe.py"), file, lang || "auto"], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err = (err + d).slice(-2000)));
    p.on("error", fail);
    p.on("close", (c) => (c === 0 ? ok(JSON.parse(out)) : fail(new Error("Transcribing the voice-over failed (pip install faster-whisper): " + err.split("\n").slice(-3).join(" ")))));
  });
}

// Index in the transcript where each narration starts. Looks for the narration's first words near
// where its share of the words says it should be; falls back to the widest pause nearby.
function boundaries(words, narrations) {
  const T = words.map((w) => norm(w.w));
  const counts = narrations.map((n) => tokens(n).length);
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  const starts = [0];
  let cum = 0, prev = 0;
  for (let i = 1; i < narrations.length; i++) {
    cum += counts[i - 1];
    if (!counts[i]) { starts.push(T.length); continue; } // nothing spoken here (e.g. a silent CTA)
    const guess = Math.round((cum / total) * T.length);
    const first = tokens(narrations[i]).slice(0, 3);
    let best = -1, bestScore = -1;
    for (let j = Math.max(prev + 1, guess - 12); j <= Math.min(T.length - 1, guess + 12); j++) {
      let score = 0;
      for (let k = 0; k < first.length; k++) if (T[j + k] === first[k]) score += 3 - k;
      const gap = j > 0 ? words[j].start - words[j - 1].end : 0;
      score += Math.min(gap, 1) - Math.abs(j - guess) * 0.05;
      if (score > bestScore) { bestScore = score; best = j; }
    }
    prev = best < 0 ? Math.min(T.length, Math.max(prev + 1, guess)) : best;
    starts.push(prev);
  }
  return starts;
}

// phrases for captions: split at sentence/comma punctuation or a clear pause
function phrasesOf(ws, t0) {
  const out = [];
  let cur = [];
  ws.forEach((w, i) => {
    cur.push(w);
    const next = ws[i + 1];
    if (!next || /[.,!?;:।…]$/.test(w.w) || next.start - w.end > 0.35) {
      out.push({ text: cur.map((x) => x.w).join(" "), start: cur[0].start - t0, end: cur[cur.length - 1].end - t0 });
      cur = [];
    }
  });
  return out;
}

/**
 * Returns { provider: "recording", clips } in the same shape as voice.speakAll, one clip per narration.
 * vo: { file, language?, words?: [{w,start,end}] | path to a words.json }
 */
async function split(vo, narrations, lang) {
  if (!vo?.file || !fs.existsSync(vo.file)) throw new Error(`Voice-over file not found: ${vo?.file}`);
  let words = vo.words;
  if (typeof words === "string") words = JSON.parse(fs.readFileSync(words, "utf8")).words;
  if (!words) words = (await transcribe(vo.file, vo.language || lang)).words;
  words = words.filter((w) => w.w && w.end > w.start);
  if (!words.length) throw new Error("No speech found in the voice-over.");

  const pcm = await toPcm(vo.file, 0, { keepTiming: true });
  const total = pcm.length / 2 / RATE;
  const starts = boundaries(words, narrations);
  // One continuous take: cut each scene change in the middle of the natural pause between the two scenes,
  // so played back to back the clips give the take as it was spoken (breaths and pauses kept, nothing added).
  // a scene ends where the next spoken scene starts (an empty scene in between has start = words.length)
  const groups = narrations.map((_, i) => words.slice(starts[i], Math.min(words.length, ...starts.slice(i + 1))));
  const spoken = groups.map((ws, i) => (ws.length ? i : -1)).filter((i) => i >= 0);
  const LEAD = 0.15, TAIL = 0.5;
  const cut = {};
  spoken.forEach((i, k) => {
    const ws = groups[i], prev = groups[spoken[k - 1]], next = groups[spoken[k + 1]];
    const a = prev ? (prev[prev.length - 1].end + ws[0].start) / 2 : Math.max(0, ws[0].start - LEAD);
    const b = next ? (ws[ws.length - 1].end + next[0].start) / 2 : Math.min(total, ws[ws.length - 1].end + TAIL);
    cut[i] = [a, b];
  });
  const clips = narrations.map((_, i) => {
    const ws = groups[i];
    if (!ws.length) return { pcm: null, seconds: 0, phrases: [] };
    const [a, b] = cut[i];
    const slice = pcm.subarray(Math.floor(a * RATE) * 2, Math.floor(b * RATE) * 2);
    return scriptText({ pcm: Buffer.from(slice), seconds: slice.length / 2 / RATE, phrases: phrasesOf(ws, a), text: ws.map((w) => w.w).join(" "), continuous: true }, narrations[i]);
  });
  return { provider: "recording", clips, words };
}

// Captions show the script as written (speech recognition misspells, drops capitals and acronyms, and
// garbles Hindi); the recording only gives the timing. Script words are spread over the recognised phrases
// in proportion to how many words each phrase had.
function scriptText(clip, narration) {
  const words = spokenText(narration || "").split(/\s+/).filter(Boolean);
  if (!words.length || !clip.phrases.length) return clip;
  const counts = clip.phrases.map((p) => String(p.text).split(/\s+/).filter(Boolean).length);
  const total = counts.reduce((x, y) => x + y, 0) || 1;
  let used = 0, seen = 0;
  const phrases = clip.phrases.map((p, k) => {
    seen += counts[k];
    const upto = k === clip.phrases.length - 1 ? words.length : Math.round((seen / total) * words.length);
    const text = words.slice(used, upto).join(" "); used = Math.max(used, upto);
    return { ...p, text };
  }).filter((p) => p.text);
  return { ...clip, phrases, text: words.join(" ") };
}

module.exports = { split, boundaries, phrasesOf, transcribe, scriptText };
