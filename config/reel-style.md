# datawithanki Reel style: "Story world"

The house style for every @datawithanki Reel. The script writer (Claude) reads this file for every
Reel, and the `story` template (`src/templates/reel-story.html`) draws it. Change this file to change
every future Reel. The aim: anyone scrolling should know it's a datawithanki Reel within one second,
whatever the topic.

The look comes from a reference Reel about FASTag and async payments: a toll plaza in a dusk 3D world,
filmed with many cuts and big bold words. We build that kind of look with our own world, brand and
words, never its names, logos or signs. What each Reel is about is set in `config/domains.json`
(System Design, FDE, Data Engineering, AI & Agents, SQL & Analytics, Career).

---

## 0. The signature (the same in every Reel, whatever the topic)
These never change from one Reel to the next. They are what makes the series look like a series.

| Element | Always |
|---|---|
| World | One lit 3D city world, chosen to fit the topic (section 5c): a street, a railway, a river or an assembly line |
| Traveller | One white traveller carrying one glowing orange piece of cargo with a 1-word tag (ORDER, REQUEST, QUERY...) |
| Stops | One building per stop, on alternating sides of the route, with a big upright lit sign |
| Words | Big white bold capitals in the lower third, with one accent word in yellow |
| Naming a term | Small yellow "THIS IS CALLED" above the term in big yellow capitals |
| Punch moments | Black sign chips with a white border, 1-3 words ("WAIT, WHAT?", "NOT A BUG") |
| Top of frame | Two small mono chips: series on the left, @datawithanki on the right. No progress bar |
| Pace | A new camera shot on every spoken phrase, about every 2-3 seconds |
| Ending | The camera rises over the whole route, the frame darkens, "This is @datawithanki" |
| Sound | Ankita's voice in one take, a slow soft music bed, one low hit on the first line. No whooshes |
| Length | As long as the topic needs (section 2b): about 30-40 s for one simple idea, 45-60 s for most, up to 90 s for a deep one. ONE topic |

### Exact values (used by the template; keep them when editing it)
- **Colours**
  - sky: #0B1233 → #1E2A66 → #4A3F86 → #B5708A → horizon #F2A06B;
  - fog: #3B3561;
  - accent yellow (words, terms, list highlight): #FFC53D;
  - "bad" red: #FF5A5F;
  - traveller tag and parcel: #FF8A3D;
  - text: white;
  - sign chips and boards: #0B0F1E with a white border;
  - cards: #FBFAF6.
- **Type**
  - headlines: Inter Display 900, uppercase, tight letter-spacing;
  - chips and code: JetBrains Mono;
  - Hindi: Noto Sans Devanagari, the same weights.
- **Sizes** (on a 1080×1920 frame)

  | Text | Size |
  |---|---|
  | Lower-third headline | 118 px (92 px when long) |
  | "THIS IS CALLED" | 28 px |
  | Sub-line | 36 px |
  | Sign chip | 64 px |
  | Card row | 38 px |
  | Board row | 34 px |
  | End card | 96 px |
  | Top chips | 22 px |
- **Positions**
  - lower third: 62 px from the left, 150 px from the right, its bottom 430 px above the frame's bottom edge;
  - card: centred at (470, 470);
  - board: centred at (500, 660);
  - end card: top at 640 px, centred.
- **Safe area**: nothing in the bottom 380 px (Instagram caption) or the right 150 px (buttons).
- **Timing**
  - cuts at least 1.8 s apart, with an extra cut if a phrase runs past 2.6 s;
  - no cut in a scene's last 1.1 s;
  - words appear on the cut in 0.18 s;
  - sign chips hold about 2.2 s;
  - the van drives 2.2 s between stops.
- **Camera**
  - lens: 42° (36° for sign shots);
  - shots: chase, aerial, side, front, sign, wide, low; the opening shot is the approach;
  - inside a shot the camera only pushes in slowly;
  - no handheld shake, no tilt.

---

## 1. The idea in one line
Every concept is told as **one everyday journey** that the viewer already knows: an order at a
restaurant, a car at a toll, a parcel at a courier hub, a patient at a clinic, a student in a library.
The technical idea is the hidden machinery behind that journey. We follow ONE thing (the order, the
car, the request, the question) from start to finish, and every stop on the way teaches one piece.

**One topic per Reel.** Each Reel explains ONE concept (a queue, a cache, an embedding), never a bundle.
If the key points hold more ideas, keep the one that answers the opening paradox and save the rest for
a "Part 2" Reel. Say so in the comment question: "Part 2: what if the same order comes twice?".

## 1b. Domains: which journey, traveller and stops suit each one
The domain comes from `config/domains.json`, which also lists everyday journeys that suit it. Use one
of them, or a better one. Stops are `place` kinds the template can draw.

