// Tiny SQLite store (Node's built-in node:sqlite, no native deps).
const path = require("path");
const fs = require("fs");
const { DatabaseSync } = require("node:sqlite");

const DATA = process.env.DATA_DIR || path.join(__dirname, "..", "data");
fs.mkdirSync(DATA, { recursive: true });
const db = new DatabaseSync(path.join(DATA, "studio.db"));

db.exec(`CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  pillar TEXT,
  format TEXT DEFAULT 'carousel',
  key_points TEXT NOT NULL,
  extra_notes TEXT,
  platforms TEXT DEFAULT 'instagram,linkedin',
  offer_id TEXT DEFAULT 'none',
  theme TEXT DEFAULT 'night',
  scheduled_at TEXT,          -- ISO UTC
  status TEXT DEFAULT 'draft',-- draft -> ready (sample made) -> approved -> publishing -> published | failed
  draft_json TEXT,            -- slides + captions
  render_json TEXT,           -- urls of jpgs/pdf
  result_json TEXT,           -- permalinks per platform
  error TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
)`);
// Added later: Instagram stats pulled ~48h after publishing.
try { db.exec("ALTER TABLE posts ADD COLUMN insights_json TEXT"); } catch {}
// Added later: language of the Reel voice-over, on-screen text and Instagram caption (en | hi).
try { db.exec("ALTER TABLE posts ADD COLUMN language TEXT DEFAULT 'en'"); } catch {}
// Added later: how the Reel is animated (explainer | cinematic | minimal | film); empty = the app's default.
try { db.exec("ALTER TABLE posts ADD COLUMN reel_style TEXT"); } catch {}
// Added later: how long the Reel is (auto | short | standard | long); empty = auto (the topic decides).
try { db.exec("ALTER TABLE posts ADD COLUMN reel_length TEXT"); } catch {}

const parse = (row) =>
  row && {
    ...row,
    platforms: (row.platforms || "").split(",").filter(Boolean),
    draft: row.draft_json ? JSON.parse(row.draft_json) : null,
    render: row.render_json ? JSON.parse(row.render_json) : null,
    result: row.result_json ? JSON.parse(row.result_json) : null,
    insights: row.insights_json ? JSON.parse(row.insights_json) : null,
  };

module.exports = {
  all: () => db.prepare("SELECT * FROM posts ORDER BY COALESCE(scheduled_at, created_at) DESC").all().map(parse),
  get: (id) => parse(db.prepare("SELECT * FROM posts WHERE id = ?").get(id)),
  insert(p) {
    db.prepare(
      `INSERT INTO posts (id, topic, pillar, format, language, reel_style, reel_length, key_points, extra_notes, platforms, offer_id, theme, scheduled_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(p.id, p.topic, p.pillar, p.format, p.language || "en", p.reel_style || null, p.reel_length || "auto", p.key_points, p.extra_notes || "", p.platforms.join(","), p.offer_id, p.theme, p.scheduled_at);
    return this.get(p.id);
  },
  update(id, fields) {
    const map = { ...fields };
    for (const k of ["draft", "render", "result", "insights"]) if (k in map) { map[k + "_json"] = map[k] == null ? null : JSON.stringify(map[k]); delete map[k]; }
    if (Array.isArray(map.platforms)) map.platforms = map.platforms.join(",");
    const keys = Object.keys(map);
    if (!keys.length) return this.get(id);
    db.prepare(`UPDATE posts SET ${keys.map((k) => `${k} = ?`).join(", ")}, updated_at = datetime('now') WHERE id = ?`).run(...keys.map((k) => map[k]), id);
    return this.get(id);
  },
  due: (nowIso) => db.prepare("SELECT * FROM posts WHERE status = 'approved' AND scheduled_at <= ?").all(nowIso).map(parse),
  // Same topic at the same time = same post (lets a calendar be imported twice safely).
  find: (topic, scheduledAt, language = "en") => parse(db.prepare("SELECT * FROM posts WHERE lower(topic) = lower(?) AND scheduled_at = ? AND COALESCE(language, 'en') = ?").get(topic, scheduledAt, language)),
  // Posts live on Instagram whose stats haven't been pulled yet.
  needInsights: () => db.prepare("SELECT * FROM posts WHERE insights_json IS NULL AND result_json LIKE '%\"instagram%'").all().map(parse),
  remove: (id) => db.prepare("DELETE FROM posts WHERE id = ?").run(id),
};
