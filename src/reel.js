// Reel renderer: draft.reel (hook + scenes from Claude) -> 1080x1920 H.264 MP4 + cover JPEG.
// Each frame is drawn by templates/reel.html from the time alone, screenshotted, and piped into ffmpeg,
// so the video is smooth and identical every time, however slow the machine.
//   node src/reel.js samples/data-roles-switch.json data/out
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { chromium } = require("playwright");
const { THEMES } = require("./render");
const voice = require("./voice");
const RATE = voice.RATE;

// Styles: cinematic / minimal = 2D motion graphics (reel.html); film = 3D sets with a moving camera (reel-film.html, three.js)
// explainer = an interactive diagram that builds step by step, with chapter labels and karaoke captions (reel-explainer.html)
// story = one everyday journey through a small isometric 3D world (reel-story.html, three.js; rules in config/reel-style.md)
const TEMPLATES = { flat: path.join(__dirname, "templates", "reel.html"), film: path.join(__dirname, "templates", "reel-film.html"), explainer: path.join(__dirname, "templates", "reel-explainer.html"), story: path.join(__dirname, "templates", "reel-story.html") };
const STYLES = ["story", "explainer", "cinematic", "minimal", "film"];
const USES_3D = (style) => style === "film" || style === "story";
// one topic per Reel; story + explainer Reels are as long as the topic needs (reel_length), up to 12 scenes
const maxScenes = (style) => (style === "story" || style === "explainer" ? 12 : 8);
const fpsFor = (style) => Number(process.env.REEL_FPS || (style === "film" ? 24 : 30)); // film = 24fps, like cinema
const THREE_DIR = path.dirname(require.resolve("three"));
// Background music: put a royalty-free track you have the rights to at config/reel-music.mp3 (or set REEL_MUSIC).
// Without it the Reel gets a soft built-in ambient bed (ambientBed); REEL_MUSIC=off for none.
// (The API can't attach Instagram's in-app music library.)
const MUSIC = process.env.REEL_MUSIC || path.join(__dirname, "..", "config", "reel-music.mp3");
const FFMPEG = process.env.FFMPEG_PATH || (() => { try { return require("ffmpeg-static"); } catch { return "ffmpeg"; } })();

