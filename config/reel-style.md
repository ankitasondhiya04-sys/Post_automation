# datawithanki Reel style: "Story world"

The house style for AI and data explainer Reels. The script writer (Claude) follows it, and the `story`
Reel template (`src/templates/reel-story.html`) draws it. Change this file to change every future Reel.

Learned from two strong reference Reels, a FASTag toll-plaza story about async payments and a request
travelling through a 3-tier cloud design. The toll-plaza Reel is the main reference for the visuals
(a dusk 3D world filmed with many cuts, big bold words); we build that kind of look with our own
world, brand and words, never its names, logos or signs.

## 1. The idea in one line
Every concept is told as **one everyday journey** that the viewer already knows: an order at a restaurant,
a car at a toll, a parcel at a courier hub, a patient at a clinic, a student in a library. The technical idea
is the hidden machinery behind that journey. We follow ONE thing (the order, the car, the request, the
question) from start to finish, and every stop on the way teaches one piece.

**One topic per Reel.** Each Reel explains ONE concept (a queue, a cache, an embedding), never a
bundle. If the key points hold more ideas, keep the one that answers the opening paradox and save the
rest for a "Part 2" Reel (say so in the comment question: "Part 2: what if the same order comes twice?").
Short beats long: 45-60 seconds, 6-8 scenes.

## 2. Story structure (in this order)
1. **Everyday scene, not a question.** Open on a concrete moment the viewer has lived:
   "You tap 'Place order'. Two seconds later, the restaurant already knows." Never open with
   "Interviewer asked...", "What is X?", a greeting, or "In this video".
2. **The paradox.** One line that makes the everyday thing strange:
   "But the kitchen never saw your payment. So how does it trust you?" This is the curiosity gap.
3. **"Not a bug, it's a design."** Reassure that there's a clever reason, and say who cares about it
   (interviews, real jobs). The interview angle comes here, never as the opener.
4. **The naive way, and why it breaks.** "If the kitchen waited for the bank... on a busy night the whole
   queue would stop." The viewer should feel the pain before the fix.
5. **The journey, stop by stop.** Follow the one thing through 3-5 stops. Each stop shows one side of
   the same concept: what happens here, in plain words, THEN its real name: "This is called a queue."
   Intuition first, jargon second. Max 2 named terms per Reel (the concept + at most one helper word).
6. **The twist / edge case.** "Now the fun part. What if the kitchen shuts for an hour?" One surprising
   consequence of the SAME concept, told with the same story. A twist that needs a new concept is Part 2.
7. **The memorable line.** One sentence that re-frames the whole thing:
   "The toll never took your money. It just checked a list and trusted you."
8. **Comment question.** A specific, easy question people can answer from their own life
   ("When does your FASTag SMS come: at the toll, or at home?"), plus save / send to a friend.

## 3. Voice and pacing
- Talk like Ankita explaining to a friend over chai: short sentences, contractions, "see", "now",
  "here's the thing", rhetorical questions. Hindi Reels: everyday Hinglish words written in Devanagari.
- About 3 words a second. Each scene is 1-3 short sentences (10-30 words).
- Use delivery cues sparingly: [curious] for the paradox, [serious] for the pain, [pause] before a reveal,
  [excited] for the fix. The voice is ONE continuous take, so scenes flow into each other like speech.
- Leave a beat of silence only before big reveals ("[pause]"), not at every scene change.
- Numbers only if they are in Ankita's key points. Never invent a statistic, a company or a quote.

## 4. On-screen language (main reference: the toll-plaza Reel)
- **Big lower-third words**, bold, all caps, white with one yellow accent word, bottom-left: the scene's
  headline ("WHAT IF THE APP *WAITED*?"), or, when a concept is named, a small "THIS IS CALLED" above the
  term in big yellow ("QUEUE") with the headline small under it. This is the main text of every scene.
- **Black sign chips** standing in the world over the building, white bold text in a white-bordered black
  box: "WAIT, WHAT?", "STUCK", "NOT A BUG". 1-3 words, for 2-3 punch moments; they pop in, hold ~2 s, leave.
- **A white card** floating in the world for a record or ticket: tiny label, 1-2 short rows
  ("order -> ticket -> line").
- **A dark board** for lists (a deny list, rules, a recap), the current row lit in yellow.
- Small mono chips at the very top: series on the left, handle on the right.
- **No progress bar** at the top. No karaoke captions: the big words carry the scene.

## 5. Visual language
- A **full-frame 3D street world at dusk**: deep indigo sky fading to a warm orange horizon, a lit city
  skyline, a road with lane dashes, yellow-and-black kerbs, paved sidewalks, warm street lamps, trees.
  Nothing flat or empty: every frame is the world.
- **One building per stop** of the story, on alternating sides of the road, with a big lit sign
  (KITCHEN, ORDER LINE, BANK) and lit windows; what it is sits in front (a queue belt, server racks,
  a barrier, a phone stand). Buildings appear when the story reaches them and stay.
- **One traveller**: a small white van carrying a glowing parcel with a 1-word tag (ORDER, REQUEST,
  QUERY). It drives from stop to stop; the camera follows it while it drives.
- **Something changes every 2-3 seconds**: the camera cuts to a new shot on every spoken phrase
  (behind the van, from above, from the sidewalk, at the sign, from the front, wide, low), then slowly
  pushes in. Places live: kitchen smoke, blinking server lights, tickets flying in from the previous stop.
  A stop can be "down" (lights off, greyed, tickets pile up) or "busy" (a line of cars stuck behind).
- The end pulls up into the sky over the whole road, with a short brand card ("This is @datawithanki").
- Our own brand and words: never copy another creator's names, logos or sign text.
- Write narration in short phrases so every cut has a beat.

## 5b. Editor's rules (what a viewer should never see)
- Every sign is upright and faces the camera's side of the road; it is readable from both directions.
- Things are what they look like: a phone is a phone on the sidewalk, not a building called "phone".
- The world is there from the start: nothing pops out of the ground, nothing floats in mid-air
  (no confetti, no flying slabs, awnings fixed to walls).
- Shots are level (no tilt), never look steeply up, keep the subject fully in frame, and stay on one side
  of the road for a stop (180-degree rule). Never cut between two near-identical framings (jump cut).
- Cuts land on spoken phrases, never in the last second of a scene. Words change on the cut: no fade-outs
  that ghost over the next shot.
- Words stay in Instagram's safe area: nothing in the bottom ~380 px (caption) or the right ~150 px (buttons).
- No internal labels on screen (chapter names like PROBLEM / RECAP). Cards show real words, not placeholders.
- The van stays in its lane. Soft lamp glow, not glare; far windows are window-sized.
- A darkened, centred end card, big enough to read.

## 6. Sound
- Ankita's voice (ElevenLabs clone: Ankita for English, Anki for Hindi) in one continuous take.
- Slow, soft background music under the voice. One low hit on the opening line only.
- No whooshes or transition sounds.

## 7. Checklist before a Reel goes out
- [ ] Opens on an everyday moment, not a question or an interview line
- [ ] One traveller, one journey, every scene is a stop on it
- [ ] Every term is explained in plain words before it's named
- [ ] Has a twist / edge case and one memorable closing line
- [ ] Ends with a specific comment question
- [ ] All facts and numbers come from Ankita's key points
- [ ] ONE topic; 45-60 seconds, 6-8 scenes, about 3 words a second; extra ideas saved for Part 2