| Domain | Good journeys | Traveller tag | Typical stops (place kinds) |
|---|---|---|---|
| System Design | restaurant order, toll plaza, courier hub, railway station, bank token queue | ORDER, REQUEST, CAR | phone, shop, queue, kitchen, server, cache, database, gate, bank |
| FDE (Forward Deployed Engineering) | an engineer visiting a client's factory, a doctor's house call, a tailor's fitting | DEMO, FIX, BUILD | laptop, shop (client office), warehouse, database, shield (security), chart |
| Data Engineering | water from reservoir to tap, a courier sorting hub, a factory line, a library | DATA, FILE, ROW | warehouse, kitchen (transform), queue, database, chart |
| AI & Agents | a library question, a personal assistant's errands, a detective's clues, a new employee | QUESTION, PROMPT, TASK | person, doc, database (vector store), brain (model), robot (agent), shield |
| SQL & Analytics | a class register, a shopkeeper's day, a cricket scorecard | QUERY | database, doc, chart, shop |
| Career & Interviews | an interview day, a team picking its eleven | YOU, CV | person, shop (company), doc, chart |

Rules across domains:
- The journey must be Indian-everyday and visual: something you can SEE moving from stop to stop.
- The same metaphor holds for the whole Reel. Never switch worlds halfway.
- Name real tools (Kafka, dbt, MCP) only if they are in the key points, and only after the plain-words
  explanation.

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

## 2b. Length: the topic decides
Ankita picks Auto, Short, Standard or Long in Reel Studio. With Auto, pick the shortest one that tells
the whole story, and never pad.

| Length | Scenes | Narration | Seconds | Use it for |
|---|---|---|---|---|
| Short | 4-5 | about 80-110 words | 30-40 | one simple idea or a single fact (what a primary key is) |
| Standard | 6-8 | about 130-170 words | 45-60 | most topics: one concept with a few steps |
| Long | 9-11 | about 200-260 words | 70-90 | only when every key point is a step the viewer needs (a whole pipeline, a system design walk-through) |

A Short Reel keeps the hook, one stop, the memorable line and the question (it drops the naive way and
the twist). A Long Reel adds stops, never filler: each extra scene is a new stop or a step of the same idea.

### The Reel second by second (Standard, about 55 s)

| Time | Beat | On screen |
|---|---|---|
| 0-3 s | Everyday scene (the hook) | Approach shot to the first stop, big words, one low hit |
| 3-8 s | Paradox | Sign chip "WAIT, WHAT?" |
| 8-13 s | Not a bug, a design | Sign chip "NOT A BUG" |
| 13-20 s | The naive way breaks | A stop goes "busy": cars stuck |
| 20-40 s | The journey, 3-5 stops | The van drives, "THIS IS CALLED ..." at the key stop, a card or board |
| 40-48 s | Twist | A stop goes "down", sign chip "WHAT IF?" |
| 48-53 s | Memorable line | A wide shot, the accent word in yellow |
| 53-58 s | Comment question + Part 2 | Pull-up into the sky, end card |

## 3. Voice and pacing
- Talk like Ankita explaining to a friend over chai: short sentences, contractions, "see", "now",
  "here's the thing", rhetorical questions. Hindi Reels: everyday Hinglish words written in Devanagari.
- About 3 words a second. Each scene is 1-3 short sentences (10-30 words), written in short phrases of
  4-10 words so every camera cut has a beat.
- Use delivery cues sparingly: [curious] for the paradox, [serious] for the pain, [pause] before a reveal,
  [excited] for the fix. The voice is ONE continuous take, so scenes flow into each other like speech.
- Leave a beat of silence only before big reveals ("[pause]"), not at every scene change.
- Numbers only if they are in Ankita's key points. Never invent a statistic, a company or a quote.

## 4. On-screen language
- **Big lower-third words**, bold, all caps, white with one yellow accent word, bottom-left: the scene's
  headline ("WHAT IF THE APP *WAITED*?"). When a concept is named, a small "THIS IS CALLED" sits above
  the term in big yellow ("QUEUE"), with the headline small under it. This is the main text of every scene.
  Headlines are 2-6 words.
- **Black sign chips** standing in the world over the building, white bold text in a white-bordered black
  box: "WAIT, WHAT?", "STUCK", "NOT A BUG". 1-3 words, for 2-3 punch moments; they appear, hold ~2 s, leave.
- **A white card** in the world for a record or ticket: the place's name as the label, 1-2 short rows
  ("order → ticket → line"). Real words only.
- **A dark board** for lists (a deny list, rules, a recap), the current row lit in yellow.
- Small mono chips at the very top: series on the left, handle on the right.
- **No progress bar** at the top. No karaoke captions: the big words carry the scene.

