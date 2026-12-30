// Checks dist/_headers: every preload hint points at a file that exists, and every start-up fetch in main.js is hinted.
const fs = require("fs"), path = require("path"), assert = require("assert")
const root = path.join(__dirname, "..", "dist"), text = fs.readFileSync(path.join(root, "_headers"), "utf8")
const hinted = [...text.matchAll(/Link: <([^>]+)>/g)].map((m) => m[1])
assert(hinted.length > 0, "no preload hints")
for (const url of hinted) assert(fs.existsSync(path.join(root, url)), `hinted file missing: ${url}`)
const main = fs.readFileSync(path.join(root, "city/src/main.js"), "utf8")
for (const m of main.matchAll(/(?:json|fetch)\("\.\/(data\/[^"]+)"\)/g)) assert(hinted.includes(`/city/${m[1]}`), `start-up fetch not preloaded: ${m[1]}`)
console.log(`ok: ${hinted.length} hints`)