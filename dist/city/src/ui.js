// Everything drawn over the 3D view: map, speed, place names, prompts, touch controls, menu.
import { inside } from "./geometry.js"
const $ = (id) => document.getElementById(id)
const PLACES = [
  [72.7, 118.3, 15, "Neptúnova fontána", "park na Hlavnej"], [25, 29, 34, "Konkatedrála sv. Mikuláša", "prvá zmienka v roku 1347"], [71, 20, 11, "Rákócziho palác", "Krajské múzeum"],
  [22, 122, 13, "Mestská radnica", "radnica s balkónom"], [24, -20, 20, "Evanjelický kostol", "kostol Svätej Trojice"], [-14.5, -123, 16, "Mariánske súsošie", "horná časť Hlavnej"],
  [-172, 197, 17, "Floriánova brána", "posledná zachovaná mestská brána"], [-100, 160.5, 13, "Floriánova ulica", "z Hlavnej cez radnicu k mestskej bráne"], [97, 163, 13, "Obelisk", "Hlavná ulica"], [238, 464, 34, "Katedrála sv. Jána Krstiteľa", "gréckokatolícka katedrála"],
]
const SCALE = 1.7, X0 = -470, Z0 = -790, W = 1080, H = 1590

export class UI {
  constructor(city, input) {
    this.city = city; this.input = input; this.seen = null; this.titleUntil = 0; this.tick = 0
    this.fronts = city.buildings.filter((b) => b.nr).map((b) => { let best = null; b.f.forEach((k, i) => { if (k !== 2) return; const p = b.r[i], q = b.r[(i + 1) % b.r.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (!best || l > best.l) best = { l, x: (p[0] + q[0]) / 2, z: (p[1] + q[1]) / 2 } }); return best && { ...best, nr: b.nr, shops: b.shops || [] } }).filter(Boolean)
    this.paint()
    const map = $("map"), ratio = Math.min(2, devicePixelRatio || 1); map.width = map.height = 184 * ratio; this.map = map.getContext("2d"); this.ratio = ratio
  }
  paint() {
    const c = (this.sheet = document.createElement("canvas")), g = c.getContext("2d")
    c.width = W * SCALE; c.height = H * SCALE
    const path = (r, holes = []) => { g.beginPath(); for (const q of [r, ...holes]) { q.forEach((p, i) => g[i ? "lineTo" : "moveTo"]((p[0] - X0) * SCALE, (p[1] - Z0) * SCALE)); g.closePath() } }
    g.fillStyle = "#d9d3c6"; g.fillRect(0, 0, c.width, c.height)
    for (const [k, col] of [["yard", "#cfc8b8"], ["grass", "#a9bd8b"], ["road", "#f6f3ec"]]) for (const p of this.city.ground[k] || []) { path(p.r, p.h); g.fillStyle = col; g.fill("evenodd") }
    for (const b of this.city.buildings) { path(b.r, b.h); g.fillStyle = /^(141|143|73|86|1A)$/.test(b.nr) ? "#b5653f" : "#b3a996"; g.fill("evenodd") }
    for (const [x, z] of this.city.trees) { g.beginPath(); g.arc((x - X0) * SCALE, (z - Z0) * SCALE, 3.6, 0, 7); g.fillStyle = "#7f9a63"; g.fill() }
    g.beginPath(); g.arc((72.74 - X0) * SCALE, (118.25 - Z0) * SCALE, 9, 0, 7); g.fillStyle = "#5d95ad"; g.fill()
  }
  update(dt, s, bike) {
    this.tick += dt
    if (this.tick < 0.05) return
    this.tick = 0
    const g = this.map, R = 92, k = s.riding ? 0.62 : 0.85
    g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0); g.clearRect(0, 0, 184, 184); g.save(); g.beginPath(); g.arc(R, R, R - 1, 0, 7); g.clip(); g.fillStyle = "#d9d3c6"; g.fillRect(0, 0, 184, 184)
    g.translate(R, R + 22); g.rotate(s.view + Math.PI); g.scale(k, k); g.drawImage(this.sheet, (X0 - s.x) * SCALE, (Z0 - s.z) * SCALE)
    if (!s.riding) { g.beginPath(); g.arc((bike.x - s.x) * SCALE, (bike.z - s.z) * SCALE, 6 / k, 0, 7); g.fillStyle = "#1f6f63"; g.fill(); g.lineWidth = 2 / k; g.strokeStyle = "#fff"; g.stroke() }
    g.restore(); g.save(); g.translate(R, R + 22); g.rotate(s.view - s.yaw); g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fillStyle = "#c8402b"; g.fill(); g.lineWidth = 1.6; g.strokeStyle = "#fff"; g.stroke(); g.restore()
    let near = null, d = 1e9
    for (const f of this.fronts) { const e = Math.hypot(f.x - s.x, f.z - s.z) - f.l * 0.3; if (e < d) { d = e; near = f } }
    let place = null
    for (const p of PLACES) if (Math.hypot(p[0] - s.x, p[1] - s.z) < p[2] + (this.seen === p ? 9 : 0)) { place = p; break }
    this.text("street", d < 40 ? `Hlavná ${near.nr}` : "Prešov"); this.text("nearby", place ? place[4] : d < 40 ? near.shops[0]?.[0]?.split(" - ")[0] || "" : "")
    this.text("kmh", String(Math.round(s.speed * 3.6)))
    if (place !== this.seen) { this.seen = place; if (place) this.title(place[3], place[4]) }
    if (performance.now() > this.titleUntil) $("title").classList.remove("on")
  }
  title(a, b) { this.text("title-a", a); this.text("title-b", b); $("title").classList.add("on"); this.titleUntil = performance.now() + 4200 }
  text(id, v) { const e = $(id); if (e.textContent !== v) e.textContent = v }
  // Subtitle: [who, what] or null.
  say(line) { const e = $("say"); e.classList.toggle("on", !!line); if (line) { this.text("say-who", line[0]); this.text("say-what", line[1]) } }
  // The panel with things to say. It belongs to one conversation at a time.
  converse(talk) {
    const box = $("talk"), words = $("words")
    if (!this.wired) {
      this.wired = true
      $("ask").addEventListener("submit", (e) => { e.preventDefault(); if (this.talk?.listening && words.value.trim()) { this.talk.hear(words.value); words.value = ""; words.blur(); $("view").focus() } })
      words.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") { words.blur(); $("view").focus() } })
      const Hear = window.SpeechRecognition || window.webkitSpeechRecognition, mic = $("mic")
      if (Hear) {
        mic.hidden = false; const ear = new Hear(); ear.lang = "sk-SK"; ear.interimResults = true
        ear.onresult = (e) => { const r = e.results[e.results.length - 1]; words.value = r[0].transcript; if (r.isFinal) { this.talk?.hear(words.value); words.value = "" } }
        ear.onend = ear.onerror = () => { mic.classList.remove("on") }
        mic.addEventListener("click", () => { if (mic.classList.toggle("on")) try { ear.start() } catch { /* already listening */ } else ear.stop() })
        this.ear = ear
      }
    }
    if (talk !== this.talk) { this.talk = talk; words.value = ""; if (!talk) { this.ear?.abort(); if (document.activeElement === words) { words.blur(); $("view").focus() } } else if (document.pointerLockElement) document.exitPointerLock(); box.classList.toggle("on", !!talk); document.body.classList.toggle("talking", !!talk) }
    if (!talk) return
    talk.typing = document.activeElement === words || $("mic").classList.contains("on")
    if (!talk.changed) return
    talk.changed = false
    $("options").replaceChildren(...(talk.choices || []).map(([, line], i) => { const b = document.createElement("button"), k = document.createElement("kbd"); k.textContent = i + 1; b.append(k, line[1]); b.addEventListener("click", () => { talk.choose(i); $("view").focus() }); return b }))
  }
  prompt(key, label, riding) { this.text("do", riding ? "Dolu" : label ? label.split(" ")[0] : "Akcia"); this.show(key, label) }
  show(key, label) { const e = $("prompt"); e.classList.toggle("on", !!label); if (label) { this.text("prompt-key", key); this.text("prompt-text", label) } }
  progress(v) { $("bar").style.transform = `scaleX(${v})` }
}

