const assert = require("node:assert/strict")
const fs = require("node:fs"),
  vm = require("node:vm")
const ctx = vm.createContext({})
vm.runInContext(
  fs.readFileSync(__dirname + "/../dist/dynamics.js", "utf8"),
  ctx,
)
function run(hz) {
  const sim = ctx.newDynamics()
  let air = false,
    impact = 0
  for (let i = 0; i < 20 * hz; i++) {
    const s = sim.advance(
      1 / hz,
      1,
      { w: i < 16 * hz, s: i >= 16 * hz },
      false,
      0.25,
    )
    air ||= !sim.read().ground
    impact = Math.max(s.impact, impact)
  }
  assert(air && impact > 0.2)
  const s = sim.read()
  assert.equal(s.v, 0)
  assert.equal(s.frontOmega, 0)
  assert.equal(s.rearOmega, 0)
  const d = s.distance
  sim.reset()
  assert.equal(sim.read().distance, 0)
  sim.dispose()
  return d
}
const distances = [30, 60, 120, 144].map(run)
assert(Math.max(...distances) - Math.min(...distances) < 0.00001)
console.log("Fixed-step braking and ramp tests passed", distances)
for (let wet of [0, 0.45, 1])
  for (let skate of [false, true]) {
    let surfaces = new Set(),
      sim = ctx.newDynamics((e) => surfaces.add(e.surface))
    for (let i = 0; i < 120 * 90; i++) {
      let k = i % 1800,
        r = sim.advance(
          1 / 120,
          1,
          {
            w: k < 1360,
            s: k >= 1360,
            a: k > 630 && k < 740,
            d: k > 1040 && k < 1140,
          },
          skate,
          wet,
        )
      for (let field of Object.values(r))
        if (typeof field === "number") assert(Number.isFinite(field))
      assert(Math.abs(r.z) <= 6.451 && r.v <= 18)
    }
    for (let mat of ["gravel", "dirt", "grass", wet > 0.36 ? "wet" : "asphalt"])
      assert(surfaces.has(mat))
    sim.dispose()
  }
console.log("Bike, skates and surface tests passed")
