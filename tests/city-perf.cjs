// Repeatable frame-time measurement (plan review section 6). Fixed quality tiers via ?lab, four fixed views and a
// 30 s walk from the spawn down Hlavná. Prints a markdown table and writes JSON next to it.
//   CHROMIUM_PATH=<chrome.exe> node tests/city-perf.cjs [--tiers medium,high,low-lite] [--seconds 20] [--walk 30] [--out file]
// Frames are not capped at the screen rate (--disable-gpu-vsync --disable-frame-rate-limit), so gains show up.
// One browser, one tab; it is closed after every tier to keep memory low. PERF_PROFILE sets where the profile goes.
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), { execSync } = require("node:child_process")
const { chromium } = require("playwright")
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d }
const TIERS = { medium: "q=medium&lite=0", high: "q=high&lite=0", "low-lite": "q=low&lite=1" }
const tiers = arg("tiers", "medium,high,low-lite").split(","), seconds = +arg("seconds", 20), walk = +arg("walk", 30), settle = +arg("settle", 10)
const profile = arg("profile", ""), width = +arg("width", 960), height = +arg("height", 540), shots = arg("shots", "")
// Camera position and target. "square": the spawn, looking along Hlavná; "wires": the README wire view.
const VIEWS = {
  square: [44, 1.75, 77.5, 40.3, 1.9, 68.2],
  cathedral: [55, 1.75, 85, 28, 9, 32],
  novum: null, // found at run time: in front of the main door of Novum, looking at it
  wires: [71, 1.77, 34, 52, 2.1, -16],
}
const root = path.join(__dirname, "../dist"), types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".mp3": "audio/mpeg", ".webp": "image/webp", ".txt": "text/plain", ".wasm": "application/wasm" }
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(new URL(q.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html"; const f = path.join(root, p)
  fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); s.end(d) })
})
const commit = (() => { try { return execSync("git rev-parse --short HEAD", { cwd: __dirname }).toString().trim() + (execSync("git status --porcelain dist", { cwd: __dirname }).toString().trim() ? "+dirty" : "") } catch { return "?" } })()

// Runs in the page: samples postrender intervals and CPU time of update and render for `t` seconds.
const SAMPLE = async (t) => {
  const app = lab.app, frames = [], cpu = [], calls = [], tris = []
  let last = 0, start = 0, up = 0
  const begin = () => { start = performance.now() }, mid = () => { up = performance.now() - start }
  const end = () => { cpu.push(performance.now() - start); const s = app.stats; calls.push(s.drawCalls?.total ?? 0); tris.push(s.frame?.triangles ?? 0) }
  const post = () => { const now = performance.now(); if (last) frames.push(now - last); last = now }
  app.on("frameupdate", begin); app.on("framerender", mid); app.on("frameend", end); app.on("postrender", post)
  await new Promise((r) => setTimeout(r, t * 1000))
  app.off("frameupdate", begin); app.off("framerender", mid); app.off("frameend", end); app.off("postrender", post)
  const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(s.length * p) - 1)] ?? 0 }
  const r = (v) => Math.round(v * 100) / 100
  return { n: frames.length, median: r(q(frames, 0.5)), p95: r(q(frames, 0.95)), p99: r(q(frames, 0.99)), cpu: r(q(cpu, 0.5)), cpu95: r(q(cpu, 0.95)), calls: Math.round(q(calls, 0.5)), tris: Math.round(q(tris, 0.5)), scale: r(lab.view.scale) }
}

