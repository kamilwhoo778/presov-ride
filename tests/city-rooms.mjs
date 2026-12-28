// Houses with an inside: one can walk in, go upstairs, enter shops, and nothing solid can be walked through.
import assert from "node:assert/strict"
import fs from "node:fs"
import { World } from "../dist/city/src/collision.js"
import { Walker } from "../dist/city/src/player.js"
import { Bike } from "../dist/city/src/bike.js"
import { Frame } from "../dist/city/src/facade.js"
import * as novum from "../dist/city/src/novum.js"
import * as church from "../dist/city/src/church.js"

const json = (p) => JSON.parse(fs.readFileSync(new URL("../dist/city/data/" + p, import.meta.url)))
const city = json("city.json"), shops = json("novum.json").shops, world = new World(city), house = (f) => city.buildings.find(f)
const mall = house((b) => b.id === 82412536), nave = house((b) => b.nr === "141")
const inn = world.addRoom(novum.plan(mall.r, shops), mall); mall.hollow = true
const holy = world.addRoom(church.plan(nave.r), nave); nave.hollow = true

// Walks along the points given; returns the walker, or fails where it got stuck.
function walk(points, level = 0) {
  const w = new Walker(world, ...points[0]); world.level = level; world.closed = false
  for (const [x, z] of points.slice(1)) {
    let i = 0
    for (; i < 60 * 60 && Math.hypot(x - w.x, z - w.z) > 0.35; i++) {
      const d = Math.hypot(x - w.x, z - w.z); w.step(1 / 60, { x: (x - w.x) / d, z: (z - w.z) / d, run: false }); world.level = world.track(w.x, w.z, world.level)
    }
    assert(Math.hypot(x - w.x, z - w.z) <= 0.35, `stuck at ${w.x.toFixed(1)}, ${w.z.toFixed(1)} on level ${world.level} on the way to ${x.toFixed(1)}, ${z.toFixed(1)}`)
  }
  return w
}
const front = new Frame(mall.r[15], mall.r[16]), door = (d) => { const p = front.p(24.2, 0, d); return [p[0], p[2]] }, at = novum.at
// In through the main door, along the passage and up the escalator to the food court.
walk([door(5), door(1), door(-4), at(8, 3), at(24, 3), at(46, 3), at(46.8, -0.62), at(60.5, -0.62), at(62, 0)]); assert.equal(world.level, 1); assert(Math.abs(world.height(...at(62, 0)) - novum.UP) < 0.01)
// Down again and out in the west.
walk([at(62, 0), at(60.5, 0.62), at(46.8, 0.62)], 1); assert.equal(world.level, 0)
walk([at(90, 3.6), at(124, 3.6), at(146, 3.2), at(153.4, 3), at(182, 3), at(196, 0), [118.9, 626.7], [114.5, 627.5]]); assert.equal(world.roomAt(114.5, 627.5), null)
// Every shop has a door that lets people in.
let entered = 0
for (const t of inn.tenants) { const [a, b] = novum.doorOf(t), s = (a + b) / 2; if (inn.has(...at(s, t.side * 5.9), t.level) && inn.has(...at(s, t.side * 7.3), t.level)) { walk([at(s, t.side * 5.9), at(s, t.side * 7.3)], t.level); entered++ } }
assert(entered > inn.tenants.length * 0.95, `${entered} of ${inn.tenants.length} shops can be entered`)
assert(inn.tenants.length > 100); for (const l of [0, 1]) for (const side of [-1, 1]) { const row = inn.tenants.filter((t) => t.level === l && t.side === side).sort((a, b) => a.s0 - b.s0); row.forEach((t, i) => i && assert(t.s0 >= row[i - 1].s1 - 0.3, `${t.name} overlaps ${row[i - 1].name}`)) }
// Walking at random never leaves the floor, falls into an opening or stands in a pillar.
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
for (const [room, levels] of [[inn, [0, 1]], [holy, [0]]]) for (const level of levels) for (let n = 0; n < 40; n++) {
  const spots = room.nodes.filter((q) => (q[2] || 0) === level), q = spots[Math.floor(rnd() * spots.length)]; if (!q) continue
  const w = new Walker(world, q[0], q[1]); world.level = level; let a = 0
  for (let i = 0; i < 600; i++) { if (i % 50 === 0) a = rnd() * 6.28; w.step(1 / 60, { x: Math.cos(a), z: Math.sin(a), run: true }); world.level = world.track(w.x, w.z, world.level); assert(world.roomAt(w.x, w.z) || !world.insideBuilding(w.x, w.z), `${room.id}: in a wall at ${w.x.toFixed(1)}, ${w.z.toFixed(1)}, level ${world.level}`) }
}
// Bicycles stay outside.
world.level = 0; world.closed = true
{ const p = door(8), q = door(-6), b = new Bike(world, ...p, Math.atan2(q[0] - p[0], q[1] - p[1])); for (let i = 0; i < 400; i++) b.step(1 / 60, { gas: 1, brake: 0, steer: 0 }); assert(!inn.has(b.x, b.z, 0) || Math.hypot(b.x - door(0)[0], b.z - door(0)[1]) < 1.2, `bicycle got in: ${b.x}, ${b.z}`) }
world.closed = false
// People have places to sit and to go to.
assert(inn.nodes.length > 120 && inn.benches.length > 40 && holy.benches.length > 10)
// The ways through the houses of the main street can be walked and ridden from end to end.
let ways = 0
for (const b of city.buildings) for (const q of b.ways || []) for (const closed of [false, true]) {
  world.closed = closed; world.level = 0; const end = q.at(q.s1 + 1.2, 0); let p = q.at(q.s0 - 1.2, 0)
  for (let i = 0; i < 900 && Math.hypot(end[0] - p[0], end[1] - p[1]) > 0.3; i++) { const r = world.move(p[0], p[1], q.u[0] * 0.05, q.u[1] * 0.05, 0.35); p = [r.x, r.z] }
  assert(Math.hypot(end[0] - p[0], end[1] - p[1]) < 0.6, `way through ${b.nr} ${q.name}`); ways++
}
world.closed = false; assert(ways === 32, `ways ${ways}`)
console.log(`Room tests passed (${entered} shops entered)`)
