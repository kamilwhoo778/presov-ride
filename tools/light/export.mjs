import fs from "node:fs"
import { light, Mesh } from "../../dist/city/src/geometry.js"
import { buildCity } from "../../dist/city/src/buildings.js"
import { World } from "../../dist/city/src/collision.js"
import { place } from "../../dist/city/src/props.js"
import { trees } from "../../dist/city/src/trees.js"

const out = process.argv[2], read = (f) => fs.readFileSync(new URL("../../dist/city/" + f, import.meta.url))
const city = JSON.parse(read("data/city.json")), world = new World(city), all = new Float32Array(new Uint8Array(read("data/neptune.bin")).buffer.slice(0, 0))
light.record = new Map()
const town = buildCity(city, { world, sign: () => [[0, 0], [1, 0], [1, 1], [0, 1]], art: null })
const charts = light.record; light.record = null; light.now = null

// Average colour of each scanned surface (linear) times its tint, see SETS in materials.js.
const SCAN = { asphalt: [0.115, 0.114, 0.101], setts: [0.133, 0.113, 0.079], cobble: [0.218, 0.199, 0.157], grass: [0.326, 0.24, 0.105], plaster: [0.417, 0.375, 0.353], tiles: [0.283, 0.095, 0.038], slate: [0.172, 0.165, 0.145], granite: [0.072, 0.075, 0.074], stone: [0.28, 0.236, 0.153], wood: [0.191, 0.1, 0.036], travertine: [0.356, 0.328, 0.279], oak: [0.368, 0.329, 0.263], concrete: [0.34, 0.331, 0.298] }
const by = (set, tint, level = 1) => SCAN[set].map((v, i) => (v * tint[i]) / level)
const SURFACE = {
  asphalt: by("asphalt", [1.05, 1.08, 1.16]), slabs: by("setts", [1.43, 1.37, 1.33]), cobble: by("cobble", [0.94, 0.96, 1]), setts: by("cobble", [0.96, 0.96, 0.98]), grass: by("grass", [0.58, 0.68, 0.54]), gravel: by("plaster", [0.8, 0.77, 0.68]),
  tiles: by("tiles", [1.05, 0.95, 0.9]), slate: by("slate", [1, 1, 1]), plaster: by("plaster", [0.94, 1.01, 1.06], 0.86), stone: by("granite", [1, 1, 1], 0.5), masonry: by("stone", [0.92, 0.98, 1.2], 0.5), wood: by("wood", [1, 1, 1], 0.42), slabbed: by("travertine", [1, 1, 1], 0.6), timber: by("oak", [1, 1, 1], 0.6), concrete: by("concrete", [1, 1, 1], 0.6), glass: [0.05, 0.05, 0.05], window: [0.06, 0.06, 0.06], water: [0.03, 0.05, 0.05],
}
const skip = new Set(["marks", "decal", "thin", "lamp", "letters"]), tris = [], seen = {}
for (const { material, mesh } of town.entries()) {
  if (skip.has(material)) continue
  const a = SURFACE[material] || [1, 1, 1], p = mesh.position, c = mesh.color, i = mesh.index, flat = material === "glass" || material === "window"
  seen[material] = (seen[material] || 0) + i.length / 3
  for (let k = 0; k < i.length; k += 3) {
    for (let j = 0; j < 3; j++) tris.push(p[i[k + j] * 3], p[i[k + j] * 3 + 1], p[i[k + j] * 3 + 2])
    for (let j = 0; j < 3; j++) tris.push(flat ? a[j] : Math.min(0.85, a[j] * Math.pow(c[i[k] * 3 + j], 2.2)))
  }
}
fs.writeFileSync(out + "/town.bin", Float32Array.from(tris))
// Crowns of trees and shrubs: egg shapes that let part of the light through.
const leaves = [], items = place(city, world).items, models = trees(0.13)
for (const [kind, list] of Object.entries(items)) {
  const leaf = models[kind]?.leaf; if (!leaf) continue
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let k = 0; k < leaf.count * 3; k++) { const j = k % 3; lo[j] = Math.min(lo[j], leaf.p[k]); hi[j] = Math.max(hi[j], leaf.p[k]) }
  const egg = new Mesh(), R = 0.44, N = 6
  egg.lathe(0, 0, 0, Array.from({ length: N + 1 }, (_, j) => { const t = (j / N) * Math.PI; return [Math.sin(t) * R * Math.min(hi[0] - lo[0], hi[2] - lo[2]), lo[1] + (hi[1] - lo[1]) * (0.5 - 0.5 * Math.cos(t))] }), 10, [1, 1, 1])
  for (let m = 0; m < list.length; m += 16) for (let k = 0; k < egg.links; k++) { const v = egg.i[k] * 3, [x, y, z] = [egg.p[v], egg.p[v + 1], egg.p[v + 2]]; for (let j = 0; j < 3; j++) leaves.push(list[m + j] * x + list[m + 4 + j] * y + list[m + 8 + j] * z + list[m + 12 + j]) }
}
fs.writeFileSync(out + "/leaves.bin", Float32Array.from(leaves))
fs.writeFileSync(out + "/charts.json", JSON.stringify([...charts].filter(([, c]) => c.hi[0] - c.lo[0] > 0.2 && c.hi[1] - c.lo[1] > 0.2).map(([key, c]) => [key, ...c.a, ...c.u, ...c.lo, ...c.hi])))
console.log(`${tris.length / 12} triangles, ${leaves.length / 9} of leaves, ${charts.size} planes`, seen)
