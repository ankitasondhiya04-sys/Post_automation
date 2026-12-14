// Trending AI + data topics for Reels. Claude searches the web for what people in AI and data are talking
// about this week, then turns it into Reel ideas: topic, why it's trending, a hook, key points and sources.
// Key points come only from what the sources say (the Reel's narration may only use these, so no invented
// numbers). Results are cached for TRENDS_CACHE_HOURS so opening the app doesn't search every time.
// Without ANTHROPIC_API_KEY you get evergreen ideas instead, clearly labelled as not trending.
const fs = require("fs");
const path = require("path");
const Anthropic = require("@anthropic-ai/sdk");
const { withFallback } = require("./llm");

const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
const FALLBACK_MODELS = (process.env.ANTHROPIC_FALLBACK_MODELS ?? "claude-sonnet-5-5").split(",").map((m) => m.trim()).filter(Boolean);
const DATA = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const CACHE = path.join(DATA, "trends.json");
const CACHE_HOURS = Number(process.env.TRENDS_CACHE_HOURS || 12);
const COUNT = 8;

const str = { type: "string" };
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["topics"],
  properties: {
    topics: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["topic", "kind", "why_trending", "hook", "key_points", "pillar", "sources"],
        properties: {
          topic: str, // short Reel title, e.g. "What is MCP?"
          kind: { type: "string", enum: ["explainer", "problem"] },
          why_trending: str,
          hook: str,
          key_points: { type: "array", items: str },
          pillar: str,
          sources: { type: "array", items: { type: "object", additionalProperties: false, required: ["title", "url"], properties: { title: str, url: str } } },
        },
      },
    },
  },
};

const PILLARS = ["DE Fundamentals", "SQL & Python", "AI Automation", "Pipelines & Cloud", "Career & Interviews", "Build in Public"];

function researchPrompt(focus, today) {
  return `Today is ${today}. I make short Instagram Reels (60-90 s) that explain AI and data topics simply for beginners and working data people in India (@datawithanki).

Search the web for what is trending in AI and data RIGHT NOW (the last 7-10 days): new models, agent tools, RAG / vector databases, data engineering tools, SQL / Python, cloud data platforms, AI regulation, jobs and skills.${focus ? `\nFocus especially on: ${focus}` : ""}

Find ${COUNT} topics that would make good explainer Reels. Prefer topics where a beginner would ask "what is this and why does everyone talk about it?", or a common problem with a clear fix. For each one, note:
- what happened and why it is trending now, with the date
- the core concept a Reel could explain (what it is, how it works step by step, a simple example)
- the facts you found, with the source URL for each. Only facts the sources state; no guessed numbers.`;
}

const structurePrompt = (notes, focus) => `Here are research notes on trending AI and data topics:

<notes>
${notes}
</notes>

Turn them into exactly ${COUNT} Reel ideas (fewer only if the notes have fewer good ones), most timely first.${focus ? ` Focus: ${focus}.` : ""}
- topic: a short Reel title a beginner would click (max 8 words), e.g. "What is MCP, really?"
- kind: "explainer" (explain a concept) or "problem" (a common problem and how to solve it)
- why_trending: one sentence with what happened and when
- hook: a spoken first line that makes people stop scrolling (a question or surprising fact), max 14 words
- key_points: 4-6 short points the Reel will explain, in teaching order (what it is, why it matters, how it works step by step, a simple example). Use ONLY facts from the notes. Any number must appear in the notes.
- pillar: one of ${PILLARS.join(", ")}
- sources: 1-3 of the URLs from the notes that back the points (copy URLs exactly; never invent one)`;

const client = () => new Anthropic({ maxRetries: 0, timeout: 10 * 60 * 1000 });
const callOpts = () => ({ retries: Number(process.env.ANTHROPIC_RETRIES ?? 2), timeoutMs: Number(process.env.ANTHROPIC_TIMEOUT_S ?? 300) * 1000 });

// Step 1: Claude searches the web (server-side tool) and writes research notes.
async function research(focus, today) {
  const api = client();
  const messages = [{ role: "user", content: researchPrompt(focus, today) }];
  let msg, container;
  for (let i = 0; i < 6; i++) {
    ({ result: msg } = await withFallback([MODEL, ...FALLBACK_MODELS], (model, signal) =>
      api.beta.messages.stream({
        model,
        max_tokens: 32000,
        thinking: { type: "adaptive" },
        output_config: { effort: "medium" },
        tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 8 }],
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        ...(container ? { container } : {}),
        messages,
      }, { signal }).finalMessage(), callOpts()));
    if (msg.container?.id) container = msg.container.id;
    if (msg.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: msg.content }); // the server picks up where it paused
  }
  if (msg.stop_reason === "pause_turn") throw new Error("The web search took too long. Try again.");
  if (msg.stop_reason === "refusal") throw new Error("Claude declined this search. Try a different focus.");
  // the notes, plus every URL the search really returned (so sources can be checked)
  const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
  const urls = new Set();
  for (const m of messages.concat([{ content: msg.content }]))
    for (const b of Array.isArray(m.content) ? m.content : [])
      if (b.type === "web_search_tool_result" && Array.isArray(b.content)) for (const r of b.content) if (r.url) urls.add(r.url);
  return { text, urls };
}

