# datawithanki Studio

Post automation for the **@datawithanki** Data & AI channel.

You add a **topic, your key points and a time** (or a whole **content calendar CSV**) → **Claude writes the post**: a narrated **Reel** script, carousel slides, Instagram caption and LinkedIn text → the app **renders a cinematic Reel with a voice-over** (and/or the slides) → you **watch it, edit or regenerate, then approve** → it is **published automatically at that time** to Instagram (Reel and/or carousel) and LinkedIn (PDF document post).

Nothing is ever published without your approval, and any edit after approval sends the post back for approval.

```
 topic + key points + time + offer
            │
            ▼
   Claude drafts slides + captions  ──►  renderer makes 1080×1350 JPEGs + PDF
            │
            ▼
   You review in the Studio  ──  edit / "make the hook punchier" / approve
            │
            ▼
   Scheduler (every minute)  ──►  Instagram carousel  +  LinkedIn PDF post
```

## Reel Studio: trending AI + data Reels and posts (http://localhost:3000/reels)

A focused page for making content fast:

1. **Trending in AI & data**: Claude searches the web for this week's AI and data news and suggests 8 Reel ideas, each with why it's trending, a hook, key points and source links (needs `ANTHROPIC_API_KEY`; saved for 12 h, **Refresh** searches again; add a focus like "AI agents"). Without a key you get evergreen ideas, clearly marked.
2. **Make it** (or **Edit first** to change the points). Pick **Reel + post** (default), **Reel** or **Post** (carousel: Instagram carousel + LinkedIn PDF), and **English** (default), **Hindi** or **Both**.
3. The Reel is the story style (see `config/reel-style.md`), read by your ElevenLabs clone in one take ("Ankita" for English, "Anki" for Hindi; set `ELEVENLABS_VOICE_ID` / `_HI`). Captions follow the exact word timings.
4. Review: play the Reel, swipe the slides, read the caption. **Redo with feedback**, **+ Hindi/English version**, **My voice** (upload your own recording), **⬇ MP4 / PDF**, then **Approve**. Nothing is published without approval (and nothing at all while `DRY_RUN=true`).

**Domains.** The buttons above the trending list (System Design, FDE, Data Engineering, AI & Agents, SQL & Analytics…) come from `config/domains.json`. Each domain says what to search the web for, which everyday stories suit it, and has ready ideas for when there is no API key. Switch one off with `"enabled": false`, or copy a block to add your own. The look of every Reel is fixed in `config/reel-style.md`.

**⚡ Auto: top trending** makes the most timely idea you haven't made yet. With "All" selected, the domains take turns day by day. To have it happen every day, set `AUTO_REEL_TIME=09:30` (optionally `AUTO_REEL_DOMAINS=fde,system-design`) (and `AUTO_REEL_LANGUAGE`, `AUTO_POST_FORMAT`): each morning a fresh Reel + post is waiting for your approval. From a terminal or cron: `npm run reel:make -- --trending [--domain fde] [--lang both] [--focus "AI agents"] [--wait]`, or `--topic "What is RAG?" --points "one; two; three"`.

**Get this version first:** Reel Studio is on the branch `claude/charming-bohr-oil66s` (not `main` yet): `git fetch && git checkout claude/charming-bohr-oil66s`.

