// Trending AI + data topics for Reels. Claude searches the web for what people in AI and data are talking
// about this week, then turns it into Reel ideas: topic, why it's trending, a hook, key points and sources.
// Key points come only from what the sources say (the Reel's narration may only use these, so no invented
// numbers). Results are cached for TRENDS_CACHE_HOURS so opening the app doesn't search every time.
// Without ANTHROPIC_API_KEY you get evergreen ideas instead, clearly labelled as not trending.
const fs = require("fs");
const path = require("path");
const Anthropic = require("@anthropic-ai/sdk");
const { withFallback } = require("./llm");
const domains = require("./domains");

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

const PILLARS = ["System Design", "FDE", "DE Fundamentals", "SQL & Python", "AI Automation", "Pipelines & Cloud", "Career & Interviews", "Build in Public"];

function researchPrompt(focus, today, domain) {
  const what = domain
    ? `in ${domain.name} RIGHT NOW (the last 7-10 days): ${domain.search}`
    : `in AI and data RIGHT NOW (the last 7-10 days): new models, agent tools, RAG / vector databases, data engineering tools, SQL / Python, cloud data platforms, AI regulation, jobs and skills`;
  return `Today is ${today}. I make short Instagram Reels (45-60 s) that explain tech topics simply for beginners and working engineers in India (@datawithanki). Each Reel explains ONE concept through an everyday story.

Search the web for what is trending ${what}.${focus ? `\nFocus especially on: ${focus}` : ""}

Find ${COUNT} topics that would make good explainer Reels. Prefer topics where a beginner would ask "what is this and why does everyone talk about it?", or a common problem with a clear fix. For each one, note:
- what happened and why it is trending now, with the date
- the core concept a Reel could explain (what it is, how it works step by step, a simple example)
- the facts you found, with the source URL for each. Only facts the sources state; no guessed numbers.`;
}

const structurePrompt = (notes, focus, domain) => `Here are research notes on trending ${domain ? domain.name : "AI and data"} topics:

<notes>
${notes}
</notes>

Turn them into exactly ${COUNT} Reel ideas (fewer only if the notes have fewer good ones), most timely first.${focus ? ` Focus: ${focus}.` : ""}
- topic: a short Reel title a beginner would click (max 8 words), e.g. "What is MCP, really?"
- kind: "explainer" (explain a concept) or "problem" (a common problem and how to solve it)
- why_trending: one sentence with what happened and when
- hook: a spoken first line that makes people stop scrolling (a question or surprising fact), max 14 words
- key_points: 4-6 short points the Reel will explain, in teaching order (what it is, why it matters, how it works step by step, a simple example). Use ONLY facts from the notes. Any number must appear in the notes.
- pillar: ${domain?.pillar ? `"${domain.pillar}"` : `one of ${PILLARS.join(", ")}`}
- sources: 1-3 of the URLs from the notes that back the points (copy URLs exactly; never invent one)`;

const client = () => new Anthropic({ maxRetries: 0, timeout: 10 * 60 * 1000 });
const callOpts = () => ({ retries: Number(process.env.ANTHROPIC_RETRIES ?? 2), timeoutMs: Number(process.env.ANTHROPIC_TIMEOUT_S ?? 300) * 1000 });

// Step 1: Claude searches the web (server-side tool) and writes research notes.
async function research(focus, today, domain) {
  const api = client();
  const messages = [{ role: "user", content: researchPrompt(focus, today, domain) }];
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
async function structure(notes, focus, domain) {
  const api = client();
  const { result: msg } = await withFallback([MODEL, ...FALLBACK_MODELS], (model, signal) =>
    api.beta.messages.stream({
      model,
      max_tokens: 16000,
      thinking: { type: "adaptive" },
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [{ role: "user", content: structurePrompt(notes, focus, domain) }],
    }, { signal }).finalMessage(), callOpts());
  if (msg.stop_reason !== "end_turn") throw new Error(`Couldn't list the topics (${msg.stop_reason}). Try again.`);
  return JSON.parse(msg.content.filter((b) => b.type === "text").map((b) => b.text).join("")).topics;
}

// clean up what came back: known pillar, sources only from the real search results, 4-6 points
function tidy(topics, urls, domain) {
  return topics
    .map((t) => ({
      ...t,
      ...(domain ? { domain: domain.id } : {}),
      pillar: domain?.pillar || (PILLARS.includes(t.pillar) ? t.pillar : "AI Automation"),
      key_points: (t.key_points || []).map((s) => s.trim()).filter(Boolean).slice(0, 6),
      sources: (t.sources || []).filter((s) => /^https?:\/\//.test(s.url) && (!urls || !urls.size || urls.has(s.url))).slice(0, 3),
    }))
    .filter((t) => t.topic && t.key_points.length >= 3);
}

// Ideas that are always good, for when there's no API key (and so no web search): the "ideas" in config/domains.json.
const evergreen = (domain) =>
  (domain ? [domain] : domains.enabled()).flatMap((d) =>
    (d.ideas || []).map((t) => ({ kind: "explainer", ...t, domain: d.id, pillar: d.pillar || "AI Automation", why_trending: "Evergreen idea (no web search without an API key)", sources: [] })));

// one saved list per domain + focus
const cacheKey = (domain, focus) => `${domain?.id || "all"}|${focus || ""}`;
function readCache(key) {
  try {
    const c = JSON.parse(fs.readFileSync(CACHE, "utf8"))[key];
    if (c && Date.now() - Date.parse(c.fetched_at) < CACHE_HOURS * 3600e3) return { ...c, cached: true };
  } catch {}
  return null;
}

/** { topics, fetched_at, live, domain, cached? }. domain: an id from config/domains.json ("" = all). fresh=true ignores the cache. */
async function trending({ domain: domainId = "", focus = "", fresh = false } = {}) {
  const domain = domains.get(domainId);
  if (!process.env.ANTHROPIC_API_KEY) return { topics: evergreen(domain), live: false, domain: domain?.id || "", fetched_at: new Date().toISOString() };
  focus = String(focus).slice(0, 200).trim();
  const key = cacheKey(domain, focus);
  if (!fresh) { const c = readCache(key); if (c) return c; }
  const today = new Date().toISOString().slice(0, 10);
  const notes = await research(focus, today, domain);
  const topics = tidy(await structure(notes.text, focus, domain), notes.urls, domain);
  if (!topics.length) throw new Error("No usable topics came back. Try again or change the focus.");
  const out = { topics, live: true, domain: domain?.id || "", focus, fetched_at: new Date().toISOString() };
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(CACHE, "utf8")); if (saved.topics) saved = {}; } catch {}
  saved[key] = out;
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(CACHE, JSON.stringify(saved, null, 2));
  return out;
}

const EVERGREEN = evergreen();
module.exports = { trending, tidy, evergreen, EVERGREEN, SCHEMA, PILLARS };
