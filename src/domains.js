// The domains Reels are made about (System Design, FDE, Data, AI...). Edit config/domains.json to add,
// remove or switch off a domain; it's read again on every call, so no restart is needed.
const fs = require("fs");
const path = require("path");

const FILE = process.env.DOMAINS_FILE || path.join(__dirname, "..", "config", "domains.json");

function all() {
  try {
    const list = JSON.parse(fs.readFileSync(FILE, "utf8")).domains || [];
    return list.filter((d) => d && d.id && d.name).map((d) => ({ enabled: true, ideas: [], story_worlds: [], search: d.name, ...d }));
  } catch (e) {
    console.error(`config/domains.json: ${e.message}`);
    return [];
  }
}
const enabled = () => all().filter((d) => d.enabled !== false);
const get = (id) => (id ? all().find((d) => d.id === id) || null : null);
// Auto mode: the enabled domains take turns, one per day (AUTO_REEL_DOMAINS=fde,ai limits the turns).
function forDay(date = new Date()) {
  const only = (process.env.AUTO_REEL_DOMAINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const list = enabled().filter((d) => !only.length || only.includes(d.id));
  if (!list.length) return null;
  return list[Math.floor(date.getTime() / 86400e3) % list.length];
}
// what the browser needs for the picker
const brief = () => enabled().map(({ id, name, emoji, pillar }) => ({ id, name, emoji, pillar }));

module.exports = { all, enabled, get, forDay, brief };
