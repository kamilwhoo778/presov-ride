// ?world=packs: today's city put back together from dist/city/data/world/ must be city.json itself, record for record and in
// the same order, so the game builds the same buildings, benches and footpaths and finds every id the code hard-codes.
// When this fails after city.json changed, rewrite the packs: python tools/city/world/tiles.py --city dist/city/data/city.json dist/city/data/world
import assert from "node:assert/strict"
import fs from "node:fs"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { createHash } from "node:crypto"
import { loadWorld } from "../dist/city/src/world.js"
import { buildCity } from "../dist/city/src/buildings.js"
import { packedCity } from "./world-city.mjs"

const url = (f) => new URL(f, import.meta.url), text = (f) => fs.readFileSync(url(f), "utf8")
const raw = fs.readFileSync(url("../dist/city/data/city.json")), city = JSON.parse(raw), manifest = JSON.parse(text("../dist/city/data/world/manifest.json"))
assert.equal(manifest.from.sha256, createHash("sha256").update(raw).digest("hex"), "packs are older than city.json: rewrite them with tiles.py --city")

// The path main.js takes: the manifest, then every pack, through the same json() helper.
const packed = await loadWorld("../dist/city/data/world/", async (f) => JSON.parse(text(f)))
assert.equal(JSON.stringify(packed), JSON.stringify(city), "packs do not give back city.json")
assert.equal(JSON.stringify(packedCity()), JSON.stringify(city))

// Counts the plan names, spelled out.
for (const k of ["buildings", "benches", "trees", "bins", "bollards", "crossings", "roads", "statues", "platforms"]) assert.equal(packed[k].length, city[k].length, k)
for (const k of Object.keys(city.ground)) assert.equal(packed.ground[k].length, city.ground[k].length, `ground.${k}`)
assert.deepEqual(packed.benches, city.benches, "benches moved or changed order (props.js draws them in list order)")
for (const k of ["plaza", "gravel"]) assert.deepEqual(packed.ground[k], city.ground[k], `footpaths in ground.${k} changed`)
const points = (list) => list.reduce((s, g) => s + g.r.length + g.h.reduce((t, h) => t + h.length, 0), 0)
console.log(`Packs: ${Object.keys(manifest.packs).length} packs, ${packed.buildings.length} buildings, ${packed.benches.length} benches, ` +
  `${packed.ground.plaza.length + packed.ground.gravel.length} footpath areas (${points(packed.ground.plaza) + points(packed.ground.gravel)} points)`)
for (const [k, p] of Object.entries(manifest.packs)) assert(p.gzip < 1 << 20, `pack ${k} is over 1 MB gzip`)

// Hard-coded ids and house numbers in the code (plan risks): each one is found in the packs exactly when it is in city.json.
const ids = new Set(city.buildings.map((b) => b.id)), packedIds = new Set(packed.buildings.map((b) => b.id))
const nrs = new Set(city.buildings.map((b) => b.nr)), packedNrs = new Set(packed.buildings.map((b) => b.nr))
let found = 0
for (const f of ["florian", "novum", "south", "passages", "props", "bounce", "stops", "buildings"]) {
  const code = text(`../dist/city/src/${f}.js`)
  for (const id of new Set([...code.matchAll(/\b\d{6,}\b/g)].map((m) => +m[0]))) { assert.equal(packedIds.has(id), ids.has(id), `${f}.js id ${id}`); found += ids.has(id) }
  for (const nr of new Set([...code.matchAll(/nr === "(\d+)"|^\s*\["(\d*)", \[/gm)].map((m) => m[1] ?? m[2]))) { assert.equal(packedNrs.has(nr), nrs.has(nr), `${f}.js house ${nr}`); found += nrs.has(nr) }
}
assert(found >= 20, `only ${found} hard-coded ids found`)
for (const id of [82142672, 82412536, 82410117, 82410773, 82411460]) assert(packedIds.has(id), `landmark ${id}`)
const byId = new Map(packed.buildings.map((b) => [b.id, b]))
for (const b of city.buildings) assert.deepEqual(byId.get(b.id), b, `building ${b.id}`)
// stops.js boards at most 14 stops; bounce.js bakes light inside AREA.
assert.deepEqual(packed.platforms.map((p) => p.name), city.platforms.map((p) => p.name))
const area = JSON.parse(text("../dist/city/src/bounce.js").match(/AREA = (\{[^}]+\})/)[1].replace(/(\w+):/g, '"$1":'))
const within = (c) => c.buildings.filter((b) => b.r.every(([x, z]) => x >= area.x && x <= area.x + area.w && z >= area.z && z <= area.z + area.h)).length
assert.equal(within(packed), within(city))

// The same city mesh, triangle for triangle.
const a = buildCity(JSON.parse(raw)).entries(), b = buildCity(await loadWorld("../dist/city/data/world/", async (f) => JSON.parse(text(f)))).entries()
assert.equal(b.length, a.length)
const same = (x, y) => x.length === y.length && Array.prototype.every.call(x, (v, i) => v === y[i] || (v !== v && y[i] !== y[i]))
for (let i = 0; i < a.length; i++) {
  assert.equal(b[i].material, a[i].material)
  for (const k of ["position", "normal", "uv", "color", "index"]) assert(same(b[i].mesh[k], a[i].mesh[k]), `${a[i].material} ${k}`)
}

// city-data and city-geometry pass on the packs too.
for (const t of ["city-data.cjs", "city-geometry.mjs"]) {
  const run = spawnSync(process.execPath, [fileURLToPath(url(t))], { env: { ...process.env, WORLD: "packs" }, encoding: "utf8" })
  assert.equal(run.status, 0, `${t} with WORLD=packs:\n${run.stdout}${run.stderr}`)
  process.stdout.write(`WORLD=packs ${t}: ${run.stdout}`)
}
console.log("World packs passed:", a.length, "mesh parts identical")