// Step 2: notes -> Reel ideas, as JSON that always matches SCHEMA.
async function structure(notes, focus) {
  const api = client();
  const { result: msg } = await withFallback([MODEL, ...FALLBACK_MODELS], (model, signal) =>
    api.beta.messages.stream({
      model,
      max_tokens: 16000,
      thinking: { type: "adaptive" },
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [{ role: "user", content: structurePrompt(notes, focus) }],
    }, { signal }).finalMessage(), callOpts());
  if (msg.stop_reason !== "end_turn") throw new Error(`Couldn't list the topics (${msg.stop_reason}). Try again.`);
  return JSON.parse(msg.content.filter((b) => b.type === "text").map((b) => b.text).join("")).topics;
}

// clean up what came back: known pillar, sources only from the real search results, 4-6 points
function tidy(topics, urls) {
  return topics
    .map((t) => ({
      ...t,
      pillar: PILLARS.includes(t.pillar) ? t.pillar : "AI Automation",
      key_points: (t.key_points || []).map((s) => s.trim()).filter(Boolean).slice(0, 6),
      sources: (t.sources || []).filter((s) => /^https?:\/\//.test(s.url) && (!urls || !urls.size || urls.has(s.url))).slice(0, 3),
    }))
    .filter((t) => t.topic && t.key_points.length >= 3);
}

// Ideas that are always good, for when there's no API key (and so no web search).
const EVERGREEN = [
  { topic: "What is RAG, really?", kind: "explainer", pillar: "AI Automation", hook: "Why does ChatGPT make things up about YOUR documents?", key_points: ["A language model only knows what it was trained on", "RAG = Retrieval-Augmented Generation: look things up first, then answer", "Step 1: split your documents into small chunks and store them", "Step 2: find the chunks that match the question", "Step 3: give those chunks to the model with the question", "The answer is grounded in your own documents"] },
  { topic: "Embeddings explained simply", kind: "explainer", pillar: "AI Automation", hook: "How does a computer know 'car' and 'automobile' mean the same thing?", key_points: ["An embedding turns text into a list of numbers", "Similar meanings get similar numbers", "So you can search by meaning, not exact words", "This powers semantic search and RAG"] },
  { topic: "What is an AI agent?", kind: "explainer", pillar: "AI Automation", hook: "A chatbot answers. An agent does the work. What's the difference?", key_points: ["A chatbot replies to one message", "An agent gets a goal and decides the steps", "It uses tools: search, code, APIs, databases", "It checks the result and tries again if needed", "You still set limits and approve risky actions"] },
  { topic: "What is MCP (Model Context Protocol)?", kind: "explainer", pillar: "AI Automation", hook: "Why is every AI tool suddenly talking about MCP?", key_points: ["MCP is an open standard to connect AI apps to tools and data", "Before it, every app needed its own custom integration", "An MCP server exposes tools, like 'query database' or 'read file'", "Any MCP-compatible AI app can use those tools", "Think of it like a USB-C port for AI"] },
  { topic: "Why your dashboard numbers don't match", kind: "problem", pillar: "DE Fundamentals", hook: "Two dashboards, same metric, different numbers. Who is lying?", key_points: ["Different definitions of the same metric", "Different time zones or date cut-offs", "Duplicate rows after a bad join", "Fix: one shared metric definition (a semantic layer)", "Fix: data tests on row counts and uniqueness"] },
  { topic: "SQL window functions in 60 seconds", kind: "explainer", pillar: "SQL & Python", hook: "GROUP BY loses your rows. Window functions don't.", key_points: ["GROUP BY collapses rows into one per group", "A window function calculates across rows but keeps every row", "OVER (PARTITION BY ...) picks the group", "ORDER BY inside OVER gives running totals and rankings", "Example: ROW_NUMBER() to find each customer's latest order"] },
  { topic: "Vector database vs normal database", kind: "explainer", pillar: "AI Automation", hook: "Why can't you just store AI embeddings in Postgres?", key_points: ["A normal database finds exact matches", "A vector database finds the closest meanings", "It stores embeddings and searches by similarity", "Special indexes make this fast on millions of vectors", "Postgres can do it too with the pgvector extension"] },
  { topic: "What is data lineage?", kind: "explainer", pillar: "Pipelines & Cloud", hook: "A report is wrong. Which of your 200 tables broke it?", key_points: ["Lineage is a map of where data comes from and where it goes", "It links sources, pipelines, tables and dashboards", "When something breaks you can trace it back to the source", "It also shows what breaks downstream before you change a table"] },
].map((t) => ({ ...t, why_trending: "Evergreen idea (no web search without an API key)", sources: [] }));

function readCache(focus) {
  try {
    const c = JSON.parse(fs.readFileSync(CACHE, "utf8"));
    if (c.focus === (focus || "") && Date.now() - Date.parse(c.fetched_at) < CACHE_HOURS * 3600e3) return { ...c, cached: true };
  } catch {}
  return null;
}

/** { topics, fetched_at, live, cached? }. fresh=true ignores the cache. */
async function trending({ focus = "", fresh = false } = {}) {
  if (!process.env.ANTHROPIC_API_KEY) return { topics: EVERGREEN, live: false, fetched_at: new Date().toISOString() };
  focus = String(focus).slice(0, 200).trim();
  if (!fresh) { const c = readCache(focus); if (c) return c; }
  const today = new Date().toISOString().slice(0, 10);
  const notes = await research(focus, today);
  const topics = tidy(await structure(notes.text, focus), notes.urls);
  if (!topics.length) throw new Error("No usable topics came back. Try again or change the focus.");
  const out = { topics, live: true, focus, fetched_at: new Date().toISOString() };
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(CACHE, JSON.stringify(out, null, 2));
  return out;
}

module.exports = { trending, tidy, EVERGREEN, SCHEMA };
