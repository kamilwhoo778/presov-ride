// Riding along in a trolleybus or bus: the rider keeps one place in the vehicle's frame through starts, stops and corners
// at 30, 60 and 144 frames a second, moves evenly in the world, gets off onto free pavement and is let off before the
// vehicle leaves the map.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { Lane, Drive } from "../dist/city/src/drive.js"
import { World } from "../dist/city/src/collision.js"
import { front, rear } from "../dist/city/src/coach.js"
import { Ride, boardable, terminus } from "../dist/city/src/ride.js"
import { wrap } from "../dist/city/src/rig.js"
const city = JSON.parse(readFileSync(new URL("../dist/city/data/city.json", import.meta.url))), world = new World(city), { hypot, abs, max, min } = Math
const doors = { true: [front(true), rear()], false: [front(false)] }
for (const k in doors) doors[k] = doors[k].flatMap((b, i) => b.doors.flatMap((x) => [1, -1].map((w) => ({ centre: x, w, back: !!i }))))
let most = 0
const ends = {}, on = (x, z, boxes) => boxes.some((m) => { const dx = x - m.x, dz = z - m.z; return abs(dx * m.s + dz * m.c) < m.l + 0.3 && abs(dx * m.c - dz * m.s) < m.w + 0.3 })

for (const [way, data] of Object.entries(city.transit)) for (const long of [true, false]) for (const hz of [30, 60, 144]) {
  const dt = 1 / hz, lane = new Lane(data), _ = (lane.end = ends[way] ??= terminus(lane, world)), drive = new Drive(lane, long, 30), v = { drive, long, doors: doors[long], gone: false }, tag = `${way} ${long ? 18 : 12} m ${hz} Hz`
  const frame = () => { drive.update(dt); world.movers = drive.boxes() }
  // Wait at the first stop until the doors are open, then get on through the rear door of the last body.
  let t = 0; while (!(drive.state === "open" && drive.open > 0.8) && t < 300) { frame(); t += dt }
  assert(t < 300, `${tag}: opens its doors`)
  const door = v.doors.filter((q) => q.w > 0).at(-1), [ox, oz] = drive.place(door.centre, 1.75, door.back), ride = new Ride(v, door, ox, oz, world.height(ox, oz))
  const first = drive.stop
  assert.equal(drive.end, lane.end, `${tag}: will halt before the edge of the map`)
  let last = { ...ride.place() }, yaw = ride.yaw, turned = 0, fastest = 0, stops = 0, was = drive.state, uneven = 0, walked = 0, spin = 0
  for (let i = 0; i < hz * 900 && !ride.why; i++) {
    frame(); t += dt
    // Walk up and down the aisle for a while after each start.
    const along = ride.u === 1 && drive.state === "drive" && drive.wait < 4 ? (drive.wait < 2 ? 1.1 : -1.1) : 0, before = ride.x
    const p = ride.step(dt, along), l = ride.local(p.x, p.z, [0, 0]), step = hypot(p.x - last.x, p.z - last.z), y = ride.yaw
    if (ride.u === 1) {
      assert(abs(l[0] - ride.x) < 1e-6 && abs(l[1]) < 1e-6, `${tag}: stays put in the vehicle ${l}`)
      assert(ride.x >= ride.range[0] && ride.x <= ride.range[1], `${tag}: inside the aisle ${ride.x}`)
      assert(step <= drive.v * dt + abs(ride.x - before) + 0.02, `${tag}: no jump, ${step} at ${drive.v}`)
      // Without interpolation a 144 Hz frame would move by nothing or by a whole 60 Hz step.
      if (drive.v > 4 && !along) { const r = step / (drive.v * dt); if (r < 0.75 || r > 1.3) uneven++ }
      walked += abs(ride.x - before)
    }
    assert(abs(p.y - last.y) < 0.02 && (ride.u < 1 || (p.y > 0.1 && p.y < 0.3)), `${tag}: on the floor, ${p.y}`)
    spin = max(spin, abs(wrap(y - yaw)) / dt); turned += abs(wrap(y - yaw)); fastest = max(fastest, drive.v)
    if (drive.state === "open" && was !== "open") {
      stops++
      // Every stop on the way lets the rider off onto free pavement next to the door.
      const s = ride.exit(world); assert(world.free(s.x, s.z, 0.35) && world.height(s.x, s.z) >= 0 && !on(s.x, s.z, drive.boxes()), `${tag}: safe ground at stop ${drive.stop}`)
    }
    was = drive.state; last = { ...p }; yaw = y
  }
  assert.equal(ride.why, "end", `${tag}: let off at the last halt`)
  assert(drive.v < 0.05 && abs(drive.end - drive.s) < 1 && drive.state === "open", `${tag}: stands still with doors open at the last halt`)
  assert.equal(stops, lane.stops.length - first, `${tag}: called at every stop`)
  most = max(most, turned); assert(fastest > 8 && turned > 0.05 && spin < 1.3, `${tag}: started, braked and turned (${fastest.toFixed(1)} m/s, ${turned.toFixed(2)} rad, ${spin.toFixed(2)} rad/s)`)
  assert(walked > 1, `${tag}: walked along the aisle`)
  assert(uneven < hz * 0.5, `${tag}: even motion, ${uneven} uneven frames`)
  // Off: over to the door, down the step, onto the spot, without a jump.
  ride.leave(world); last = { ...ride.place() }
  for (let i = 0; i < hz * 6 && !ride.out; i++) { frame(); const p = ride.step(dt); assert(drive.state === "open", `: doors wait`); assert(hypot(p.x - last.x, p.z - last.z) < 3.5 * dt + 0.01, `${tag}: steps out smoothly`); last = { ...p } }
  assert(ride.out && hypot(last.x - ride.spot.x, last.z - ride.spot.z) < 0.02, `${tag}: ends on the spot`)
  assert(world.free(ride.spot.x, ride.spot.z, 0.35) && !on(ride.spot.x, ride.spot.z, drive.boxes()), `${tag}: free ground at the end`)
  ride.release(); assert(!boardable(v), `${tag}: nobody gets on for the last metres`)
  // The vehicle then goes on and leaves the map, and the halt is not counted as a stop.
  const stop = drive.stop; for (let i = 0; i < hz * 30 && drive.state !== "drive"; i++) frame()
  assert(drive.end == null && drive.stop === stop, `${tag}: drives on`)
  for (let i = 0; i < hz * 200 && drive.s < lane.length - 4; i++) frame()
  assert(drive.s >= lane.length - 4, `${tag}: leaves the map`)
  if (hz === 60) console.log(tag, `${stops} stops`, `${t.toFixed()} s`, `turn ${spin.toFixed(2)} rad/s`)
}
assert(most > 1, `some ride goes round corners,  rad`)
// Getting off half way: the vehicle no longer halts at the edge of the map. A vehicle that leaves anyway sends the rider off.
{
  const lane = new Lane(city.transit["south-west"]), _ = (lane.end = terminus(lane, world)), drive = new Drive(lane, true, 30), v = { drive, long: true, doors: doors.true, gone: false }
  while (drive.state !== "open") drive.update(1 / 60)
  for (let i = 0; i < 120; i++) drive.update(1 / 60)
  const ride = new Ride(v, v.doors[0], ...drive.place(v.doors[0].centre, 1.75)); ride.step(2); assert(ride.free, "can get off again"); ride.leave(world)
  for (let i = 0; i < 360 && !ride.out; i++) ride.step(1 / 60)
  ride.release(); assert(ride.out && drive.end == null, "no halt left for nobody")
  const other = new Ride(v, v.doors[0], ...drive.place(v.doors[0].centre, 1.75)); v.gone = true; assert.equal(other.why, "gone", "vehicle gone")
}
console.log("Ride tests passed")
