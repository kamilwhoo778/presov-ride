import assert from "node:assert/strict"
import fs from "node:fs"
import { Mesh, triangulate, clipBand, area, inside } from "../dist/city/src/geometry.js"
import { buildCity } from "../dist/city/src/buildings.js"
import { World } from "../dist/city/src/collision.js"
import { packedCity } from "./world-city.mjs"

const city = process.env.WORLD === "packs" ? packedCity() : JSON.parse(fs.readFileSync(new URL("../dist/city/data/city.json", import.meta.url)))

// Triangulation covers the polygon exactly and faces up, for both windings and with a hole.
const L = [[0, 0], [0, 10], [10, 10], [10, 6], [4, 6], [4, 0]], hole = [[1, 1], [3, 1], [3, 3], [1, 3]]
for (const ring of [L, L.slice().reverse()]) {
  const t = triangulate(ring, [hole])
  assert(Math.abs(t.reduce((s, q) => s + Math.abs(area(q)), 0) - (64 - 4)) < 1e-6)
  for (const q of t) {
    const m = new Mesh()
    m.quad(...[q[0], q[1], q[2], q[2]].map((p) => [p[0], 0, p[1]]), [1, 1, 1])
    assert(m.normal[1] > 0.99, "ground faces down")
  }
}
assert(Math.abs(Math.abs(area(clipBand([[0, 0], [0, 4], [4, 4], [4, 0]], (p) => p[0], 1, 3))) - 8) < 1e-9)

const start = performance.now(), parts = buildCity(city).entries()
let triangles = 0
for (const { material, mesh } of parts) {
  assert(mesh.position.every(Number.isFinite), material)
  assert(mesh.normal.every(Number.isFinite), material)
  assert(mesh.uv.every(Number.isFinite), material)
  assert(mesh.color.every((v) => v >= 0 && v <= 1.001), material + " colour")
  triangles += mesh.index.length / 3
}
console.log(`City mesh: ${parts.length} parts, ${Math.round(triangles / 1000)}k triangles, ${Math.round(performance.now() - start)} ms`)

// A plain square house: every wall must face away from its centre, whatever the ring direction.
for (const flip of [false, true]) {
  const r = [[0, 0], [0, 12], [10, 12], [10, 0]], ring = flip ? r.reverse() : r
  const out = buildCity({ buildings: [{ id: 5, nr: "", r: ring, h: [], f: [1, 1, 1, 1] }], ground: {} }).entries()
  for (const { mesh } of out.filter((e) => e.material === "plaster"))
    for (let i = 0; i < mesh.position.length; i += 3) {
      const dx = mesh.position[i] - 5, dz = mesh.position[i + 2] - 6
      if (Math.abs(mesh.normal[i + 1]) < 0.1) assert(dx * mesh.normal[i] + dz * mesh.normal[i + 2] > 0, "wall faces inward")
    }
}

// Random walks never end inside a building, including in concave corners.
const world = new World(city)
// Compare the spatial index against direct crossing tests at vertices and band seams.
for (const [rings, tests] of [[world.bounds, world.boundTests], [world.road, world.roadTests]]) {
  assert.equal(tests.length, rings.length)
  rings.forEach(({ r, h }, i) => {
    for (const [x, z] of r) {
      for (const y of [z, Math.floor(z / 6) * 6, z - 0.001]) {
        assert.equal(tests[i](x, y), inside(r, x, y) && !h?.some(hole => inside(hole, x, y)))
      }
    }
  })
}
let seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
let corners = 0
for (let walk = 0; walk < 10000; walk++) {
  let p = world.nearestFree(rnd() * 300 - 60, rnd() * 800 - 330, 0.32)
  if (!world.free(p.x, p.z, 0.32)) continue
  const a = rnd() * 6.283, speed = 0.05 + rnd() * 3
  for (let i = 0; i < 12; i++) {
    p = world.move(p.x, p.z, Math.cos(a) * speed, Math.sin(a) * speed, 0.32)
    if (p.hit) corners++
    assert(!world.insideBuilding(p.x, p.z), "walked into a building")
    assert(world.free(p.x, p.z, 0.31), "left touching a wall")
  }
}
assert(corners > 1000)
const pocket = new World({ buildings: [{ r: [[0, 0], [0, 10], [10, 10], [10, 7], [3, 7], [3, 3], [10, 3], [10, 0]] }] })
let q = { x: 9, z: 5 }
for (let i = 0; i < 200; i++) q = pocket.move(q.x, q.z, -0.2, 0.13, 0.32)
const settled = { ...q }
for (let i = 0; i < 50; i++) q = pocket.move(q.x, q.z, -0.2, 0.13, 0.32)
assert(Math.hypot(q.x - settled.x, q.z - settled.z) < 0.01, "jitters in a corner")
const wall = pocket.nearestFree(5, 8.5, 0.5)
assert(pocket.free(wall.x, wall.z, 0.5) && !inside(L, 99, 99))
console.log("Geometry and collision tests passed")
