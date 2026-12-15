const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("child_process");
const voice = require("../src/voice");
const { tidy, EVERGREEN } = require("../src/trends");

// fake ElevenLabs alignment: one character every 50 ms
function align(text, step = 0.05) {
  const characters = [...text];
  return { characters, character_start_times_seconds: characters.map((_, i) => i * step), character_end_times_seconds: characters.map((_, i) => (i + 1) * step) };
}

test("alignment -> words, without audio tags or pauses", () => {
  const w = voice.alignmentWords(align("[curious] What is RAG? ... It has 3 steps."), 2);
  assert.deepEqual(w.map((x) => x.w), ["What", "is", "RAG", "It", "has", "3", "steps"]);
  assert.ok(w[0].start >= 2 + 10 * 0.05 - 1e-9, "times are offset");
  assert.ok(w.every((x) => x.end > x.start));
});

test("Hindi words keep their vowel signs", () => {
  assert.deepEqual(voice.alignmentWords(align("नमस्ते दोस्तों, AI क्या है?")).map((x) => x.w), ["नमस्ते", "दोस्तों", "AI", "क्या", "है"]);
});

test("ElevenLabs one take is cut into one clip per scene", async () => {
  const ffmpeg = require("ffmpeg-static");
  const scenes = ["What is RAG?", "", "It looks things up first.", "Then it answers."];
  const real = global.fetch;
  const env = { ...process.env };
  let calls = 0, sent;
  global.fetch = async (url, opts) => {
    calls++;
    sent = JSON.parse(opts.body);
    assert.match(url, /with-timestamps/);
    const text = sent.text, secs = (text.length * 0.05 + 0.2).toFixed(2);
    const mp3 = spawnSync(ffmpeg, ["-v", "error", "-f", "lavfi", "-i", `sine=frequency=220:duration=${secs}`, "-ac", "1", "-f", "mp3", "-"]).stdout;
    return { ok: true, json: async () => ({ audio_base64: mp3.toString("base64"), alignment: align(text) }) };
  };
  Object.assign(process.env, { VOICE_PROVIDER: "elevenlabs", ELEVENLABS_API_KEY: "test", ELEVENLABS_ONE_TAKE: "true" });
  try {
    const out = await voice.speakAll(scenes);
    assert.equal(calls, 1, "one request for the whole script");
    assert.equal(sent.model_id, "eleven_v4");
    assert.equal(out.clips.length, scenes.length);
    assert.equal(out.clips[1].pcm, null, "empty scene has no audio");
    assert.ok(out.clips[0].seconds > 0.5 && out.clips[0].seconds < 1.2, "the scene before an empty one keeps only its own words");
    assert.ok(out.clips[2].seconds > 0.8 && out.clips[2].seconds < 2);
    assert.ok(out.clips.every((c) => !c.seconds || c.continuous), "cut from one take: clips play back to back");
    // back to back they cover the take without gaps or overlaps: each cut is in the pause between two scenes
    const spoken = out.clips.filter((c) => c.seconds);
    const sum = spoken.reduce((a, c) => a + c.seconds, 0);
    assert.ok(sum > 2.8 && sum < 3.5, `clips cover the whole take (about 2.85 s of speech + tail): ${sum}`);
    assert.equal(out.clips[2].phrases.map((p) => p.text).join(" "), "It looks things up first.");
  } finally {
    global.fetch = real;
    process.env = env;
  }
});

test("trending topics: only real sources, known pillar, enough points", () => {
  const urls = new Set(["https://example.com/a"]);
  const out = tidy([
    { topic: "What is MCP?", kind: "explainer", why_trending: "x", hook: "h", pillar: "Nope", key_points: ["a", " b ", "c", ""], sources: [{ title: "A", url: "https://example.com/a" }, { title: "B", url: "https://made.up/b" }] },
    { topic: "Too thin", kind: "problem", why_trending: "x", hook: "h", pillar: "SQL & Python", key_points: ["a"], sources: [] },
  ], urls);
  assert.equal(out.length, 1);
  assert.equal(out[0].pillar, "AI Automation");
  assert.deepEqual(out[0].key_points, ["a", "b", "c"]);
  assert.deepEqual(out[0].sources.map((s) => s.url), ["https://example.com/a"]);
  assert.ok(EVERGREEN.length >= 6 && EVERGREEN.every((t) => t.key_points.length >= 4));
});

