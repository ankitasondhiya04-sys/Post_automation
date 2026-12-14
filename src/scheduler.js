// Every minute: publish approved posts whose time has come. Only "approved" posts are ever published.
const db = require("./db");
const ig = require("./publishers/instagram");
const li = require("./publishers/linkedin");

async function publishPost(post) {
  db.update(post.id, { status: "publishing", error: null });
  const d = post.draft, r = post.render;
  const result = { ...(post.result || {}) };
  const errors = [];

  const reel = post.format === "reel" || post.format === "both", carousel = post.format !== "reel";
  if (post.platforms.includes("instagram") && reel && !result.instagram_reel) {
    try {
      if (r.reel?.status !== "ready") throw new Error("Reel not rendered");
      const caption = `${d.ig_caption}\n\n${(d.ig_hashtags || []).join(" ")}`.slice(0, 2200);
      result.instagram_reel = await ig.publishReel({ videoUrl: r.reel.video_url, coverUrl: r.reel.cover_url, caption });
    } catch (e) { errors.push("Reel: " + e.message); }
  }
  if (post.platforms.includes("instagram") && carousel && !result.instagram) {
    try {
      const caption = `${d.ig_caption}\n\n${(d.ig_hashtags || []).join(" ")}`.slice(0, 2200);
      result.instagram = await ig.publishCarousel({ jpgUrls: r.jpg_urls, caption });
    } catch (e) { errors.push(e.message); }
  }
  if (post.platforms.includes("linkedin") && !result.linkedin) {
    try {
      result.linkedin = await li.publishDocument({ pdfPath: r.pdf_path, title: d.linkedin_doc_title || post.topic, text: d.linkedin_text });
    } catch (e) { errors.push(e.message); }
  }
  // A platform that already succeeded is never re-posted on retry (result keeps it).
  return db.update(post.id, { result, status: errors.length ? "failed" : "published", error: errors.join(" | ") || null });
}

// ~48h after an Instagram post goes live, pull its stats once (reach, saves, shares...).
const INSIGHTS_AFTER_H = Number(process.env.IG_INSIGHTS_AFTER_HOURS || 48);
async function pullInsights(post) {
  const media = post.result?.instagram_reel || post.result?.instagram;
  if (!media?.id || media.id.startsWith("dry-run")) throw new Error("Not published on Instagram yet");
  return db.update(post.id, { insights: await ig.fetchInsights(media.id) });
}
async function insightsTick() {
  for (const p of db.needInsights()) {
    const media = p.result.instagram_reel || p.result.instagram;
    if (!media.id || media.id.startsWith("dry-run")) continue;
    const at = Date.parse(media.published_at || p.updated_at.replace(" ", "T") + "Z");
    if (Date.now() - at < INSIGHTS_AFTER_H * 3600 * 1000) continue;
    try { await pullInsights(p); console.log(`[insights] ${p.id} stats saved`); }
    catch (e) { console.log(`[insights] ${p.id}: ${e.message}`); }
  }
}

let running = false, lastInsights = 0;
async function tick() {
  if (running) return;
  running = true;
  try {
    for (const p of db.due(new Date().toISOString())) {
      console.log(`[scheduler] publishing ${p.id} "${p.topic}"`);
      const done = await publishPost(p);
      console.log(`[scheduler] ${p.id} -> ${done.status}${done.error ? " " + done.error : ""}`);
    }
    if (Date.now() - lastInsights > 30 * 60 * 1000) { lastInsights = Date.now(); await insightsTick(); }
  } finally { running = false; }
}

function start() {
  setInterval(tick, 60 * 1000);
  // Daily check; refreshes the Instagram token once it's a week old, so it never hits 60 days.
  const refresh = () => ig.refreshToken().then((r) => r && console.log("[instagram] token refreshed", r)).catch((e) => console.log("[instagram]", e.message));
  setTimeout(refresh, 60 * 1000);
  setInterval(refresh, 24 * 3600 * 1000);
  tick();
}

module.exports = { start, tick, publishPost, pullInsights };
