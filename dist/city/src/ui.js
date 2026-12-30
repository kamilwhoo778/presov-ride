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
  prompt(action, point) {
    const label = action?.label || "", caption = action?.caption || label.split(" ")[0] || "Akcia"
    const button = $("do"), prompt = $("prompt")
    if (this.action !== action?.label || this.caption !== caption) {
      this.action = action?.label
      this.caption = caption
      this.text("action-label", caption)
      button.setAttribute("aria-label", label || caption)
      button.classList.toggle("bench", !!action?.bench)
      button.setAttribute("aria-disabled", String(!action))
      this.text("prompt-key", "E")
      this.text("prompt-text", label)
      prompt.classList.toggle("on", !!label)
      // A new thing within reach: the prompt and the touch button nod once.
      if (label && !matchMedia("(prefers-reduced-motion: reduce)").matches) for (const e of [prompt.firstElementChild, this.input.touch && button]) e?.animate?.([{ scale: 1 }, { scale: 1.12 }, { scale: 1 }], { duration: 260, easing: "cubic-bezier(.3,.7,.4,1)" })
    }
    if (!this.input.touch) return
    const anchored = point && point.z > 0
    prompt.style.left = anchored ? Math.max(innerWidth * .25, Math.min(innerWidth * .75, point.x)) + "px" : ""
    prompt.style.top = anchored ? Math.max(100, Math.min(innerHeight * .56, point.y)) + "px" : ""
  }
  progress(v) { $("bar").style.transform = `scaleX(${v})` }
}

export const STICK = Object.freeze({ deadzone: 0.1, sprint: 0.89, release: 0.78, travel: 0.58, tapMs: 260 })
// A short tick under the thumb where the device can. Android has navigator.vibrate. Safari has none, but on iPhone
// (iOS 18 and later) toggling a switch checkbox through its label inside a tap gives a light system tick.
// iPads have no vibration motor, so nothing happens there, and nothing happens where neither exists.
let tick
const buzz = (ms) => {
  try {
    if (navigator.vibrate) return void navigator.vibrate(ms)
    if (tick === undefined) {
      const box = document.createElement("input")
      tick = null
      if (!("switch" in box) || !matchMedia("(any-pointer: coarse)").matches) return
      box.type = "checkbox"; box.setAttribute("switch", ""); box.tabIndex = -1; box.id = "tick"
      tick = document.createElement("label"); tick.htmlFor = "tick"; tick.append(box); tick.setAttribute("aria-hidden", "true")
      tick.style.cssText = "position:fixed;left:-99px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden"
      document.body.append(tick)
    }
    tick?.click()
  } catch { /* not allowed here */ }
}

// Each surface owns exactly one pointer. A second finger can use another surface.
function capture(element, start, move, finish) {
  let owner = null
  const stop = e => {
    if (owner === null || (e && owner !== e.pointerId)) return
    const id = owner
    owner = null
    if (element.hasPointerCapture(id)) element.releasePointerCapture(id)
    finish(e?.type === "pointerup")
  }
  element.addEventListener("pointerdown", e => {
    if (owner !== null || e.button !== 0) return
    e.preventDefault()
    element.setPointerCapture(e.pointerId)
    owner = e.pointerId
    start(e)
  })
  if (move) element.addEventListener("pointermove", e => { if (owner === e.pointerId) move(e) })
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) element.addEventListener(event, stop)
  return () => stop()
}

