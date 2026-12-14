// Instagram carousel publishing via the official Content Publishing API
// ("Instagram API with Instagram Login": Professional account, no Facebook Page needed).
// Needs: IG_USER_ID, IG_ACCESS_TOKEN (long-lived, refreshed automatically, see below),
//        public https JPEG URLs (Instagram downloads them itself).
// Stats (insights) also need the instagram_business_manage_insights permission on the token.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const V = process.env.IG_API_VERSION || "v23.0";
const BASE = `https://graph.instagram.com/${V}`;
const live = () => process.env.DRY_RUN === "false";

// --- Token: long-lived tokens last 60 days. A refreshed token is kept in data/ so a restart
// doesn't fall back to the (older) token in .env. If you paste a new token into .env, that one wins.
const TOKEN_FILE = path.join(process.env.DATA_DIR || path.join(__dirname, "..", "..", "data"), "ig-token.json");
const hash = (s) => crypto.createHash("sha256").update(s || "").digest("hex");
function readTokenFile() {
  try { return JSON.parse(fs.readFileSync(TOKEN_FILE, "utf8")); } catch { return null; }
}
function token() {
  const saved = readTokenFile();
  if (saved && saved.env_hash === hash(process.env.IG_ACCESS_TOKEN)) return saved.access_token;
  return process.env.IG_ACCESS_TOKEN;
}

async function call(method, p, params = {}) {
  const body = new URLSearchParams({ ...params, access_token: token() });
  const url = method === "GET" ? `${BASE}${p}?${body}` : `${BASE}${p}`;
  const r = await fetch(url, method === "GET" ? {} : { method, body });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(`Instagram ${p.replace(/^\/\d+/, "")}: ${j.error?.message || r.status}`);
  return j;
}

async function waitReady(id, tries = 30) {
  for (let i = 0; i < tries; i++) {
    const s = await call("GET", `/${id}`, { fields: "status_code" });
    if (s.status_code === "FINISHED") return;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`Instagram container ${id}: ${s.status_code}`);
    await new Promise((r) => setTimeout(r, Number(process.env.IG_POLL_MS || 4000)));
  }
  throw new Error(`Instagram container not ready after ${Math.round(tries * 4 / 60)} minutes`);
}

// Instagram allows a limited number of API posts per 24h (100 today). Check before spending the slot.
async function publishingQuota() {
  const j = await call("GET", `/${process.env.IG_USER_ID}/content_publishing_limit`, { fields: "quota_usage,config" });
  const d = j.data?.[0] || {};
  return { used: d.quota_usage ?? 0, total: d.config?.quota_total ?? 100 };
}

function checkPublicUrl(url) {
  const u = new URL(url);
  if (u.protocol !== "https:" || /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.)/.test(u.hostname))
    throw new Error(`Instagram can't download slides from ${u.origin}. Set PUBLIC_BASE_URL to a public https address.`);
}

function checkConnected() {
  if (!process.env.IG_USER_ID || !process.env.IG_ACCESS_TOKEN) throw new Error("Instagram not connected: set IG_USER_ID and IG_ACCESS_TOKEN");
}
async function checkQuota() {
  const q = await publishingQuota().catch(() => null); // a failed check shouldn't block the post
  if (q && q.used >= q.total) throw new Error(`Instagram daily publishing limit reached (${q.used}/${q.total}). Approve the post again tomorrow to retry.`);
}

async function publishCarousel({ jpgUrls, caption }) {
  if (!live()) return { id: "dry-run-ig", permalink: "(dry run: nothing posted)", published_at: new Date().toISOString() };
  checkConnected();
  if (jpgUrls.length < 2 || jpgUrls.length > 10) throw new Error(`Instagram carousels need 2-10 slides; this post has ${jpgUrls.length}`);
  checkPublicUrl(jpgUrls[0]);
  await checkQuota();
  const uid = process.env.IG_USER_ID;

  const children = [];
  for (const image_url of jpgUrls) {
    const c = await call("POST", `/${uid}/media`, { image_url, is_carousel_item: "true" });
    children.push(c.id);
  }
  for (const c of children) await waitReady(c);
  const parent = await call("POST", `/${uid}/media`, { media_type: "CAROUSEL", children: children.join(","), caption });
  await waitReady(parent.id);
  const pub = await call("POST", `/${uid}/media_publish`, { creation_id: parent.id });
  const info = await call("GET", `/${pub.id}`, { fields: "permalink" }).catch(() => ({}));
  return { id: pub.id, permalink: info.permalink || "(published; link not returned)", published_at: new Date().toISOString() };
}

