// Import a content-calendar CSV into the running Studio:
//   npm run import:calendar -- samples/content-calendar.csv          (creates posts + samples)
//   npm run import:calendar -- samples/content-calendar.csv --check  (only checks the file)
require("./env");
const fs = require("fs");
const [file, flag] = process.argv.slice(2);
if (!file) { console.error("Usage: npm run import:calendar -- <file.csv> [--check]"); process.exit(1); }
const base = `http://localhost:${process.env.PORT || 3000}`;
const headers = { "content-type": "application/json" };
if (process.env.STUDIO_PASSWORD) headers.authorization = "Basic " + Buffer.from("studio:" + process.env.STUDIO_PASSWORD).toString("base64");
fetch(`${base}/api/calendar/import`, { method: "POST", headers, body: JSON.stringify({ csv: fs.readFileSync(file, "utf8"), check: flag === "--check" }) })
  .then(async (r) => {
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || r.status);
    console.log(`${j.check ? "OK to import" : "Imported"}: ${j.created.length} post(s), times in ${j.timezone}`);
    j.created.forEach((t) => console.log("  + " + t));
    j.skipped.forEach((t) => console.log("  = already there: " + t));
    if (!j.check && j.created.length) console.log(`Samples are being written now. Review and approve them at ${base}`);
  })
  .catch((e) => { console.error(e.cause?.code === "ECONNREFUSED" ? `Start the Studio first (npm start), then run this again.` : e.message); process.exit(1); });
