const test = require("node:test");
const assert = require("node:assert/strict");
const { boundaries, phrasesOf } = require("../src/voiceover");

// fake transcript: one word every 0.4 s, a 0.6 s pause after each sentence
function transcript(text) {
  let t = 0;
  return text.split(/\s+/).map((w) => {
    const word = { w, start: t, end: t + 0.3 };
    t += /[.?!]$/.test(w) ? 0.9 : 0.4;
    return word;
  });
}

test("finds where each scene's narration starts in the recording", () => {
  const words = transcript("Hi, I'm Anki. Most people think AI is magic. It's not. Imagine this. You order food.");
  const narr = ["[curious] Hi, I'm Anki.", "Most people think AI is magic. It's not.", "[serious] Imagine this. You order food.", ""];
  assert.deepEqual(boundaries(words, narr), [0, 3, 11, 16]); // "Most" is word 3, "Imagine" word 11, the silent CTA starts at the end
});

test("copes when the recording doesn't match the script word for word", () => {
  // the speaker added "so" and dropped "really"
  const words = transcript("So hi, I'm Anki. Most people think AI is magic. Imagine this. You order food.");
  const narr = ["Hi, I'm Anki.", "Most people really think AI is magic.", "Imagine this. You order food."];
  const b = boundaries(words, narr);
  assert.equal(words[b[1]].w, "Most");
  assert.equal(words[b[2]].w, "Imagine");
});

test("works for Hindi (Devanagari) too", () => {
  const words = transcript("एक सीन सोचो। एजेंट काम करता है। तो चार रूल्स।");
  const narr = ["[serious] एक सीन सोचो।", "एजेंट काम करता है।", "तो चार रूल्स।"];
  assert.deepEqual(boundaries(words, narr), [0, 3, 7]);
});

test("caption phrases split at punctuation and pauses, relative to the clip start", () => {
  const ws = [
    { w: "Here's", start: 10.0, end: 10.3 }, { w: "the", start: 10.3, end: 10.4 }, { w: "thing.", start: 10.4, end: 10.8 },
    { w: "Most", start: 11.5, end: 11.7 }, { w: "people", start: 11.7, end: 12.0 },
  ];
  const ph = phrasesOf(ws, 9.9);
  assert.equal(ph.length, 2);
  assert.equal(ph[0].text, "Here's the thing.");
  assert.ok(Math.abs(ph[0].start - 0.1) < 1e-9 && Math.abs(ph[1].end - 2.1) < 1e-9);
});
