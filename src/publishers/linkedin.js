// LinkedIn personal-profile publishing as a PDF "document" post (the organic carousel format).
// Needs: LINKEDIN_ACCESS_TOKEN with w_member_social (self-serve "Share on LinkedIn" product)
//        LINKEDIN_PERSON_URN like urn:li:person:AbC123 (or openid+profile scopes so we can look it up).
const fs = require("fs");
const API = "https://api.linkedin.com";
const VERSION = process.env.LINKEDIN_VERSION || "202511"; // YYYYMM; bump when LinkedIn retires it

const headers = (extra = {}) => ({
  Authorization: `Bearer ${process.env.LINKEDIN_ACCESS_TOKEN}`,
  "LinkedIn-Version": VERSION,
  "X-Restli-Protocol-Version": "2.0.0",
  ...extra,
});

// LinkedIn "little text" format: reserved chars must be escaped, hashtags use a template.
function toLittleText(text) {
  const esc = (s) => s.replace(/[\\|{}@\[\]()<>#*_~]/g, (c) => "\\" + c);
  return text
    .split(/(#[A-Za-z0-9_]+)/g)
    .map((part) => (/^#[A-Za-z0-9_]+$/.test(part) ? `{hashtag|\\#|${part.slice(1)}}` : esc(part)))
    .join("");
}

async function personUrn() {
  if (process.env.LINKEDIN_PERSON_URN) return process.env.LINKEDIN_PERSON_URN;
  const r = await fetch(`${API}/v2/userinfo`, { headers: { Authorization: `Bearer ${process.env.LINKEDIN_ACCESS_TOKEN}` } });
  const j = await r.json();
  if (!j.sub) throw new Error("Set LINKEDIN_PERSON_URN (could not read /v2/userinfo)");
  return (process.env.LINKEDIN_PERSON_URN = `urn:li:person:${j.sub}`);
}

async function publishDocument({ pdfPath, title, text }) {
  if (process.env.DRY_RUN !== "false") return { id: "dry-run-li", permalink: "(dry run: nothing posted)" };
  const owner = await personUrn();

  const init = await fetch(`${API}/rest/documents?action=initializeUpload`, {
    method: "POST",
    headers: headers({ "content-type": "application/json" }),
    body: JSON.stringify({ initializeUploadRequest: { owner } }),
  });
  const ij = await init.json();
  if (!init.ok) throw new Error("LinkedIn initializeUpload: " + (ij.message || init.status));
  const { uploadUrl, document } = ij.value;

  const up = await fetch(uploadUrl, { method: "PUT", headers: headers({ "content-type": "application/octet-stream" }), body: fs.readFileSync(pdfPath) });
  if (!up.ok) throw new Error("LinkedIn document upload: " + up.status);

  // wait until LinkedIn has processed the PDF
  for (let i = 0; i < 20; i++) {
    const s = await (await fetch(`${API}/rest/documents/${encodeURIComponent(document)}`, { headers: headers() })).json();
    if (s.status === "AVAILABLE") break;
    if (s.status === "PROCESSING_FAILED") throw new Error("LinkedIn could not process the PDF");
    await new Promise((r) => setTimeout(r, 3000));
  }

  const post = await fetch(`${API}/rest/posts`, {
    method: "POST",
    headers: headers({ "content-type": "application/json" }),
    body: JSON.stringify({
      author: owner,
      commentary: toLittleText(text),
      visibility: "PUBLIC",
      distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
      content: { media: { title, id: document } },
      lifecycleState: "PUBLISHED",
      isReshareDisabledByAuthor: false,
    }),
  });
  if (!post.ok) throw new Error("LinkedIn create post: " + (await post.text()));
  const id = post.headers.get("x-restli-id");
  return { id, permalink: `https://www.linkedin.com/feed/update/${id}/` };
}

module.exports = { publishDocument, toLittleText };
