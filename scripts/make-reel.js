#!/usr/bin/env node
// Make a Reel + carousel post from the command line (for automation, e.g. a daily cron job).
// The app must be running (npm start). Nothing is published: it waits for your approval in Reel Studio.
//   npm run reel:make -- --trending                      top trending AI/data topic you haven't made yet
//   npm run reel:make -- --trending --domain fde --focus "AI agents" --lang both   (domains: config/domains.json)
//   npm run reel:make -- --topic "What is RAG?" --points "Point one; Point two; Point three"
// Options: --lang en|hi|both (default en)   --format both|reel|carousel (default both)   --wait (until rendered)
//          --length auto|short|standard|long (default auto: the topic decides, about 30-90 s)
require("../src/env");
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf("--" + k); return i < 0 ? d : args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : true; };
const BASE = `http://localhost:${process.env.PORT || 3000}`;
const headers = { "content-type": "application/json" };
if (process.env.STUDIO_PASSWORD) headers.authorization = "Basic " + Buffer.from("anki:" + process.env.STUDIO_PASSWORD).toString("base64");

async function call(path, body) {
  let r;
  try { r = await fetch(BASE + path, { method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body) }); }
  catch { throw new Error(`The app isn't running at ${BASE}. Start it first (npm start, or double-click "Reel Studio").`); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
}

(async () => {
  const language = opt("lang", "en"), format = opt("format", "both"), reel_length = opt("length", "auto");
  let posts;
  if (opt("trending")) {
    const r = await call("/api/ideas/auto", { language, format, focus: opt("focus", "") === true ? "" : opt("focus", ""), domain: opt("domain", "") === true ? "" : opt("domain", ""), reel_length });
    console.log(`Trending pick: ${r.topic.topic}\n  ${r.topic.why_trending}`);
    posts = r.posts;
  } else {
    const topic = opt("topic"), points = opt("points");
    if (typeof topic !== "string" || typeof points !== "string") throw new Error('Give --trending, or --topic "..." --points "a; b; c"');
    posts = (await call("/api/ideas", { topic, key_points: points.split(/;|\n/).map((s) => s.trim()).filter(Boolean), language, format, reel_length })).posts;
  }
  console.log(`Making ${posts.length} post(s): ${posts.map((p) => p.id).join(", ")}. Review them at ${BASE}/reels`);
  if (!opt("wait")) return;
  for (;;) {
    await new Promise((r) => setTimeout(r, 5000));
    const all = await call("/api/posts");
    const mine = all.filter((p) => posts.some((x) => x.id === p.id));
    const pending = mine.filter((p) => (!p.render && !p.error) || p.render?.reel?.status === "rendering");
    if (!pending.length) {
      for (const p of mine) console.log(`${p.id} [${p.language}] ${p.error ? "error: " + p.error : p.render?.reel?.video_url || p.render?.pdf_url || "ready"}`);
      return;
    }
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
