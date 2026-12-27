// Plays the city in a real browser: load, walk, run into a wall, ride, get off, and the touch layout.
const assert = require("node:assert/strict"), http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const { chromium } = require("playwright")
const root = path.join(__dirname, "../dist"), types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".txt": "text/plain" }
const server = http.createServer((q, s) => {
  let f = path.join(root, decodeURIComponent(new URL(q.url, "http://x").pathname)); if (f.endsWith("/")) f += "index.html"
  fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); s.end(d) })
})
async function open(browser, options, query) {
  const page = await (await browser.newContext(options)).newPage(), errors = []
  page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => m.type() === "error" && errors.push(m.text()))
  page.on("response", (r) => r.status() >= 400 && !r.url().endsWith("favicon.ico") && errors.push(`${r.status()} ${r.url()}`))
  await page.goto(`http://localhost:${server.address().port}/city/?${query}`)
  await page.waitForFunction("window.ready", null, { timeout: 60000 })
  return { page, errors }
}
;(async () => {
  await new Promise((r) => server.listen(0, r))
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] })
  try {
    const { page, errors } = await open(browser, { viewport: { width: 480, height: 270 } }, "q=low&lab")
    const r = await page.evaluate(() => {
      lab.freeze()
      const h = lab.hero, at = () => [h.x, h.z], gone = (a) => Math.hypot(h.x - a[0], h.z - a[1]), out = {}
      let p = at(); lab.run(3, "KeyW"); out.walk = gone(p)
      p = at(); lab.run(2, "KeyW ShiftLeft"); out.run = gone(p)
      // Straight at the cathedral for a long time: must be stopped by its wall.
      lab.eye.yaw = Math.atan2(25 - h.x, 29 - h.z); p = at()
      for (let i = 0; i < 25; i++) { lab.eye.idle = 0; lab.run(1, "KeyW ShiftLeft") }
      out.inside = !lab.world.free(h.x, h.z, 0.2)
      const n = lab.world.nearestFree(46, 84, 0.6); Object.assign(h.walker, { x: n.x, z: n.z }); lab.run(0.1)
      const b = lab.world.nearestFree(47, 82.5, 0.6); Object.assign(h.bike, { x: b.x, z: b.z, yaw: -2.6, speed: 0 }); lab.run(0.1)
      lab.input.hit.add("KeyE"); lab.run(0.1); out.on = h.riding
      p = at(); lab.run(4, "KeyW"); out.ride = gone(p); out.kmh = h.speed * 3.6
      lab.input.hit.add("KeyE"); lab.run(4); out.off = !h.riding; out.stand = lab.world.free(h.x, h.z, 0.2)
      out.finite = [h.x, h.z, h.yaw].every(Number.isFinite); out.street = document.querySelector("#street").textContent
      return out
    })
    console.log(JSON.stringify(r))
    assert(r.walk > 3 && r.walk < 6, "walking pace"); assert(r.run > 5, "running pace"); assert(!r.inside, "stopped by walls")
    assert(r.on && r.ride > 8 && r.kmh > 12, "gets on and rides"); assert(r.off && r.stand && r.finite, "gets off onto free ground"); assert(r.street, "street name")
    assert.deepEqual(errors, [])
    await page.context().close()
    const phone = await open(browser, { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }, "q=low")
    await phone.page.tap("#start")
    await phone.page.waitForSelector("#stick", { state: "visible" })
    const m = await phone.page.evaluate(() => ({ wide: document.documentElement.scrollWidth, pads: [...document.querySelectorAll("#pads button")].filter((b) => b.offsetWidth).map((b) => { const q = b.getBoundingClientRect(); return [b.textContent, Math.min(q.width, q.height), q.left >= 0 && q.right <= innerWidth && q.bottom <= innerHeight] }) }))
    console.log(JSON.stringify(m))
    assert(m.wide <= 390, "no sideways scrolling"); assert(m.pads.length >= 2 && m.pads.every((p) => p[1] >= 40 && p[2]), "buttons reachable by thumb")
    assert.deepEqual(phone.errors, [])
    if (process.env.SHOT) await phone.page.screenshot({ path: process.env.SHOT })
    console.log("City browser test passed")
  } finally { await browser.close(); server.close() }
})().catch((e) => { console.error(e); process.exit(1) })
