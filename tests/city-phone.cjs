// Phones: the browser ends a page that takes too much memory. Checks the budget and what happens after such an end.
const assert = require("node:assert/strict"), http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const { chromium } = require("playwright")
const root = path.join(__dirname, "../dist"), types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json" }
const server = http.createServer((q, s) => {
  let f = path.join(root, decodeURIComponent(new URL(q.url, "http://x").pathname)); if (f.endsWith("/")) f += "index.html"
  fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); s.end(d) })
})
;(async () => {
  await new Promise((r) => server.listen(0, r))
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), url = `http://localhost:${server.address().port}/city/`
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true })).newPage(), errors = [], asked = []
    page.on("pageerror", (e) => errors.push(e.message)); page.on("request", (r) => asked.push(r.url())); page.on("response", (r) => r.status() >= 400 && !r.url().endsWith("favicon.ico") && errors.push(`${r.status()} ${r.url()}`))
    const ready = () => page.waitForFunction("window.ready", null, { timeout: 60000 }), state = () => page.evaluate(() => ({ level: game.view.level, vram: Math.round(game.view.device._vram.totalUsed / 1048576), people: game.crowd.list.length, alive: localStorage.getItem("presov-alive") }))
    await page.goto(url); await ready(); await page.tap("#start"); await page.waitForTimeout(1500)
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, timeout: 120000 })
    const first = await state(); console.log(JSON.stringify(first))
    assert(first.level === "low" && first.vram < 260 && first.people >= 50 && first.alive === "1", "memory budget")
    assert(!asked.some((u) => /assets\/(tex|people)\/[^/]+\.webp|bike\.glb/.test(u)), "phones never fetch the large pictures")
    // Leaving properly is not a crash.
    await page.goto("about:blank"); await page.goto(url); await ready(); assert.equal((await state()).level, "low")
    // A visit cut short leaves its mark behind: the next one starts in the lightest mode and stays there.
    await page.goto("about:blank"); await page.addInitScript(() => localStorage.setItem("presov-alive", "1")); await page.goto(url); await ready()
    const after = await state(); console.log(JSON.stringify(after)); assert(after.level === "safe" && after.vram < 160, "safe mode after a crash")
    assert.deepEqual(errors, [])
    console.log("City phone test passed")
  } finally { await browser.close(); server.close() }
})().catch((e) => { console.error(e); process.exit(1) })
