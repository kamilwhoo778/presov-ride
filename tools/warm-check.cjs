// Hitches in play (warmup.js): load time and memory, then the first 30 s of play (standing, walking off, running),
// a run up to Novum and in through its door, and a walk into the co-cathedral. Counts long frames (> 33 ms), network
// requests and new shader programs in each part. Nothing may be fetched or compiled once the start button is on.
//   CHROMIUM_PATH=<chrome.exe> node tools/warm-check.cjs [--tiers medium,low-lite] [--out file.json] [--strict]
// Needs a real GPU, so it is not part of CI. One browser at a time, closed after every tier. WARM_PROFILE sets where the browser profile goes.
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), os = require("node:os")
const { chromium } = require("playwright")
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d }
const TIERS = { medium: "q=medium&lite=0", high: "q=high&lite=0", low: "q=low&lite=0", "low-lite": "q=low&lite=1" }
const tiers = arg("tiers", "medium,low-lite").split(","), out = arg("out", ""), strict = process.argv.includes("--strict")
const root = path.join(__dirname, "../dist"), types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".mp3": "audio/mpeg", ".webp": "image/webp", ".txt": "text/plain", ".wasm": "application/wasm" }
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(new URL(q.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html"; const f = path.join(root, p)
  fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); s.end(d) })
})

