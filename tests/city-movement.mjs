import assert from "node:assert/strict"
import fs from "node:fs"
import { World } from "../dist/city/src/collision.js"
import { Walker } from "../dist/city/src/player.js"
import { Bike, dismount } from "../dist/city/src/bike.js"
import { Clips, Rig, wrap } from "../dist/city/src/rig.js"
const at = (p) => new URL("../dist/city/" + p, import.meta.url)
const open = new World({ buildings: [] }), city = new World(JSON.parse(fs.readFileSync(at("data/city.json"))))

// Same distance at any frame rate.
const distances = [30, 60, 144].map((hz) => { const w = new Walker(open); for (let i = 0; i < 10 * hz; i++) w.step(1 / hz, { x: 0, z: 1, run: i > 4 * hz }); return w.z })
assert(Math.max(...distances) / Math.min(...distances) < 1.01, distances.join())
const rides = [30, 60, 144].map((hz) => { const b = new Bike(open); for (let i = 0; i < 10 * hz; i++) b.step(1 / hz, { gas: 1, brake: 0, steer: i > 5 * hz ? 0.4 : 0 }); return [b.x, b.z] })
assert(Math.hypot(rides[0][0] - rides[2][0], rides[0][1] - rides[2][1]) < 0.8)
// Steering right turns right: facing +Z, right is -X.
assert(rides[0][0] < -1, "steering is mirrored")

// Returning to a tab after five minutes does not teleport.
const gap = new Walker(open); for (let i = 0; i < 120; i++) gap.step(1 / 60, { x: 0, z: 1, run: true }); const z = gap.z; gap.step(300, { x: 0, z: 1, run: true }); assert(gap.z - z < 1)

// Walking at a slant into a wall or a row of posts slides along it instead of sticking; head-on still stops.
const along = (world, deg) => { const a = (deg * Math.PI) / 180, w = new Walker(world); for (let i = 0; i < 240; i++) w.step(1 / 60, { x: Math.cos(a), z: Math.sin(a), run: false }); return w.x }
const wall = new World({ buildings: [{ r: [[-50, 1], [50, 1], [50, 5], [-50, 5]] }] }), posts = new World({ buildings: [] })
for (let x = -30; x <= 30; x += 0.35) posts.addCircle(x, 1, 0.17)
assert(along(wall, 60) > 2, "sticks to a wall at 30 degrees off head-on")
assert(along(posts, 45) > 2.5, "sticks to a row of posts")
assert(along(wall, 85) < 0.3, "slides along a wall it walks straight into")
// Letting go of the stick at a sprint plants the feet within two metres.
{ const w = new Walker(open); for (let i = 0; i < 240; i++) w.step(1 / 60, { x: 0, z: 1, run: true }); const z0 = w.z; for (let i = 0; i < 120; i++) w.step(1 / 60, { x: 0, z: 0 }); assert(!w.speed && w.z - z0 < 2, String(w.z - z0)) }

// Bike never enters a building, and getting off always lands in free space.
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
for (let n = 0; n < 60; n++) {
  const p = city.nearestFree(rnd() * 200 - 40, rnd() * 600 - 250, 0.45), b = new Bike(city, p.x, p.z, rnd() * 6.28)
  if (!city.free(p.x, p.z, 0.44)) continue
  let steer = 0
  for (let i = 0; i < 900; i++) { if (i % 90 === 0) steer = rnd() * 2 - 1; const s = b.step(1 / 60, { gas: 1, brake: 0, steer }); assert(!city.insideBuilding(b.x, b.z)); assert(Object.values(s).every(Number.isFinite)); if (i % 60 === 0) { const d = dismount(city, b); assert(city.free(d.x, d.z, 0.3), "dismounted into a wall") } }
}

