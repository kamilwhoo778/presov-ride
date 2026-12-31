// Makes the start screen's slideshow (dist/city/assets/slides/*.webp): real in-game shots of Prešov at 1280×720,
// encoded as WebP by the browser itself, with the quality lowered until all of them fit in --budget KB.
//   CHROMIUM_PATH=<chrome.exe> node tools/slides.cjs [--quality medium] [--budget 400]
// Runs on GitHub Actions (.github/workflows/slides.yml): software WebGL there is slow, so every wait counts drawn
// frames, not seconds. One browser, closed at the end. SHOTS_PROFILE sets where its profile goes.
const http = require("node:http"), fs = require("node:fs"), path = require("node:path"), os = require("node:os")
const { chromium } = require("playwright")
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d }
const quality = arg("quality", "medium"), budget = +arg("budget", 400) * 1024, out = path.join(__dirname, "../dist/city/assets/slides")
const root = path.join(__dirname, "../dist"), types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".mp3": "audio/mpeg", ".webp": "image/webp", ".txt": "text/plain", ".wasm": "application/wasm" }
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(new URL(q.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html"; const f = path.join(root, p)
  fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); s.end(d) })
})
// Each view: where the camera stands and looks, worked out in the page from the town itself. The names match index.html.
const VIEWS = {
  hlavna: () => { const L = lab.city.axis[0], i = Math.floor(L.length * 0.42), [x, z] = L[i], [tx, tz] = L[Math.min(L.length - 1, i + 4)]; return { at: [x, 2.1, z, tx, 3.2, tz] } },
  konkatedrala: () => ({ at: [55, 2, 85, 28, 9, 32] }),
  fontana: () => ({ at: [82.5, 2, 129.5, 72.6, 2.4, 118] }),
  novum: () => ({ at: [352.7, 3, 566.5, 315, 6, 580] }),
  trolejbus: () => {
    // Beside the front of a trolleybus on the road, a little ahead of it (Drive.place: along, sideways).
    const v = lab.transit.list[0]; if (!v) return null
    const [x, z] = v.drive.place(9, 5), [tx, tz] = v.drive.place(-2, 0)
    return { at: [x, 1.8, z, tx, 2.2, tz] }
  },
  // The theatre stands off the end of Hlavná, beside Novum: 30 m out in front of its facade, on open paving.
  divadlo: () => ({ at: [362.1, 2.5, 531.2, 400, 7, 512] }),
  bicykel: () => { const b = lab.hero.bike; return { at: [b.x + 3.2, 1.5, b.z + 2.4, b.x, 0.7, b.z] } },
  vnutri: () => ({ at: [19, 1.7, 37, 19, 6, 8], hero: [19, 39.5] }), // the player stands behind the camera
}

server.listen(0, async () => {
  const dir = path.join(process.env.SHOTS_PROFILE || os.tmpdir(), "city-shots"); fs.rmSync(dir, { recursive: true, force: true })
  const context = await chromium.launchPersistentContext(dir, { executablePath: process.env.CHROMIUM_PATH, headless: true, viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, args: process.platform === "win32" ? ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=d3d11", "--mute-audio"] : ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--mute-audio"] })
  const page = context.pages()[0] || await context.newPage()
  const frames = (n) => page.evaluate((n) => new Promise((ok) => { let k = 0; const f = () => { if (++k >= n) { lab.app.off("frameend", f); ok() } }; lab.app.on("frameend", f) }), n)
  try {
    await page.goto(`http://localhost:${server.address().port}/city/?lab&q=${quality}&lite=0`)
    await page.waitForFunction("window.ready", null, { timeout: 1200000, polling: 1000 })
    await page.addStyleTag({ content: "#hud,#gear,#fps,output{display:none!important}" })
    // One trolleybus on Hlavná, where the timetable puts the first of the day (Transit.update).
    await page.evaluate(() => { const T = lab.transit; T.list.slice().forEach((v) => T.retire(v)); T.wait = 999; T.launch("south-west", true, 330) })
    await frames(20)
    const png = {}
    for (const [name, view] of Object.entries(VIEWS)) {
      const v = await page.evaluate(`(${view})()`)
      if (!v) { console.log(name, "no view"); continue }
      await page.evaluate((v) => { if (v.hero) { const h = lab.hero, w = h.walker; Object.assign(w, { x: v.hero[0], z: v.hero[1], px: v.hero[0], pz: v.hero[1], speed: 0 }); h.x = v.hero[0]; h.z = v.hero[1] } lab.look(...v.at) }, v)
      await frames(12)
      png[name] = await page.screenshot({ type: "png", timeout: 0 }) // a software-drawn frame can take longer than 30 s
    }
    fs.mkdirSync(out, { recursive: true })
    for (let q = 0.62; q >= 0.3; q -= 0.04) {
      const webp = {}
      for (const [name, buf] of Object.entries(png)) webp[name] = Buffer.from(await page.evaluate(async ([b64, q]) => {
        const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode()
        const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; c.getContext("2d").drawImage(img, 0, 0)
        return c.toDataURL("image/webp", q).split(",")[1]
      }, [buf.toString("base64"), q]), "base64")
      const total = Object.values(webp).reduce((s, b) => s + b.length, 0)
      console.log(`quality ${q.toFixed(2)}: ${Math.round(total / 1024)} KB`)
      if (total <= budget || q - 0.04 < 0.3) { for (const [name, b] of Object.entries(webp)) fs.writeFileSync(path.join(out, `${name}.webp`), b); break }
    }
  } finally { await context.close(); server.close() }
})
