// Content calendar import: a CSV of posts -> scheduled posts with AI samples, waiting for approval.
// Nothing is approved by import: every post still needs Ankita's "Approve & schedule".
//
// Columns (header row required, order doesn't matter, case-insensitive):
//   date        2027-01-05            (required; or a full ISO time like 2027-01-05T19:00:00+05:30)
//   time        19:00                 (24h, in TIMEZONE; default 19:00)
//   topic       SQL window functions  (required)
//   key_points  one per line inside quotes, or separated by " | "   (required)
//   pillar      one of the Studio pillars (default: first)
//   offer       offer id or Instagram keyword: ROADMAP, SQL, CALL, AUTOMATE, none (default: none)
//   platforms   instagram | linkedin | both (default: instagram)
//   theme       light | night | ember | paper (default: light)
//   notes       extra notes for the AI (optional)
//   format      reel | carousel | both (default: reel)
//   language    en | hi | both (default: en; both = one English and one Hindi post; also English / Hindi)

// RFC 4180 CSV: quoted fields may hold commas, quotes ("") and line breaks.
function parseCsv(text) {
  const rows = [];
  let row = [], field = "", q = false;
  text = text.replace(/^﻿/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((f) => f.trim())) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim())) rows.push(row);
  return rows;
}

// Wall-clock time in an IANA zone -> UTC ISO, without a date library.
function zonedToUtc(y, mo, d, h, mi, tz) {
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
  const want = Date.UTC(y, mo - 1, d, h, mi);
  let t = want;
  for (let k = 0; k < 2; k++) {
    const p = Object.fromEntries(fmt.formatToParts(new Date(t)).map((x) => [x.type, +x.value]));
    t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  }
  return new Date(t).toISOString();
}

const PLATFORMS = { instagram: ["instagram"], ig: ["instagram"], linkedin: ["linkedin"], li: ["linkedin"], both: ["instagram", "linkedin"] };

function toPosts(text, { offers, pillars, themes, timezone, defaultTheme = "light", now = new Date() }) {
  const rows = parseCsv(text);
  if (rows.length < 2) return { posts: [], errors: ["The CSV needs a header row and at least one post"] };
  const head = rows[0].map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  for (const need of ["date", "topic", "key_points"]) if (!head.includes(need)) return { posts: [], errors: [`Missing column "${need}"`] };

  const posts = [], errors = [];
  rows.slice(1).forEach((cells, i) => {
    const line = i + 2, r = {};
    head.forEach((h, j) => (r[h] = (cells[j] || "").trim()));
    const bad = (msg) => errors.push(`Row ${line}${r.topic ? ` ("${r.topic}")` : ""}: ${msg}`);

    if (!r.topic) return bad("topic is empty");
    const keyPoints = r.key_points.split(/\s*\|\s*|\r?\n/).map((s) => s.trim()).filter(Boolean).join("\n");
    if (!keyPoints) return bad("key_points is empty");

    let when;
    if (/T\d/.test(r.date)) when = isNaN(Date.parse(r.date)) ? null : new Date(r.date).toISOString();
    else {
      const d = r.date.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/) || r.date.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      const t = (r.time || "19:00").match(/^(\d{1,2}):(\d{2})$/);
      if (!d) return bad(`date "${r.date}" should look like 2027-01-05 (or 05/01/2027)`);
      if (!t || +t[1] > 23 || +t[2] > 59) return bad(`time "${r.time}" should look like 19:00`);
      const [y, mo, day] = d[1].length === 4 ? [+d[1], +d[2], +d[3]] : [+d[3], +d[2], +d[1]]; // dd/mm/yyyy (India)
      when = zonedToUtc(y, mo, day, +t[1], +t[2], timezone);
    }
    if (!when) return bad(`can't read date "${r.date}"`);
    if (Date.parse(when) < now.getTime()) return bad(`${r.date} ${r.time || ""} is in the past`);

    const o = (r.offer || "none").toLowerCase();
    const offer = offers.find((x) => x.id.toLowerCase() === o || (x.ig_keyword || "").toLowerCase() === o);
    if (!offer) return bad(`unknown offer "${r.offer}" (use ${offers.map((x) => x.ig_keyword || x.id).join(", ")})`);

    const pl = (r.platforms || "instagram").toLowerCase().split(/[\s+,&/]+/).filter(Boolean).flatMap((x) => PLATFORMS[x] || [x]);
    const unknownPl = pl.find((x) => !["instagram", "linkedin"].includes(x));
    if (unknownPl) return bad(`unknown platform "${unknownPl}" (use instagram, linkedin or both)`);

    const pillar = r.pillar ? pillars.find((p) => p.toLowerCase() === r.pillar.toLowerCase()) : pillars[0];
    if (!pillar) return bad(`unknown pillar "${r.pillar}" (use ${pillars.join(", ")})`);
    const theme = (r.theme || defaultTheme).toLowerCase();
    if (!themes.includes(theme)) return bad(`unknown theme "${r.theme}" (use ${themes.join(", ")})`);

    const format = (r.format || "reel").toLowerCase();
    if (!["reel", "carousel", "both"].includes(format)) return bad(`unknown format "${r.format}" (use reel, carousel or both)`);

    const LANG = { en: "en", english: "en", hi: "hi", hindi: "hi", "हिंदी": "hi", "हिन्दी": "hi", both: "both" };
    const language = LANG[(r.language || "en").trim().toLowerCase()];
    if (!language) return bad(`unknown language "${r.language}" (use en, hi or both)`);

    posts.push({ line, format, language, topic: r.topic, key_points: keyPoints, extra_notes: r.notes || "", pillar, theme, offer_id: offer.id, platforms: [...new Set(pl)], scheduled_at: when });
  });
  return { posts, errors };
}

module.exports = { parseCsv, zonedToUtc, toPosts };
