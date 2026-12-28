// Trolleybuses drive like trolleybuses: smooth pedals, exact stops, a tail that follows, room for people.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { Lane, Drive } from "../dist/city/src/drive.js"
import { World } from "../dist/city/src/collision.js"
import { AXLE } from "../dist/city/src/coach.js"
const city = JSON.parse(readFileSync(new URL("../dist/city/data/city.json", import.meta.url))), { hypot, abs, max } = Math
for (const [way, data] of Object.entries(city.transit)) for (const long of [true, false]) {
  const lane = new Lane(data), d = new Drive(lane, long, 30); let fast = 0, pull = 0, stops = 0, bend = 0, off = 0, t = 0, was = d.state
  for (; d.s < lane.length - 5 && t < 600; t += 1 / 60) {
    const v = d.v; d.update(1 / 60); fast = max(fast, d.v); pull = max(pull, abs(d.v - v) * 60)
    if (d.state === "open" && was !== "open") { stops++; assert(abs(d.s - lane.stops[d.stop][0] - 1.2) < 0.6, `${way}: stands at the platform ${d.s - lane.stops[d.stop][0]}`); assert(d.kneel > 0.5) }
    was = d.state; bend = max(bend, abs(d.yaw - d.yaw2) % 6.28 > 3.14 ? 0 : abs(d.yaw - d.yaw2))
    assert(abs(hypot(d.J[0] - d.C[0], d.J[1] - d.C[1]) - AXLE.trailer) < 1e-6, "trailer keeps its length")
    const p = lane.point(d.s - AXLE.wheelbase), B = d.place(-AXLE.wheelbase, 0); off = max(off, hypot(p[0] - B[0], p[1] - B[1]))
  }
  assert(d.s >= lane.length - 5, `${way}: arrives`); assert.equal(stops, lane.stops.length); assert(fast > 8 && fast * 3.6 < 40, `${way}: ${fast}`); assert(pull < 2.2, `comfortable, ${pull}`); assert(off < 3.2, `rear axle ${off}`)
  console.log(way, long ? "18 m" : "12 m", `${(fast * 3.6).toFixed()} km/h`, `${pull.toFixed(2)} m/s²`, `${t.toFixed()} s`, `joint ${(bend * 57.3).toFixed()}°`)
}
// All wheels stay on the road, on the sharpest corner too.
{ const world = new World(city)
  for (const [way, data] of Object.entries(city.transit)) { const lane = new Lane(data), d = new Drive(lane, true, 30); for (let i = 0; i < 24000 && d.s < lane.length - 5; i++) { d.update(1 / 60); if (i % 10 === 0) for (const z of [-1.1, 1.1]) for (const [x, y] of [d.place(0, z), d.place(-AXLE.wheelbase, z), [d.C[0] - Math.cos(d.yaw2) * z, d.C[1] + Math.sin(d.yaw2) * z]]) assert(world.height(x, y) < -0.02, `${way}: wheel on the pavement at ${x.toFixed()} ${y.toFixed()}`) } } }
// Somebody steps out 20 m ahead. The gap already contains 1.1 m to spare.
{ const lane = new Lane(city.transit["south-west"]), d = new Drive(lane, true, 700); for (let i = 0; i < 120; i++) d.update(1 / 60); const at = d.s + 20; for (let i = 0; i < 600; i++) { d.gap = max(0, at - d.s); d.update(1 / 60) } assert(d.v < 0.05 && d.s < at + 0.3, `stops for people, ${d.v} ${at - d.s}`) }
console.log("Vehicle tests passed")