const esc = (s = "") => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Build the reel script: Claude's draft.reel when present, otherwise made from the carousel slides.
function reelScript(deck) {
  const cta = deck.slides.find((s) => s.type === "cta") || {};
  const cover = deck.slides.find((s) => s.type === "cover") || {};
  let reel = deck.reel;
  if (!reel?.scenes?.length) {
    const visuals = ["layers", "pipeline", "table", "chart", "compare", "network"];
    reel = {
      hook: cover.title || deck.title,
      scenes: deck.slides.filter((s) => !["cover", "cta"].includes(s.type)).map((s, i) => ({
        headline: s.title,
        lines: (s.bullets || (s.body ? [s.body] : [])).slice(0, 3),
        code: s.type === "code" ? s.code.split("\n").slice(0, 8).join("\n") : undefined,
        visual: visuals[i % visuals.length],
        labels: [],
      })),
    };
  }
  const plain = (x = "") => String(x).replace(/\*/g, "");
  const ctaOffer = plain(cta.offer || "");
  const hi = deck.language === "hi";
  // the app's own CTA words, in the Reel's language (the keyword itself stays in English)
  const ctaHead = hi ? ({ "Want the *full* version?": "पूरा *version* चाहिए?", "Found this *useful*?": "काम का *लगा*?" }[cta.title] || cta.title) : cta.title;
  const fallbackCta = hi
    ? (cta.keyword ? `[softly] नीचे ${cta.keyword} कमेंट करो, मैं आपको भेज दूँगी। और ऐसी ही बातों के लिए फ़ॉलो कर लो।` : "[softly] इसे सेव कर लो, और फ़ॉलो कर लो।")
    : (cta.keyword ? `Comment ${cta.keyword}, and I'll send you ${ctaOffer}. Follow for more.` : "Save this, and follow for more.");
  const style = [deck.reel_style, reel.style, process.env.REEL_STYLE].find((x) => STYLES.includes(x))
    || (reel.scenes.some((sc) => sc.place) ? "story" : reel.scenes.some((sc) => sc.beat) ? "explainer" : "cinematic");
  const scenes = reel.scenes.slice(0, maxScenes(style));
  return {
    style,
    // explainer only: series name, the steps of the diagram that light up, the hook's label + chapter
    series: reel.series || "", steps: reel.steps || [], hook_label: reel.hook_label || "", hook_chapter: reel.hook_chapter || "",
    // what the voice says, per scene: hook, each scene, CTA (Claude writes these; fallbacks read the on-screen text)
    narration: [
      reel.hook_narration || plain(reel.hook),
      ...scenes.map((sc) => sc.narration || [plain(sc.headline), ...(sc.lines || []).map(plain)].join(". ")),
      // with a recorded voice-over the CTA is silent unless the recording says it
      reel.cta_narration || (deck.voiceover ? "" : fallbackCta),
    ],
    hook: reel.hook,
    kicker: cover.kicker || "",
    scenes,
    // story only: the thing that travels (the order, the request, the car) and the hook's stamp word
    traveller: reel.traveller || "", hook_big: reel.hook_big || "",
    world: pickWorld(reel.world, [deck.topic, deck.title, reel.hook, reel.traveller, ...scenes.map((sc) => [sc.place && sc.place.label, sc.headline].join(" "))].join(" ")),
    cta: {
      headline: ctaHead || (hi ? "काम का *लगा*?" : "Found this *useful*?"), keyword: cta.keyword || "", offer: cta.offer || cta.note || "",
      pill: cta.keyword ? (hi ? `${cta.keyword} कमेंट करो` : `Comment ${cta.keyword}`) : "",
      lead: cta.keyword ? (hi ? "मैं आपको DM करूँगी: " : "and I'll DM you ") : "",
    },
    lang: hi ? "hi" : "en",
    handle: deck.handle || "@datawithanki",
  };
}

// story only: which world the traveller moves through. Claude picks one (reel.world); otherwise guess from the words.
const WORLDS = ["street", "rail", "river", "factory"];
const WORLD_HINTS = [
  ["rail", /\b(pipeline|stream|streaming|kafka|etl|elt|schedul|airflow|cron|partition|batch window|dag|orchestrat|backfill)/i],
  ["river", /\b(flow|lake|lakehouse|sync|replicat|river|water|cdc|change data|ingest|upstream|downstream|delta|iceberg)/i],
  ["factory", /\b(transform|assembly|factory|build|training|train(ing)? a model|fine.?tun|feature engineering|dbt|clean|cleaning|pipeline stage|embedding|chunk)/i],
];
function pickWorld(world, words = "") {
  if (WORLDS.includes(world)) return world;
  let best = "street", score = 0;
  for (const [w, re] of WORLD_HINTS) { const n = (String(words).match(new RegExp(re.source, "gi")) || []).length; if (n > score) { best = w; score = n; } }
  return best;
}

function buildHtml(deck, timing = []) {
  const theme = { ...THEMES[deck.theme || "night"], ...(deck.colors || {}) };
  const data = { ...reelScript(deck), timing };
  const vars = { ...theme, handle: esc(deck.handle || "@datawithanki"), pillar: esc(deck.pillar || "Data & AI"), data: JSON.stringify(data).replace(/</g, "\\u003c") };
  const file = TEMPLATES[data.style] || TEMPLATES.flat;
  let html = fs.readFileSync(file, "utf8").replace(/{{(\w+)}}/g, (_, k) => vars[k] ?? "");
  if (data.lang === "hi") html = withDevanagari(html);
  return html;
}

