// datawithanki Studio: add a topic + details + time -> AI sample post -> you check & approve -> auto-published on time.
require("./env");
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { chromium } = require("playwright");
const db = require("./db");
const { generate } = require("./generator");
const { renderDeck, THEMES } = require("./render");
const { renderReel } = require("./reel");
const FORMATS = ["reel", "carousel", "both"]; // Instagram: Reel (voice + animation), carousel, or both
const hasReel = (p) => p.format === "reel" || p.format === "both";
const LANGUAGES = ["en", "hi"]; // Reel voice + on-screen text + Instagram caption. "both" on create = one post per language
const langsOf = (v) => (v === "both" ? LANGUAGES : [LANGUAGES.includes(v) ? v : "en"]);
const scheduler = require("./scheduler");
const calendar = require("./calendar");
const TIMEZONE = process.env.TIMEZONE || "Asia/Kolkata";
const { STYLES: REEL_STYLES } = require("./reel");
const { DEFAULT_REEL_STYLE, REEL_LENGTHS, scriptFamily } = require("./generator"); // story unless REEL_STYLE says otherwise
const DEFAULT_THEME = process.env.DEFAULT_THEME || "light"; // look of new posts: light, night, ember or paper
const trends = require("./trends");

const PORT = Number(process.env.PORT || 3000);
const OUT = path.join(process.env.DATA_DIR || path.join(__dirname, "..", "data"), "out");
// your own recorded voice-overs (or ElevenLabs files) for Reels; never served publicly
const VOICEOVERS = path.join(process.env.DATA_DIR || path.join(__dirname, "..", "data"), "voiceovers");
const AUDIO_EXT = { "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/wav": "wav", "audio/x-wav": "wav", "audio/wave": "wav", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "aac", "audio/ogg": "ogg", "audio/webm": "webm" };
const PUBLIC_URL = (process.env.PUBLIC_BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, "");
const PASSWORD = process.env.STUDIO_PASSWORD || "";
const OFFERS = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "config", "offers.json"), "utf8")).offers;
const PILLARS = trends.PILLARS;
const domains = require("./domains");
const STATIC = path.join(__dirname, "..", "public");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".pdf": "application/pdf" };

let browserP = chromium.launch();
async function browser() {
  let b = await browserP;
  if (!b.isConnected()) b = await (browserP = chromium.launch());
  return b;
}

async function makeSample(post, feedback) {
  const offer = OFFERS.find((o) => o.id === post.offer_id);
  const draft = await generate(post, offer, feedback);
  return renderAndSave(post, draft);
}

async function renderAndSave(post, draft) {
  // new render folder each time so Instagram never caches an old slide
  const renderId = `${post.id}-${crypto.randomBytes(4).toString("hex")}`;
  const r = await renderDeck({ id: renderId, title: draft.title, pillar: post.pillar, theme: post.theme, slides: draft.slides }, OUT, await browser());
  const url = (f) => `${PUBLIC_URL}/out/${renderId}/${f}`;
  const render = {
    id: renderId,
    jpg_urls: r.files.jpg.map(url),
    preview_urls: r.files.jpg.map((f) => `/out/${renderId}/${f}`),
    pdf_url: `/out/${renderId}/${r.files.pdf}`,
    pdf_path: path.join(r.dir, r.files.pdf),
  };
  if (hasReel(post)) { render.reel = { status: "rendering" }; reelLater(post.id, renderId, draft, r.dir); }
  return db.update(post.id, { draft, render, status: "ready", error: null });
}

