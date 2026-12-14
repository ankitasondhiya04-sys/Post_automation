// Runs before `npm start`: explains what's missing in plain words instead of a crash.
const fs = require("fs");
const path = require("path");
const bad = (msg) => { console.error("\n✖ " + msg + "\n"); process.exit(1); };
const [maj, min] = process.versions.node.split(".").map(Number);
if (maj < 22 || (maj === 22 && min < 5)) bad(`Node.js ${process.versions.node} is too old. Install the LTS version from https://nodejs.org (22.13 or newer), then start again.`);
try { require("node:sqlite"); }
catch { bad(`Node.js ${process.versions.node} needs an update for the built-in database. Install the LTS version from https://nodejs.org (22.13 or newer), then start again.`); }
if (!fs.existsSync(path.join(__dirname, "..", "node_modules", "playwright"))) bad("Packages aren't installed. Run: npm install && npm run setup");
try {
  const exe = require("playwright").chromium.executablePath();
  if (!process.env.PLAYWRIGHT_SKIP_CHECK && !fs.existsSync(exe)) console.warn("\n⚠ The browser used to draw slides and Reels isn't installed. Run: npm run setup\n");
} catch {}
const env = path.join(__dirname, "..", ".env");
if (!fs.existsSync(env)) console.warn("⚠ No .env file: running in demo mode. Copy .env.example to .env and add your keys.");
