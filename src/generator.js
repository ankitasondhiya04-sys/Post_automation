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
const DEFAULT_REEL_STYLE = process.env.REEL_STYLE || "story";
// each family of Reel styles needs its own kind of script; switching family rewrites the script
const scriptFamily = (style) => (style === "story" || style === "explainer" ? style : "cinematic");

const VISUALS = ["pipeline", "network", "table", "chart", "terminal", "layers", "compare", "corrupt", "lineage", "checks", "none"];
// "explainer" Reels: an interactive diagram per scene (templates/reel-explainer.html)
const BEATS = ["overload", "split", "embed", "search", "flow", "acronym", "versus", "metric", "checklist", "big", "code"];
const CHAPTERS = ["QUESTION", "PROBLEM", "WHY", "SOLUTION", "HOW", "EXAMPLE", "RECAP"];
// "story" Reels: the places of the little 3D world (templates/reel-story.html)
const PLACES = ["person", "phone", "laptop", "shop", "kitchen", "bank", "server", "database", "gate", "barrier", "globe", "queue", "brain", "doc", "shield", "cloud", "chart", "robot", "warehouse", "cache", "car"];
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
        hook_label: str, series: str, steps: { type: "array", items: str }, // explainer style only
        traveller: str, hook_big: str, world: { type: "string", enum: ["street", "rail", "river", "factory"] }, // story style only
        cta_narration: str,
        scenes: {
          type: "array",
          items: {
            type: "object", additionalProperties: false, required: ["headline", "narration", "visual"],
            properties: {
              headline: str, narration: str, lines: { type: "array", items: str }, code: str, visual: { type: "string", enum: VISUALS }, labels: { type: "array", items: str },
              // explainer style only
              chapter: { type: "string", enum: CHAPTERS }, beat: { type: "string", enum: BEATS }, term: str, step: { type: "integer" }, target: str, figures: { type: "array", items: str },
              // story style only
              place: { type: "object", additionalProperties: false, required: ["kind", "label"], properties: { kind: { type: "string", enum: PLACES }, label: str, state: { type: "string", enum: ["", "down", "busy"] } } },
              zone: str, big: str,
            },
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

// The "explainer" Reel: an interactive, step-by-step diagram explainer (like a system-design breakdown), for AI and data topics.
const EXPLAINER = `REEL STYLE: EXPLAINER (interactive diagram). Instead of a cinematic film, the Reel is a clean diagram that builds up step by step while Ankita explains, with a chapter label on screen. It works for two kinds of posts; pick what fits the key points:
  - concept explainer (what is X, how does X work), or
  - problem solving (a real problem -> why it happens -> the fix, step by step).
Rules for reel (these replace the cinematic rules above where they differ):
- hook: the opening question shown in a chat bubble, max 16 words, a concrete situation, e.g. an interview question ("500-page PDF, answer in 2 seconds. How?") or a real-life question ("Why does my chatbot make things up?"). Only use numbers that are in the key points or the topic.
- hook_label: the small label above it, 1-3 words, e.g. "Interview question", "Real problem", "Ever wondered?" (in Hindi Reels, Hinglish in Latin letters is fine, e.g. "Interviewer ne poocha").
- series: 1-3 words for the series name at the top, e.g. "AI SIMPLIFIED", "DATA IN 60s", "SYSTEM DESIGN".
- steps: optional, 2-4 one-word steps of the main mechanism (e.g. ["Retrieve", "Augment", "Generate"] or ["Embed", "Store", "Search"]). They form a row of cards that lights up as the Reel goes; scenes say which one is active with step (0-based). Leave empty if the topic has no clear steps.
- scenes: as many as LENGTH below says, fast like a real explainer (each narration 10-28 words; about 3 words a second). Order: QUESTION/PROBLEM first (make the viewer feel the problem), then SOLUTION and HOW (the concept, then its steps), then RECAP. End the last scene with an open follow-up question that makes people comment (e.g. "But what if the answer is split across two chunks? How would you fix it? Tell me in the comments."), using chapter QUESTION and beat big.
- per scene: chapter (QUESTION | PROBLEM | WHY | SOLUTION | HOW | EXAMPLE | RECAP), headline (max 6 words, *accent* allowed), and beat, the diagram to animate:
    "overload": a container filling up past its limit (AI context window, a server, a table). target = the container name; figures = ["<total>", "<limit>"] ONLY if both numbers are in the key points; lines[0] = the short warning shown when full.
    "split": a document cut into pieces (chunking, partitioning, sharding). labels = [file name, small subtitle].
    "embed": items turned into numbers and stored (embeddings, feature vectors, indexing). labels = 2-4 short items; target = the store (e.g. "Vector DB").
    "search": a query goes into a store and the closest results come out (retrieval, semantic search, recommendations). labels = [query, result 1, result 2, result 3]; target = the store.
    "flow": numbered steps that light up one by one (a pipeline, a process, an architecture). labels = 2-5 steps; lines = an optional short note per step.
    "acronym": big letters revealed with their words (RAG, ETL, ACID, LLM). labels = the words, e.g. ["Retrieval", "Augmented", "Generation"]; lines[0] = a 1-2 word label above.
    "versus": two columns, wrong vs right (keyword vs semantic, before vs after). labels = [left title, right title]; lines = 2-4 rows as "left | right".
    "metric": a big before -> after (e.g. "500 pages" -> "3 pages"). figures = [before, after] ONLY from the key points; labels = optional captions under them; lines[0] = optional result chip.
    "checklist": items ticking one by one (best practices, a recap). labels = 3-5 short items.
    "big": one huge statement or question (a twist, a re-hook, the final question). headline = 1-4 words; lines = 1-2 short chips.
    "code": a few lines of SQL/Python typing out. code = max 6 lines.
  Vary the beats; don't use the same beat twice in a row. Use step on SOLUTION/HOW scenes when steps exist.
- term: on the scene where a concept is first explained, the concept's name, shown as "THIS IS CALLED <term>" (e.g. "Chunks", "Embeddings", "Semantic search"). Explain the idea first, then name it. Max 3 terms per Reel.
- labels, lines and headline are short and readable on a phone; the narration carries the explanation. visual: use "none".`;

// The "story" Reel: one everyday journey through a dusk 3D street world. The rules live in config/reel-style.md.
const REEL_STYLE_GUIDE = fs.readFileSync(path.join(__dirname, "..", "config", "reel-style.md"), "utf8");
const STORY = `REEL STYLE: STORY (one everyday journey). Follow this style guide for the Reel (it replaces the cinematic rules above where they differ):

${REEL_STYLE_GUIDE}

How to fill reel for this style:
- Pick ONE everyday journey that fits the key points (restaurant order, toll plaza, courier parcel, clinic visit, library, bank queue...) and ONE traveller that moves through it.
- traveller: 1 word in caps for the moving thing, e.g. "ORDER", "CAR", "PARCEL", "QUERY", "REQUEST" (Hindi: Devanagari or the English word).
- hook: max 6 words on screen, the everyday moment, with one *accent* word, e.g. "Order placed. *2 seconds*." (numbers only from the key points). NOT a question to the viewer, NOT an interview line.
- hook_narration: the everyday scene in 1-2 sentences, max 30 words, starting with a cue, e.g. "[curious] You tap Place order. And before you even lock your phone... the kitchen already knows."
- hook_big: optional 1-3 stamp words over the hook (e.g. "2 SEC"), only if the key points give the fact; else "".
- series: 1-3 words for the series name at the top, e.g. "AI SIMPLIFIED", "DATA STORIES".
- world: where the journey happens (section 5c of the style guide): "street" (a van on a road: orders, requests, APIs, payments, tolls, logins), "rail" (a train on tracks: pipelines, streaming, Kafka, schedules, ETL, queues of jobs), "river" (a boat on water: data flowing, lakes, sync, replication, CDC, ingestion), "factory" (a crate on a conveyor belt: transforms, cleaning, batch jobs, model training, embeddings). Pick the one whose picture matches the topic; the places stay the same kinds.
- ONE topic only: pick the single concept from the key points that answers the opening paradox; leave other ideas out (mention them as "Part 2" in the last scene's question if they're strong). Length: see LENGTH below.
- scenes: follow the structure in section 2 (paradox, not-a-bug, naive way, the journey stop by stop, twist, memorable line, comment question as the last scene). Each narration 10-25 words.
- The picture changes on every spoken phrase (the camera cuts to a new angle), so write narration in short phrases of 4-10 words separated by commas or full stops.
- per scene:
    place: where the traveller is now: kind (one of: ${PLACES.join(", ")}) + label (1-2 words shown on the place, e.g. "Kitchen", "Order queue", "Bank", "Vector DB"). Scenes that stay at the same stop repeat the same kind + label; a new stop = a new place. Use 3-5 different places in total, in journey order. Optional place.state: "down" when the scene says the place stops / fails / is offline (it greys out, tickets pile up), "busy" for a rush or overload (it shakes); else "".
    zone: 1 word for the chapter kicker, e.g. "KITCHEN", "QUEUE", "TWIST".
    headline: max 6 words, one *accent* word.
    chapter: QUESTION | PROBLEM | WHY | SOLUTION | HOW | EXAMPLE | RECAP (the story section).
    term: on the stop where a concept is explained, its real name (shown as "THIS IS CALLED <term>"); max 2 per Reel. lines: 0-2 short mono lines for the info card, e.g. "order -> ticket -> cook".
    big: 1-3 stamp words for the 2-3 punch moments only ("NOT A BUG", "WHAT IF?", "TRUSTED YOU"); else "".
    beat: usually omit it; "checklist" with labels (3-5 items) shows a list board (a deny list, rules, a recap); "versus" with labels [left, right] and lines "left | right" shows a compare board; "code" with code (max 6 lines) shows a snippet.
    visual: "none".`;

// Hindi Reels: spoken Hindi the way Indian data/tech creators actually talk (Hinglish), written for a Hindi voice.
const HINDI = `LANGUAGE: HINDI. The Reel and the Instagram caption are in Hindi for an Indian audience. LinkedIn stays in English.
- Talk like a friendly Indian tech creator: everyday spoken Hindi (bolchaal ki Hindi), NOT formal or textbook Hindi. Mix in the English tech words people actually say (data, AI, model, pipeline, dashboard, report, customer, prompt, agent, database). Never use heavy Sanskrit words like "आंकड़े" for data or "कृत्रिम बुद्धिमत्ता" for AI.
- hook_narration, every scene narration and cta_narration: written ONLY in Devanagari, because a Hindi voice reads them. Write the English tech words in Devanagari too, the way they are pronounced: डेटा, एआई, मॉडल, पाइपलाइन, डैशबोर्ड, रिपोर्ट, कस्टमर, एजेंट, प्रॉम्प्ट. No Latin letters and no digits in narration (write numbers as Hindi words). Keep the [cue] tags in English exactly as they are ([curious], [serious], [pause], ...). End sentences with "।", "?" or "!". Use "..." for a dramatic pause.
- Hooks in Hindi: pick what fits, like the English options: a problem story ("एक सीन सोचो..."), a relatable pain, a myth-buster ("सब सोचते हैं... लेकिन असल में..."), or sometimes "क्या हो अगर...". Same structure as English (problem, what, why, how, payoff) and a re-hook like "लेकिन असली twist यहाँ है..." written in Devanagari.
- On-screen text (reel.hook, scene headline, lines, labels): short Hindi in Devanagari; a key English tech word may stay in English letters (e.g. "गलत *Data*, गलत फ़ैसला"). Labels for pipeline/lineage/checks visuals can be English words (App, Pipeline, Dashboard).
- ig_caption: Hindi in Devanagari with English tech words, warm and short. ig_hashtags: mix of English and Hindi-audience tags (e.g. #datawithanki #dataengineering #aiinhindi #techhindi).
- If there is an offer, keep the comment keyword in English capitals (e.g. "ROADMAP कमेंट करो") so everyone comments the same word.
- slides (carousel) may stay in English.`;

// How long the Reel is. auto = Claude picks by how much the topic needs; never padded.
const LENGTHS = {
  short: { words: "80-110", secs: "30-40", scenes: "4-5", max: 6 },
  standard: { words: "130-170", secs: "45-60", scenes: "6-8", max: 9 },
  long: { words: "200-260", secs: "70-90", scenes: "9-11", max: 12 },
};
const REEL_LENGTHS = ["auto", ...Object.keys(LENGTHS)];
const sceneCap = (post) => (LENGTHS[post.reel_length] || LENGTHS.long).max;
function lengthRule(post) {
  const L = LENGTHS[post.reel_length];
  const line = (k) => `${k}: ${LENGTHS[k].scenes} scenes, about ${LENGTHS[k].words} words of narration in total (hook + scenes + CTA), ${LENGTHS[k].secs} seconds`;
  if (L) return `LENGTH (chosen by Ankita, keep to it): ${line(post.reel_length)}. Each scene narration 10-25 words.`;
  return `LENGTH: let the topic decide, and never pad. Pick one:
- ${line("short")}: one simple idea or a single fact (e.g. "what is a primary key").
- ${line("standard")}: most topics, one concept with a few steps.
- ${line("long")}: only when every key point is a step the viewer needs (e.g. a whole pipeline or a system design walk-through).
Each scene narration 10-25 words.`;
}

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

${SCHEMA}${({ explainer: `\n\n${EXPLAINER}\n\n${lengthRule(post)}`, story: `\n\n${STORY}\n\n${lengthRule(post)}` })[scriptFamily(post.reel_style || DEFAULT_REEL_STYLE)] || ""}${post.language === "hi" ? `\n\n${HINDI}` : ""}`;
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

// offline explainer script: the key points build up as a checklist, one per scene, then a recap
function demoExplainer(post, points) {
  const short = (p) => {
    let w = p.replace(/[.:;,]+$/, "").split(/\s+/);
    if (w.length > 7) { w = w.slice(0, 7); while (w.length > 3 && /^(a|an|the|it|what|of|to|and|or|in|on|is|for|with|by)$/i.test(w.at(-1))) w.pop(); }
    return w.join(" ");
  };
  const pts = points.slice(0, 5), labels = pts.map(short);
  const hook = (post.extra_notes || "").match(/Hook idea:\s*(.+)/)?.[1]?.trim() || `${post.topic}?`.replace(/\?+$/, "?");
  const chapter = (i) => (i === 0 ? "WHY" : i === pts.length - 1 ? "EXAMPLE" : "HOW");
  return {
    hook, hook_label: post.topic, series: "AI SIMPLIFIED",
    scenes: [
      ...pts.map((p, i) => ({ headline: labels[i], narration: p, chapter: chapter(i), beat: "checklist", labels: labels.slice(0, i + 1), lines: [], visual: "none" })),
      { headline: "Quick recap", narration: `So: ${labels.join(", ")}.`, chapter: "RECAP", beat: "checklist", labels, lines: [], visual: "none" },
    ],
  };
}

// offline story script: the key points become the stops of one simple journey (a request through a system)
// The no-API-key story script. It still follows config/reel-style.md: an everyday opening (not a question),
// one stop per key point with a real place name, words that never stop mid-phrase, and a comment question.
const STOP_WORDS = new Set("a an the of to in on at for from by with and or but is are was be it its this that every each your our their as so if then than into".split(" "));
const PLACE_HINTS = [
  [/cache|cach/i, "cache", "Cache"], [/queue|line|wait/i, "queue", "Queue"], [/database|\bdb\b|table|sql|row/i, "database", "Database"],
  [/server|api|backend|request/i, "server", "Server"], [/model|llm|\bai\b|embedding|vector/i, "brain", "AI model"], [/agent|tool/i, "robot", "Agent"],
  [/bank|pay|money/i, "bank", "Bank"], [/kitchen|cook|order/i, "kitchen", "Kitchen"], [/document|doc|file|chunk/i, "doc", "Documents"],
  [/secur|auth|permission|login/i, "shield", "Security"], [/dashboard|report|metric|chart/i, "chart", "Dashboard"], [/cloud/i, "cloud", "Cloud"],
  [/customer|user|people|team/i, "person", "Customer"], [/limit|block|gate|balanc/i, "gate", "Gate"],
];
const FALLBACK_STOPS = [["shop", "Office"], ["laptop", "Workdesk"], ["chart", "Results"], ["warehouse", "Store room"], ["cloud", "Cloud"], ["globe", "Outside world"]];
function demoStory(post, points) {
  const pts = points.slice(0, { short: 3, standard: 5, long: 8 }[post.reel_length] || 5);
  // the key point itself is the headline (never cut mid-phrase), with the place's word as the yellow accent;
  // only a very long point is shortened, at a clause break or else to 13 words ending on a real word
  const headline = (p, label) => {
    let t = p.replace(/[.:;!?]+$/, "").replace(/\s*\([^)]*\)/g, "").trim();
    let w = t.split(/\s+/);
    if (w.length > 13) {
      const clause = t.split(/[,:;]| - /)[0].trim().split(/\s+/);
      w = clause.length >= 3 && clause.length <= 13 ? clause : w.slice(0, 13);
      while (w.length > 3 && STOP_WORDS.has(w.at(-1).toLowerCase().replace(/[^a-z]/g, ""))) w.pop();
    }
    const key = (label || "").toLowerCase().split(" ").at(-1);
    let k = w.findIndex((x) => key && x.toLowerCase().replace(/[^a-z]/g, "").startsWith(key.slice(0, 5)));
    if (k < 0) k = w.length - 1;
    return w.map((x, i) => (i === k ? `*${x.replace(/[,]+$/, "")}*` : x)).join(" ");
  };
  const used = new Set();
  const stops = pts.map((p, i) => {
    // a new stop for each point: the first place it names that the journey hasn't visited yet
    const hit = PLACE_HINTS.find(([re, kind]) => re.test(p) && !used.has(kind));
    const [kind, label] = hit ? hit.slice(1) : FALLBACK_STOPS.find(([k]) => !used.has(k)) || FALLBACK_STOPS[i % FALLBACK_STOPS.length];
    used.add(kind);
    return { kind, label, state: "" };
  });
  const first = stops[0] || { kind: "server", label: "Server", state: "" };
  return {
    hook: "Behind the *screen*", hook_narration: `You tap, and it just works. [pause] Here's what really happens behind the screen.`,
    series: "DATA STORIES", traveller: "REQUEST", hook_big: "", world: "", // reel.js picks the world from the words
    scenes: [
      ...pts.map((p, i) => ({ headline: headline(p, stops[i].label), narration: p, place: stops[i], zone: "", chapter: "", lines: [], visual: "none", big: i === 0 ? "WAIT, WHAT?" : "" })),
      { headline: "Which stop *surprised* you?", narration: "That's the whole journey. Which stop surprised you? Tell me in the comments.", place: stops.at(-1) || first, zone: "", chapter: "", lines: [], visual: "none", big: "" },
    ],
  };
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
    reel: scriptFamily(post.reel_style || DEFAULT_REEL_STYLE) === "story" ? demoStory(post, points) : scriptFamily(post.reel_style || DEFAULT_REEL_STYLE) === "explainer" ? demoExplainer(post, points) : {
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
  if (draft.reel) draft.reel.scenes = (draft.reel.scenes || []).slice(0, scriptFamily(post.reel_style || DEFAULT_REEL_STYLE) === "cinematic" ? 8 : sceneCap(post));
  draft.ig_hashtags = (draft.ig_hashtags || []).slice(0, 5); // Instagram caps posts at 5 hashtags
  if (!draft.ig_hashtags.includes("#datawithanki")) draft.ig_hashtags.splice(4, 1, "#datawithanki");
  return draft;
}

module.exports = { generate, buildPrompt, DRAFT_SCHEMA, MODEL, DEFAULT_REEL_STYLE, REEL_LENGTHS, scriptFamily };