// Reels take 1-3 minutes (voice + every frame), so they render in the background, one at a time.
let reelQueue = Promise.resolve();
function reelLater(postId, renderId, draft, dir) {
  reelQueue = reelQueue.then(async () => {
    const p = db.get(postId);
    if (!p || p.render?.id !== renderId) return; // edited again since: a newer render is queued
    const reel = await renderReel({ id: renderId, title: draft.title, pillar: p.pillar, theme: p.theme, slides: draft.slides, reel: draft.reel, language: p.language || "en", voiceover: draft.voiceover, reel_style: p.reel_style || DEFAULT_REEL_STYLE }, dir, await browser())
      .then((r) => ({ status: "ready", seconds: r.seconds, voice: r.voice, style: r.style, video_url: `${PUBLIC_URL}/out/${renderId}/${r.file}`, cover_url: `${PUBLIC_URL}/out/${renderId}/${r.cover}`, preview_url: `/out/${renderId}/${r.file}` }))
      .catch((e) => ({ status: "failed", error: e.message }));
    const now = db.get(postId);
    if (now?.render?.id === renderId) db.update(postId, { render: { ...now.render, reel }, error: reel.error ? "Reel: " + reel.error : now.error });
  });
}

// Calendar imports make samples one at a time in the background; the Studio refreshes itself.
let queue = Promise.resolve();
function sampleLater(post) {
  queue = queue.then(() => makeSample(db.get(post.id)).catch((e) => db.update(post.id, { status: "draft", error: e.message })));
}