// In the page: a frame clock, a request log and a steering loop that walks the player to a list of points.
const PROBE = () => {
  const P = (window.__probe = { phase: "idle", frames: [], fetches: [], route: null, keys: [] }), dev = lab.app.graphicsDevice
  new PerformanceObserver((l) => { for (const e of l.getEntries()) P.fetches.push([P.phase, e.name.replace(location.origin, "")]) }).observe({ type: "resource" })
  // Where a slow frame went: the engine's update and render, and the game's own parts by name.
  const cost = {}, g = window.game, app = lab.app
  for (const [k, o, m] of [["rooms", g.inner, "update"], ["sight", g.sight, "update"], ["crowd", g.crowd, "update"], ["transit", g.transit, "update"], ["plants", g.spots.forest, "update"], ["view", g.view, "shoot"], ["player", g.avatar, "update"]]) {
    const f = o[m].bind(o); o[m] = (...a) => { const t = performance.now(), r = f(...a); cost[k] = (cost[k] || 0) + performance.now() - t; return r }
  }
  let mark = 0
  app.on("frameupdate", () => { mark = performance.now() }); app.on("framerender", () => { cost.update = (cost.update || 0) + performance.now() - mark; mark = performance.now() }); app.on("frameend", () => { cost.render = (cost.render || 0) + performance.now() - mark })
  P.spikes = []
  let last = performance.now()
  const tick = (now) => {
    P.frames.push([P.phase, now - last])
    // When an inside was last switched on or off (shown only near its door).
    const shown = g.inner.list.map((q) => (q.root?.enabled ? 1 : 0)).join(""); if (shown !== P.shown) { P.shown = shown; P.switched = now }
    if (now - last > 100) P.spikes.push({ phase: P.phase, ms: Math.round(now - last), at: [Math.round(lab.hero.x), Math.round(lab.hero.z)], inside: shown, switched: Math.round(now - (P.switched || 0)), ...Object.fromEntries(Object.entries(cost).map(([k, v]) => [k, Math.round(v)])) })
    for (const k in cost) delete cost[k]
    last = now
    if (P.frames.length % 30 === 0 && P.route) (P.track ??= []).push([P.phase, Math.round(lab.hero.x), Math.round(lab.hero.z)])
    const r = P.route
    if (r && r.i < r.points.length) {
      const h = lab.hero, [x, z] = r.points[r.i], d = Math.hypot(x - h.x, z - h.z)
      // Bollards and benches stand in front of doors: when the player has not moved for half a second, step aside.
      r.moved = (r.moved || 0) + 1; if (!r.from || Math.hypot(h.x - r.from[0], h.z - r.from[1]) > 0.3) { r.from = [h.x, h.z]; r.moved = 0 }
      if (r.moved > 30) { r.dodge = 40; r.moved = 0; r.side = -(r.side || -1) }
      if (d < 0.8) r.i++
      else { lab.eye.yaw = Math.atan2(x - h.x, z - h.z) + (r.dodge-- > 0 ? 1.2 * r.side : 0); lab.eye.pitch = 0.06 }
      lab.input.keys = new Set(r.i < r.points.length ? (r.run && r.i < r.run ? ["KeyW", "ShiftLeft"] : ["KeyW"]) : [])
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  P.programs = () => dev.shaders.length
  P.teleport = (x, z, yaw) => { const h = lab.hero, w = h.walker; Object.assign(w, { x, z, px: x, pz: z, yaw, pyaw: yaw, speed: 0 }); h.x = x; h.z = z; h.level = 0; lab.eye.snap(yaw) }
  // A door of a building with an inside: its middle and the way out.
  P.door = (tone) => {
    const q = lab.inner.list.find((q) => q.room.tone === tone && q.room.veil), { a, b } = q.room.veil, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, dx = b[1] - a[1], dz = a[0] - b[0], l = Math.hypot(dx, dz)
    const n = [dx / l, dz / l], probe = (s) => lab.world.roomAt?.(mx + n[0] * s * 3, mz + n[1] * s * 3)
    const s = probe(1) ? -1 : 1 // outwards is where no room is
    return { m: [mx, mz], out: [n[0] * s, n[1] * s] }
  }
}

// again: the same profile a second time, as for a returning player whose browser keeps compiled programs. Load only.
async function tier(name, again = false) {
  const dir = path.join(process.env.WARM_PROFILE || os.tmpdir(), `city-warm-${name}`); if (!again) fs.rmSync(dir, { recursive: true, force: true })
  const context = await chromium.launchPersistentContext(dir, { executablePath: process.env.CHROMIUM_PATH, headless: true, viewport: { width: 960, height: 540 }, deviceScaleFactor: 1, args: ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=d3d11", "--mute-audio", "--enable-precise-memory-info"] })
  const page = context.pages()[0] || await context.newPage(), errors = [], wait = (s) => page.waitForTimeout(s * 1000)
  page.on("pageerror", (e) => errors.push(e.message))
  try {
    const t0 = Date.now()
    await page.goto(`http://localhost:${server.address().port}/city/?lab&${TIERS[name]}`)
    await page.waitForFunction("window.ready", null, { timeout: 300000, polling: 100 })
    const load = Date.now() - t0
    await page.evaluate(PROBE)
    const facts = await page.evaluate(() => {
      const d = lab.app.graphicsDevice, v = d._vram || {}, mb = (b) => Math.round((b || 0) / 1048576)
      // Milliseconds from the start of navigation to the first slide, the menu, and play being possible.
      const r = (v) => (v == null ? null : Math.round(v))
      const timing = { slides: r(window.slidesAt), menu: r(game.timing?.menu), play: r(game.timing?.play ?? performance.now()) }
      return { timing, level: lab.view.level, warm: game.warm || null, programs: d.shaders.length, heapMB: mb(performance.memory?.usedJSHeapSize), vramMB: { tex: mb(v.tex), vb: mb(v.vb), ib: mb(v.ib), total: mb((v.tex || 0) + (v.vb || 0) + (v.ib || 0)) }, interiors: lab.inner.list.map((q) => ({ room: q.room.tone, built: !!q.root && !q.parts })) }
    })
    if (again) return { tier: name, again: true, load, ...facts, errors }
    const parts = {}
    const part = async (label, fn) => {
      const p0 = await page.evaluate((l) => { __probe.phase = l; return __probe.programs() }, label)
      await fn()
      parts[label] = await page.evaluate(([l, p0]) => {
        const f = __probe.frames.filter((x) => x[0] === l).map((x) => x[1]), long = f.filter((ms) => ms > 33)
        const s = f.slice().sort((a, b) => a - b), q = (p) => Math.round(s[Math.min(s.length - 1, Math.ceil(s.length * p) - 1)] ?? 0)
        return { frames: f.length, long: long.length, worst: Math.round(Math.max(0, ...f)), p50: q(0.5), p99: q(0.99), fetches: __probe.fetches.filter((x) => x[0] === l).map((x) => x[1]), programs: __probe.programs() - p0, spikes: __probe.spikes.filter((x) => x.phase === l).map(({ phase, ...x }) => x), track: (__probe.track || []).filter((x) => x[0] === l).map((x) => x.slice(1)).filter((x, i, a) => i % 4 === 0 || i === a.length - 1), room: lab.hero.room?.tone || null, at: [Math.round(lab.hero.x), Math.round(lab.hero.z)] }
      }, [label, p0])
    }
    const go = (points, run = 0) => page.evaluate(([points, run]) => { __probe.route = { points, i: 0, run } }, [points, run])
    const arrive = async (limit) => { for (let t = 0; t < limit; t += 0.5) { if (await page.evaluate(() => { const r = __probe.route; return !r || r.i >= r.points.length })) break; await wait(0.5) } await page.evaluate(() => { __probe.route = null; lab.input.keys = new Set() }) }
    const keys = (list) => page.evaluate((k) => { lab.input.keys = new Set(k) }, list)
    // The first 30 s: standing, walking off from standstill, running, stopping and walking on again.
    await part("first 30 s", async () => {
      await wait(3); await keys(["KeyW"]); await wait(10); await keys(["KeyW", "ShiftLeft"]); await wait(6)
      await keys([]); await wait(3); await page.evaluate(() => lab.eye.look(1.4, 0)); await keys(["KeyW"]); await wait(8); await keys([])
    })
    await part("walk-off 2 s", async () => { await wait(2); await keys(["KeyW"]); await wait(2); await keys([]) })
    // A talk softens the street behind the face (render.js View.shoot): the same as a face 2.2 m away, for 4 s.
    await part("talk blur 4 s", async () => {
      await page.evaluate(() => { const v = lab.view, s = v.shoot; v.plain = s; v.shoot = function (dt) { return s.call(this, dt, 2.2) } })
      await wait(4); await page.evaluate(() => { lab.view.shoot = lab.view.plain }); await wait(1)
    })
    // Novum: from 70 m out, run up to the main door and walk in (the door of tests/city-rooms.mjs, 70, 5, 1 and -4 m out,
    // then 8 m along the passage).
    const at = (d, k) => [d.m[0] + d.out[0] * k, d.m[1] + d.out[1] * k]
    await page.evaluate(() => __probe.teleport(380.9, 556.2, -1.92))
    await wait(2)
    await part("into Novum", async () => { await go([[319.8, 578.4], [316, 579.7], [311.3, 581.4], [305.5, 580.7]], 1); await arrive(45); await wait(2) })
    // The co-cathedral beside the spawn: from 25 m out, walk in.
    const nave = await page.evaluate(() => __probe.door("church"))
    await page.evaluate(([p, yaw]) => __probe.teleport(p[0], p[1], yaw), [at(nave, 25), Math.atan2(-nave.out[0], -nave.out[1])])
    await wait(2)
    await part("into the church", async () => { await go([at(nave, 2), at(nave, -6)]); await arrive(40); await wait(2) })
    return { tier: name, load, ...facts, parts, errors }
  } finally { await context.close() }
}

server.listen(0, async () => {
  const results = []
  try { for (const t of tiers) for (const again of [false, true]) { const r = await tier(t, again); results.push(r); console.log(JSON.stringify(r)) } } finally { server.close() }
  if (out) fs.writeFileSync(out, JSON.stringify(results, null, 1))
  if (strict) for (const r of results) for (const [k, p] of Object.entries(r.parts || {})) {
    if (p.fetches.length || p.programs) { console.error(`${r.tier} ${k}: ${p.fetches.length} requests, ${p.programs} new programs`); process.exitCode = 1 }
  }
})
