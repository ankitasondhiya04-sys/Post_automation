# Notes for Claude Code

This is **datawithanki Studio**, a small Node.js (22.5+) app with no framework: topic → AI sample post → human approval → scheduled publish to Instagram + LinkedIn.

- Start: `npm install && npm run setup && npm start` → http://localhost:3000
- Keep `DRY_RUN=true` unless Ankita explicitly says to go live. Never set it to false on your own.
- Never commit `.env` or anything in `data/`.
- Only the official Instagram Content Publishing API and LinkedIn Posts API. Do not add engagement automation (likes, comments, DMs, connection requests).
- A post must be `approved` to publish; any edit resets it to `ready`. Keep that rule.
- Slide design lives in `src/templates/slide.html` + `THEMES` in `src/render.js`. Check visual changes with `npm run render:sample` and look at `data/out/sample-sql-window-functions/*.png`.
- Voice/rules for the AI: `config/style-guide.md`. Offers/CTAs: `config/offers.json`.
- Instagram needs JPEG images at a public URL (`PUBLIC_BASE_URL/out/...`); LinkedIn gets the PDF uploaded directly.

Ideas backlog: Reels upload (REELS container), Instagram Insights pull 48h after publishing, CSV import of a content calendar, Telegram notification when a sample is ready.
