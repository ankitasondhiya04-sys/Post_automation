// node --test test/
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { withFallback, isRetryable, retryAfterMs, backoffMs } = require("../src/llm");

const apiErr = (status, headers = {}) => Object.assign(new Error(`HTTP ${status}`), { status, headers });
const quiet = () => {};
const opts = (extra = {}) => {
  const waits = [];
  return { waits, o: { retries: 2, timeoutMs: 500, log: quiet, sleep: async (ms) => waits.push(ms), random: () => 0.5, ...extra } };
};

// call() that plays a script of outcomes, one per attempt
function scripted(steps) {
  const calls = [];
  const fn = async (model, signal) => {
    calls.push(model);
    const step = steps.shift();
    if (step === "hang") return new Promise((_, rej) => signal.addEventListener("abort", () => rej(new Error("aborted"))));
    if (step instanceof Error) throw step;
    return step;
  };
  return { fn, calls };
}

test("returns the first success without retrying", async () => {
  const { fn, calls } = scripted(["ok"]);
  const r = await withFallback(["opus", "sonnet"], fn, opts().o);
  assert.deepEqual(r, { result: "ok", model: "opus", attempts: 1 });
  assert.deepEqual(calls, ["opus"]);
});

test("retries 429 / 529 / 5xx on the same model, then succeeds", async () => {
  const { fn, calls } = scripted([apiErr(429), apiErr(529), "ok"]);
  const { o, waits } = opts();
  const r = await withFallback(["opus", "sonnet"], fn, o);
  assert.equal(r.model, "opus");
  assert.deepEqual(calls, ["opus", "opus", "opus"]);
  assert.equal(waits.length, 2);
});

test("falls back to the next model once retries run out, in order", async () => {
  const { fn, calls } = scripted([apiErr(503), apiErr(500), apiErr(502), "ok"]);
  const r = await withFallback(["opus", "sonnet"], fn, opts().o);
  assert.equal(r.model, "sonnet");
  assert.equal(r.attempts, 4);
  assert.deepEqual(calls, ["opus", "opus", "opus", "sonnet"]);
});

test("does not retry or fall back on 400 / 401 / 403", async () => {
  for (const status of [400, 401, 403, 404]) {
    const { fn, calls } = scripted([apiErr(status), "ok"]);
    await assert.rejects(withFallback(["opus", "sonnet"], fn, opts().o), (e) => e.status === status);
    assert.deepEqual(calls, ["opus"], `status ${status}`);
  }
});

test("a bad answer (e.g. JSON error thrown by the caller) is not retried", async () => {
  const { fn, calls } = scripted([new SyntaxError("Unexpected token")]);
  await assert.rejects(withFallback(["opus", "sonnet"], fn, opts().o), SyntaxError);
  assert.deepEqual(calls, ["opus"]);
});

test("a hung call times out, is aborted, and is retried", async () => {
  let aborted = 0;
  const calls = [];
  const fn = (model, signal) => {
    calls.push(model);
    if (calls.length === 1) return new Promise((_, rej) => signal.addEventListener("abort", () => { aborted++; rej(new Error("aborted")); }));
    return Promise.resolve("ok");
  };
  const r = await withFallback(["opus"], fn, opts({ timeoutMs: 30 }).o);
  assert.equal(r.result, "ok");
  assert.equal(aborted, 1);
  assert.deepEqual(calls, ["opus", "opus"]);
});

test("network errors are retried", async () => {
  const net = Object.assign(new Error("Connection error."), { name: "APIConnectionError" });
  const { fn, calls } = scripted([net, "ok"]);
  await withFallback(["opus"], fn, opts().o);
  assert.equal(calls.length, 2);
});

test("stops after every model is exhausted, with a clear error", async () => {
  const { fn, calls } = scripted(Array(6).fill(apiErr(529)));
  await assert.rejects(withFallback(["opus", "sonnet"], fn, opts().o), (e) => /unavailable right now \(6 tries/.test(e.message) && e.status === 529);
  assert.equal(calls.length, 6);
});

test("honours retry-after and retry-after-ms, capped by maxWaitMs", async () => {
  const { fn } = scripted([apiErr(429, { "retry-after": "7" }), apiErr(429, { "retry-after-ms": "250" }), "ok"]);
  const { o, waits } = opts();
  await withFallback(["opus"], fn, o);
  assert.deepEqual(waits, [7000, 250]);
  const capped = opts({ maxWaitMs: 2000 });
  await withFallback(["opus"], scripted([apiErr(429, { "retry-after": "600" }), "ok"]).fn, capped.o);
  assert.deepEqual(capped.waits, [2000]);
});

test("backoff grows exponentially with jitter and a cap", () => {
  const o = { baseMs: 1000, maxMs: 20000 };
  assert.equal(backoffMs(0, o, () => 0), 500);
  assert.equal(backoffMs(0, o, () => 1), 1000);
  assert.equal(backoffMs(3, o, () => 1), 8000);
  assert.equal(backoffMs(10, o, () => 1), 20000);
});

test("isRetryable / retryAfterMs helpers", () => {
  assert.ok(isRetryable(apiErr(529)) && isRetryable(apiErr(429)) && !isRetryable(apiErr(422)));
  assert.equal(retryAfterMs(apiErr(429, new Headers({ "retry-after": "3" }))), 3000);
  assert.equal(retryAfterMs(apiErr(429)), undefined);
});

// The real SDK against a local fake API: 529 twice on Opus, then Sonnet answers.
test("generator: Opus overloaded -> falls back to Sonnet through the real SDK", async () => {
  const seen = [];
  const draft = { title: "t", slides: [], reel: { hook: "h", hook_narration: "n", scenes: [], cta_narration: "c" }, ig_caption: "c", ig_hashtags: ["#a"], linkedin_text: "l", linkedin_doc_title: "d" };
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const { model } = JSON.parse(body);
      seen.push(model);
      if (model === "claude-opus-5-5") {
        res.writeHead(529, { "content-type": "application/json", "retry-after-ms": "5" });
        return res.end(JSON.stringify({ type: "error", error: { type: "overloaded_error", message: "Overloaded" } }));
      }
      const text = JSON.stringify(draft);
      const ev = (type, data) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
      res.writeHead(200, { "content-type": "text/event-stream" });
      res.end(
        ev("message_start", { message: { id: "m", type: "message", role: "assistant", model, content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 0 } } }) +
          ev("content_block_start", { index: 0, content_block: { type: "text", text: "" } }) +
          ev("content_block_delta", { index: 0, delta: { type: "text_delta", text } }) +
          ev("content_block_stop", { index: 0 }) +
          ev("message_delta", { delta: { stop_reason: "end_turn" }, usage: { output_tokens: 5 } }) +
          ev("message_stop", {})
      );
    });
  });
  await new Promise((r) => server.listen(0, r));
  Object.assign(process.env, {
    ANTHROPIC_API_KEY: "test-key",
    ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`,
    ANTHROPIC_MODEL: "claude-opus-5-5",
    ANTHROPIC_FALLBACK_MODELS: "claude-sonnet-5-5",
    ANTHROPIC_RETRIES: "1",
  });
  delete require.cache[require.resolve("../src/generator")];
  const log = console.log;
  console.log = quiet;
  try {
    const { generate } = require("../src/generator");
    const out = await generate({ topic: "What if bad data", key_points: "a\nb", pillar: "Data" }, null);
    assert.equal(out._model, "claude-sonnet-5-5");
    assert.deepEqual(seen, ["claude-opus-5-5", "claude-opus-5-5", "claude-sonnet-5-5"]);
  } finally {
    console.log = log;
    server.close();
  }
});
