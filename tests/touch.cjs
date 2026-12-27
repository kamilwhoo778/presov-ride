const assert = require("node:assert/strict"),
  vm = require("node:vm"),
  fs = require("node:fs")
const nodes = {},
  $ = (id) =>
    (nodes[id] ??= {
      style: {},
      classList: { add() {}, remove() {}, toggle() {} },
      addEventListener() {},
      setAttribute() {},
      setPointerCapture() {},
      getBoundingClientRect: () => ({ left: 0, width: 140 }),
    })
const ctx = vm.createContext({
  window: { addEventListener() {} },
  document: { addEventListener() {} },
  matchMedia: () => ({ matches: true }),
  $,
  keys: {},
  changeCam(n) {
    assert.equal(n, 1)
  },
  paused: false,
  setPause() {},
  abs: Math.abs,
  clamp: (v, a, b) => Math.max(a, Math.min(v, b)),
  max: Math.max,
})
vm.runInContext(
  fs.readFileSync(__dirname + "/../dist/mobile.js", "utf8") +
    ";mountRideControls()",
  ctx,
)
$("gas").onpointerdown({ pointerId: 1 })
$("stick").onpointerdown({ pointerId: 2, clientX: 95 })
assert(ctx.keys.gas && ctx.keys.axis > 0 && ctx.keys.axis < 0.5)
$("stick").onpointermove({ pointerId: 2, clientX: 0 })
assert.equal(ctx.keys.axis, -1)
$("gas").onpointerup({ pointerId: 1 })
assert.equal(ctx.keys.axis, -1)
$("stick").onpointercancel({ pointerId: 2 })
assert.equal(ctx.keys.axis, 0)
$("cruise").onclick()
assert(ctx.keys.cruise)
$("brake").onpointerdown({ pointerId: 3 })
assert(!ctx.keys.cruise && ctx.keys.brake)
$("brake").onlostpointercapture({ pointerId: 3 })
assert(!ctx.keys.brake)
console.log("Touch steering, drive, cancel and brake tests passed")
