# datawithanki Reel style: "Story world"

The house style for AI and data explainer Reels. The script writer (Claude) follows it, and the `story`
Reel template (`src/templates/reel-story.html`) draws it. Change this file to change every future Reel.

Learned from two strong reference Reels, a FASTag toll-plaza story about async payments and a request
travelling through a 3-tier cloud design. We copy how they *explain*, not how they look.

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

## 4. On-screen language
- **Headline** at the top of every scene, max 6 words, with one *accent* word: "Order hits the *queue*.",
  "Kitchen gets a *ticket*.".
- **Chapter kicker** above it: a step number + short zone, e.g. "02 · KITCHEN", "03 · QUEUE".
- **Info card** under the headline when a term is introduced: tiny label (the term in caps), bold title,
  1-2 short lines like "order -> ticket -> cook", "waits for nobody".
- **Big stamp words** for the 2-3 punch moments only: "2 SEC", "NOT A BUG", "WHAT IF?", "TRUSTED YOU".
  1-3 words, all caps, huge.
- **Boards** (lists) when the story has a list: a deny list, a menu, a set of rules, a recap.
- Karaoke captions at the bottom, 4-5 words at a time, the spoken word highlighted.
- **No progress bar** at the top. Nothing that shows how much of the video is left.

## 5. Visual language (our own look)
- A small **isometric 3D world** that builds up as the story moves: each stop of the journey is a place
  (customer, phone, restaurant, kitchen, queue, bank, server, database, gate, AI brain...).
- **One traveller** moves along a glowing path between the places: a small glowing cube with a 1-word label
  (ORDER, QUERY, REQUEST, TICKET). The camera glides with it, so the viewer always knows where we are.
- **Something changes every 2-3 seconds.** The camera cuts to a new angle on every spoken phrase (close-up,
  orbit left/right, low angle, high angle, follow the traveller), then slowly pushes in; each cut lands with a
  small pulse and sparks on the place. Places live: smoke from the kitchen, blinking server lights, tickets
  flying in from the previous stop. A place can be "down" (greys out, tickets pile up) or "busy" (shakes).
  Stamp words pop in, hold about 2 seconds, and leave. Write narration in short phrases so the cuts have beats.
- Places appear when the story reaches them and stay, so at the end the whole system is visible.
  The final scene pulls the camera back to show the full world: the recap is the picture itself.
- datawithanki colours: the brand theme (light cream world by default, `night` theme for dark navy),
  accent green + violet, warm orange path. Soft shadows, rounded shapes, calm motion; no flashy glitches.
- Handle small at the top left, series name small at the top right.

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