// Animation on the real skeleton.
const glb = fs.readFileSync(at("assets/people/player.glb")), json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)))
const offsets = {}, parents = {}
json.nodes.forEach((n) => { offsets[n.name] = n.translation || [0, 0, 0]; for (const c of n.children || []) parents[json.nodes[c].name] = n.name })
const bin = fs.readFileSync(at("data/clips.bin")), clips = new Clips(JSON.parse(fs.readFileSync(at("data/clips.json"))), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length))
const rig = new Rig(clips, offsets, parents), w = new Walker(open), dt = 1 / 60
const idx = (n) => clips.bones.indexOf(n), feet = ["Bip01 L Toe0", "Bip01 R Toe0"].map(idx), head = idx("Bip01 Head")
let slide = 0, stance = 0, jump = 0, old = null, low = 9, high = -9, worst = 0
const stats = {}
for (let i = 0; i < 60 * 30; i++) {
  const t = i * dt, input = t < 2 ? [0, 0, 0] : t < 8 ? [0, 1, 0] : t < 14 ? [0, 1, 1] : t < 18 ? [1, 0.3, 0] : t < 20 ? [0, 0, 0] : t < 25 ? [-1, 0, 0] : [0, 0, 0]
  const body = w.step(dt, { x: input[0], z: input[1], run: !!input[2] }), W = rig.update(dt, body), now = W.map((b) => b.p.slice())
  assert(W.every((b) => b.p.every(Number.isFinite) && b.q.every(Number.isFinite)))
  const phase = t < 2 ? "idle" : t < 8 ? "walk" : t < 14 ? "run" : t < 18 ? "turn" : t < 20 ? "stop" : t < 25 ? "back" : "end", s = (stats[phase] ??= { slide: 0, n: 0, jump: 0 })
  if (old) {
    feet.forEach((f, k) => { if (rig.feet[k].locked) { const d = Math.hypot(now[f][0] - old[f][0], now[f][2] - old[f][2]); s.slide += d; s.n++ } low = Math.min(low, now[f][1]); })
    for (let b = 0; b < now.length; b++) { const d = Math.hypot(...now[b].map((v, k) => v - old[b][k])) / dt; if (d > s.jump) { s.jump = d; s.bone = clips.bones[b]; s.t = t.toFixed(2) } }
    high = Math.max(high, now[head][1])
  }
  old = now
}
for (const [k, s] of Object.entries(stats)) console.log(k.padEnd(5), "locked", s.n, "slide mm/frame", ((1000 * s.slide) / Math.max(1, s.n)).toFixed(2), "fastest joint", s.jump.toFixed(1), "m/s", s.bone, s.t)
console.log("lowest toe", low.toFixed(3), "highest head", high.toFixed(2))
assert(stats.walk.n > 200 && (1000 * stats.walk.slide) / stats.walk.n < 6, "feet slide while walking")
assert((1000 * stats.idle.slide) / stats.idle.n < 0.8, "feet slide while standing")
assert(low > -0.03 && high < 1.95 && high > 1.5)
for (const s of Object.values(stats)) assert(s.jump < 14, "pose pops")

// A passer-by turning on the spot steps round instead of twisting the legs; walking slowly does not skate.
for (const set of ["m", "f"]) {
  const r = new Rig(clips, offsets, parents, { set, seed: 5.4, vary: 1 }), b = { x: 0, z: 0, yaw: 0, speed: 0, turn: 0 }
  let prev = null, twist = 0, steps = 0, pop = 0, slid = 0, n = 0
  for (let i = 0; i < 60 * 8; i++) {
    const t = i * dt
    if (t < 4) { const off = wrap((Math.floor(t / 2) % 2 ? 0 : 2) - b.yaw), k = Math.abs(off) > 0.25 ? Math.max(-2.6, Math.min(2.6, off * 4)) : 0; b.turn += (k - b.turn) * (1 - Math.exp(-dt * 8)); b.yaw = wrap(b.yaw + b.turn * dt) }
    else { b.turn = 0; b.speed = 0.35; b.x += Math.sin(b.yaw) * b.speed * dt; b.z += Math.cos(b.yaw) * b.speed * dt }
    const W = r.update(dt, { ...b }), now = W.map((w) => w.p.slice())
    r.feet.forEach((f, k) => { if (f.locked) twist = Math.max(twist, Math.abs(wrap(b.yaw - f.yaw))); if (f.step === 0) steps++; if (prev && f.locked && t > 4.5) { slid += Math.hypot(now[feet[k]][0] - prev[feet[k]][0], now[feet[k]][2] - prev[feet[k]][2]); n++ } })
    if (prev) for (let j = 0; j < now.length; j++) pop = Math.max(pop, Math.hypot(...now[j].map((v, q) => v - prev[j][q])) / dt)
    prev = now
  }
  console.log(set, "spot turn steps", steps, "most twist", twist.toFixed(2), "slow walk slide mm/frame", ((1000 * slid) / n).toFixed(2), "fastest joint", pop.toFixed(1))
  assert(steps >= 4 && twist < 1.15, "legs twist while turning on the spot")
  assert(n > 200 && (1000 * slid) / n < 3, "feet slide while walking slowly")
  assert(pop < 14, "pose pops")
}
console.log("Movement and animation tests passed")
