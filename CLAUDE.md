# Notes for Claude Code

This is **datawithanki Studio**, a small Node.js (22.5+) app with no framework: topic → AI sample post → human approval → scheduled publish to Instagram + LinkedIn.

- Start: `npm install && npm run setup && npm start` → http://localhost:3000
- Keep `DRY_RUN=true` unless Ankita explicitly says to go live. Never set it to false on your own.
- Never commit `.env` or anything in `data/`.
- Only the official Instagram Content Publishing API and LinkedIn Posts API. Do not add engagement automation (likes, comments, DMs, connection requests).
- A post must be `approved` to publish; any edit resets it to `ready`. Keep that rule.
- Slide design lives in `src/templates/slide.html` + `THEMES` in `src/render.js`. Check visual changes with `npm run render:sample` and look at `data/out/sample-sql-window-functions/*.png`.
- Reels (default Instagram format): `src/reel.js` + `src/templates/reel.html` (every frame drawn by `render(t)`, so keep it deterministic: no CSS animations, no Math.random, use `rnd()`). 3D `film` style: `src/templates/reel-film.html` (three.js; same `render(t)` rule). Default `story` style: `src/templates/reel-story.html` (three.js dusk street world filmed with a perspective camera that cuts on every spoken phrase, one van driving stop to stop, big lower-third words; rules for script + look in `config/reel-style.md`, fed to Claude; check with `samples/food-order-queue.story.json`; no progress bar in any style). `explainer` style: `src/templates/reel-explainer.html` (one widget per scene `beat`, chapters, steps row, term card; same rule; check with `samples/semantic-search.explainer.json`). Posts have a `reel_style`; switching between script families (story / explainer / the rest) rewrites the script. Voice in `src/voice.js`. Check with `npm run render:reel`, then look at frames (`ffmpeg -ss 5 -i reel.mp4 -frames:v 1 f.png`). Narration must use only Ankita's key points, no invented numbers. Posts have a `language` (`en` | `hi`): Hindi narration is Devanagari only (read by a Hindi voice), on-screen text gets Noto Sans Devanagari via `withDevanagari()` in `src/reel.js`, LinkedIn stays English.
- Reel Studio (`public/reels.html`, served at `/reels`): trending topics from `src/trends.js` (Claude web search -> notes, then structured JSON; sources must come from the real search results), `/api/ideas` + `/api/ideas/auto` in `src/server.js`, daily drafts with `AUTO_REEL_TIME` (drafts only, approval still required). ElevenLabs reads the whole script in one take via `/with-timestamps` and is cut per scene with `voiceover.split`, in the middle of the natural pause between scenes (`continuous` clips play back to back, no added silence). Launchers: `Reel Studio.command` / `.bat`; CLI `npm run reel:make`.
- Voice/rules for the AI: `config/style-guide.md`. Offers/CTAs: `config/offers.json`.
- Instagram needs JPEG images at a public URL (`PUBLIC_BASE_URL/out/...`); LinkedIn gets the PDF uploaded directly.

Ideas backlog: Reels to LinkedIn as video, Telegram notification when a sample is ready.
