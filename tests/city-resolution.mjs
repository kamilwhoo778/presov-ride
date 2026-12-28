import assert from "node:assert/strict"

globalThis.location = { search: "?lite=0" }
const { View, LEVELS } = await import("../dist/city/src/render.js")

for (const [name, q] of Object.entries(LEVELS)) {
  const frame = { rendering: {}, update() {} }
  const view = Object.assign(Object.create(View.prototype), { q, frame })
  view.setScale(q.scale)
  for (let i = 0; i < 800; i++) view.pace(0.033)
  assert.equal(frame.rendering.renderTargetScale, q.scale * 0.85, name)
  assert.equal(frame.rendering.sharpness, 0, name)
  assert.equal(q.samples, name === "safe" ? 1 : 4, name)
  for (let i = 0; i < 2400; i++) view.pace(0.014)
  assert.equal(frame.rendering.renderTargetScale, q.scale, name)
}