## 5. Visual language
- A **full-frame 3D world** (the street at dusk shown here; the other worlds in section 5c): deep indigo sky fading to a warm orange horizon, a lit city
  skyline, a road with lane dashes, yellow-and-black kerbs, paved sidewalks, warm street lamps on the
  central divider, trees. Nothing flat or empty: every frame is the world.
- **One building per stop** of the story, on alternating sides of the road, with a big lit sign
  (KITCHEN, ORDER LINE, BANK) and lit windows. What it is sits in front: a queue belt, server racks,
  a barrier, a phone stand. The whole street is there from the first frame.
- **One traveller**: the white van with the glowing parcel and its 1-word tag. It drives from stop to
  stop; the camera follows it while it drives.
- **Something changes every 2-3 seconds**: the camera cuts to a new shot on every spoken phrase
  (behind the van, from above, from the sidewalk, at the sign, from the front, wide, low), then slowly
  pushes in. Places live: kitchen smoke, blinking server lights, items moving on the queue belt.
  A stop can be "down" (lights off, greyed out) or "busy" (a line of cars stuck ahead of the van).
- The end pulls up into the sky over the whole road, with the brand card.
- Our own brand and words: never copy another creator's names, logos or sign text.

## 5c. Worlds: similar, never the same
Every Reel keeps the signature (section 0), but the world it is filmed in fits the topic, and the details
change from Reel to Reel. Pick the world (reel.world) whose picture matches the idea:

| World | Traveller | Sky | Fits topics like |
|---|---|---|---|
| street | a white van with a glowing parcel on the roof | dusk | orders, requests, APIs, payments, tolls, logins, caching |
| rail | a white train pulling a wagon with a glowing container | night | pipelines, streaming, Kafka, schedules, ETL, job queues |
| river | a white boat with a glowing cargo box | sunrise | data flowing, lakes, sync, replication, CDC, ingestion |
| factory | a glowing crate riding a conveyor belt | neon | transforms, cleaning, batch jobs, model training, embeddings |

- The stops are the same place kinds in every world (kitchen, queue, database, bank...), standing beside
  the road, the platform, the river bank or the belt.
- "Busy" means a line of others ahead of the traveller in every world: cars, trains, boats or crates.
- Each Reel also gets its own skyline, trees, building heights and lit windows (seeded from its words),
  so two Reels in the same world still look different. The same script always gives the same picture.
- If no world is given, the app guesses one from the topic's words; when nothing fits, it uses the street.

## 5b. Editor's rules (what a viewer should never see)
- Every sign is upright, faces the oncoming van and reads from both directions. No pole, lamp or tree
  crosses a sign.
- Things are what they look like: a phone is a phone on the sidewalk, not a building called "phone".
- The world is there from the start: nothing pops out of the ground, nothing floats in mid-air
  (no confetti, no flying slabs, awnings fixed to walls).
- Shots are level (no tilt), never look steeply up, keep the subject fully in frame, and stay on one side
  of the road for a stop (180-degree rule). Never cut between two near-identical framings (jump cut).
- Cuts land on spoken phrases, never in the last second of a scene. Words change on the cut: no fade-outs
  that ghost over the next shot.
- Words stay in Instagram's safe area: nothing in the bottom 380 px (caption) or the right 150 px (buttons).
- No internal labels on screen (chapter names like PROBLEM / RECAP). Cards show real words, not placeholders.
- The traveller stays in its lane, track or belt; the ones stuck in line stand ahead of it, never between
  it and the camera. Nothing stands in the water or on the tracks.
- Soft lamp glow, not glare; far windows are window-sized.
- A darkened, centred end card, big enough to read.

## 6. Sound
- Ankita's voice (ElevenLabs clone: Ankita for English, Anki for Hindi) in one continuous take, cut
  between scenes in the middle of the natural pause. No added silence between scenes.
- Slow, soft background music under the voice. One low hit on the opening line only.
- No whooshes or transition sounds.

## 7. Checklist before a Reel goes out
- [ ] Looks like the series: a lit 3D world that fits the topic, one white traveller, big lower-third words, yellow accent, end card
- [ ] Opens on an everyday moment, not a question or an interview line
- [ ] One traveller, one journey that suits the domain, every scene is a stop on it
- [ ] Every term is explained in plain words before it's named; max 2 terms
- [ ] Has a twist / edge case and one memorable closing line
- [ ] Ends with a specific comment question (and Part 2 if ideas were left out)
- [ ] All facts and numbers come from Ankita's key points
- [ ] ONE topic; the length fits it (section 2b), about 3 words a second
- [ ] Signs readable and uncovered, words inside the safe area, no jump cuts