export class Input {
  constructor(canvas) {
    this.keys = new Set(); this.hit = new Set(); this.stick = [0, 0]; this.held = new Set(); this.look = [0, 0]; this.wheel = 0; this.touch = matchMedia("(any-pointer: coarse)").matches || navigator.maxTouchPoints > 0
    document.body.classList.toggle("touch", this.touch)
    addEventListener("keydown", (e) => { if (/^(INPUT|SELECT)$/.test(e.target.tagName) || document.getElementById("menu").classList.contains("on")) return; if (e.metaKey || e.ctrlKey || e.altKey) return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (!e.repeat) this.hit.add(e.code); this.keys.add(e.code) })
    addEventListener("keyup", (e) => { this.keys.delete(e.code); if (e.code === "KeyE") $("prompt").classList.remove("fired") })
    // The key on screen goes down with the real one.
    addEventListener("keydown", (e) => { if (e.code === "KeyE" && this.hit.has("KeyE")) $("prompt").classList.add("fired") })
    addEventListener("blur", () => this.release())
    // Drag to look; a click captures the mouse where the browser allows it.
    let id = null, last = null
    const turn = (dx, dy, k) => { this.look[0] += dx * k; this.look[1] += dy * k }
    canvas.addEventListener("pointerdown", (e) => { if (id !== null) return; id = e.pointerId; last = [e.clientX, e.clientY]; try { canvas.setPointerCapture(id) } catch { /* pointer already gone */ } if (e.pointerType === "mouse" && !document.body.classList.contains("talking") && !document.pointerLockElement) { try { canvas.requestPointerLock?.()?.catch?.(() => {}) } catch { /* not allowed here */ } } })
    canvas.addEventListener("pointermove", (e) => { if (document.pointerLockElement === canvas) turn(e.movementX, e.movementY, 0.0024); else if (e.pointerId === id) { turn(e.clientX - last[0], e.clientY - last[1], e.pointerType === "touch" ? 0.0062 : 0.004); last = [e.clientX, e.clientY] } })
    const end = (e) => { if (e.pointerId === id) id = null }
    canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end); canvas.addEventListener("lostpointercapture", end)
    canvas.addEventListener("wheel", (e) => { e.preventDefault(); this.wheel += Math.sign(e.deltaY) }, { passive: false })
    const pad = $("stick"), knob = $("knob")
    this.latched = this.outer = false
    this.resetTouches = [() => { id = null; last = null }]
    let box
    const move = e => {
      const r = box.width / 2, dx = (e.clientX - box.left - r) / r, dy = (e.clientY - box.top - r) / r
      const length = Math.hypot(dx, dy), radius = Math.min(1, length)
      const strength = Math.max(0, radius - STICK.deadzone) / (1 - STICK.deadzone)
      const x = dx / (length || 1), y = dy / (length || 1)
      this.stick = [strength * x, strength * y]
      const outer = radius >= (this.outer ? STICK.release : STICK.sprint)
      if (outer && !this.outer) buzz(12)
      this.outer = outer
      const travel = STICK.travel * r * radius
      knob.style.transform = `translate(${x * travel}px,${y * travel}px)`
      this.runFeedback()
    }
    this.resetTouches.push(capture(pad, e => {
      box = pad.getBoundingClientRect()
      pad.classList.add("tracking")
      move(e)
    }, move, () => {
      this.stick = [0, 0]
      this.outer = false
      pad.classList.remove("tracking")
      knob.style.transform = ""
      this.runFeedback()
    }))
    for (const button of document.querySelectorAll("#pads button")) {
      const code = button.dataset.key
      let began
      const tap = () => {
        if (code === "ShiftLeft") { this.latched = !this.latched; this.runFeedback() }
        else this.hit.add(code === "KeyB" ? "TouchBell" : code)
      }
      this.resetTouches.push(capture(button, () => {
        began = performance.now()
        this.held.add(code)
        button.classList.add("down")
        if (button.getAttribute("aria-disabled") !== "true") buzz(8)
        if (code !== "ShiftLeft") tap()
        this.runFeedback()
      }, null, completed => {
        this.held.delete(code)
        button.classList.remove("down")
        if (completed && code === "ShiftLeft" && performance.now() - began < STICK.tapMs) tap()
        this.runFeedback()
      }))
      // A synthesized touch click can also have zero detail. Only replay keyboard/assistive clicks.
      button.addEventListener("click", e => { if (!e.detail && !e.pointerType && !e.sourceCapabilities?.firesTouchEvents) tap() })
    }
    addEventListener("resize", () => this.release())
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.release() })
  }
  runFeedback() {
    const running = this.on("ShiftLeft", "ShiftRight")
    $("run").setAttribute("aria-pressed", String(running))
    $("stick").classList.toggle("running", running)
  }
  release() {
    for (const stop of this.resetTouches) stop()
    this.keys.clear(); this.held.clear(); this.flush()
    this.latched = this.outer = false
    this.runFeedback()
  }
  on(...codes) { return codes.some(c => this.keys.has(c) || this.held.has(c) || (c === "ShiftLeft" && (this.outer || this.latched))) }
  pressed(c) { return this.hit.has(c) }
  axes() {
    const x = (this.on("KeyD", "ArrowRight") ? 1 : 0) - (this.on("KeyA", "ArrowLeft") ? 1 : 0) + this.stick[0], y = (this.on("KeyW", "ArrowUp") ? 1 : 0) - (this.on("KeyS", "ArrowDown") ? 1 : 0) - this.stick[1]
    const l = Math.max(1, Math.hypot(x, y)); return [x / l, y / l]
  }
  flush() { this.hit.clear(); this.look = [0, 0]; this.wheel = 0 }
}