// --profile <dir>: a 5 s CPU profile per view, with the 30 functions that take the most time of their own.
async function cpuProfile(page, file) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 200 }); await cdp.send("Profiler.start")
  await page.waitForTimeout(5000)
  const { profile: p } = await cdp.send("Profiler.stop"); await cdp.detach()
  const self = new Map(), dt = new Map(), total = p.endTime - p.startTime
  p.samples.forEach((id, i) => dt.set(id, (dt.get(id) || 0) + (p.timeDeltas[i] || 0)))
  for (const n of p.nodes) { const f = n.callFrame, k = `${f.functionName || "(anon)"} ${f.url.split("/").pop()}:${f.lineNumber + 1}:${f.columnNumber + 1}`; self.set(k, (self.get(k) || 0) + (dt.get(n.id) || 0)) }
  const top = [...self].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => `${(100 * v / total).toFixed(1).padStart(5)}%  ${k}`)
  fs.writeFileSync(file + ".txt", top.join("\n") + "\n")
}
async function tier(name) {
  // A fresh profile per tier, outside the system drive when PERF_PROFILE is set.
  const dir = path.join(process.env.PERF_PROFILE || require("node:os").tmpdir(), `city-perf-${name}`); fs.rmSync(dir, { recursive: true, force: true })
  const context = await chromium.launchPersistentContext(dir, { executablePath: process.env.CHROMIUM_PATH, headless: true, viewport: { width, height }, deviceScaleFactor: 1, args: ["--disable-gpu-vsync", "--disable-frame-rate-limit", "--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=d3d11", "--mute-audio", "--autoplay-policy=no-user-gesture-required"] })
  const page = context.pages()[0] || await context.newPage(), errors = []
  page.on("pageerror", (e) => errors.push(e.message))
  try {
    await page.goto(`http://localhost:${server.address().port}/city/?lab&fps&${TIERS[name]}`)
    await page.waitForFunction("window.ready", null, { timeout: 180000, polling: 500 })
    const info = await page.evaluate(() => {
      const gl = lab.app.graphicsDevice.gl, x = gl.getExtension("WEBGL_debug_renderer_info")
      return { gpu: x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : "?", ua: navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0], dpr: devicePixelRatio, level: lab.view.level }
    })
    await page.waitForTimeout(settle * 1000)
    const out = { info, views: {} }
    for (const v of Object.keys(VIEWS)) {
      await page.evaluate(([v, at]) => {
        if (!at) { // Novum: stand 14 m in front of the middle of its main door and look at it.
          const q = lab.inner.list.find((q) => q.room.veil && q.room.tone === "mall") || lab.inner.list.find((q) => q.room.tone === "mall")
          const { a, b } = q.room.veil, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, dx = b[1] - a[1], dz = a[0] - b[0], l = Math.hypot(dx, dz), c = q.room.box, cx = (c[0] + c[2]) / 2, cz = (c[1] + c[3]) / 2
          const s = (mx + dx / l - cx) ** 2 + (mz + dz / l - cz) ** 2 > (mx - cx) ** 2 + (mz - cz) ** 2 ? 1 : -1
          at = [mx + s * dx / l * 14, 1.75, mz + s * dz / l * 14, mx, 2.2, mz]
        }
        window.__at = at; lab.look(...at)
      }, [v, VIEWS[v]])
      await page.waitForTimeout(3000)
      if (shots) await page.screenshot({ path: path.join(shots, `${name}-${v}.png`) })
      out.views[v] = { ...(await page.evaluate(SAMPLE, seconds)), at: await page.evaluate(() => window.__at.map((n) => Math.round(n * 10) / 10)) }
      if (profile) await cpuProfile(page, path.join(profile, `${name}-${v}`))
    }
    // The walk: back to the spawn, follow the player and hold W for `walk` seconds with the crowd on.
    await page.evaluate(() => {
      const h = lab.hero, n = lab.world.nearestFree(44, 77.5, 0.5)
      Object.assign(h.walker, { x: n.x, z: n.z, px: n.x, pz: n.z, yaw: -2.76, pyaw: -2.76, speed: 0 }); lab.eye.snap(-2.76); lab.follow(); lab.input.keys.add("KeyW")
    })
    out.views.walk = await page.evaluate(SAMPLE, walk)
    if (profile) await cpuProfile(page, path.join(profile, `${name}-walk`))
    out.views.walk.moved = await page.evaluate(() => { lab.input.keys.delete("KeyW"); return Math.round(Math.hypot(lab.hero.x - 44, lab.hero.z - 77.5)) })
    if (shots) await page.screenshot({ path: path.join(shots, `${name}-walk.png`) })
    out.errors = errors
    return out
  } finally { await context.close(); fs.rmSync(dir, { recursive: true, force: true }) }
}

;(async () => {
  await new Promise((r) => server.listen(0, r))
  const results = { commit, date: new Date().toISOString(), width, height, tiers: {} }
  try {
    for (const name of tiers) {
      results.tiers[name] = await tier(name)
      console.error(name, JSON.stringify(results.tiers[name]))
    }
  } finally { server.close() }
  const rows = ["| tier | view | frames | median ms | P95 ms | P99 ms | CPU median ms | CPU P95 ms | draw calls | triangles | scale |", "|---|---|---|---|---|---|---|---|---|---|---|"]
  for (const [t, r] of Object.entries(results.tiers)) for (const [v, m] of Object.entries(r.views)) rows.push(`| ${t} | ${v} | ${m.n} | ${m.median} | ${m.p95} | ${m.p99} | ${m.cpu} | ${m.cpu95} | ${m.calls} | ${m.tris} | ${m.scale} |`)
  const first = Object.values(results.tiers)[0]?.info || {}
  const text = `commit ${commit}, ${results.date}, ${width}x${height}, ${first.ua}, ${first.gpu}, dpr ${first.dpr}\n\n${rows.join("\n")}\n`
  console.log(text)
  const out = arg("out"); if (out) { fs.writeFileSync(out, text); fs.writeFileSync(out.replace(/\.md$/, "") + ".json", JSON.stringify(results, null, 1)) }
})().catch((e) => { console.error(e); process.exitCode = 1 })
