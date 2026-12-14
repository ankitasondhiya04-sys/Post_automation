// Reliable Claude calls: a timeout on every attempt, retries with backoff for
// temporary errors (429, 5xx, 529 overloaded, network), then the next model.
// Errors that retrying cannot fix (400, 401, 403, 404, bad output) stop at once.
const RETRYABLE = new Set([408, 409, 429, 500, 502, 503, 504, 529]);

function isRetryable(err) {
  if (!err) return false;
  if (err.name === "AbortError" || err.name === "APIUserAbortError") return false; // we gave up on purpose
  if (err.timedOut) return true;
  const status = err.status ?? err.statusCode;
  if (typeof status === "number") return RETRYABLE.has(status);
  // no HTTP status: a connection reset, DNS failure, socket hang up, SDK timeout
  return /connection|timeout|timed out|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|socket|network|fetch failed/i.test(`${err.name} ${err.message} ${err.code || ""}`);
}

// milliseconds the server asked us to wait, if it said
function retryAfterMs(err) {
  const h = err?.headers;
  const get = (k) => (h ? (typeof h.get === "function" ? h.get(k) : h[k]) : undefined);
  const ms = Number(get("retry-after-ms"));
  if (ms > 0) return ms;
  const v = get("retry-after");
  if (v == null || v === "") return undefined;
  const s = Number(v);
  if (!Number.isNaN(s)) return Math.max(0, s * 1000);
  const at = Date.parse(v);
  return Number.isNaN(at) ? undefined : Math.max(0, at - Date.now());
}

function backoffMs(attempt, { baseMs, maxMs }, random = Math.random) {
  const cap = Math.min(maxMs, baseMs * 2 ** attempt);
  return Math.round(cap / 2 + random() * (cap / 2)); // "equal jitter"
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function withTimeout(fn, ms) {
  const ctrl = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      // report the timeout first, then cancel the request, so the abort error can't win the race
      reject(Object.assign(new Error(`timed out after ${Math.round(ms / 1000)} s`), { timedOut: true }));
      ctrl.abort();
    }, ms);
  });
  return Promise.race([fn(ctrl.signal), timeout]).finally(() => clearTimeout(timer));
}

/**
 * Run `call(model, signal)` on each model in order until one succeeds.
 * opts: retries (extra tries per model), timeoutMs, baseMs, maxMs, maxWaitMs (cap on retry-after),
 *       log(line), sleep (for tests).
 * Resolves to { result, model, attempts }.
 */
async function withFallback(models, call, opts = {}) {
  const o = { retries: 2, timeoutMs: 180000, baseMs: 1000, maxMs: 20000, maxWaitMs: 60000, log: console.log, sleep, random: Math.random, ...opts };
  const list = [...new Set(models.filter(Boolean))];
  if (!list.length) throw new Error("No model configured.");
  const tried = [];
  let lastErr;
  for (const [mi, model] of list.entries()) {
    for (let attempt = 0; attempt <= o.retries; attempt++) {
      try {
        const result = await withTimeout((signal) => call(model, signal), o.timeoutMs);
        if (mi > 0 || attempt > 0) o.log(`[llm] answered by ${model} (model ${mi + 1}/${list.length}, try ${attempt + 1})`);
        return { result, model, attempts: tried.length + 1 };
      } catch (err) {
        lastErr = err;
        tried.push(`${model}: ${short(err)}`);
        if (!isRetryable(err)) {
          o.log(`[llm] ${model} failed, not retryable: ${short(err)}`);
          throw err;
        }
        if (attempt < o.retries) {
          const wait = Math.min(o.maxWaitMs, retryAfterMs(err) ?? backoffMs(attempt, o, o.random));
          o.log(`[llm] ${model} ${short(err)}; retry ${attempt + 1}/${o.retries} in ${(wait / 1000).toFixed(1)} s`);
          await o.sleep(wait);
        }
      }
    }
    if (mi < list.length - 1) o.log(`[llm] ${model} still failing after ${o.retries + 1} tries; falling back to ${list[mi + 1]}`);
  }
  const e = new Error(`Claude is unavailable right now (${tried.length} tries over ${list.join(", ")}). Last error: ${short(lastErr)}. Try again in a few minutes.`);
  e.cause = lastErr;
  e.status = lastErr?.status;
  throw e;
}

// status + message only: never the prompt or the key
function short(err) {
  const status = err?.status ? `${err.status} ` : "";
  return `${status}${String(err?.message || err).split("\n")[0].slice(0, 160)}`;
}

module.exports = { withFallback, isRetryable, retryAfterMs, backoffMs };
