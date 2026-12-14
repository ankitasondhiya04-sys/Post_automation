// Turns a topic + Ankita's key points into a sample post: slides, Instagram caption, LinkedIn text.
// Uses the Claude API when ANTHROPIC_API_KEY is set; otherwise a simple offline draft (demo mode)
// so the app can be tried end to end without any keys.
const fs = require("fs");
const path = require("path");

const STYLE = fs.readFileSync(path.join(__dirname, "..", "config", "style-guide.md"), "utf8");
const Anthropic = require("@anthropic-ai/sdk");
const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
const EFFORT = process.env.ANTHROPIC_EFFORT || "high"; // low | medium | high | xhigh | max
// Tried in order when the main model keeps failing (rate limit, overload, outage).
const FALLBACK_MODELS = (process.env.ANTHROPIC_FALLBACK_MODELS ?? "claude-sonnet-5-5").split(",").map((m) => m.trim()).filter(Boolean);
const { withFallback } = require("./llm");

const VISUALS = ["pipeline", "network", "table", "chart", "terminal", "layers", "compare", "corrupt", "lineage", "checks", "none"];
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
  - hook: max 6 words on screen in the first 2 seconds, taken from Ankita's key points.
  - hook_narration: what the voice says over the hook, max 25 words, starting with a delivery cue. Pick the opening that fits THIS topic best (don't default to one pattern; vary it across posts):
      problem story: "Imagine this..." a short, clearly hypothetical scene where something goes wrong (only if the key points give the story);
      relatable pain: "You built the dashboard. Then someone asks why the numbers don't match.";
      myth-buster: "Everyone thinks X. It's actually Y.";
      bold claim from the key points;
      "What if..." question (only sometimes).
    Open a curiosity gap the Reel only closes at the end. Never a greeting, never "In this video".
  - Structure, like a short explainer story: the problem (what goes wrong, felt by the viewer) -> the real issue behind it -> WHAT the concept is, in plain words -> WHY it matters -> HOW to do it right -> a one-line payoff. Around the middle, add a re-hook line ("But here's the part nobody tells you...", "Here's the thing..."). Then the CTA.
  - narration (per scene): 1-3 short spoken sentences, 12-35 words, in Ankita's own voice (a woman talking to a friend over chai, first person is fine).
    Sound HUMAN, not read-out: contractions (it's, you'd, don't), short fragments ("Nobody notices. Not for weeks."), rhetorical questions, "you know what happens next?", "here's the thing", "honestly". Explain it so a non-tech person gets it: one everyday picture per idea (a wrong address on a Swiggy order, a mixed-up phone number, a spoiled ingredient in a recipe), then the data word for it. No jargon without the plain meaning first. No lists of tool names.
    Voice modulation: put delivery cues in square brackets right before the words they colour: [curious] (wondering, light), [serious] (slower, lower, for the consequence), [excited] (faster, for the fix or the payoff), [softly] (intimate aside), [whispers] (a secret, rarely), [pause] (a beat of silence before a reveal). Use 1-3 cues per scene and change mood across the Reel, like a storyteller: curious hook, serious stakes, [pause] before the twist, excited payoff. Use "..." for a trailing, dramatic pause.
    Written for the ear: no symbols, no code read aloud, spell out "and". The on-screen headline/lines support the narration, they don't repeat it word for word. Same facts as the key points only, no invented numbers or stories.
  - cta_narration: the spoken call to action, max 20 words, warm and casual ([softly] or [excited]) (use the offer's Instagram CTA if there is one, then "Follow for more.").
  - scenes: 4-7 scenes, each ONE idea. headline max 7 words (*accent* allowed); lines: 0-3 short lines, max 8 words each; code: optional, max 6 lines.
    visual picks the animated graphic behind the text: "pipeline" (data flowing source -> steps -> destination; give 3-4 labels), "network" (connected nodes, e.g. AI/agents), "table" (rows appearing, SQL/data), "chart" (bars growing; give 3-5 labels), "terminal" (code typing; use with code), "layers" (stacked levels, e.g. roles or a roadmap; give 3-4 labels), "compare" (2-3 side-by-side cards; give labels), "corrupt" (a table whose cells glitch into NULL/#ERR!; give 3 column names), "lineage" (a bad record flows downstream, then is traced back to its source; give 3-4 hops like App, Pipeline, Warehouse, Dashboard), "checks" (data-quality rules ticking, one fails and blocks bad data; give 3-4 short rules), "none".
  - Do NOT add the CTA scene; the app adds it.
- ig_caption (no hashtags), ig_hashtags, linkedin_text, linkedin_doc_title (like "SQL Window Functions: 8-slide cheat sheet").`;

// Hindi Reels: spoken Hindi the way Indian data/tech creators actually talk (Hinglish), written for a Hindi voice.
const HINDI = `LANGUAGE: HINDI. The Reel and the Instagram caption are in Hindi for an Indian audience. LinkedIn stays in English.
- Talk like a friendly Indian tech creator: everyday spoken Hindi (bolchaal ki Hindi), NOT formal or textbook Hindi. Mix in the English tech words people actually say (data, AI, model, pipeline, dashboard, report, customer, prompt, agent, database). Never use heavy Sanskrit words like "आंकड़े" for data or "कृत्रिम बुद्धिमत्ता" for AI.
- hook_narration, every scene narration and cta_narration: written ONLY in Devanagari, because a Hindi voice reads them. Write the English tech words in Devanagari too, the way they are pronounced: डेटा, एआई, मॉडल, पाइपलाइन, डैशबोर्ड, रिपोर्ट, कस्टमर, एजेंट, प्रॉम्प्ट. No Latin letters and no digits in narration (write numbers as Hindi words). Keep the [cue] tags in English exactly as they are ([curious], [serious], [pause], ...). End sentences with "।", "?" or "!". Use "..." for a dramatic pause.
- Hooks in Hindi: pick what fits, like the English options: a problem story ("एक सीन सोचो..."), a relatable pain, a myth-buster ("सब सोचते हैं... लेकिन असल में..."), or sometimes "क्या हो अगर...". Same structure as English (problem, what, why, how, payoff) and a re-hook like "लेकिन असली twist यहाँ है..." written in Devanagari.
- On-screen text (reel.hook, scene headline, lines, labels): short Hindi in Devanagari; a key English tech word may stay in English letters (e.g. "गलत *Data*, गलत फ़ैसला"). Labels for pipeline/lineage/checks visuals can be English words (App, Pipeline, Dashboard).
- ig_caption: Hindi in Devanagari with English tech words, warm and short. ig_hashtags: mix of English and Hindi-audience tags (e.g. #datawithanki #dataengineering #aiinhindi #techhindi).
- If there is an offer, keep the comment keyword in English capitals (e.g. "ROADMAP कमेंट करो") so everyone comments the same word.
- slides (carousel) may stay in English.`;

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

${SCHEMA}${post.language === "hi" ? `\n\n${HINDI}` : ""}`;
}

// reads ANTHROPIC_API_KEY; retries are done in llm.js so we can switch models
const client = () => new Anthropic({ maxRetries: 0, timeout: 10 * 60 * 1000 });

async function callClaude(prompt, feedback) {
  const messages = [{ role: "user", content: prompt }];
  if (feedback) {
    messages.push({ role: "assistant", content: feedback.previous });
    messages.push({ role: "user", content: `Revise it. Ankita's feedback: ${feedback.text}\n\nReturn the full JSON again.` });
  }
  const api = client();
  const { result: msg, model } = await withFallback([MODEL, ...FALLBACK_MODELS], (model, signal) =>
    api.beta.messages
    .stream({
      model,
      max_tokens: 32000,
      thinking: { type: "adaptive" },
      output_config: { effort: EFFORT, format: { type: "json_schema", schema: DRAFT_SCHEMA } },
      // If a safety check ever declines a draft, the API retries it on a fallback model in the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages,
    }, { signal })
    .finalMessage(),
    { retries: Number(process.env.ANTHROPIC_RETRIES ?? 2), timeoutMs: Number(process.env.ANTHROPIC_TIMEOUT_S ?? 300) * 1000 });
  if (msg.stop_reason === "refusal") throw new Error("Claude declined this topic. Try rewording the key points.");
  if (msg.stop_reason === "max_tokens") throw new Error("Claude's draft was cut off. Try again with fewer key points.");
  const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  const draft = JSON.parse(text);
  if (model !== MODEL) draft._model = model; // shown so you know a fallback wrote it
  return draft;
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