// Reel: Instagram downloads the MP4 (H.264/AAC, 9:16, max 15 min) from a public URL and processes it.
async function publishReel({ videoUrl, coverUrl, caption }) {
  if (!live()) return { id: "dry-run-ig-reel", permalink: "(dry run: nothing posted)", published_at: new Date().toISOString() };
  checkConnected();
  checkPublicUrl(videoUrl);
  await checkQuota();
  const uid = process.env.IG_USER_ID;
  const params = { media_type: "REELS", video_url: videoUrl, caption, share_to_feed: "true" };
  if (coverUrl) params.cover_url = coverUrl;
  const c = await call("POST", `/${uid}/media`, params);
  await waitReady(c.id, 75); // video processing can take a few minutes
  const pub = await call("POST", `/${uid}/media_publish`, { creation_id: c.id });
  const info = await call("GET", `/${pub.id}`, { fields: "permalink" }).catch(() => ({}));
  return { id: pub.id, permalink: info.permalink || "(published; link not returned)", published_at: new Date().toISOString() };
}

// Post stats. Instagram retired "impressions" in 2025; "views" replaced it. If one metric
// isn't offered for this post, retry with the core set so we still get numbers.
const METRICS = ["reach", "views", "likes", "comments", "saved", "shares", "total_interactions"];
const CORE = ["reach", "likes", "comments", "saved", "shares"];
async function fetchInsights(mediaId) {
  let j;
  const reel = await call("GET", `/${mediaId}`, { fields: "media_product_type" }).then((m) => m.media_product_type === "REELS").catch(() => false);
  const metrics = reel ? [...METRICS, "ig_reels_avg_watch_time"] : METRICS;
  try { j = await call("GET", `/${mediaId}/insights`, { metric: metrics.join(",") }); }
  catch { j = await call("GET", `/${mediaId}/insights`, { metric: CORE.join(",") }); }
  const stats = {};
  for (const m of j.data || []) stats[m.name] = m.values?.[0]?.value ?? m.total_value?.value ?? 0;
  const followers = await call("GET", `/${process.env.IG_USER_ID}`, { fields: "followers_count" }).catch(() => ({}));
  if (followers.followers_count != null) stats.followers_at_check = followers.followers_count;
  stats.save_rate = stats.reach ? +(((stats.saved || 0) + (stats.shares || 0)) / stats.reach * 100).toFixed(2) : null; // % of reach that saved or shared
  stats.checked_at = new Date().toISOString();
  return stats;
}

// Refresh at most once a week (a token must be 24h+ old to refresh). Called daily by the scheduler.
async function refreshToken({ force = false } = {}) {
  if (!process.env.IG_ACCESS_TOKEN || !live()) return null;
  const saved = readTokenFile();
  const fresh = saved && saved.env_hash === hash(process.env.IG_ACCESS_TOKEN);
  if (!force && fresh && Date.now() - Date.parse(saved.refreshed_at) < 7 * 24 * 3600 * 1000) return null;
  const r = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(token())}`);
  const j = await r.json();
  if (!j.access_token) throw new Error("Instagram token refresh failed: " + (j.error?.message || r.status));
  fs.mkdirSync(path.dirname(TOKEN_FILE), { recursive: true });
  fs.writeFileSync(TOKEN_FILE, JSON.stringify({ env_hash: hash(process.env.IG_ACCESS_TOKEN), access_token: j.access_token, refreshed_at: new Date().toISOString(), expires_in: j.expires_in }), { mode: 0o600 });
  return { refreshed: true, expires_in_days: Math.round((j.expires_in || 0) / 86400) };
}

module.exports = { publishCarousel, publishReel, fetchInsights, refreshToken, publishingQuota };
