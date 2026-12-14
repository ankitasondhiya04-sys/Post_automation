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
    assert.ok(out.clips[2].seconds > 0.8 && out.clips[2].seconds < 2);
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
