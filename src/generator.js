// Turns a topic + Ankita's key points into a sample post: slides, Instagram caption, LinkedIn text.
// Uses the Claude API when ANTHROPIC_API_KEY is set; otherwise a simple offline draft (demo mode)
// so the app can be tried end to end without any keys.
const fs = require("fs");
const path = require("path");

const STYLE = fs.readFileSync(path.join(__dirname, "..", "config", "style-guide.md"), "utf8");
const Anthropic = require("@anthropic-ai/sdk");
const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
const EFFORT = process.env.ANTHROPIC_EFFORT || "high"; // low | medium | high | xhigh | max

const VISUALS = ["pipeline", "network", "table", "chart", "terminal", "layers", "compare", "none"];
const str = { type: "string" };
// Structured output: the API guarantees the reply matches this schema, so it always parses.
const DRAFT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "slides", "reel", "ig_caption", "ig_hashtags", "linkedin_text", "linkedin_doc_title"],
  properties: {
    title: str,
    slides: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["type", "title"],
        properties: { type: { type: "string", enum: ["cover", "bullets", "code", "text"] }, kicker: str, title: str, subtitle: str, bullets: { type: "array", items: str }, code: str, body: str, note: str },
      },
    },
    reel: {
      type: "object", additionalProperties: false, required: ["hook", "hook_narration", "scenes", "cta_narration"],
      properties: {
        hook: str,
        hook_narration: str,
        cta_narration: str,
        scenes: {
          type: "array",
          items: {
            type: "object", additionalProperties: false, required: ["headline", "narration", "visual"],
            properties: { headline: str, narration: str, lines: { type: "array", items: str }, code: str, visual: { type: "string", enum: VISUALS }, labels: { type: "array", items: str } },
          },
        },
      },
    },
    ig_caption: str,
    ig_hashtags: { type: "array", items: str },
    linkedin_text: str,
    linkedin_doc_title: str,
  },
};

const SCHEMA = `Return a JSON object with:
- title: short internal title
- slides: 5-8 carousel slides. type "cover" (kicker 2-4 words, title = hook with *accent* words, subtitle), "bullets" (title, bullets, optional note), "code" (title, code, optional note), "text" (title, body, optional note). Do NOT include the final CTA slide; the app adds it.
- reel: a 30-50 second narrated, cinematic Instagram Reel that explains the same idea like a short explainer film. A voice reads the narration while the animation plays, so this is the main Instagram format.
  - hook: max 6 words on screen in the first 2 seconds, usually a "What if..." question or a bold claim from Ankita's key points.
  - hook_narration: what the voice says over the hook, max 18 words. Start with "What if..." (or a "you've been doing X wrong" style pattern interrupt when that fits better) and open a curiosity gap the Reel only closes at the end. Never a greeting, never "In this video".
  - Retention: build it like a short story. Scene 1 sets the stakes for the viewer ("picture this..."). Around the middle, add a re-hook line in the narration ("But here's the part nobody tells you...", "And this is where it gets interesting..."). Save the payoff for the last content scene, then the CTA.
  - narration (per scene): 1-3 short spoken sentences, 12-35 words. Story-led and conversational, in Ankita's own voice (a woman speaking, first person is fine), like a storyteller explaining to a friend: concrete images, "picture this", a twist before the payoff. Written for the ear: no symbols, no code read aloud, spell out "and" instead of "&". The on-screen headline/lines support the narration, they don't repeat it word for word. Same facts as the key points only.
  - cta_narration: the spoken call to action, max 20 words (use the offer's Instagram CTA if there is one, then "Follow for more.").
  - scenes: 4-7 scenes, each ONE idea. headline max 7 words (*accent* allowed); lines: 0-3 short lines, max 8 words each; code: optional, max 6 lines.
    visual picks the animated graphic behind the text: "pipeline" (data flowing source -> steps -> destination; give 3-4 labels), "network" (connected nodes, e.g. AI/agents), "table" (rows appearing, SQL/data), "chart" (bars growing; give 3-5 labels), "terminal" (code typing; use with code), "layers" (stacked levels, e.g. roles or a roadmap; give 3-4 labels), "compare" (2-3 side-by-side cards; give labels), "none".
  - Do NOT add the CTA scene; the app adds it.
- ig_caption (no hashtags), ig_hashtags, linkedin_text, linkedin_doc_title (like "SQL Window Functions: 8-slide cheat sheet").`;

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

const client = () => new Anthropic(); // reads ANTHROPIC_API_KEY

async function callClaude(prompt, feedback) {
  const messages = [{ role: "user", content: prompt }];
  if (feedback) {
    messages.push({ role: "assistant", content: feedback.previous });
    messages.push({ role: "user", content: `Revise it. Ankita's feedback: ${feedback.text}\n\nReturn the full JSON again.` });
  }
  const msg = await client().beta.messages
    .stream({
      model: MODEL,
      max_tokens: 32000,
      thinking: { type: "adaptive" },
      output_config: { effort: EFFORT, format: { type: "json_schema", schema: DRAFT_SCHEMA } },
      // If a safety check ever declines a draft, the API retries it on a fallback model in the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages,
    })
    .finalMessage();
  if (msg.stop_reason === "refusal") throw new Error("Claude declined this topic. Try rewording the key points.");
  if (msg.stop_reason === "max_tokens") throw new Error("Claude's draft was cut off. Try again with fewer key points.");
  const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  return JSON.parse(text);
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
    reel: {
      hook: words.length > 6 ? words.slice(0, 5).join(" ") + "…" : post.topic,
      scenes: points.slice(0, 5).map((p, i) => ({ headline: p.split(/[:.]/)[0].split(" ").slice(0, 7).join(" "), lines: p.includes(":") ? [p.split(":").slice(1).join(":").trim()] : [], visual: ["layers", "pipeline", "table", "chart", "network"][i % 5], labels: [] })),
    },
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
  if (draft.reel) draft.reel.scenes = (draft.reel.scenes || []).slice(0, 8);
  draft.ig_hashtags = (draft.ig_hashtags || []).slice(0, 5); // Instagram caps posts at 5 hashtags
  if (!draft.ig_hashtags.includes("#datawithanki")) draft.ig_hashtags.splice(4, 1, "#datawithanki");
  return draft;
}

module.exports = { generate, buildPrompt, DRAFT_SCHEMA, MODEL };
