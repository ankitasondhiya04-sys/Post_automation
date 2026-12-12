// Instagram carousel publishing via the official Content Publishing API
// ("Instagram API with Instagram Login": Professional account, no Facebook Page needed).
// Needs: IG_USER_ID, IG_ACCESS_TOKEN (long-lived, refresh every <60 days),
//        public JPEG URLs (Instagram downloads them itself).
const V = process.env.IG_API_VERSION || "v23.0";
const BASE = `https://graph.instagram.com/${V}`;

async function call(method, path, params) {
  const body = new URLSearchParams({ ...params, access_token: process.env.IG_ACCESS_TOKEN });
  const url = method === "GET" ? `${BASE}${path}?${body}` : `${BASE}${path}`;
  const r = await fetch(url, method === "GET" ? {} : { method, body });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(`Instagram ${path}: ${j.error?.message || r.status}`);
  return j;
}

async function waitReady(id) {
  for (let i = 0; i < 30; i++) {
    const s = await call("GET", `/${id}`, { fields: "status_code" });
    if (s.status_code === "FINISHED") return;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`Instagram container ${id}: ${s.status_code}`);
    await new Promise((r) => setTimeout(r, 4000));
  }
  throw new Error("Instagram container not ready after 2 minutes");
}

async function publishCarousel({ jpgUrls, caption }) {
  if (process.env.DRY_RUN !== "false") return { id: "dry-run-ig", permalink: "(dry run: nothing posted)" };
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
  const info = await call("GET", `/${pub.id}`, { fields: "permalink" });
  return { id: pub.id, permalink: info.permalink };
}

// Long-lived tokens last 60 days; the scheduler calls this weekly.
async function refreshToken() {
  if (!process.env.IG_ACCESS_TOKEN || process.env.DRY_RUN !== "false") return null;
  const r = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${process.env.IG_ACCESS_TOKEN}`);
  const j = await r.json();
  if (j.access_token) process.env.IG_ACCESS_TOKEN = j.access_token;
  return j;
}

module.exports = { publishCarousel, refreshToken };
