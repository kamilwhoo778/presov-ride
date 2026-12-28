import assert from "node:assert/strict"

globalThis.location = { search: "?lite=0" }
const { View, LEVELS } = await import("../dist/city/src/render.js")

for (const [name, q] of Object.entries(LEVELS)) {
  const frame = { rendering: {}, update() {} }
  const view = Object.assign(Object.create(View.prototype), { q, frame })
  view.setScale(q.scale)
  function windowAt(dt) {
    for (let i = 0; i < 35; i++) assert(!view.pace(dt))
    return view.pace(dt)
  }
  assert(!windowAt(0.033)) // reach floor
  assert(!windowAt(0.033))
  assert(!windowAt(1 / 60)) // isolated slowdown resets the streak
  assert(!windowAt(0.033))
  assert(!windowAt(0.033))
  assert(windowAt(0.033))
  assert(!view.pace(1)) // background tab
  assert(!windowAt(0.033))
  assert.equal(frame.rendering.renderTargetScale, q.scale * 0.85, name)
  assert.equal(frame.rendering.sharpness, 0, name)
  assert.equal(q.samples, name === "safe" ? 1 : 4, name)
  for (let i = 0; i < 2400; i++) view.pace(0.014)
  assert.equal(frame.rendering.renderTargetScale, q.scale, name)
}

// Thin geometry should have a stable screen width across adaptive resolution and zoom.
const uniforms = new Map()
const view = Object.assign(Object.create(View.prototype), {
  frame: { dof: {}, update() {} }, focus: { blur: 0 }, q: {},
  camera: { camera: { fov: 58 }, getPosition: () => ({ x: 0, y: 1, z: 2 }) },
  device: { height: 1080, scope: { resolve: key => ({ setValue: value => uniforms.set(key, value) }) } },
  turns: { step() {} }
})
for (const fov of [52, 66, 78]) for (const scale of [0.72, 0.85, 1, 1.25]) {
  view.camera.camera.fov = fov
  view.scale = scale
  view.shoot(1 / 60)
  const diameter = uniforms.get("uLineRadius") * view.device.height * scale / Math.tan(fov * Math.PI / 360)
  assert(Math.abs(diameter - 1.2) < 1e-6)
}
