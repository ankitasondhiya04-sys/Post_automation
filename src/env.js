// Minimal .env loader (no dependency). Real environment variables win over the file (an empty one doesn't).
// Forgiving about what Notepad and copy-paste leave behind: a byte-order mark, spaces around the value,
// quotes, Windows line ends, and a trailing "# comment" after an unquoted value.
const fs = require("fs");
const path = require("path");
const file = path.join(__dirname, "..", ".env");
if (fs.existsSync(file)) {
  for (const line of fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith("#")) continue;
    let v = m[2];
    const q = v.match(/^(['"])(.*)\1$/);
    v = q ? q[2] : v.replace(/\s+#.*$/, "").trim();
    const k = m[1].toUpperCase();
    if (!process.env[k]) process.env[k] = v;
  }
}