// Reel Studio: a post from a topic idea. format: reel | carousel | both. language: en | hi | both.
// Not scheduled for a real time yet unless given: it sits as a sample until you approve + schedule it.
function zonedParts(d, tz) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
  return Object.fromEntries(f.formatToParts(d).map((x) => [x.type, +x.value]));
}
// next free "HH:MM" slot in the Studio's time zone, from tomorrow on
function nextSlot(hhmm = process.env.REEL_POST_TIME || "19:00") {
  const [h, mi] = hhmm.split(":").map(Number);
  const p = zonedParts(new Date(Date.now() + 864e5), TIMEZONE);
  return calendar.zonedToUtc(p.year, p.month, p.day, h || 19, mi || 0, TIMEZONE);
}
function createFromIdea(b) {
  const points = Array.isArray(b.key_points) ? b.key_points.join("\n") : String(b.key_points || "");
  if (!b.topic || !points.trim()) throw Object.assign(new Error("Topic and key points are required"), { status: 400 });
  const domain = domains.get(b.domain);
  const notes = [b.extra_notes, b.hook && `Hook idea: ${b.hook}`, b.why_trending && `Why it's trending now: ${b.why_trending}`,
    b.sources?.length && `Sources: ${b.sources.map((x) => x.url || x).join(" ")}`,
    domain?.story_worlds?.length && `Domain: ${domain.name}. Everyday journeys that suit it (pick one, or a better one): ${domain.story_worlds.join("; ")}`].filter(Boolean).join("\n");
  return langsOf(b.language || "en").map((language) => db.insert({
    id: "p" + Date.now().toString(36) + crypto.randomBytes(2).toString("hex"),
    topic: String(b.topic).trim(), pillar: PILLARS.includes(b.pillar) ? b.pillar : domain?.pillar || "AI Automation",
    format: FORMATS.includes(b.format) ? b.format : "both", language,
    reel_style: REEL_STYLES.includes(b.reel_style) ? b.reel_style : DEFAULT_REEL_STYLE,
    reel_length: REEL_LENGTHS.includes(b.reel_length) ? b.reel_length : "auto",
    key_points: points, extra_notes: notes, platforms: b.platforms?.length ? b.platforms : ["instagram", "linkedin"],
    offer_id: b.offer_id || "none", theme: b.theme || DEFAULT_THEME,
    scheduled_at: b.scheduled_at && !isNaN(Date.parse(b.scheduled_at)) ? new Date(b.scheduled_at).toISOString() : nextSlot(),
  }));
}
// Auto mode: take the most timely trending topic you haven't made yet and make it (as a sample, never published unapproved).
// domain: one from config/domains.json; empty = the enabled domains take turns, one per day.
async function autoMake({ language = process.env.AUTO_REEL_LANGUAGE || "en", format = process.env.AUTO_POST_FORMAT || "both", focus = process.env.TRENDS_FOCUS || "", domain = "", reel_style, reel_length } = {}) {
  const d = domains.get(domain) || domains.forDay();
  const { topics } = await trends.trending({ focus, domain: d?.id || "" });
  const made = new Set(db.all().map((p) => p.topic.toLowerCase()));
  const pick = topics.find((t) => !made.has(t.topic.toLowerCase()));
  if (!pick) throw new Error("You've already made every topic in the current trending list. Refresh it for new ones.");
  const posts = createFromIdea({ ...pick, domain: pick.domain || d?.id, language, format, reel_style, reel_length });
  posts.forEach((p) => sampleLater(p));
  return { topic: pick, posts };
}
// AUTO_REEL_TIME=09:30 -> every day at that time (Studio time zone) a trending Reel + post is drafted for you to approve.
let autoDay = "";
function autoDaily() {
  const at = process.env.AUTO_REEL_TIME;
  if (!at) return;
  setInterval(() => {
    const p = zonedParts(new Date(), TIMEZONE);
    const day = `${p.year}-${p.month}-${p.day}`, now = `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
    if (now < at.padStart(5, "0") || autoDay === day) return;
    autoDay = day;
    autoMake().then((r) => console.log(`Auto: drafting "${r.topic.topic}"`)).catch((e) => console.error("Auto draft failed:", e.message));
  }, 60e3);
  console.log(`Auto: a trending Reel + post is drafted every day at ${at} (${TIMEZONE}).`);
}

const json = (res, code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
async function rawBody(req, max) {
  const parts = [];
  let n = 0;
  for await (const c of req) { n += c.length; if (n > max) throw new Error("file too large"); parts.push(c); }
  return Buffer.concat(parts);
}
async function body(req) {
  let s = "";
  for await (const c of req) { s += c; if (s.length > 1e6) throw new Error("body too large"); }
  return s ? JSON.parse(s) : {};
}
function authed(req) {
  if (!PASSWORD) return true;
  const h = req.headers.authorization || "";
  const [, b64] = h.split(" ");
  const pass = b64 ? Buffer.from(b64, "base64").toString().split(":").slice(1).join(":") : "";
  return pass.length === PASSWORD.length && crypto.timingSafeEqual(Buffer.from(pass), Buffer.from(PASSWORD));
}
function serveFile(res, root, rel) {
  const file = path.normalize(path.join(root, rel));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return json(res, 404, { error: "not found" });
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}

async function api(req, res, url) {
  const m = url.pathname.match(/^\/api\/posts\/([\w-]+)(?:\/(\w[\w-]*))?$/);
  const id = m && m[1], action = m && m[2];

  if (url.pathname === "/api/config")
    return json(res, 200, {
      offers: OFFERS.map(({ id, label, ig_keyword }) => ({ id, label, ig_keyword })),
      pillars: PILLARS, domains: domains.brief(), themes: Object.keys(THEMES), defaultTheme: DEFAULT_THEME, reelStyles: REEL_STYLES, reelLengths: REEL_LENGTHS, defaultReelStyle: DEFAULT_REEL_STYLE, formats: FORMATS, languages: LANGUAGES, voice: require("./voice").provider(),
      dryRun: process.env.DRY_RUN !== "false", ai: !!process.env.ANTHROPIC_API_KEY,
      instagram: !!process.env.IG_ACCESS_TOKEN, timezone: TIMEZONE, linkedin: !!process.env.LINKEDIN_ACCESS_TOKEN,
    });

  // Body: { csv: "...", check: true } -> only validate.  Without check -> create posts + samples.
  if (url.pathname === "/api/calendar/import" && req.method === "POST") {
    const b = await body(req);
    const { posts, errors } = calendar.toPosts(b.csv || "", { offers: OFFERS, pillars: PILLARS, themes: Object.keys(THEMES), timezone: TIMEZONE, defaultTheme: DEFAULT_THEME });
    if (errors.length) return json(res, 400, { error: "Fix these rows, nothing was imported:\n" + errors.join("\n"), errors });
    const created = [], skipped = [];
    for (const row of posts) for (const language of langsOf(row.language)) {
      const p = { ...row, language }, name = `${p.topic} (${language})`;
      if (db.find(p.topic, p.scheduled_at, language)) { skipped.push(name); continue; }
      if (b.check) { created.push(name); continue; }
      const post = db.insert({ id: "p" + Date.now().toString(36) + crypto.randomBytes(2).toString("hex"), ...p });
      created.push(name);
      sampleLater(post);
    }
    return json(res, 200, { created, skipped, timezone: TIMEZONE, check: !!b.check });
  }

  // Trending AI + data topics (cached; ?fresh=1 searches again)
  if (url.pathname === "/api/trends" && req.method === "GET") {
    try { return json(res, 200, await trends.trending({ domain: url.searchParams.get("domain") || "", focus: url.searchParams.get("focus") || "", fresh: url.searchParams.get("fresh") === "1" })); }
    catch (e) { return json(res, 502, { error: e.message }); }
  }
  // Reel Studio: make a Reel / carousel post from an idea (drafted in the background)
  if (url.pathname === "/api/ideas" && req.method === "POST") {
    let posts;
    try { posts = createFromIdea(await body(req)); } catch (e) { return json(res, e.status || 500, { error: e.message }); }
    posts.forEach((p) => sampleLater(p));
    return json(res, 200, { posts });
  }
  if (url.pathname === "/api/ideas/auto" && req.method === "POST") {
    try { return json(res, 200, await autoMake(await body(req))); } catch (e) { return json(res, 400, { error: e.message }); }
  }

  if (url.pathname === "/api/posts" && req.method === "GET") return json(res, 200, db.all());

  if (url.pathname === "/api/posts" && req.method === "POST") {
    const b = await body(req);
    if (!b.topic || !b.key_points) return json(res, 400, { error: "Topic and key points are required" });
    if (!b.scheduled_at || isNaN(Date.parse(b.scheduled_at))) return json(res, 400, { error: "Pick a date and time" });
    const made = langsOf(b.language).map((language) => db.insert({
      id: "p" + Date.now().toString(36) + crypto.randomBytes(2).toString("hex"),
      topic: b.topic.trim(), pillar: b.pillar || PILLARS[0], format: FORMATS.includes(b.format) ? b.format : "reel", language,
      reel_style: REEL_STYLES.includes(b.reel_style) ? b.reel_style : DEFAULT_REEL_STYLE,
      reel_length: REEL_LENGTHS.includes(b.reel_length) ? b.reel_length : "auto",
      key_points: b.key_points, extra_notes: b.extra_notes, platforms: b.platforms?.length ? b.platforms : ["instagram", "linkedin"],
      offer_id: b.offer_id || "none", theme: b.theme || DEFAULT_THEME, scheduled_at: new Date(b.scheduled_at).toISOString(),
    }));
    // the first one is drafted now (so you see it), any second language is drafted in the background
    made.slice(1).forEach((p) => sampleLater(p));
    const post = made[0];
    try { return json(res, 200, await makeSample(post)); }
    catch (e) { return json(res, 200, db.update(post.id, { status: "draft", error: e.message })); }
  }

  if (!id) return json(res, 404, { error: "not found" });
  const post = db.get(id);
  if (!post) return json(res, 404, { error: "post not found" });

  if (!action && req.method === "DELETE") { db.remove(id); return json(res, 200, { ok: true }); }

  if (!action && req.method === "PUT") {
    if (post.status === "published" || post.status === "publishing") return json(res, 409, { error: "Already published" });
    const b = await body(req);
    const fields = {};
    for (const k of ["topic", "pillar", "key_points", "extra_notes", "platforms", "offer_id", "theme"]) if (k in b) fields[k] = b[k];
    if (FORMATS.includes(b.format)) fields.format = b.format;
    if (LANGUAGES.includes(b.language) && b.language !== (post.language || "en")) fields.language = b.language;
    const oldStyle = post.reel_style || DEFAULT_REEL_STYLE;
    if (REEL_STYLES.includes(b.reel_style) && b.reel_style !== oldStyle) fields.reel_style = b.reel_style;
    if (REEL_LENGTHS.includes(b.reel_length) && b.reel_length !== (post.reel_length || "auto")) fields.reel_length = b.reel_length;
    // story, explainer and cinematic scripts are written differently: switching between those families rewrites the script.
    // A new length rewrites story + explainer scripts too (the cinematic one has a fixed length).
    const rewrite = fields.language || (fields.reel_style && scriptFamily(fields.reel_style) !== scriptFamily(oldStyle))
      || (fields.reel_length && scriptFamily(fields.reel_style || oldStyle) !== "cinematic");
    if (b.scheduled_at) fields.scheduled_at = new Date(b.scheduled_at).toISOString();
    let p = db.update(id, { ...fields, status: post.status === "approved" ? "ready" : post.status }); // any edit needs re-approval
    if (rewrite) { // the draft is written in the old language / for the old kind of Reel: write it again
      try { p = await makeSample(p); } catch (e) { p = db.update(id, { error: e.message }); }
      return json(res, 200, p);
    }
    // the voice-over file is server-side state: keep the stored one, never a path sent by the browser
    if (b.draft) p = await renderAndSave(p, { ...b.draft, voiceover: post.draft?.voiceover });
    else if (p.draft && (("theme" in b && b.theme !== post.theme) || fields.reel_style || (fields.format && fields.format !== post.format))) p = await renderAndSave(p, p.draft);
    return json(res, 200, p);
  }

  // Render again with the same script, e.g. to add the voice once ELEVENLABS_API_KEY is set. An edit: approved -> ready.
  if (action === "rerender" && req.method === "POST") {
    if (["published", "publishing"].includes(post.status)) return json(res, 409, { error: "Already published" });
    if (!post.draft) return json(res, 400, { error: "Generate the sample first" });
    const p = db.update(id, { status: post.status === "approved" ? "ready" : post.status, error: null });
    return json(res, 200, await renderAndSave(p, p.draft));
  }

  if (action === "regenerate" && req.method === "POST") {
    if (post.status === "published") return json(res, 409, { error: "Already published" });
    const b = await body(req);
    const feedback = b.feedback && post.draft ? { text: b.feedback, previous: JSON.stringify(post.draft) } : null;
    try { return json(res, 200, await makeSample(db.update(id, { status: "draft" }), feedback)); }
    catch (e) { return json(res, 200, db.update(id, { status: "draft", error: e.message })); }
  }

  // Upload your own voice-over (body = the audio file). The Reel is cut to it: scenes and captions follow your voice.
  if (action === "voiceover" && (req.method === "POST" || req.method === "DELETE")) {
    if (post.status === "published" || post.status === "publishing") return json(res, 409, { error: "Already published" });
    if (!post.draft) return json(res, 400, { error: "Generate the sample first, then record its script" });
    const draft = { ...post.draft };
    const old = draft.voiceover?.file && path.resolve(draft.voiceover.file);
    if (old && old.startsWith(path.resolve(VOICEOVERS) + path.sep)) fs.rmSync(old, { force: true });
    delete draft.voiceover;
    if (req.method === "POST") {
      const ext = AUDIO_EXT[(req.headers["content-type"] || "").split(";")[0].trim()];
      if (!ext) return json(res, 400, { error: "Upload an audio file (mp3, wav, m4a, aac, ogg or webm)" });
      const audio = await rawBody(req, 40e6);
      fs.mkdirSync(VOICEOVERS, { recursive: true });
      const file = path.join(VOICEOVERS, `${id}-${crypto.randomBytes(3).toString("hex")}.${ext}`);
      fs.writeFileSync(file, audio);
      let name = "voice-over"; try { name = decodeURIComponent(req.headers["x-file-name"] || name); } catch {}
      draft.voiceover = { file, name: name.slice(0, 120) };
    }
    // a new voice is an edit: back to "ready", re-render
    const p = db.update(id, { status: post.status === "approved" ? "ready" : post.status, error: null });
    return json(res, 200, await renderAndSave(p, draft));
  }

  if (action === "approve" && req.method === "POST") {
    if (!post.render) return json(res, 400, { error: "Generate the sample first" });
    if (!["ready", "failed"].includes(post.status)) return json(res, 409, { error: `Can't approve a ${post.status} post` });
    if (hasReel(post) && post.platforms.includes("instagram") && post.render.reel?.status !== "ready")
      return json(res, 409, { error: post.render.reel?.status === "failed" ? "The Reel failed to render: " + post.render.reel.error : "The Reel is still rendering, give it a minute" });
    return json(res, 200, db.update(id, { status: "approved", error: null }));
  }

  if (action === "unapprove" && req.method === "POST") {
    if (post.status !== "approved") return json(res, 409, { error: "Not approved" });
    return json(res, 200, db.update(id, { status: "ready" }));
  }

  if (action === "publish-now" && req.method === "POST") {
    if (!["approved", "ready", "failed"].includes(post.status) || !post.render) return json(res, 409, { error: "Approve the sample first" });
    if (hasReel(post) && post.platforms.includes("instagram") && post.render.reel?.status !== "ready") return json(res, 409, { error: "The Reel isn't ready yet" });
    const p = db.update(id, { status: "approved", scheduled_at: new Date().toISOString() });
    return json(res, 200, await scheduler.publishPost(p));
  }

  if (action === "insights" && req.method === "POST") {
    try { return json(res, 200, await scheduler.pullInsights(post)); }
    catch (e) { return json(res, 400, { error: e.message }); }
  }

  json(res, 404, { error: "not found" });
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    try {
      // Slide images must stay public: Instagram downloads them from this URL when publishing.
      if (url.pathname.startsWith("/out/")) return serveFile(res, OUT, decodeURIComponent(url.pathname.slice(5)));
      if (url.pathname === "/health") return json(res, 200, { ok: true });
      if (!authed(req)) { res.writeHead(401, { "WWW-Authenticate": 'Basic realm="datawithanki studio"' }); return res.end("Login required"); }
      if (url.pathname.startsWith("/api/")) return await api(req, res, url);
      if (url.pathname === "/reels") return serveFile(res, STATIC, "reels.html");
      return serveFile(res, STATIC, url.pathname === "/" ? "index.html" : url.pathname.slice(1));
    } catch (e) {
      console.error(e);
      json(res, 500, { error: e.message });
    }
  })
  .on("error", (e) => {
    if (e.code !== "EADDRINUSE") throw e;
    console.error(`\nPort ${PORT} is already in use: the Studio (or another app) is probably still running in another window.`);
    console.error(`Close that window, or stop it (Windows PowerShell: Get-NetTCPConnection -LocalPort ${PORT} -State Listen, then Stop-Process -Id <OwningProcess>),`);
    console.error(`or start on another port: set PORT=3001 in .env.\n`);
    process.exit(1);
  })
  .listen(PORT, () => {
    console.log(`datawithanki Studio on http://localhost:${PORT}  (public: ${PUBLIC_URL})`);
    console.log(`Reel Studio:  http://localhost:${PORT}/reels`);
    console.log(process.env.DRY_RUN !== "false" ? "DRY RUN: nothing will really be posted. Set DRY_RUN=false to go live." : "LIVE: approved posts will be published.");
    if (!process.env.ANTHROPIC_API_KEY) console.log("No ANTHROPIC_API_KEY: using offline demo drafts.");
    const vp = require("./voice").provider();
    console.log(vp === "elevenlabs" ? `Voice: ElevenLabs (English voice ${process.env.ELEVENLABS_VOICE_ID || "default"}, Hindi ${process.env.ELEVENLABS_VOICE_ID_HI || "same"})`
      : vp === "none" ? "Voice: none. Add ELEVENLABS_API_KEY to .env and restart, or Reels have music only." : `Voice: ${vp}`);
    scheduler.start();
    autoDaily();
  });
