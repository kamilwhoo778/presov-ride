const assert = require("node:assert/strict"), fs = require("node:fs")
const city = process.env.WORLD === "packs" ? require("./world-city.mjs").packedCity() : JSON.parse(fs.readFileSync(__dirname + "/../dist/city/data/city.json", "utf8"))
const area = (r) => r.reduce((s, a, i) => { const b = r[(i + 1) % r.length]; return s + a[0] * b[1] - b[0] * a[1] }, 0) / 2
for (const b of city.buildings) {
  assert(b.r.flat().every(Number.isFinite))
  assert.equal(b.f.length, b.r.length)
  assert(area(b.r) < -1, `ring of ${b.id} is clockwise or tiny`)
}
for (const [kind, list] of Object.entries(city.ground)) for (const p of list) assert(area(p.r) < 0, kind)
const nr = (n) => city.buildings.find((b) => b.nr === n)
assert(city.buildings.filter((b) => b.nr).length >= 100)
for (const n of ["141", "143", "139", "73", "86"]) assert(nr(n), `Hlavná ${n} is missing`)
const xs = nr("141").r.map((p) => p[0])
const length = Math.max(...xs) - Math.min(...xs)
assert(length > 45 && length < 65, `cathedral length ${length}`)
for (const n of ["73", "86"]) assert(nr(n).f.includes(2), `${n} has no street front`)
assert(city.platforms.length >= 11 && city.platforms.some((p) => p.name === "Divadlo Jonáša Záborského"), "stops are missing")
for (const k of ["north-west", "north-east"]) assert(city.transit[k].stops.some((s) => s[1] === "Divadlo Jonáša Záborského"), `${k} does not call at the theatre`)
console.log("City data passed:", city.buildings.length, "buildings, cathedral", length.toFixed(1), "m")
