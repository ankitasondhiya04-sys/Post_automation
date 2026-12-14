// Core renderer: slide JSON -> 1080x1350 PNG + JPEG per slide, plus one PDF for LinkedIn.
// Used by server.js (HTTP, called from n8n) and directly from the CLI:
//   node render.js ../samples/sql-window-functions.json ./out
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const { PDFDocument } = require("pdf-lib");

const TEMPLATE = fs.readFileSync(path.join(__dirname, "templates", "slide.html"), "utf8");

const THEMES = {
  night: { bg: "#0B1220", panel: "#141E33", ink: "#F4F6FB", muted: "#93A0BC", accent: "#2EE6A8", accent2: "#5B8CFF" },
  ember: { bg: "#140F0B", panel: "#231912", ink: "#FBF5EE", muted: "#BFA996", accent: "#FFB547", accent2: "#FF6B4A" },
  // clean white, for a light Reel / carousel
  light: { bg: "#FAFAF8", panel: "#FFFFFF", ink: "#0F172A", muted: "#64748B", accent: "#0E9F6E", accent2: "#4F46E5" },
  paper: { bg: "#F6F4EE", panel: "#E9E5DA", ink: "#14161C", muted: "#5E6472", accent: "#0F8F6A", accent2: "#3B5BDB" },
};

const esc = (s = "") =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// *word* -> accent highlight, after escaping
const rich = (s = "") => esc(s).replace(/\*(.+?)\*/g, "<em>$1</em>");

function slideContent(s) {
  switch (s.type) {
    case "cover":
      return `${s.kicker ? `<div class="kicker">${esc(s.kicker)}</div>` : ""}
        <h1>${rich(s.title)}</h1>
        ${s.subtitle ? `<p class="sub">${rich(s.subtitle)}</p>` : ""}`;
    case "bullets":
      return `<h2>${rich(s.title)}</h2>
        <ul>${(s.bullets || []).map((b, i) => `<li><span class="n">${i + 1}</span><span>${rich(b)}</span></li>`).join("")}</ul>
        ${s.note ? `<div class="note">${rich(s.note)}</div>` : ""}`;
    case "code":
      return `<h2>${rich(s.title)}</h2>
        <pre>${esc(s.code)}</pre>
        ${s.note ? `<div class="note">${rich(s.note)}</div>` : ""}`;
    case "cta":
      // Monetization slide. keyword -> Instagram comment-to-DM funnel (ManyChat); offer -> what they get.
      return `<h2>${rich(s.title || "Want the full version?")}</h2>
        <div class="cta-box">
          <p>${s.keyword ? `Comment <span class="kw">${esc(s.keyword)}</span> and I'll DM you ` : ""}${rich(s.offer || "")}</p>
        </div>
        <div class="cta-row">
          <div class="chip"><b>Save</b>for revision</div>
          <div class="chip"><b>Send</b>to a friend</div>
          <div class="chip"><b>Follow</b>${esc(s.handle || "")}</div>
        </div>
        ${s.note ? `<div class="note">${rich(s.note)}</div>` : ""}`;
    default: // "text"
      return `<h2>${rich(s.title)}</h2><p class="body">${rich(s.body)}</p>
        ${s.note ? `<div class="note">${rich(s.note)}</div>` : ""}`;
  }
}

function buildHtml(deck, s, i) {
  const theme = { ...THEMES[deck.theme || "night"], ...(deck.colors || {}) };
  const total = deck.slides.length;
  const handle = deck.handle || "@datawithanki";
  const vars = {
    ...theme,
    pillar: esc(deck.pillar || "Data Engineering"),
    index: String(i + 1).padStart(2, "0"),
    total: String(total).padStart(2, "0"),
    handle: esc(handle),
    footer: i === total - 1 ? "Save this post" : "Swipe →",
    progress: Math.round(((i + 1) / total) * 100),
    content: slideContent({ handle, ...s }),
  };
  return TEMPLATE.replace(/{{(\w+)}}/g, (_, k) => (vars[k] ?? ""));
}

function validate(deck) {
  if (!deck || !Array.isArray(deck.slides)) throw new Error("deck.slides must be an array");
  if (deck.slides.length < 2 || deck.slides.length > 10)
    throw new Error("Instagram API carousels need 2-10 slides; got " + deck.slides.length);
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(deck.id || "")) throw new Error("deck.id must be 1-64 chars [a-zA-Z0-9_-]");
}

async function renderDeck(deck, outRoot, browser) {
  validate(deck);
  const outDir = path.join(outRoot, deck.id);
  fs.mkdirSync(outDir, { recursive: true });
  const ownBrowser = !browser;
  browser = browser || (await chromium.launch());
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
  const files = { png: [], jpg: [], pdf: null };
  const pdf = await PDFDocument.create();
  try {
    for (let i = 0; i < deck.slides.length; i++) {
      await page.setContent(buildHtml(deck, deck.slides[i], i), { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      const base = `slide-${String(i + 1).padStart(2, "0")}`;
      const png = await page.screenshot({ type: "png" });
      fs.writeFileSync(path.join(outDir, base + ".png"), png);
      // Instagram Graph API only accepts JPEG for image posts / carousel items.
      await page.screenshot({ type: "jpeg", quality: 92, path: path.join(outDir, base + ".jpg") });
      files.png.push(base + ".png");
      files.jpg.push(base + ".jpg");
      const img = await pdf.embedPng(png);
      pdf.addPage([1080, 1350]).drawImage(img, { x: 0, y: 0, width: 1080, height: 1350 });
    }
    pdf.setTitle(deck.title || deck.id);
    pdf.setAuthor(deck.handle || "@datawithanki");
    fs.writeFileSync(path.join(outDir, "carousel.pdf"), await pdf.save());
    files.pdf = "carousel.pdf";
  } finally {
    await page.close();
    if (ownBrowser) await browser.close();
  }
  return { id: deck.id, dir: outDir, files };
}

module.exports = { renderDeck, buildHtml, THEMES };

if (require.main === module) {
  const [, , input, out = "./out"] = process.argv;
  const deck = JSON.parse(fs.readFileSync(input, "utf8"));
  renderDeck(deck, out).then((r) => console.log(JSON.stringify(r, null, 2))).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
