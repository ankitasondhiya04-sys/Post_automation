# datawithanki: first month content plan (12 posts)

Niche: Data & AI (data analytics, analytics engineering, data engineering, AI automation).
Readers: CS = career switcher into a data role (main), FR = fresher/student, AI = data professional adding AI, BIZ = business owner.
Each carousel goes to both Instagram (evening) and LinkedIn (8 AM IST) unless marked.
Paste the "Key points" into the Studio when you create the post. Replace anything in [brackets] with your real numbers or story; the AI must not invent them.

---

## Week 1: who you are and who this is for

### 1. "Data analyst vs analytics engineer vs data engineer: which one should you switch into?"
- Reader: CS | Format: carousel | Offer: ROADMAP
- Key points:
  - Data analyst: answers business questions. SQL, Excel, Power BI/Tableau, storytelling.
  - Analytics engineer: turns raw tables into clean, tested models analysts trust. SQL, dbt, data modelling, git.
  - Data engineer: moves and stores data reliably at scale. SQL, Python, Airflow, cloud, warehouses.
  - Shared core for all three: SQL first. Then pick by what you enjoy: explaining (analyst), organising (analytics engineer), building systems (DE).
  - Where testers / support / Excel analysts usually fit best and why.
- Reel cut: "3 data jobs, 1 sentence each" with on-screen text per role.

### 2. "SQL window functions = the chai stall queue"
- Reader: FR | Format: carousel | Offer: ROADMAP
- Key points: ROW_NUMBER = token number at the stall; RANK = ties share a place; LAG = "what did the person before me order?"; one runnable query per function; common interview use: top-N per group.
- (The repo already has a sample for this topic: samples / sample-sql-window-functions.)

### 3. "Why I'm starting datawithanki" (LinkedIn text only, personal)
- Reader: CS | Format: text post | Offer: none
- Key points: [your path into data engineering]; what you build now (pipelines + AI automations); who you'll post for (people switching into data and AI roles with a full-time job); what they'll get every week; question: "What's stopping you from switching?"

---

## Week 2: a plan, a build, a decision

### 4. "The 1-hour-a-day plan to switch into data (for people with a job)"
- Reader: CS | Format: carousel | Offer: ROADMAP
- Key points: 12 weeks, 1 hour on weekdays + 3 hours weekend; weeks 1-4 SQL for everyone; weeks 5-6 Python + pandas; then branch: analyst → Power BI + one dashboard project; analytics engineer → data modelling + dbt project; data engineer → Airflow + a cloud pipeline project; one rule: finish one project, don't just watch courses.
- Reel cut: "1 hour a day. 12 weeks. Same start, 3 endings." with a week-by-week text overlay.

### 5. Build breakdown: "I made a pipeline that summarises customer reviews with an LLM"
- Reader: AI | Format: carousel + Reel (screen recording) | Offer: ROADMAP
- Key points (What / How / Why):
  - What: raw reviews CSV in, a table with sentiment + top complaint per review out.
  - How: Python reads the file → batches of [N] reviews → LLM with a fixed JSON output format → validate → load to a table.
  - Why: batching to cut cost; JSON schema so bad outputs fail loudly; the LLM only labels, SQL does the counting.
  - Real numbers: [rows processed, time taken, cost].
- Reel: show the result table first (visual hook), on-screen text "500 reviews → 1 table in [X] min", one spoken line.

### 6. "Why SQL matters more than any tool, for every data role" (LinkedIn text only)
- Reader: CS | Format: text post (a "why" post) | Offer: none
- Key points: Power BI, dbt, Spark and Airflow all sit on top of SQL; interviews for analyst, analytics engineer and DE roles all test SQL first; tools change every few years, SQL hasn't; learning a tool before SQL hides the fundamentals; question: "Which tool did you learn before you were ready?"

---

## Week 3: interview prep and the first client-style case study

### 7. "5 SQL questions every data interview keeps asking"
- Reader: CS + FR | Format: carousel | Offer: SQL (product)
- Key points: second-highest salary; find and delete duplicates; running total; find gaps in dates; month-over-month growth. One correct query per slide.
- Reel cut: one question per Reel ("Can you solve this in 30 seconds?"), answer on the last frame.

### 8. Build breakdown: "This n8n workflow saves a small business [X] hours a week"
- Reader: BIZ | Format: carousel + Reel | Offer: AUTOMATE
- Key points: the task before (e.g. copying invoice details from email into a sheet by hand); the workflow (Gmail trigger → extract fields with an LLM → Google Sheet → WhatsApp/email summary); why n8n (cheap, owner can see the steps); real time saved [X]; plain language, no jargon.
- Reel: before (messy inbox) → after (filled sheet), on-screen text "[X] hours a week back".

### 9. "ETL vs ELT, explained with a Swiggy order (and where dbt fits)"
- Reader: FR | Format: carousel | Offer: ROADMAP
- Key points: Extract = pick up the order; Transform = pack and label; Load = deliver; ETL transforms before the warehouse, ELT loads raw then transforms with SQL inside it; modern cloud warehouses made ELT common; the "T" in ELT is the analytics engineer's job, usually done in dbt; the dashboard at the end is the analyst's.

---

## Week 4: career help and AI judgement

### 10. "Your resume says 'tester'. Rewrite it for data roles."
- Reader: CS | Format: carousel | Offer: CALL
- Key points: 3 before → after bullet rewrites (e.g. "executed test cases" → "validated data in [N]-table pipeline with SQL"); how the same bullet changes for an analyst vs analytics engineer vs DE application; put one data project at the top; what recruiters search for.

### 11. "Where AI actually helps in data work (and where it doesn't)"
- Reader: AI | Format: carousel | Offer: ROADMAP
- Key points: one slide per role: analyst (drafting SQL, explaining a chart, first-pass insights to check), analytics engineer (writing dbt docs and tests), data engineer (classifying text, pulling fields out of messy documents); bad at exact maths, deduplicating millions of rows, anything that must be the same every run; rule: the AI drafts or labels, code and humans decide.
- Reel cut: "3 jobs I give to an LLM, 3 I never do".

### 12. "What surprised me most about working in data" (LinkedIn text, personal)
- Reader: CS | Format: text post | Offer: none
- Key points: [your real surprises / a production mistake and what you changed]; what you'd tell yourself on day 1; question: "What surprised you in your first data job?"

---

## Weekly schedule

| Week | LinkedIn (4) | Instagram carousels (3) | Instagram Reels (2) |
|---|---|---|---|
| 1 | 1, 2, 3, + reshare of 1 as text | 1, 2, + quote slide from 3 | cut of 1, cut of 2 |
| 2 | 4, 5, 6, + comment-reply post | 4, 5, + 6 as a carousel | 5 (build), cut of 4 |
| 3 | 7, 8, 9, + one more question from 7 | 7, 8, 9 | 8 (build), one question from 7 |
| 4 | 10, 11, 12, + month recap | 10, 11, + 12 as a carousel | cut of 11, cut of 10 |

Offers this month: ROADMAP (lead) on 6 posts, SQL / AUTOMATE / CALL on one each, no offer on 3, so selling stays near 20%.
Reels aren't automated yet: post them by hand until Reels upload is built.
