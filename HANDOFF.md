# Handoff from claude.ai chat (12 Dec 2026)

## Goal
Grow @datawithanki (Data & AI channel) on Instagram + LinkedIn to 5k+ and earn from it as a side hustle.
Positioning: "Data engineer who builds AI automations". Teach DE fundamentals + show real automation builds.

## Strategy decisions (from research)
- Automate PUBLISHING only (official APIs). Never automate likes, comments, DMs or connection requests on LinkedIn.
- Formats: LinkedIn PDF document carousels + 150-300 word text posts; Instagram carousels (1080x1350) + short Reels.
- Cadence: LinkedIn 3-5/week at ~8 AM IST; Instagram 3 carousels + 2 Reels/week, evenings IST.
- Max 5 hashtags on Instagram; keywords in the first line of the caption. No "comment X for PDF" on LinkedIn.
- Pillars: data fundamentals across roles (analytics, analytics engineering, DE) 30%, SQL/Python 20%, AI & automation 20%, tools/cloud (dbt, Power BI, Airflow, warehouses) 10%, data career 10%, build-in-public 10%.
- Money order: freelance automation work (day 1) -> Topmate calls ~₹299-499 -> ₹99-499 digital products -> workshops at 3-5k -> sponsorships / IG Subscriptions at 10k+.
- Don't use Lemon Squeezy (it stops processing payments on 31 Mar 2027). Use Topmate or Gumroad.
- Realistic: 5k on LinkedIn in about 6-9 months.

## What is built (this repo)
datawithanki Studio: topic + key points + time -> Claude drafts slides + captions -> preview, edit or regenerate -> approve -> auto-published at that time (Instagram carousel + LinkedIn PDF post).
- Tested in dry run: create, render, approve, scheduled publish, approve-guard all work.
- Monetization: each post picks an offer in config/offers.json (ROADMAP / SQL / CALL / AUTOMATE keywords) -> CTA slide + IG caption; soft CTA on LinkedIn.
- See README.md and CLAUDE.md.

## Next steps
1. Push to GitHub (git init, commit, remote add origin, push).
2. npm install && npm run setup && cp .env.example .env && npm start
3. Add ANTHROPIC_API_KEY; replace placeholder links/prices in config/offers.json.
4. Instagram: switch to a Creator account, Meta app, "Instagram API with Instagram Login" token.
5. LinkedIn: create a datawithanki Page, dev app, "Share on LinkedIn" token.
6. ManyChat comment-to-DM rules for each keyword.
7. Deploy (VPS / Railway) with a public URL; then set DRY_RUN=false.
8. Profile: headline "Data Engineer | AI Automation (n8n, LLMs, Python) | Teaching Data & AI fundamentals"; Featured = best carousel, free roadmap PDF, Topmate, case study.
9. Build lead magnet "Data & AI Roadmap 2027" PDF (shared start, then analyst / analytics engineer / DE tracks) + email capture.

## Path and reader (decided 12 Dec 2026, from the three video summaries)
- Path: personal brand in one niche, "Data & AI" (data analytics, analytics engineering, data engineering, AI automation). Not UGC; tool-demo sponsorships maybe later. Identity stays "data engineer who builds AI automations".
- Main reader: Indian IT professionals (1-6 yrs) switching into a data role (analyst, analytics engineer, data engineer).
- Side readers: freshers/students (~20%), data professionals adding AI (~15%), business owners wanting automation (~15%).
- Post types: build breakdown (What/How/Why), beginner explainer with Indian analogy, interview question breakdown, "why I chose X" LinkedIn text post, 20-30s automation Reel, weekly personal post on LinkedIn.
- Mix: ~75% teaching, <=20% selling (SQL/CALL/AUTOMATE), 10-15% personal. Default offer: ROADMAP (email list first).
- Details live in config/style-guide.md ("Who we write for").

## Ideas backlog
Reels upload, Instagram Insights pull 48h after posting, CSV content-calendar import, Telegram alert when a sample is ready.
