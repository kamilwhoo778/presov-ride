// Screenshots of every screen of the game (start screen, menus, journal, HUD, dialogue, toasts, touch controls) for
// before/after reviews of a UI change. It loads the real index.html, CSS, ui.js and quest.js but not main.js, so no 3D
// is drawn: the HUD stands over one of the start screen's own town shots instead. Runs on GitHub Actions
// (.github/workflows/screens.yml), one Chrome at a time.
//   CHROMIUM_PATH=<chrome> DIST=dist OUT=shots/after node tools/screens.cjs
const http = require("node:http"), fs = require("node:fs"), path = require("node:path")
const { chromium } = require("playwright")
const root = path.resolve(process.env.DIST || path.join(__dirname, "../dist")), out = path.resolve(process.env.OUT || "shots")
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".txt": "text/plain", ".woff2": "font/woff2" }
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(new URL(q.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html"
  const f = path.join(root, p)
  fs.readFile(f, (e, d) => {
    // The game's own loader stays out: only the screens are wanted.
    if (!e && p.endsWith("/index.html")) d = Buffer.from(String(d).replace(/<script type="module" src="\.\/src\/main\.js"><\/script>/, ""))
    s.writeHead(e ? 404 : 200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); s.end(d)
  })
})

const DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
const PHONE_WIDE = { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
const IPAD = { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }

// What each shot shows. The words are the game's own where the game sets them (main.js, ui.js), short samples otherwise.
const SCENES = [
  ["01-loading", DESK, { cover: "loading" }],
  ["02-start", DESK, { cover: "ready" }],
  ["03-start-phone", PHONE, { cover: "ready" }],
  ["04-hud", DESK, { hud: true, title: true, prompt: "Prihovoriť sa", quest: "on" }],
  ["05-dialogue", DESK, { hud: true, talk: true, quest: "on" }],
  ["06-toast-done", DESK, { hud: true, title: true, quest: "done" }],
  ["07-pause-menu", DESK, { hud: true, menu: "main" }],
  ["08-settings", DESK, { hud: true, menu: "settings" }],
  ["09-journal", DESK, { hud: true, menu: "journal" }],
  ["10-controls", DESK, { hud: true, menu: "controls" }],
  ["11-touch-phone", PHONE, { hud: true, prompt: "Sadnúť si", bench: true, quest: "on" }],
  ["12-touch-phone-landscape", PHONE_WIDE, { hud: true, prompt: "Prihovoriť sa", quest: "on" }],
  ["13-touch-ipad", IPAD, { hud: true, prompt: "Sadnúť si", bench: true, quest: "on", title: true }],
  ["14-dialogue-phone", PHONE, { hud: true, talk: true }],
  ["15-settings-phone", PHONE, { hud: true, menu: "settings" }],
  ["16-journal-ipad", IPAD, { hud: true, menu: "journal" }],
]

async function stage(o) {
  const $ = (id) => document.getElementById(id)
  await new Promise((ok) => { const img = document.querySelector("#slides img"); if (img.complete) ok(); else { img.onload = ok; img.onerror = ok } })
  if (o.cover === "loading") { $("bar").style.transform = "scaleX(0.42)"; $("step").textContent = "Načítavam mesto" }
  if (o.cover === "ready") { document.body.classList.add("loaded", "warmed"); $("bar").style.transform = "scaleX(1)"; $("start").disabled = false; $("start").textContent = "Vstúpiť do mesta" }
  if (!o.hud) return
  const { Input, UI } = await import("./src/ui.js")
  const { QuestLine, Journal } = await import("./src/quest.js")
  const input = new Input($("view")), ui = Object.assign(Object.create(UI.prototype), { input })
  // The town behind the HUD: the first start-screen shot, where the 3D view would be.
  $("view").style.background = "url(./assets/slides/hlavna.webp) center/cover"
  $("cover").remove(); document.body.classList.add("loaded", "playing")
  const map = $("map"), g = map.getContext("2d"); map.width = map.height = 184; g.fillStyle = "#ddd5c4"; g.fillRect(0, 0, 184, 184)
  g.fillStyle = "#f6f1e6"; g.fillRect(78, 0, 28, 184); g.fillStyle = "#b8ab95"; g.fillRect(30, 20, 40, 60); g.fillRect(114, 30, 44, 50); g.fillRect(28, 104, 42, 64); g.fillRect(114, 98, 46, 70)
  ui.text("street", "Hlavná 86"); ui.text("nearby", "park na Hlavnej"); ui.text("kmh", "4")
  if (o.title) ui.title("Neptúnova fontána", "park na Hlavnej")
  if (o.prompt) ui.prompt({ label: o.prompt, bench: o.bench ? {} : undefined }, o.bench ? { x: innerWidth * 0.55, y: innerHeight * 0.45, z: 1 } : null)
  else ui.prompt(null)
  const line = new QuestLine(document)
  if (o.quest === "on") line.show("Úloha", "Dajte fotku niekomu zo svadby pri fontáne", "on")
  if (o.quest === "done") line.show("Splnené", "Fotka zo svadby", "done")
  if (o.talk) {
    ui.say(["Zuzka", "Dobrý deň! Nevideli ste tu niekde fotografa zo svadby?"])
    ui.converse({ p: { name: "Zuzka" }, changed: true, choose() {}, choices: [
      [0, ["", "Videl som ho pri fontáne."]], [1, ["", "Akú svadbu myslíte?"]], [2, ["", "Môžem vám pomôcť hľadať."]], [3, ["", "Prepáčte, ponáhľam sa."]],
    ] })
  }
  if (o.menu) {
    new Journal(document, { empty: "" }).update({ allDone: false, journal: () => [
      { now: true, title: "Fotka zo svadby", text: "Dajte fotku niekomu zo svadby pri fontáne." },
      { title: "Balík do Novum", text: "Balík je doručený. Pani v Novum vám poďakovala." },
      { title: "Sviečka v konkatedrále", text: "Pre pána Jozefa horí sviečka." },
    ] })
    const { load } = await import("./src/settings.js"), values = load({ getItem: () => null })
    for (const input of document.querySelectorAll("[data-set]")) {
      const v = values[input.dataset.set]; if (input.type === "checkbox") input.checked = v; else input.value = v
      const out = input.parentElement.querySelector("output"); if (out) out.textContent = v + "%"
    }
    $("quality").value = "auto"
    for (const p of document.querySelectorAll("#menu [data-page]")) p.hidden = p.dataset.page !== o.menu
    $("menu").dataset.at = o.menu; $("menu").classList.add("on"); $("shade").classList.add("on")
  }
}

// Logged, not asserted: controls under 44 px and whether the Slovak letters come from the loaded font.
async function audit(page, name) {
  const small = await page.evaluate(() => [...document.querySelectorAll("button,select,input,a")].filter((e) => {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e)
    return r.width && r.height && s.visibility !== "hidden" && e.closest("[hidden]") === null && e.closest("p,pre,dd") === null && (r.width < 44 || r.height < 44) && e.type !== "checkbox"
  }).map((e) => `${e.id || e.tagName.toLowerCase()}${e.textContent.trim() ? ` "${e.textContent.trim().slice(0, 20)}"` : ""} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`))
  const font = await page.evaluate(() => ({ display: document.fonts.check('600 16px "Barlow Condensed"', "ĽŠČŤŽÝÁÍÉ ďľťňô"), text: document.fonts.check('500 16px "Barlow"', "ďľťňôäč") }))
  console.log(`${name}: under 44 px: ${small.length ? small.join(", ") : "none"}; font loaded: ${JSON.stringify(font)}`)
}

server.listen(0, async () => {
  fs.mkdirSync(out, { recursive: true })
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true, args: ["--mute-audio"] })
  let failed = 0
  try {
    for (const [name, device, o] of SCENES) {
      const context = await browser.newContext({ ...device, reducedMotion: "reduce" })
      const page = await context.newPage()
      page.on("pageerror", (e) => console.log(`${name}: page error: ${e.message}`))
      try {
        await page.goto(`http://localhost:${server.address().port}/city/`, { waitUntil: "load" })
        await page.evaluate(stage, o)
        await page.evaluate(() => document.fonts.ready)
        await page.waitForTimeout(400)
        await audit(page, name)
        await page.screenshot({ path: path.join(out, `${name}.jpg`), type: "jpeg", quality: 82 })
        console.log(`${name}: saved`)
      } catch (e) { failed++; console.log(`${name}: failed: ${e.message}`) }
      await context.close()
    }
  } finally { await browser.close(); server.close() }
  process.exitCode = failed ? 1 : 0
})
