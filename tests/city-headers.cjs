// Checks dist/_headers: every preload hint points at a file that exists, and every start-up fetch and import of main.js is hinted.
const fs = require("fs"), path = require("path"), assert = require("assert")
const root = path.join(__dirname, "..", "dist"), text = fs.readFileSync(path.join(root, "_headers"), "utf8")
const hinted = [...text.matchAll(/Link: <([^>]+)>/g)].map((m) => m[1])
assert(hinted.length > 0, "no preload hints")
for (const url of hinted) assert(fs.existsSync(path.join(root, url)), `hinted file missing: ${url}`)
const main = fs.readFileSync(path.join(root, "city/src/main.js"), "utf8")
for (const m of main.matchAll(/(?:json|fetch)\("\.\/(data\/[^"]+)"\)/g)) assert(hinted.includes(`/city/${m[1]}`), `start-up fetch not preloaded: ${m[1]}`)
// Every module main.js pulls in with a static import (directly or through another module) is hinted; import() is left out.
const modules = new Set()
const walk = (url) => {
  if (modules.has(url)) return
  modules.add(url)
  const code = fs.readFileSync(path.join(root, url), "utf8")
  for (const m of code.matchAll(/^\s*(?:import|export)\s+(?:[^"'()=;]*?\sfrom\s+)?["']([^"']+)["']/gm)) walk(path.posix.join(path.posix.dirname(url), m[1]))
}
walk("/city/src/main.js")
for (const url of modules) assert(hinted.includes(url), `start-up import not preloaded: ${url}`)
console.log(`ok: ${hinted.length} hints`)