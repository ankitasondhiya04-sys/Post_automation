// Turns a topic + Ankita's key points into a sample post: slides, Instagram caption, LinkedIn text.
// Uses the Claude API when ANTHROPIC_API_KEY is set; otherwise a simple offline draft (demo mode)
// so the app can be tried end to end without any keys.
const fs = require("fs");
const path = require("path");

const STYLE = fs.readFileSync(path.join(__dirname, "..", "config", "style-guide.md"), "utf8");
const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

const SCHEMA = `Return ONLY a JSON object, no markdown fences:
{
  "title": "short internal title",
  "slides": [
    {"type":"cover","kicker":"2-4 words","title":"hook with *accent* words","subtitle":"one line promise"},
    {"type":"bullets","title":"...","bullets":["...","..."],"note":"optional tip"},
    {"type":"code","title":"...","code":"...","note":"optional"},
    {"type":"text","title":"...","body":"...","note":"optional"}
  ],
  "ig_caption": "caption WITHOUT hashtags",
  "ig_hashtags": ["#datawithanki", "..."],
  "linkedin_text": "full LinkedIn post text",
  "linkedin_doc_title": "title shown on the LinkedIn PDF, like 'SQL Window Functions: 8-slide cheat sheet'"
}
Do NOT include the final CTA slide; the app adds it. Use 5-8 slides.`;

function buildPrompt(post, offer) {
  return `${STYLE}

---
Write a post for datawithanki.

Topic: ${post.topic}
Pillar: ${post.pillar}
Format: ${post.format}
Ankita's key points (the core; keep her meaning, don't add new facts):
${post.key_points}
${post.extra_notes ? `Extra notes: ${post.extra_notes}\n` : ""}
Offer for this post: ${offer && offer.id !== "none" ? `${offer.label}.
- Instagram caption CTA: "Comment ${offer.ig_keyword} and I'll DM you ${offer.slide_offer.replace(/\*/g, "")}."
- LinkedIn CTA (use as written, near the end): "${offer.linkedin_cta}"` : "None. End Instagram with save/send, LinkedIn with a question."}

${SCHEMA}`;
}

async function callClaude(prompt, feedback) {
  const messages = [{ role: "user", content: prompt }];
  if (feedback) {
    messages.push({ role: "assistant", content: feedback.previous });
    messages.push({ role: "user", content: `Revise it. Ankita's feedback: ${feedback.text}\n\nReturn the full JSON again.` });
  }
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({ model: MODEL, max_tokens: 4000, messages }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error("Claude API: " + (j.error?.message || r.status));
  const text = j.content.map((c) => c.text || "").join("");
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("Claude did not return JSON");
  return JSON.parse(m[0]);
}

function demoDraft(post, offer) {
  const points = post.key_points.split(/\n+/).map((s) => s.replace(/^[-*•\d.)\s]+/, "").trim()).filter(Boolean);
  const words = post.topic.split(" ");
  const slides = [
    { type: "cover", kicker: post.pillar, title: words.slice(0, -1).join(" ") + ` *${words.slice(-1)}*`, subtitle: "Explained simply, in a few slides." },
  ];
  for (let i = 0; i < points.length; i += 3) slides.push({ type: "bullets", title: i === 0 ? "The key ideas" : "Keep going", bullets: points.slice(i, i + 3) });
  slides.push({ type: "text", title: "Remember this", body: points[0] || post.topic });
  const cta = offer && offer.id !== "none" ? `Comment ${offer.ig_keyword} and I'll DM you ${offer.slide_offer.replace(/\*/g, "")}.\n\n` : "";
  return {
    title: post.topic,
    slides: slides.slice(0, 8),
    ig_caption: `${post.topic} for data engineering beginners.\n\n${points.slice(0, 3).map((p) => "→ " + p).join("\n")}\n\n${cta}Save this + send it to a friend who's learning data.`,
    ig_hashtags: ["#datawithanki", "#dataengineering", "#sql", "#learndata"],
    linkedin_text: `${post.topic}, explained simply.\n\n${points.map((p) => "• " + p).join("\n")}\n\n${offer?.linkedin_cta || ""}\n\nWhat confused you most when you learned this?\n\n#dataengineering #datawithanki`,
    linkedin_doc_title: `${post.topic}: ${slides.length + 1}-slide guide`,
    _demo: true,
  };
}

function ctaSlide(offer) {
  if (!offer || offer.id === "none")
    return { type: "cta", title: "Found this *useful*?", offer: "", note: "New data engineering + AI automation post every Mon / Wed / Fri." };
  return { type: "cta", title: "Want the *full* version?", keyword: offer.ig_keyword, offer: offer.slide_offer };
}

async function generate(post, offer, feedback) {
  const draft = process.env.ANTHROPIC_API_KEY ? await callClaude(buildPrompt(post, offer), feedback) : demoDraft(post, offer);
  draft.slides = (draft.slides || []).filter((s) => s.type !== "cta").slice(0, 9);
  draft.slides.push(ctaSlide(offer));
  draft.ig_hashtags = (draft.ig_hashtags || []).slice(0, 5); // Instagram caps posts at 5 hashtags
  if (!draft.ig_hashtags.includes("#datawithanki")) draft.ig_hashtags.splice(4, 1, "#datawithanki");
  return draft;
}

module.exports = { generate, buildPrompt };