export class Input {
  constructor(canvas) {
    this.keys = new Set(); this.hit = new Set(); this.stick = [0, 0]; this.held = new Set(); this.look = [0, 0]; this.wheel = 0; this.touch = matchMedia("(pointer: coarse)").matches
    document.body.classList.toggle("touch", this.touch)
    addEventListener("keydown", (e) => { if (/^(INPUT|SELECT)$/.test(e.target.tagName) || document.getElementById("menu").classList.contains("on")) return; if (e.metaKey || e.ctrlKey || e.altKey) return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (!e.repeat) this.hit.add(e.code); this.keys.add(e.code) })
    addEventListener("keyup", (e) => this.keys.delete(e.code))
    addEventListener("blur", () => this.release())
    // Drag to look; a click captures the mouse where the browser allows it.
    let id = null, last = null
    const turn = (dx, dy, k) => { this.look[0] += dx * k; this.look[1] += dy * k }
    canvas.addEventListener("pointerdown", (e) => { if (id !== null) return; id = e.pointerId; last = [e.clientX, e.clientY]; try { canvas.setPointerCapture(id) } catch { /* pointer already gone */ } if (e.pointerType === "mouse" && !document.body.classList.contains("talking") && !document.pointerLockElement) { try { canvas.requestPointerLock?.()?.catch?.(() => {}) } catch { /* not allowed here */ } } })
    canvas.addEventListener("pointermove", (e) => { if (document.pointerLockElement === canvas) turn(e.movementX, e.movementY, 0.0024); else if (e.pointerId === id) { turn(e.clientX - last[0], e.clientY - last[1], e.pointerType === "touch" ? 0.0062 : 0.004); last = [e.clientX, e.clientY] } })
    const end = (e) => { if (e.pointerId === id) id = null }
    canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end)
    canvas.addEventListener("wheel", (e) => { e.preventDefault(); this.wheel += Math.sign(e.deltaY) }, { passive: false })
    const pad = $("stick"), knob = $("knob"); let sid = null
    const move = (e) => { const b = pad.getBoundingClientRect(), r = b.width / 2, x = (e.clientX - b.left - r) / (r * 0.8), y = (e.clientY - b.top - r) / (r * 0.8), l = Math.max(1, Math.hypot(x, y)); this.stick = [x / l, y / l]; knob.style.transform = `translate(${(x / l) * r * 0.55}px,${(y / l) * r * 0.55}px)` }
    pad.addEventListener("pointerdown", (e) => { sid = e.pointerId; pad.setPointerCapture(sid); move(e) })
    pad.addEventListener("pointermove", (e) => { if (e.pointerId === sid) move(e) })
    for (const n of ["pointerup", "pointercancel"]) pad.addEventListener(n, () => { sid = null; this.stick = [0, 0]; knob.style.transform = "" })
    for (const b of document.querySelectorAll("[data-key]")) { const code = b.dataset.key; b.addEventListener("pointerdown", (e) => { e.preventDefault(); this.hit.add(code); this.held.add(code); b.classList.add("down") }); for (const n of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(n, () => { this.held.delete(code); b.classList.remove("down") }) }
  }
  release() { this.keys.clear(); this.held.clear(); this.stick = [0, 0] }
  on(...codes) { return codes.some((c) => this.keys.has(c) || this.held.has(c)) }
  pressed(c) { return this.hit.has(c) }
  axes() {
    const x = (this.on("KeyD", "ArrowRight") ? 1 : 0) - (this.on("KeyA", "ArrowLeft") ? 1 : 0) + this.stick[0], y = (this.on("KeyW", "ArrowUp") ? 1 : 0) - (this.on("KeyS", "ArrowDown") ? 1 : 0) - this.stick[1]
    const l = Math.max(1, Math.hypot(x, y)); return [x / l, y / l]
  }
  flush() { this.hit.clear(); this.look = [0, 0]; this.wheel = 0 }
}