// Hindi: Inter has no Devanagari letters, so add Noto Sans Devanagari (bundled, inlined so it works offline)
// after Inter in every font stack. Latin letters keep Inter; Hindi letters use Noto.
const DEVA_DIR = path.join(path.dirname(require.resolve("@fontsource/noto-sans-devanagari/package.json")), "files");
let devaCss;
function withDevanagari(html) {
  devaCss ??= [400, 600, 700, 800, 900].map((w) => {
    const b64 = fs.readFileSync(path.join(DEVA_DIR, `noto-sans-devanagari-devanagari-${w}-normal.woff2`)).toString("base64");
    return `@font-face{font-family:"Noto Sans Devanagari";font-weight:${w};font-display:block;src:url(data:font/woff2;base64,${b64}) format("woff2")}`;
  }).join("\n");
  return html
    .replace(/<html([^>]*)>/, '<html$1 lang="hi">')
    // letter-spacing breaks Devanagari letter joining in Chrome; vowel signs need a taller line
    .replace(/<\/style>/, `\nhtml[lang=hi] *{letter-spacing:0!important}html[lang=hi] h1,html[lang=hi] h2{line-height:1.3}html[lang=hi] .cap{line-height:1.35}\n</style>`)
    .replace(/<style>/, `<style>\n${devaCss}\n`)
    .replace(/"Inter( Display)?"/g, '"Inter$1","Noto Sans Devanagari"')
    .replace(/(\d+px )Inter\b/g, "$1Inter, Noto Sans Devanagari"); // fonts of text drawn into canvases
}

// A slow, soft ambient music bed made here (so there are no music rights to worry about): warm pad chords
// (Am - F - C - G, 4 s each) with a gentle bell note on every beat change, fading in and out. Deterministic.
function ambientBed(total) {
  const n = Math.ceil(total * RATE), out = new Float32Array(n), hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 55, 64], [55, 59, 62]], BAR = 4;
  const BELL = [[69, 72, 76, 72], [65, 69, 72, 69], [67, 72, 76, 72], [67, 71, 74, 71]];
  for (let k = 0; k < n; k++) {
    const t = k / RATE, bar = Math.floor(t / BAR), bt = t - bar * BAR, ch = CHORDS[bar % 4], nx = CHORDS[(bar + 1) % 4];
    const xf = Math.max(0, (bt - (BAR - 0.8)) / 0.8); // crossfade into the next chord
    let v = 0;
    for (let j = 0; j < 3; j++) for (const [m, g] of [[ch[j], 1 - xf], [nx[j], xf]]) {
      const f = hz(m - 12);
      v += g * (Math.sin(2 * Math.PI * f * t) * 0.6 + Math.sin(2 * Math.PI * f * 2.003 * t) * 0.18 + Math.sin(2 * Math.PI * f * 0.5 * t) * 0.25);
    }
    v *= 0.045 * (0.85 + 0.15 * Math.sin(2 * Math.PI * 0.11 * t)); // slow breathing
    // soft bell, one note per second
    const beat = Math.floor(t), bp = t - beat, note = BELL[bar % 4][beat % 4];
    v += Math.sin(2 * Math.PI * hz(note) * t) * Math.exp(-bp * 3.2) * Math.min(1, bp * 80) * 0.03;
    out[k] = v * Math.min(1, t / 2) * Math.min(1, (total - t) / 2.5);
  }
  return out;
}