test("domains: config/domains.json is valid, ideas are complete, Auto takes turns", () => {
  const domains = require("../src/domains");
  const { evergreen, PILLARS } = require("../src/trends");
  const all = domains.all(), ids = all.map((d) => d.id);
  for (const id of ["system-design", "fde", "data", "ai"]) assert.ok(ids.includes(id), id);
  assert.equal(new Set(ids).size, ids.length, "domain ids are unique");
  for (const d of all) {
    assert.ok(PILLARS.includes(d.pillar), `${d.id}: pillar ${d.pillar}`);
    assert.ok(d.search && d.story_worlds.length, d.id);
    for (const t of d.ideas) assert.ok(t.topic && t.hook && t.key_points.length >= 4, `${d.id}: ${t.topic}`);
  }
  const fde = evergreen(domains.get("fde"));
  assert.ok(fde.length && fde.every((t) => t.domain === "fde" && t.pillar === "FDE"));
  assert.ok(evergreen().every((t) => domains.get(t.domain).enabled !== false), "switched-off domains stay out");
  const seen = new Set([0, 1, 2, 3, 4, 5, 6].map((k) => domains.forDay(new Date(Date.UTC(2026, 0, 1 + k))).id));
  assert.equal(seen.size, domains.enabled().length);
  const t = tidy([{ topic: "x", kind: "explainer", why_trending: "w", hook: "h", pillar: "AI Automation", key_points: ["a", "b", "c"], sources: [] }], null, domains.get("system-design"));
  assert.equal(t[0].pillar, "System Design"); assert.equal(t[0].domain, "system-design");
});

test("story Reels: the prompt carries config/reel-style.md, and the script keeps one short topic", () => {
  const g = require("../src/generator");
  const { reelScript } = require("../src/reel");
  const p = g.buildPrompt({ topic: "Queues", pillar: "Data Engineering", format: "reel", key_points: "- a", reel_style: "story" }, null);
  assert.match(p, /REEL STYLE: STORY/);
  assert.match(p, /Everyday scene, not a question/);
  assert.match(p, /ONE topic only/);
  assert.doesNotMatch(g.buildPrompt({ topic: "Q", pillar: "AI", format: "reel", key_points: "- a", reel_style: "explainer" }, null), /REEL STYLE: STORY/);
  const deck = require("../samples/food-order-queue.story.json");
  const s = reelScript(deck);
  assert.equal(s.style, "story");
  assert.equal(s.traveller, "ORDER");
  assert.equal(s.scenes.length, deck.reel.scenes.length);
  assert.ok(s.scenes.length <= 9, "one topic: at most 9 scenes");
  assert.equal(s.narration.length, deck.reel.scenes.length + 2);
});

test("story worlds: Claude's pick wins, otherwise the topic's words choose one", () => {
  const { pickWorld, reelScript } = require("../src/reel");
  assert.equal(pickWorld("river", "kafka pipeline"), "river");
  assert.equal(pickWorld("", "Kafka streaming pipeline"), "rail");
  assert.equal(pickWorld(undefined, "CDC keeps the lake in sync"), "river");
  assert.equal(pickWorld("", "dbt transforms raw rows"), "factory");
  assert.equal(pickWorld("", "Order placed at the restaurant"), "street");
  const deck = require("../samples/food-order-queue.story.json");
  assert.ok(["street", "rail", "river", "factory"].includes(reelScript(deck).world));
});

test("reel length: Ankita's choice is a fixed rule, auto lets the topic pick, scenes are capped", () => {
  const { buildPrompt, REEL_LENGTHS } = require("../src/generator");
  assert.deepEqual(REEL_LENGTHS, ["auto", "short", "standard", "long"]);
  const post = { topic: "Primary keys", pillar: "SQL & Python", format: "reel", key_points: "a\nb", reel_style: "story" };
  assert.match(buildPrompt({ ...post, reel_length: "short" }, null), /LENGTH \(chosen by Ankita, keep to it\): short: 4-5 scenes/);
  assert.match(buildPrompt({ ...post, reel_length: "auto" }, null), /let the topic decide/);
  assert.match(buildPrompt(post, null), /let the topic decide/);
  assert.doesNotMatch(buildPrompt({ ...post, reel_style: "cinematic" }, null), /LENGTH/);
});
