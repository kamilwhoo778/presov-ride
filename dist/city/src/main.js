// Prešov on foot and by bike: loads the city, runs the loop.
import * as pc from "../lib/playcanvas.min.mjs"
import { buildCity } from "./buildings.js"
import { World } from "./collision.js"
import { Collector } from "./geometry.js"
import { Materials } from "./materials.js"
import { createApp, View, addCollector, addInstances, guessLevel, LEVELS } from "./render.js"
import * as props from "./props.js"
import { Clips, wrap } from "./rig.js"
import { Walker } from "./player.js"
import { Bike, dismount } from "./bike.js"
import { Cast, BikeModel } from "./avatar.js"
import { Crowd } from "./people.js"
import { Eye } from "./camera.js"
import { UI, Input } from "./ui.js"
import { Sound } from "./audio.js"

const $ = (id) => document.getElementById(id), params = new URLSearchParams(location.search)
const store = { get: (k) => { try { return localStorage.getItem("presov-" + k) } catch { return null } }, set: (k, v) => { try { localStorage.setItem("presov-" + k, v) } catch { /* private window */ } } }
const START = { x: 46, z: 84, yaw: -2.78 }, NAMES = ["m02", "f01", "f07", "m08", "f14"]

async function main() {
  const canvas = $("view")
  if (!document.createElement("canvas").getContext("webgl2")) throw new Error("This needs a browser with WebGL 2.")
  const chosen = params.get("q") || store.get("quality"), level = LEVELS[chosen] ? chosen : guessLevel()
  const app = await createApp(canvas), view = new View(app, level), mats = new Materials(app), json = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json() })
  let done = 0; const step = () => { done++; $("bar").style.transform = `scaleX(${Math.min(1, done / 52)})` }
  const [city, brands, info, buffer, sculpture, bust] = await Promise.all([json("./data/city.json"), json("./data/brands.json"), json("./data/clips.json"), fetch("./data/clips.bin").then((r) => r.arrayBuffer()), fetch("./data/neptune.bin").then((r) => r.arrayBuffer()), fetch("./data/bust.bin").then((r) => r.arrayBuffer()), mats.load("./assets/tex", step), view.loadSky("./assets/tex").then(step)])
  const world = new World(city), clips = new Clips(info, buffer), height = (x, z) => world.height(x, z), cast = new Cast(app, mats, clips, height)
  const atlas = props.signAtlas(brands), mesh = buildCity(city, { sign: atlas.sign, world, sculpture })
  mats.signs(atlas.canvas)
  addCollector(app, mesh, mats)
  furnish(app, city, world, mats, bust)
  const [bikeModel] = await Promise.all([BikeModel.load(app).then((b) => (step(), b)), ...["player", ...NAMES].map((n) => cast.load(n, n === "player").then(step))])
  const start = world.nearestFree(START.x, START.z, 0.5), near = world.nearestFree(start.x + 1.5, start.z - 1.1, 0.6)
  const hero = { walker: new Walker(world, start.x, start.z, START.yaw), bike: new Bike(world, near.x, near.z, START.yaw + 0.25), riding: false, leaving: false, x: start.x, z: start.z }
  const avatar = cast.create("player", { seed: 1 }), eye = new Eye(view.camera, world), input = new Input(canvas), ui = new UI(city, input), sound = new Sound()
  const crowd = new Crowd(cast, NAMES, world, city, LEVELS[level].people)
  eye.snap(START.yaw)
  const locked = [false, false], scope = app.graphicsDevice.scope
  let labels = true, playing = params.has("lab"), hold = false, slow = 0, frames = 0

  function mount() {
    hero.riding = true; hero.leaving = false
    avatar.crossfade(0.85); eye.snap(hero.bike.yaw); eye.pitch = 0.1
  }
  function getOff() {
    const p = dismount(world, hero.bike)
    hero.walker = new Walker(world, p.x, p.z, hero.bike.yaw); hero.riding = hero.leaving = false; hero.bike.speed = 0
    avatar.crossfade(0.8); avatar.rig.transition(0.01); for (const f of avatar.rig.feet) f.locked = false
    avatar.hideHead(false); eye.snap(hero.bike.yaw)
  }
  function rescue() {
    const p = world.nearestFree(START.x, START.z, 0.6)
    let at = p, best = 1e9
    for (const line of city.axis) for (const [x, z] of line) { const d = Math.hypot(x - hero.x, z - hero.z); if (d < best && world.free(x, z, 0.6)) { best = d; at = { x, z } } }
    if (hero.riding) Object.assign(hero.bike, { x: at.x, z: at.z, speed: 0 })
    else { hero.walker = new Walker(world, at.x, at.z, hero.walker.yaw); const b = world.nearestFree(at.x + 1.3, at.z + 0.6, 0.6); Object.assign(hero.bike, { x: b.x, z: b.z, speed: 0, yaw: hero.walker.yaw }) }
    eye.snap(eye.yaw)
  }
  function frame(dt) {
    scope.resolve("uTime").setValue(performance.now() / 1000)
    dt = Math.min(dt, 0.1)
    const [ax, ay] = playing ? input.axes() : [0, 0], tall = innerHeight
    eye.look(input.look[0], input.look[1])
    if (input.look[0] === 0 && input.look[1] === 0) eye.idle = Math.max(eye.idle, dt)
    eye.zoom = Math.max(0.55, Math.min(1.9, eye.zoom * (1 + input.wheel * 0.08)))
    const away = Math.hypot(hero.bike.x - hero.x, hero.bike.z - hero.z)
    if (playing) {
      if (input.pressed("KeyE")) { if (hero.riding) hero.leaving = !hero.leaving; else if (away < 2.2) mount() }
      if (input.pressed("KeyV")) { eye.first = !eye.first; eye.pos = null }
      if (input.pressed("KeyH")) { labels = !labels; document.body.classList.toggle("bare", !labels) }
      if (input.pressed("KeyR")) rescue()
      if (input.pressed("KeyB")) sound.bell()
      if (input.pressed("KeyM")) setSound(sound.off)
    }
    let subject, body
    if (hero.riding) {
      const s = hero.bike.step(dt, { gas: hero.leaving ? 0 : Math.max(0, ay), brake: hero.leaving || input.on("Space") ? 1 : Math.max(0, -ay), steer: ax })
      if (hero.leaving && s.speed < 0.15) { getOff(); return frame(0) }
      const first = eye.first
      bikeModel.update(s)
      const look = Math.max(-0.9, Math.min(0.9, wrap(eye.yaw - s.yaw))) + s.turn * 0.25
      body = { x: s.x, y: s.y, z: s.z, yaw: s.yaw, speed: s.speed, turn: s.turn, effort: s.effort, ride: bikeModel.ride(s, look) }
      subject = { x: s.x, y: s.y, z: s.z, yaw: s.yaw, speed: s.speed, turn: s.turn, lean: s.lean, riding: true, quat: bikeModel.q }
      avatar.hideHead(first && avatar.mix >= 0.6)
      const notch = Math.floor(s.spin * 3.2); if (notch !== hero.notch) { hero.notch = notch; if (s.effort < 0.05 && s.speed > 0.6) sound.click() }
    } else {
      // Directions are relative to the camera.
      const sx = Math.sin(eye.yaw), sz = Math.cos(eye.yaw), s = hero.walker.step(dt, { x: sx * ay - sz * ax, z: sz * ay + sx * ax, run: input.on("ShiftLeft", "ShiftRight") })
      hero.gy = (hero.gy ?? 0) + (height(s.x, s.z) - (hero.gy ?? 0)) * (1 - Math.exp(-dt * 11))
      const glance = wrap(eye.yaw - s.yaw)
      body = { ...s, y: hero.gy, lookYaw: Math.abs(glance) < 1.9 ? glance * 0.75 : 0, lookPitch: eye.pitch * 0.5 }
      subject = { ...s, y: hero.gy, riding: false, lean: 0 }
      hero.bike.step(0, { gas: 0, brake: 1, steer: 0 })
      const b = hero.bike; bikeModel.update({ x: b.x, y: world.height(b.x, b.z), z: b.z, yaw: b.yaw, steer: 0, lean: 0, crank: b.crank, spin: b.spin }, true)
    }
    hero.x = subject.x; hero.z = subject.z; hero.yaw = subject.yaw; hero.speed = subject.speed
    avatar.update(dt, body)
    if (!hero.riding) avatar.rig.feet.forEach((f, k) => { if (f.locked && !locked[k] && body.speed > 0.4) sound.step(body.speed); locked[k] = f.locked })
    crowd.update(dt, hero, view.camera)
    sound.update(hero.riding ? subject.speed : 0)
    if (!hold) eye.update(dt, subject, input.on("KeyQ"))
    ui.update(dt, { ...subject, view: eye.yaw }, hero.bike)
    if (playing) ui.prompt("E", hero.riding ? (subject.speed < 1.5 && !hero.leaving ? "Get off the bike" : "") : away < 2.2 ? "Get on the bike" : "")
    // Step down once or twice if the device cannot keep up and nobody chose a level.
    if (playing && !chosen && !params.has("lab") && document.visibilityState === "visible") { frames++; if (frames > 90) { slow += dt; if (frames === 210) { if (slow / 120 > 0.037 && view.level !== "low") view.setLevel(view.level === "high" ? "medium" : "low"); frames = slow = 0 } } }
    input.flush()
  }
  const setSound = (on) => { sound.muted = !on; store.set("sound", on ? "1" : "0"); $("sound").checked = on }
  const begin = () => { if (playing) return; playing = true; sound.start(); if (store.get("sound") === "0") setSound(false); document.body.classList.add("playing"); ui.title("Prešov", "Hlavná ulica"); canvas.focus() }
  $("start").disabled = false; $("start").textContent = "Start exploring"; document.body.classList.add("loaded")
  $("start").addEventListener("click", begin)
  addEventListener("keydown", (e) => { if (e.code === "Enter" && !playing) begin(); if (e.code === "Escape") $("menu").classList.toggle("on") })
  $("gear").addEventListener("click", () => $("menu").classList.toggle("on")); $("close").addEventListener("click", () => $("menu").classList.remove("on"))
  $("sound").addEventListener("change", (e) => setSound(e.target.checked))
  $("quality").value = view.level; $("quality").addEventListener("change", (e) => { store.set("quality", e.target.value); view.setLevel(e.target.value) })
  addEventListener("resize", () => view.resize())
  canvas.addEventListener("webglcontextlost", () => fail(new Error("The graphics card stopped responding. Please reload the page.")))
  let frozen = false
  app.on("update", (dt) => { if (!frozen) frame(dt) })
  app.start()
  if (playing) document.body.classList.add("playing")
  window.game = { hero, eye, avatar, bikeModel, crowd, world, city, view, app, mats, mount, input, frame }
  window.lab = { ...window.game, freeze(v = true) { frozen = v }, look(x, y, z, tx, ty, tz) { hold = true; view.camera.setPosition(x, y, z); view.camera.lookAt(tx, ty, tz) }, follow() { hold = false }, run(t, keys = "") { input.keys = new Set(keys ? keys.split(" ") : []); for (let i = 0; i < t * 60; i++) frame(1 / 60); input.keys.clear() } }
  window.ready = true
}
function furnish(app, city, world, mats, bust) {
  const c = new Collector(4096), spots = props.place(city, world), trees = props.trees(), kit = props.furniture(), one = () => new Float32Array(props.matrix(0, 0, 0))
  props.monuments(c, world, bust)
  addCollector(app, c, mats)
  const shed = city.trees.filter((t) => !t[2]).map((t) => [t[0], t[1], 3.2, 22]).concat([[60, 100, 30, 420], [10, 60, 25, 260]])
  for (const [mat, m] of [["paint", props.markings(city)], ["metal", spots.wires], ["cloth", props.fallen(shed)]]) addInstances(app, m, mats.get(mat), one(), false)
  const kinds = { ...trees, bench: kit.bench, lamp: kit.lamp, "globe-lamp": kit.globe, bin: kit.bin, bollard: kit.bollard, fence: kit.fence, cafe: kit.cafe }
  for (const [kind, list] of Object.entries(spots.items)) for (const [part, m] of Object.entries(kinds[kind])) addInstances(app, m, mats.get(part === "leaf" ? "tree" : part === "wood" && trees[kind] ? "bark" : part), new Float32Array(list), part !== "lamp")
}
function fail(e) { console.error(e); $("start").disabled = true; $("start").textContent = "Could not start"; $("error").textContent = e.message || String(e); document.body.classList.remove("playing") }
main().catch(fail)