// Mono 16-bit PCM mixing in plain JS, written as a WAV.
function mixTrack(total, starts, clips, timing, style, withBed = false) {
  const n = Math.ceil(total * RATE), mix = new Float32Array(n);
  const add = (at, samples, gain = 1) => { const o = Math.floor(at * RATE); for (let k = 0; k < samples.length && o + k < n; k++) if (o + k >= 0) mix[o + k] += samples[k] * gain; };
  clips.forEach((c, i) => {
    if (!c.pcm) return;
    const f = new Float32Array(c.pcm.length / 2);
    for (let k = 0; k < f.length; k++) f[k] = c.pcm.readInt16LE(k * 2) / 32768;
    add(starts[i] + (timing[i].vStart || 0), f, 1);
  });
  if (style !== "minimal") {
    // low hit on the hook, so the opening lands
    const hl = Math.floor(0.9 * RATE), hit = new Float32Array(hl);
    for (let k = 0; k < hl; k++) { const tt = k / RATE; hit[k] = Math.sin(2 * Math.PI * (48 + 40 * Math.exp(-tt * 18)) * tt) * Math.exp(-tt * 4.5) * 0.6; }
    add(0.02, hit, 0.7);
  }
  // Whooshes on the cuts are off by default (they talk over the voice); REEL_SFX=true brings them back.
  if (process.env.REEL_SFX === "true" && style !== "minimal") {
    let seed = 3; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    const len = Math.floor(0.42 * RATE), wh = new Float32Array(len);
    for (let k = 0, y = 0; k < len; k++) { const x = k / len, a = 0.02 + 0.25 * x * x; y += a * (r() - y); wh[k] = y * Math.sin(Math.PI * x) * 0.55; }
    starts.slice(1).forEach((st) => add(st - 0.3, wh, 0.5));
  }
  // Slow background music when there's no music file: see ambientBed().
  if (withBed) {
    const bed = ambientBed(total), voiced = new Float32Array(n);
    clips.forEach((c, i) => { if (!c.seconds) return; const a = Math.floor((starts[i] + (timing[i].vStart || 0)) * RATE); for (let k = 0; k < c.seconds * RATE && a + k < n; k++) voiced[a + k] = 1; });
    // duck under the voice: follow it smoothly (attack ~0.15 s, release ~0.6 s)
    let env = 0; const up = 1 / (0.15 * RATE), down = 1 / (0.6 * RATE);
    for (let k = 0; k < n; k++) { env += voiced[k] ? Math.min(up, 1 - env) : -Math.min(down, env); mix[k] += bed[k] * (1 - 0.45 * env); }
  }
  let peak = 0; for (const v of mix) peak = Math.max(peak, Math.abs(v));
  const g = peak > 0.95 ? 0.95 / peak : 1;
  const wav = Buffer.alloc(44 + n * 2);
  wav.write("RIFF", 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(n * 2, 40);
  for (let k = 0; k < n; k++) wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, mix[k] * g)) * 32767), 44 + k * 2);
  return wav;
}

function ffmpeg(args) {
  const p = spawn(FFMPEG, args, { stdio: ["pipe", "ignore", "pipe"] });
  p.stdin.on("error", () => {}); // if ffmpeg exits early, report its message below instead of crashing the app
  let err = "";
  p.stderr.on("data", (d) => (err = (err + d).slice(-3000)));
  const done = new Promise((ok, fail) => p.on("close", (c) => (c === 0 ? ok() : fail(new Error("ffmpeg failed: " + err.split("\n").filter((l) => l && !l.startsWith("frame=")).slice(-6).join(" | "))))));
  let exited = false;
  p.on("exit", () => (exited = true));
  p.on("error", (e) => { err += e.message; p.emit("close", 1); });
  return { stdin: p.stdin, done, exited: () => exited };
}