**Start it by double-clicking** `Reel Studio.command` (Mac) or `Reel Studio.bat` (Windows): it installs everything the first time, starts the app and opens Reel Studio in your browser. (Mac: if it says it can't be opened, right-click it > Open once.)

## Reels: voice-over + cinematic animation (the main Instagram format)

Every new post is a **Reel** by default (pick *Reel + carousel* or *Carousel* per post). Claude writes it like a short explainer film:

- a **"What if…" hook** in the first 2 seconds that opens a curiosity gap, a **re-hook** halfway ("But here's the part nobody tells you…"), the payoff at the end, then your CTA;
- **narration** for every scene, in your voice and your key points only (no invented facts);
- on-screen headlines plus an **animated graphic** for each scene: data pipeline, node network, table, growing chart, stacked layers, comparison cards, or a code terminal that types itself.

The renderer (`src/reel.js` + `src/templates/reel.html`) turns that into a 1080×1920 MP4 for Instagram. It times each scene to the voice, shows **word-by-word captions**, and mixes in the narration plus sound design.

| Reel style (per post, default `REEL_STYLE`) | What you get |
|---|---|
| `story` (default) | **one everyday journey, filmed like a short 3D film**: a dusk street world (road, street lamps, city skyline, one lit building per stop): it opens on a moment you know (an order, a toll, a parcel), not an interview question, and follows one traveller (a van carrying the ORDER / REQUEST) from stop to stop; the camera cuts to a new shot on every spoken phrase. Each stop explains one idea in plain words, then names it ("THIS IS CALLED a queue"), with big bold lower-third words, black sign chips for the punch moments, white cards and dark list boards in the world, and no progress bar; the last scene pulls back to show the whole system. It is filmed in one of four worlds that fits the topic: a **street** (a van: orders, APIs, payments), a **railway** (a train: pipelines, streaming, Kafka), a **river** (a boat: data flow, lakes, sync) or an **assembly line** (a crate on a belt: transforms, batch, training); every Reel also gets its own skyline and buildings, so Reels look alike but never the same. **Length** follows the topic (Auto, or pick Short ~35 s / Standard ~55 s / Long ~80 s in Reel Studio or `--length` on `reel:make`). The rules are in `config/reel-style.md` (edit it to change every future Reel). Sample: `samples/food-order-queue.story.json` |
| `explainer` | an **interactive diagram that builds step by step**, like a system-design breakdown: a chapter label on screen (QUESTION → PROBLEM → SOLUTION → HOW → RECAP), a row of steps that lights up (e.g. Embed → Store → Search), a **"THIS IS CALLED …"** card when a concept is named, and karaoke captions. Claude picks a diagram per scene: a question in a chat bubble, a container overflowing its limit, a document cut into chunks, items turned into vectors and stored, a query finding its nearest matches, numbered steps, an acronym reveal, wrong-vs-right columns, before → after numbers, a checklist, a big statement, or code typing. It ends on an open question so people comment. Sample: `samples/semantic-search.explainer.json` (+ `.hi.json`) |
| `cinematic` | slow camera push-ins, film grain, vignette, light sweep + whoosh on every cut, low hit on the hook |
| `film` | real 3D scenes (three.js): a data city, a glitching table, customer cards, a lineage path the camera flies back along, a quality gate; fog, glow, dust, 24 fps. About 1.5× slower to render |
| `minimal` | flat background, hairline grid, calm motion, no effects |

**Voice** (`VOICE_PROVIDER`, picked automatically if empty):

| Voice | Quality | Cost | Setup |
|---|---|---|---|
| **ElevenLabs** | most realistic, expressive storyteller | paid plan | `ELEVENLABS_API_KEY` + `ELEVENLABS_VOICE_ID`. Default voice is "Rachel" (female). Best: pick an **Indian-English female voice** in the Voice Library, or **clone your own voice**, so every Reel sounds like you. |
| **Piper** | clear, a bit synthetic | free, offline | `npm run setup:voice` (female "lessac" voice + female Hindi "priyamvada" voice). Other voices: `VOICE=en_GB-alba-medium npm run setup:voice` |
| none | captions + sound only | free | – |

### Your own voice (or your ElevenLabs voice clone)

On any Reel post, open **Your voice-over**: copy the **Script to record**, read it yourself or paste it into ElevenLabs (Eleven v3, your cloned voice; the `[tags]` become delivery), and upload the audio (mp3, wav, m4a…). The app transcribes it with word timings (`scripts/transcribe.py`, faster-whisper, runs locally), cuts the scenes where each part of the script starts, and times the captions to your actual words. Small differences from the script are fine. Setup once: `pip install faster-whisper` in the voice venv (`data/voices/venv/bin/pip install faster-whisper`). Uploaded files stay in `data/voiceovers/` and are never served publicly.

### Hindi and English

Pick **English**, **Hindi (हिंदी)** or **Both** per post (or a `language` column of `en`, `hi` or `both` in the calendar). Hindi means:

- Claude writes the Reel the way Indian tech creators talk: everyday Hindi with the English tech words people actually say (data, AI, pipeline);
- a **female Hindi voice** reads it: Piper "priyamvada", downloaded by `npm run setup:voice`, or your ElevenLabs voice (`eleven_v3` speaks Hindi; set `ELEVENLABS_VOICE_ID_HI` for a different Hindi voice);
- Devanagari headlines and captions (Noto Sans Devanagari, bundled) and a Hindi CTA ("ROADMAP कमेंट करो"; the keyword stays in English);
- the Instagram caption is in Hindi. LinkedIn stays in English.

**Both** creates two separate posts, so you can approve and schedule each one on its own. Try it: `node src/reel.js samples/ai-agent-bad-data.hi.json data/out` (or `.en.json`).

Optional: put royalty-free music you have the rights to at `config/reel-music.mp3`. It plays quietly under the voice. (The Instagram API can't attach songs from Instagram's music library.)

Try it: `npm run render:reel` renders `samples/bad-data-what-if.json` to `data/out/sample-bad-data-what-if/reel.mp4`. A 50-second Reel takes 2–6 minutes to render. It happens in the background, and the post can only be approved once its Reel is ready.

## Content calendar import

Plan a week or a month in a spreadsheet and export it as CSV with the columns `date, time, topic, key_points` (plus optional `format, language, pillar, offer, platforms, theme, notes`). See `samples/content-calendar.csv`. Import it in the Studio (*Import a content calendar*) or with:

```bash
npm run import:calendar -- my-calendar.csv --check   # only checks the file
npm run import:calendar -- my-calendar.csv           # creates the posts; Claude writes each one
```

Times are read in `TIMEZONE` (default `Asia/Kolkata`). Importing the same file twice doesn't create duplicates. Every imported post still waits for your approval.

## Instagram stats

About 48 hours after a post goes live, the app pulls its reach, views, likes, comments, saves and shares (plus average watch time for Reels), and shows them on the post. Needs the `instagram_business_manage_insights` permission on your token.

## Monetization is built in (Instagram first)

Every post picks an **offer** from `config/offers.json`. The app then:

- adds a **CTA slide** at the end: *"Comment SQL and I'll DM you the free SQL cheat sheet + my full interview pack"*
- writes the **Instagram caption** around that keyword
- writes a **soft LinkedIn CTA** instead (LinkedIn cuts reach for "comment X to get it" posts)

| Offer | Stage | Instagram keyword |
|---|---|---|
| Free Data & AI Roadmap 2027 PDF | grows your email list | `ROADMAP` |
| SQL for DE Interviews pack (₹299) | paid product | `SQL` |
| 1:1 Topmate call (₹499) | service | `CALL` |
| AI automation / pipeline projects | freelance | `AUTOMATE` |
| No offer | pure reach | – |

**To make the keyword actually deliver:** create a free ManyChat account (an official Meta partner), connect Instagram and add one *Comment → DM* rule per keyword using the `ig_dm_message` text from `offers.json`. Change the links and prices in `offers.json` to your real Topmate / Gumroad / website links.

Suggested mix: about 2 value-only posts, 2 free-lead-magnet posts and 1 paid offer each week.

## Run it on your computer

Needs Node.js 22.5 or newer.

```bash
git clone https://github.com/ankitasondhiya04-sys/Post_automation.git
cd Post_automation
npm install
npm run setup          # downloads Chromium for rendering slides and Reels
npm run setup:voice    # free offline female narration voice (needs Python 3); skip if you use ElevenLabs
cp .env.example .env   # then fill in what you have
npm start              # open http://localhost:3000
```

With an empty `.env` it runs in **dry run + demo drafts** mode: you can create, preview, approve and "publish" posts and nothing leaves your machine. Add keys one by one:

1. **`ANTHROPIC_API_KEY`** (console.anthropic.com → API keys, with prepaid credits): Claude writes every post in your voice (`config/style-guide.md`). This uses **Claude API credits, which are separate from a Claude.ai Pro/Max subscription**. Default model `claude-opus-5-5` (best quality, roughly ₹8–20 per post including the Reel script). Set `ANTHROPIC_MODEL=claude-sonnet-5-5` for about half the cost. If Opus is busy or down, the app retries it (with backoff) and then falls back to Sonnet automatically (`ANTHROPIC_FALLBACK_MODELS`); bad keys or bad requests stop at once instead of burning credits. Run `npm test` to check this logic.
2. **Instagram**: switch @datawithanki to a Professional (Creator) account → developers.facebook.com → create an app → add *Instagram API with Instagram Login* → generate a token with `instagram_business_basic`, `instagram_business_content_publish` and `instagram_business_manage_insights` → put `IG_USER_ID` and `IG_ACCESS_TOKEN` in `.env`. The app refreshes the long-lived token weekly and keeps the fresh one in `data/` across restarts.
3. **LinkedIn**: create a free "datawithanki" LinkedIn Page (the developer app must belong to a Page) → linkedin.com/developers → create an app → add *Share on LinkedIn* and *Sign In with LinkedIn using OpenID Connect* → generate a token with `w_member_social openid profile` → `LINKEDIN_ACCESS_TOKEN`. Tokens last 60 days, so regenerate them before they run out.
4. Set **`PUBLIC_BASE_URL`** to an internet-reachable https address (Instagram downloads the slide images from there) and set **`STUDIO_PASSWORD`**.
5. When a dry-run post looks right, set **`DRY_RUN=false`**.

### Keeping it running (so posts go out when your laptop is off)

The scheduler only runs while the app runs. Options:

- **Small VPS** (Hetzner / DigitalOcean / AWS Lightsail, about €5/month): `docker compose up -d`.
- **Railway or Render**: deploy from this repo with the Dockerfile and add a persistent volume at `/app/data`.
- **Laptop + Cloudflare tunnel** for testing: `cloudflared tunnel --url http://localhost:3000` and use that URL as `PUBLIC_BASE_URL`.

## Project layout

```
src/server.js            HTTP API + Studio screen + starts the scheduler
src/generator.js         Claude (Opus 5.5, structured JSON) → Reel script + slides + captions (demo mode without a key)
src/reel.js              Reel script → voice → frame-by-frame animation → 1080x1920 MP4 (ffmpeg)
src/templates/reel.html  the Reel look: kinetic type, captions, motion graphics, cinematic/minimal styles
src/templates/reel-film.html  the 3D film style (three.js, served to the page by src/reel.js)
src/llm.js               retries, timeouts and model fallback for Claude calls (tests in test/)
src/voice.js             narration: ElevenLabs, Piper (free, offline) or none
src/calendar.js          content calendar CSV → scheduled posts
src/render.js            slide JSON → PNG/JPEG (Instagram) + PDF (LinkedIn) with Playwright
src/templates/slide.html the branded slide design (colours, fonts, layout)
src/scheduler.js         every minute: publishes approved posts that are due
src/publishers/          instagram.js (Reels + carousels + stats), linkedin.js (PDF document post)
src/db.js                SQLite (built into Node), stored in data/studio.db
config/offers.json       your monetization offers + Instagram keywords
config/style-guide.md    your voice and post rules, sent to the AI every time
public/index.html        the Studio screen
samples/                 example deck: npm run render:sample
```

## Safety rules this app follows

- Publishing only through the official Instagram and LinkedIn APIs.
- No auto-likes, auto-comments, auto-DMs or connection requests on LinkedIn (against LinkedIn's terms).
- Instagram comment-to-DM only through Meta-approved tools (ManyChat).
- Max 5 hashtags per Instagram post; Instagram's API allows up to 100 posts a day.
