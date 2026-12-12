// Every minute: publish approved posts whose time has come. Only "approved" posts are ever published.
const db = require("./db");
const ig = require("./publishers/instagram");
const li = require("./publishers/linkedin");

async function publishPost(post) {
  db.update(post.id, { status: "publishing", error: null });
  const d = post.draft, r = post.render;
  const result = { ...(post.result || {}) };
  const errors = [];

  if (post.platforms.includes("instagram") && !result.instagram) {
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

let running = false;
async function tick() {
  if (running) return;
  running = true;
  try {
    for (const p of db.due(new Date().toISOString())) {
      console.log(`[scheduler] publishing ${p.id} "${p.topic}"`);
      const done = await publishPost(p);
      console.log(`[scheduler] ${p.id} -> ${done.status}${done.error ? " " + done.error : ""}`);
    }
  } finally { running = false; }
}

function start() {
  setInterval(tick, 60 * 1000);
  setInterval(() => ig.refreshToken().catch(() => {}), 7 * 24 * 3600 * 1000);
  tick();
}

module.exports = { start, tick, publishPost };