async function renderReel(deck, outDir, browser) {
  fs.mkdirSync(outDir, { recursive: true });
  const ownBrowser = !browser;
  browser = browser || (await chromium.launch());
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const file = path.join(outDir, "reel.mp4");
  try {
    // 1. voice first: its length sets how long each scene stays on screen
    const script = reelScript(deck);
    const lang = deck.language === "hi" ? "hi" : "en";
    // a recorded voice-over (yours, or an ElevenLabs file) is cut to the scenes; otherwise text-to-speech
    const spoken = deck.voiceover ? await require("./voiceover").split(deck.voiceover, script.narration, lang) : await voice.speakAll(script.narration, { lang });
    // Clips cut from one continuous take ("continuous") already hold the natural pauses between scenes,
    // so they play back to back; only separately spoken clips get a little air around them.
    const LEAD = 0.25, TAIL = 0.45;
    const timing = spoken.clips.map((c, i) => {
      if (!c.seconds) return { narration: voice.spokenText(script.narration[i]) };
      if (c.continuous) return { dur: c.seconds + (i === spoken.clips.length - 1 ? 1.2 : 0), vStart: 0, vDur: c.seconds, narration: c.text || voice.spokenText(script.narration[i]), phrases: c.phrases };
      const dur = Math.max(i === 0 ? 2.2 : 2.6, LEAD + c.seconds + TAIL);
      // phrases: when each spoken phrase starts/ends, so captions follow the voice (pauses included)
      return { dur, vStart: LEAD, vDur: c.seconds, narration: c.text || voice.spokenText(script.narration[i]), phrases: c.phrases };
    });
    const html = buildHtml(deck, timing);
    const FPS = fpsFor(script.style);
    if (USES_3D(script.style)) {
      // serve the page + three.js from a local-only address (nothing leaves the machine), then wait for the 3D scene
      await page.route("http://reel.local/**", (route) => {
        const name = new URL(route.request().url()).pathname.slice(1);
        if (!name) return route.fulfill({ contentType: "text/html", body: html });
        if (/^three\.(module|core)\.js$/.test(name)) return route.fulfill({ contentType: "text/javascript", body: fs.readFileSync(path.join(THREE_DIR, name)) });
        return route.fulfill({ status: 404, body: "" });
      });
      await page.goto("http://reel.local/", { waitUntil: "load" });
      await page.waitForFunction(() => window.READY === true, null, { timeout: 30000 });
    } else await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    const total = await page.evaluate(() => window.TOTAL);
    const starts = await page.evaluate(() => window.STARTS);
    const frames = Math.ceil(total * FPS);
    // 2. sound track: narration over slow background music (your config/reel-music.mp3, or a soft built-in ambient bed), a low hit on the hook
    const wav = path.join(outDir, "reel-voice.wav");
    const music = fs.existsSync(MUSIC);
    fs.writeFileSync(wav, mixTrack(total, starts, spoken.clips, timing, script.style, !music && process.env.REEL_MUSIC !== "off"));
    const audioIn = ["-i", wav, ...(music ? ["-stream_loop", "-1", "-i", MUSIC] : [])];
    const voiced = spoken.clips.some((c) => c.seconds);
    const fade = music
      ? ["-filter_complex", `[2:a]volume=${voiced ? 0.13 : 0.5},afade=t=in:d=0.5,afade=t=out:st=${Math.max(0, total - 1.5).toFixed(2)}:d=1.5[m];[1:a][m]amix=inputs=2:duration=first:normalize=0[a]`, "-map", "[a]"]
      : ["-map", "1:a"];
    // Instagram Reels: H.264 + AAC in MP4, 9:16, 30fps, yuv420p, moov atom at the front.
    const ff = ffmpeg(["-y", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-", ...audioIn,
      "-map", "0:v", ...fade, "-t", total.toFixed(2),
      "-vf", "scale=1080:1920,setsar=1", "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-profile:v", "high", "-pix_fmt", "yuv420p", "-r", String(FPS),
      "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-movflags", "+faststart", file]);
    const cdp = await page.context().newCDPSession(page); // Chrome's fast capture path, ~10% quicker than page.screenshot
    for (let f = 0; f < frames; f++) {
      await page.evaluate((t) => window.render(t), f / FPS);
      const jpg = Buffer.from((await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 92, optimizeForSpeed: true, clip: { x: 0, y: 0, width: 1080, height: 1920, scale: 1 } })).data, "base64");
      if (ff.exited()) break;
      if (!ff.stdin.write(jpg)) await new Promise((r) => {
        const go = () => { ff.stdin.off("drain", go); ff.stdin.off("close", go); r(); };
        ff.stdin.on("drain", go); ff.stdin.on("close", go);
      });
      if (f === Math.round(1.6 * FPS)) fs.writeFileSync(path.join(outDir, "reel-cover.jpg"), jpg); // hook frame = cover
    }
    ff.stdin.end();
    await ff.done;
    fs.rmSync(wav, { force: true });
    return { file: "reel.mp4", cover: "reel-cover.jpg", seconds: +total.toFixed(1), voice: spoken.provider, style: script.style };
  } finally {
    await page.close();
    if (ownBrowser) await browser.close();
  }
}

module.exports = { pickWorld, renderReel, reelScript, buildHtml, STYLES, maxScenes };

if (require.main === module) {
  const [, , input, out = "./out"] = process.argv;
  const deck = JSON.parse(fs.readFileSync(input, "utf8"));
  const t0 = Date.now();
  renderReel(deck, path.join(out, deck.id)).then((r) => console.log(JSON.stringify({ ...r, dir: path.join(out, deck.id), render_s: (Date.now() - t0) / 1000 }))).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
