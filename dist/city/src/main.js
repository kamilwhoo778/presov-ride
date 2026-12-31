// Prešov on foot and by bike: loads the city, runs the loop.
import * as pc from "../lib/playcanvas.min.mjs"
import { buildCity } from "./buildings.js"
import { World } from "./collision.js"
import { Collector } from "./geometry.js"
import { Materials } from "./materials.js"
import { createApp, View, addCollector, addInstances, Forest, guessLevel, LEVELS } from "./render.js"
import * as props from "./props.js"
import { trees } from "./trees.js"
import { Clips, wrap } from "./rig.js"
import { Walker } from "./player.js"
import { Bike, dismount } from "./bike.js"
import { Sitting, Boarding } from "./moves.js"
import { BASIN } from "./terrain.js"
import { Cast, BikeModel, PARKED } from "./avatar.js"
import { Crowd, Talk, SEATS } from "./people.js"
import { Transit } from "./transit.js"
import { Eye } from "./camera.js"
import { UI, Input } from "./ui.js"
import { Sound } from "./audio.js"
import { LITE, mode, watchdog } from "./device.js"
import { Sight } from "./sight.js"
import { bounce } from "./bounce.js"
import { SUN } from "./sun.js"
import { Interiors } from "./inside.js"
import { letters } from "./south.js"
import { stops, stopBoards } from "./stops.js"
import { quests } from "./quest.js"
import { initMenu } from "./menu.js"
import { warmUp, pass, plain } from "./warmup.js"

const $ = (id) => document.getElementById(id), params = new URLSearchParams(location.search)
const store = { get: (k) => { try { return localStorage.getItem("presov-" + k) } catch { return null } }, set: (k, v) => { try { localStorage.setItem("presov-" + k, v) } catch { /* private window */ } } }
const START = { x: 44, z: 77.5, yaw: -2.76 }

async function main() {
  const canvas = $("view")
  if (!document.createElement("canvas").getContext("webgl2")) throw new Error("Hra potrebuje prehliadač s podporou WebGL 2.")
  const guard = watchdog(store), chosen = params.get("q") || store.get("quality"), level = LEVELS[chosen] ? chosen : guard.safe ? "safe" : guessLevel()
  $("quality").addEventListener("change", () => store.set("safe", ""))
  mode.half = LITE && level === "safe"
  const app = await createApp(canvas), view = new View(app, level), mats = new Materials(app), json = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json() })
  // The bar only moves on finished work: each step has its share of the bar and its name below it. The menu comes up
  // at 70 %; the warm-up behind it (warmup.js) fills the rest.
  const bar = (k) => { $("bar").style.transform = `scaleX(${k})`; $("track").setAttribute("aria-valuenow", Math.round(k * 100)) }
  const phase = (name, from, to, total) => { $("step").textContent = name; bar(from); let n = 0; return (v) => (bar(from + (to - from) * Math.min(1, ++n / total)), v) }
  const paint = () => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok)))
  let step = phase("Načítavam mesto", 0, 0.4, 10)
  const [malls, city, brands, book, info, buffer, sculpture, bust] = await Promise.all([json("./data/novum.json"), json("./data/city.json"), json("./data/brands.json"), json("./data/voices.json"), json("./data/clips.json"), fetch("./data/clips.bin").then((r) => r.arrayBuffer()), fetch("./data/neptune.bin").then((r) => r.arrayBuffer()), fetch("./data/bust.bin").then((r) => r.arrayBuffer()), mats.load("./assets/tex"), view.loadSky("./assets/tex")].map((p) => p.then(step)))
  phase("Staviam mesto", 0.4, 0.5, 1); await paint()
  const world = new World(city), clips = new Clips(info, buffer), height = (x, z) => world.height(x, z), cast = new Cast(app, mats, clips, height)
  const atlas = props.signAtlas(brands, LITE ? 0.5 : 1), words = letters(LITE ? 0.5 : 1), mesh = buildCity(city, { sign: atlas.sign, art: words.art, world, sculpture })
  mats.printed("letters", words.canvas, { cut: true })
  mats.signs(atlas.canvas)
  const sight = (app.sight = new Sight(city)); sight.camera = view.camera.camera.camera
  const town = bounce(city); mats.town(town); let shine = 1
  addCollector(app, mesh, mats)
  const spots = furnish(app, city, world, mats, bust), names = [...new Set(Object.values(book.people).map((p) => p.model))].sort((a, b) => a.slice(1) - b.slice(1)).slice(0, level === "safe" ? 5 : LITE || level === "low" ? 9 : 99)
  for (const p of Object.values(book.people)) if (!names.includes(p.model)) p.model = names.find((n) => n[0] === p.model[0])
  step = phase("Načítavam ľudí", 0.5, 0.65, names.length + 2)
  const [bikeModel] = await Promise.all([BikeModel.load(app, mats).then(step), ...["player", ...names].map((n) => cast.load(n, n === "player").then(step))])
  phase("Staviam mesto", 0.65, 0.7, 1); await paint()
  // Both interiors are built from here on, in a worker and a little upload per frame, and kept hidden until the player
  // comes near; warmup.js compiles them.
  const start = world.nearestFree(START.x, START.z, 0.5), near = world.nearestFree(start.x + 1.5, start.z - 1.1, 0.6)
  const inner = new Interiors({ app, city, shops: malls.shops, world, mats, sight, safe: level === "safe", lite: LITE }), rooms = inner.buildAll(start)
  const hero = { walker: new Walker(world, start.x, start.z, START.yaw), bike: new Bike(world, near.x, near.z, START.yaw + 0.25), level: 0, room: null, riding: false, leaving: false, x: start.x, z: start.z }
  const avatar = cast.create("player", { seed: 1 }), eye = new Eye(view.camera, world), input = new Input(canvas), ui = new UI(city, input), sound = new Sound()
  const crowd = new Crowd(cast, book, world, city, spots.benches, LEVELS[level].people, sound, store)
  sound.places = spots.sounds
  const transit = new Transit(app, mats, city, world, sound); crowd.transit = transit; inner.list.forEach((q) => crowd.addRoom(q.room))
  let talk = null, ear = null
  eye.snap(START.yaw)
  const locked = [false, false], scope = app.graphicsDevice.scope
  let labels = true, playing = params.has("lab"), hold = false, automatic = !chosen

  // Getting on and off, sitting down: scripts that own the body until they are finished.
  function mount(now = false) {
    stopTalk(); hero.leaving = false
    if (now) { hero.riding = true; avatar.crossfade(0.6); eye.snap(hero.bike.yaw); eye.pitch = 0.1; return }
    hero.boarding = new Boarding(hero.bike, avatar.rig, hero.walker, world)
  }
  function getOff() {
    const b = hero.bike, s = Math.sin(b.yaw), c = Math.cos(b.yaw), spot = { x: b.x + c * 0.44 - s * 0.02, z: b.z - s * 0.44 - c * 0.02 }
    b.speed = 0; avatar.hideHead(false)
    if (world.free(spot.x, spot.z, 0.3)) { hero.alight = { u: 1, spot }; hero.leaving = false; sound.cloth(0.1); return }
    const p = dismount(world, b); land(p, 0.8); eye.snap(b.yaw)
  }
  function land(p, fade) {
    hero.walker = new Walker(world, p.x, p.z, hero.bike.yaw); hero.riding = hero.leaving = false; hero.alight = null
    avatar.crossfade(fade); avatar.rig.transition(0.01); for (const f of avatar.rig.feet) f.locked = false
  }
  function sit(bench, slot) { stopTalk(); bench.taken[slot] = hero; hero.bench = bench; hero.slot = slot; hero.sitting = new Sitting(bench, SEATS[slot], avatar.rig, hero.walker) }
  function rise() { hero.sitting?.rise() }
  function stopTalk(bye = false) { if (talk) { talk.end(bye); talk = null; ui.say(null); avatar.rig.rest() } }
  // Riding along in a trolleybus or bus.
  function board(d) { stopTalk(); hero.aboard = { v: d.v, back: !!d.q.back, x: d.q.centre, from: [hero.x, hero.z], u: 0, stop: d.v.drive.stop }; sound.step(1); eye.look(0, 0) }
  function alight(spot) {
    const { v } = hero.aboard, door = v.doors.filter((q) => q.w > 0 && q.back === hero.aboard.back).sort((a, b) => Math.abs(a.centre - hero.aboard.x) - Math.abs(b.centre - hero.aboard.x))[0], [x, z] = spot || v.drive.place(door.centre, 2.3, door.back), p = world.nearestFree(x, z, 0.35)
    hero.walker = new Walker(world, p.x, p.z, v.drive.yaw - Math.PI / 2); hero.aboard = null; avatar.hideHead(false); avatar.rig.transition(0.01); for (const f of avatar.rig.feet) f.locked = false; eye.snap(hero.walker.yaw); sound.step(1.5)
  }
  function ridden(dt, ay) {
    const a = hero.aboard, d = a.v.drive, yaw = a.back ? d.yaw2 : d.yaw
    a.u = Math.min(1, a.u + dt / 1.1)
    const range = a.back ? [-6.6, -1] : [a.v.long ? -6.6 : -8.2, 1.4], along = Math.cos(eye.yaw - yaw) * ay
    if (a.u === 1) a.x = Math.max(range[0], Math.min(range[1], a.x + along * 1.1 * dt))
    const [ix, iz] = d.place(a.x, 0, a.back), k = a.u * a.u * (3 - 2 * a.u), x = a.from[0] + (ix - a.from[0]) * k, z = a.from[1] + (iz - a.from[1]) * k
    Object.assign(hero.walker, { x, z, px: x, pz: z, yaw: yaw - Math.PI / 2, speed: 0 })
    return { x, y: -0.12 + 0.36 * k, z, yaw: yaw - Math.PI / 2, speed: a.u < 1 ? 1 : Math.abs(along) * 1.1, turn: 0, inside: { yaw, v: d.v } }
  }
  // The one thing the action key would do right now.
  function offer() {
    if (hero.boarding || hero.alight) return null
    if (hero.aboard) { const a = hero.aboard; return a.u === 1 && a.v.drive.state === "open" && a.v.drive.open > 0.8 ? { label: "Vystúpiť", run: () => alight() } : null }
    if (hero.riding) return hero.speed < 1.5 && !hero.leaving ? { label: "Zosadnúť", run: () => { hero.leaving = true } } : hero.leaving ? null : { label: "", caption: "Dolu", run: () => { hero.leaving = true } }
    if (talk) return { label: "Ukončiť rozhovor", run: () => stopTalk(true) }
    if (hero.sitting) return hero.sitting.seated ? { label: "Vstať", bench: hero.bench, run: rise } : null
    const list = [], person = crowd.nearest(hero.x, hero.z, hero.yaw, 2.4)
    if (person) list.push({ d: person.d - 0.5, label: `Prihovoriť sa (${person.p.name})`, run: () => { talk = new Talk(person.p, crowd, hero, { rode: hero.rode > crowd.time - 25, ran: hero.ran > crowd.time - 5 }) } })
    const door = transit.door(hero.x, hero.z, 1.9); if (door) list.push({ d: door.d - 1.6, label: `Nastúpiť (${door.v.line} ${door.v.goal})`, run: () => board(door) })
    const away = Math.hypot(hero.bike.x - hero.x, hero.bike.z - hero.z); if (away < 2.4) list.push({ d: away - 0.6, label: "Nasadnúť na bicykel", run: () => mount() })
    for (const b of crowd.benches) {
      if (Math.hypot(b.x - hero.x, b.z - hero.z) > 2.6) continue
      const free = [0, 1].filter((k) => !b.taken[k]).map((k) => [Math.hypot(b.x + Math.cos(b.yaw) * SEATS[k] - hero.x, b.z - Math.sin(b.yaw) * SEATS[k] - hero.z), k]).sort((p, q) => p[0] - q[0])[0]
      if (free && free[0] < 2 && world.free(b.x + Math.sin(b.yaw) * 0.95, b.z + Math.cos(b.yaw) * 0.95, 0.25)) list.push({ d: free[0], label: "Sadnúť si", bench: b, run: () => sit(b, free[1]) })
    }
    return list.sort((a, b) => a.d - b.d)[0] || null
  }
  function rescue() {
    if (hero.aboard) alight()
    const p = world.nearestFree(START.x, START.z, 0.6)
    let at = p, best = 1e9
    for (const line of city.axis) for (const [x, z] of line) { const d = Math.hypot(x - hero.x, z - hero.z); if (d < best && world.free(x, z, 0.6)) { best = d; at = { x, z } } }
    if (hero.riding) Object.assign(hero.bike, { x: at.x, z: at.z, speed: 0 })
    else { hero.walker = new Walker(world, at.x, at.z, hero.walker.yaw); const b = world.nearestFree(at.x + 1.3, at.z + 0.6, 0.6); Object.assign(hero.bike, { x: b.x, z: b.z, speed: 0, yaw: hero.walker.yaw }) }
    eye.snap(eye.yaw)
  }
  const promptAnchor = new pc.Vec3(), promptPixel = new pc.Vec3()
  function frame(dt) {
    scope.resolve("uTime").setValue(performance.now() / 1000)
    dt = Math.min(dt, 0.1)
    const [ax, ay] = playing ? input.axes() : [0, 0], tall = innerHeight
    if (input.look[0] || input.look[1]) eye.look(input.look[0], input.look[1])
    eye.zoom = Math.max(0.55, Math.min(1.9, eye.zoom * (1 + input.wheel * 0.08)))
    if (playing) {
      if (input.pressed("KeyE")) offer()?.run()
      if (input.pressed("KeyV")) {
        if (hero.riding) { eye.first = !eye.first; eye.pos = null }
        else eye.look(Math.PI, 0)
      }
      if (input.pressed("KeyH")) { labels = !labels; document.body.classList.toggle("bare", !labels) }
      if (input.pressed("KeyR")) rescue()
      if (input.pressed("TouchBell") || (hero.riding && input.pressed("KeyB"))) {
        sound.bell(); crowd.bell(hero)
      } else if (input.pressed("KeyB")) {
        avatar.rig.gesture("wave", { mask: "right" }); crowd.wave(hero)
      }
      if (talk) { for (let i = 0; i < 4; i++) if (input.pressed(`Digit${i + 1}`) || input.pressed(`Numpad${i + 1}`)) talk?.choose(i) }
      if (input.pressed("KeyM")) setSound(sound.muted)
      if (input.pressed("KeyN")) setMusic(!sound.music)
    }
    let subject, body
    world.level = hero.level; world.closed = hero.riding
    const go = Math.hypot(ax, ay) > 0.3
    if (talk) {
      const line = talk.step(dt), q = talk.p.walker
      ui.say(line)
      if (talk.over || Math.hypot(q.x - hero.x, q.z - hero.z) > 4.5 || (go && !hero.sitting)) stopTalk(talk.over)
    }
    ui.converse(talk)
    if (hero.riding) hero.rode = crowd.time; else if (hero.speed > 3) hero.ran = crowd.time
    if (hero.aboard && hero.aboard.v.drive.lane.length - hero.aboard.v.drive.s < 34) { alight(); ui.title("Konečná", "ďalej už mapa nesiaha") }
    if (hero.boarding && !hero.riding) {
      const m = hero.boarding
      if (go && m.stage === "walk") { hero.boarding = null; hero.walker = new Walker(world, hero.walker.x, hero.walker.z, hero.walker.yaw) }
      else {
        body = m.step(dt)
        if (body) { body.y = hero.gy ?? 0; subject = { ...body, riding: false, lean: 0 } }
        else { hero.riding = true; avatar.crossfade(0.4); sound.tick(); sound.cloth(0.12); const b = hero.bike, s = Math.sin(b.yaw) * 0.56, c = Math.cos(b.yaw) * 0.56; b.lean = b.leanV = 0; b.old = b.snap(); b.yf = world.height(b.x + s, b.z + c); b.yr = world.height(b.x - s, b.z - c) }
      }
    }
    if (body) { const b = hero.bike; bikeModel.update({ x: b.x, y: world.height(b.x, b.z), z: b.z, yaw: b.yaw, steer: 0, lean: 0, crank: b.crank, spin: b.spin }, true) }
    else if (hero.riding) {
      if (hero.boarding) { hero.boarding.step(dt); if (hero.boarding.u >= 1) { hero.boarding = null; eye.free = 0 } }
      if (hero.alight) { hero.alight.u -= dt / 1.45; if (hero.alight.u <= 0) { land(hero.alight.spot, 0.35); return frame(0) } }
      const u = hero.boarding ? hero.boarding.u : hero.alight ? hero.alight.u : 1, still = u < 1
      const s = hero.bike.step(dt, { gas: hero.leaving || still ? 0 : Math.max(0, ay), brake: hero.leaving || still || input.on("Space") ? 1 : Math.max(0, -ay), steer: still ? 0 : ax })
      if (hero.leaving && s.speed < 0.15) { getOff(); return frame(0) }
      const first = eye.first && !still
      // A foot goes down when the bicycle stands still, and the frame leans onto it.
      const want = still || (s.speed < 0.45 && s.effort < 0.2) ? 1 : 0; hero.down = Math.max(0, Math.min(1, (hero.down ?? 0) + (want ? dt / 0.35 : -dt / 0.4)))
      if (still) hero.down = 1
      const k = Math.min(1, u / 0.25), settle = Math.max(0, (u - 0.7) / 0.3)
      s.down = hero.down; s.lean = s.lean - (0.1 * hero.down) * k + (1 - k) * PARKED; s.steer += (1 - k) * -0.35
      bikeModel.update(s)
      const look = Math.max(-0.9, Math.min(0.9, wrap(eye.yaw - s.yaw))) * settle ** 0.5 + s.turn * 0.25, ride = bikeModel.ride(s, look)
      if (still) bikeModel.boarding(ride, u)
      body = { x: s.x, y: s.y, z: s.z, yaw: s.yaw, speed: s.speed, turn: s.turn, effort: s.effort, ride }
      subject = { x: s.x, y: s.y, z: s.z, yaw: s.yaw, speed: s.speed, turn: s.turn, lean: s.lean, riding: true, still, quat: bikeModel.q }
      avatar.hideHead(first && avatar.mix >= 0.6)
    } else {
      if (hero.sitting) {
        if (go && hero.sitting.stage === "walk") { hero.sitting.stage = "done" } else if (go && hero.sitting.seated) rise()
        const was = hero.sitting.stage
        body = hero.sitting.step(dt)
        if (was !== hero.sitting.stage) { if (hero.sitting.stage === "down") hero.creak = 0.75; if (hero.sitting.stage === "up") sound.cloth() }
        if (hero.creak > 0 && (hero.creak -= dt) <= 0) { sound.cloth(); sound.creak() }
        if (hero.sitting.stage === "done") { hero.bench.taken[hero.slot] = null; hero.sitting = hero.bench = null; const p = hero.walker, n = world.free(p.x, p.z, 0.3) ? p : world.nearestFree(p.x, p.z, 0.3), v = p.speed; hero.walker = new Walker(world, n.x, n.z, p.yaw); hero.walker.speed = v }
      } else if (hero.aboard) body = ridden(dt, ay)
      else {
        // Directions are relative to the camera.
        const sx = Math.sin(eye.yaw), sz = Math.cos(eye.yaw), w = hero.walker
        body = w.step(dt, { x: sx * ay - sz * ax, z: sz * ay + sx * ax, run: input.on("ShiftLeft", "ShiftRight") })
        if (talk && !go) { const off = wrap(Math.atan2(talk.p.walker.x - w.x, talk.p.walker.z - w.z) - w.yaw); if (Math.abs(off) > 0.2) { w.yaw = w.pyaw = wrap(w.yaw + Math.max(-3 * dt, Math.min(3 * dt, off * 5 * dt))) } }
      }
      const glance = talk ? wrap(Math.atan2(talk.p.walker.x - body.x, talk.p.walker.z - body.z) - body.yaw) : wrap(eye.yaw - body.yaw)
      hero.gy = (hero.gy ?? 0) + (height(body.x, body.z) - (hero.gy ?? 0)) * (1 - Math.exp(-dt * 11))
      const line = talk?.heroLine
      body = { ...body, y: body.inside ? body.y : hero.gy, lookYaw: Math.abs(glance) < 1.9 ? glance * 0.75 : 0, lookPitch: talk ? 0 : eye.pitch * 0.5, still: !!hero.sitting }
      if (talk && !body.sit && body.speed < 0.1) { body.talking = line ? 1 : 0; body.listening = !line }
      else if (talk && body.sit) { if (line) avatar.rig.gesture("talk", { mask: "right", loop: true, weight: 0.8 }); else avatar.rig.rest() }
      if (hero.aboard) avatar.hideHead(true)
      sound.focus = talk ? talk.p : null
      subject = { ...body, riding: false, lean: 0, seated: !!body.sit, talking: !!talk, partner: talk ? [talk.p.walker.x, talk.p.walker.z] : null }
      const b = hero.bike; b.step(0, { gas: 0, brake: 1, steer: 0 })
      bikeModel.update({ x: b.x, y: world.height(b.x, b.z), z: b.z, yaw: b.yaw, steer: 0, lean: 0, crank: b.crank, spin: b.spin }, true)
    }
    avatar.mouth = talk?.heroLine ? talk.heroLine.mouth : null
    hero.x = subject.x; hero.z = subject.z; hero.yaw = subject.yaw; hero.speed = subject.speed
    world.closed = false
    if (!hero.riding && !hero.aboard) {
      hero.level = world.level = world.track(hero.x, hero.z, hero.level)
      // Moving stairs carry whoever stands on them.
      const r = hero.sitting || hero.boarding ? null : world.stairs(hero.x, hero.z)
      if (r) { const w = hero.walker, m = world.move(w.x, w.z, r.ux * r.drive * dt, r.uz * r.drive * dt, 0.3); w.px += m.x - w.x; w.pz += m.z - w.z; w.x = m.x; w.z = m.z }
    } else hero.level = world.level = 0
    hero.room = inner.update(dt, hero); subject.level = hero.level || hero.room ? 1 : 0
    avatar.update(dt, body)
    if (!hero.riding) avatar.rig.feet.forEach((f, k) => { if (f.locked && !locked[k] && body.speed > 0.4) sound.step(body.speed); locked[k] = f.locked })
    crowd.eye = ear; transit.update(dt, hero, crowd.list)
    crowd.update(dt, hero, talk?.p); world.level = hero.level
    quests.update(dt, hero, crowd)
    const m = view.camera.getWorldTransform().data; ear = { p: [m[12], m[13], m[14]], f: [-m[8], -m[9], -m[10]], u: [m[4], m[5], m[6]] }
    sound.update(dt, ear, { on: hero.riding, speed: subject.speed, effort: hero.bike.effort }, crowd.near, hero.room?.id)
    if (!hold) eye.update(dt, subject, input.on("KeyQ"))
    const face = talk && view.camera.getPosition().distance(talk.p.avatar.bones["Bip01 Head"].getPosition())
    spots.forest.update(view.camera.getPosition(), view.level === "safe" ? 0.3 : view.level === "low" ? 0.5 : 1)
    sight.update(view.camera.getPosition())
    shine += ((hero.room ? 0.6 : town.sunlit(hero.x, hero.z)) - shine) * (1 - Math.exp(-dt * 1.5))
    view.adapt(dt, { room: hero.room?.eye ?? 1, sunlit: shine, towards: hero.room ? 0 : Math.max(0, ear.f[0] * SUN[0] + ear.f[1] * SUN[1] + ear.f[2] * SUN[2]) ** 2 });  view.shoot(dt, face || 0)
    if (playing && !params.has("lab") && document.visibilityState === "visible") {
      if (view.pace(dt) && automatic && (view.level === "high" || view.level === "medium")) {
        view.setLevel(view.level === "high" ? "medium" : "low")
        $("quality").value = view.level
      }
    }
    ui.update(dt, { ...subject, view: eye.yaw }, hero.bike)
    if (playing) {
      const action = offer(), bench = action?.bench
      if (bench && input.touch) {
        promptAnchor.set(bench.x, world.height(bench.x, bench.z) + 1.78, bench.z)
        view.camera.camera.worldToScreen(promptAnchor, promptPixel)
      }
      ui.prompt(action, bench ? promptPixel : null)
    }
    input.flush()
  }
  const menu = { on: false, set(on) { this.on = on; for (const id of ["menu", "shade"]) $(id).classList.toggle("on", on); input.release(); if (on) { if (document.pointerLockElement) document.exitPointerLock(); $("shut").focus({ preventScroll: true }) } else { document.activeElement?.blur(); canvas.focus() } } }
  const setSound = (on) => { sound.muted = !on; store.set("sound", on ? "1" : "0"); $("sound").checked = on }
  const setMusic = (on) => { sound.music = on; store.set("music", on ? "1" : "0"); $("music").checked = on }
  // The boxes show the saved choice from the start screen on; the sound takes it over when it starts.
  if (store.get("sound") === "0") setSound(false)
  if (store.get("music") === "0") setMusic(false)
  // Play waits only for what the warm-up has left. The sound starts inside the click or key press and keeps running,
  // because Safari lets a page start or resume sound only inside one; the street can be heard while it waits.
  let waiting = false, warmed = false
  const begin = async () => {
    if (playing || waiting || $("start").disabled) return
    sound.start()
    if (!warmed) { waiting = true; $("start").disabled = true; $("start").textContent = "Ešte chvíľu…"; await ready; waiting = false }
    playing = true; document.body.classList.add("playing"); ui.title("Prešov", "Hlavná ulica"); canvas.focus() }
  $("start").addEventListener("click", begin)
  // Browsers spend the Escape that frees a captured mouse and do not pass it on, so losing the capture while playing opens the menu.
  // A talk frees the mouse on purpose (ui.js) and is left alone. Should the same Escape still arrive, it must not close the menu again.
  let lockLost = -1e9
  document.addEventListener("pointerlockchange", () => { if (!document.pointerLockElement && playing && !menu.on && !talk) { lockLost = performance.now(); menu.set(true) } })
  addEventListener("keydown", (e) => { if (e.code === "Escape" && (e.target.id !== "words" || menu.on)) { e.preventDefault(); if (menu.on && performance.now() - lockLost < 300) return; return menu.set(!menu.on) } if (e.target.tagName === "INPUT") return; if (e.code === "Enter" && !playing) begin() })
  // The menu closes with the cross, the button, Escape or a touch beside it; the mouse is free as long as it is open.
  $("gear").addEventListener("click", () => menu.set(true)); for (const id of ["shut", "close"]) $(id).addEventListener("click", () => menu.set(false)); $("shade").addEventListener("pointerdown", (e) => { e.preventDefault(); menu.set(false) })
  $("sound").addEventListener("change", (e) => setSound(e.target.checked))
  $("music").addEventListener("change", (e) => setMusic(e.target.checked))
  $("quality").value = view.level; $("quality").addEventListener("change", (e) => { automatic = false; store.set("quality", e.target.value); view.setLevel(e.target.value) })
  addEventListener("resize", () => view.resize())
  // Phones take the graphics card away from pages in the background: start again when the player is back.
  canvas.addEventListener("webglcontextlost", () => {
    const again = () => { if (document.visibilityState === "visible") location.reload() }
    if (document.visibilityState === "hidden") return document.addEventListener("visibilitychange", again)
    if (LITE && view.level !== "safe") { store.set("safe", "1"); store.set("quality", ""); return location.reload() }
    guard.stop(); fail(new Error("Grafická karta prestala odpovedať. Obnovte stránku."))
  })
  let frozen = false
  if (params.has("fps")) {
    const meter = document.createElement("output"), samples = []
    meter.style.cssText = "position:fixed;top:15px;left:50%;transform:translateX(-50%);background:#10141bc9;color:white;font:12px monospace;padding:6px;pointer-events:none;z-index:5"
    document.body.appendChild(meter)
    let last = 0, elapsed = 0
    app.on("postrender", () => {
      const now = performance.now(), ms = now - last; last = now
      if (!playing || document.hidden || ms > 1000) { samples.length = elapsed = 0; return }
      samples.push(ms); elapsed += ms
      if (elapsed < 2000) return
      samples.sort((a, b) => a - b)
      meter.textContent = Math.round(samples.length * 1000 / elapsed) + " FPS · P95 " + samples[Math.ceil(samples.length * 0.95) - 1].toFixed(1) + " ms"
      samples.length = elapsed = 0
    })
  }
  // The pause menu stops the world (people, vehicles, talks, quests); before the start it stays alive behind the menu.
  app.on("update", (dt) => { if (frozen) return; if (menu.on && playing) return input.flush(); frame(dt) })
  // The main menu comes up as soon as the world can draw. Behind it, with the world standing still, everything is built
  // and compiled once (warmup.js); Play waits only for what is left. Nothing new is made in play.
  frozen = true
  app.start()
  // A quality picked in the menu during the warm-up waits for it: the warm-up switches levels itself.
  const plainLevel = view.setLevel.bind(view)
  let warming = true, wanted = null
  view.setLevel = (name) => { if (warming) wanted = name; else plainLevel(name) }
  const blur = () => { const f = view.frame; f.dof.enabled = true; f.dof.blurRadius = 2.2; f.update(); return () => { f.dof.enabled = false; f.update() } }
  const at = (name, also = plain) => () => { const was = view.level; plainLevel(name); const undo = also(); return () => { undo(); plainLevel(was) } }
  // Talking softens the street behind the face, and the automatic quality may drop one step: compile those too,
  // the blurred ones first (they hold the most programs).
  const steps = () => {
    const lower = automatic && { high: "medium", medium: "low" }[view.level], list = view.q.fine ? [blur] : []
    if (lower) list.push(...(LEVELS[lower].fine ? [at(lower, blur)] : []), at(lower))
    return [...list, plain]
  }
  let shown = 0; const show = (k) => { shown = Math.max(shown, 0.7 + 0.3 * k); bar(shown) }
  phase("Pripravujem grafiku", 0.7, 1, 1); $("start").disabled = false; $("start").textContent = "Vstúpiť do mesta"; document.body.classList.add("loaded")
  if (playing) document.body.classList.add("playing")
  window.game = { timing: { menu: performance.now() }, inner, town, sight, transit, spots, hero, eye, avatar, bikeModel, crowd, world, city, view, app, mats, mount, sit, sound, offer, input, frame }
  initMenu({ view, sound, eye, input, app, auto: () => { automatic = true } }, store)
  window.lab = { ...window.game, freeze(v = true) { frozen = v }, look(x, y, z, tx, ty, tz) { hold = true; view.camera.setPosition(x, y, z); view.camera.lookAt(tx, ty, tz); sight.update(view.camera.getPosition(), true); spots.forest.wait = 0; spots.forest.update(view.camera.getPosition()) }, follow() { hold = false }, run(t, keys = "") { input.keys = new Set(keys ? keys.split(" ") : []); for (let i = 0; i < t * 60; i++) frame(1 / 60); input.keys.clear() } }
  const ready = (async () => {
    const warm = (game.warm = await warmUp({ app, rooms, transit, crowd, sound, quests, steps: steps(), show }))
    // A quality picked meanwhile: switch to it now and compile what it needs before play.
    for (let done = view.level; wanted !== null; ) {
      const name = wanted; wanted = null; warming = false; view.setLevel(name); warming = true
      if (view.level !== done) { done = view.level; for (const s of steps()) warm.steps.push(await pass(app, s)) }
    }
    warming = false; frozen = false; warmed = true
    game.timing.play = performance.now(); console.info("warm-up", warm)
    bar(1); document.body.classList.add("warmed"); $("start").disabled = false; $("start").textContent = "Vstúpiť do mesta"
  })()
  await ready
  window.ready = true
}
function furnish(app, city, world, mats, bust) {
  const c = new Collector(4096), spots = props.place(city, world), kit = props.furniture(), one = () => new Float32Array(props.matrix(0, 0, 0))
  props.monuments(c, world, bust)
  const boards = stopBoards(city.platforms, LITE ? 0.5 : 1), waits = stops(c, city.platforms, boards.faces, world); mats.printed("board", boards.canvas)
  addCollector(app, c, mats)
  const shed = city.trees.filter((t) => !t[2]).map((t) => [t[0], t[1], 3.2, 22]).concat([[60, 100, 30, 420], [10, 60, 25, 260]])
  for (const [mat, m] of [["paint", props.markings(city)], ["thin", spots.wires], ["cloth", props.fallen(shed)]]) addInstances(app, m, mats.get(mat), one(), false)
  const benches = []; for (let i = 0; i < (spots.items.bench || []).length; i += 16) { const m = spots.items.bench; benches.push({ x: m[i + 12], y: m[i + 13], z: m[i + 14], yaw: Math.atan2(m[i + 8], m[i + 10]) }) }
  benches.push(...waits)
  const pick = (k) => city.trees.filter((t, i) => i % 7 === k && t[0] > -60 && t[0] < 160 && t[1] > -200 && t[1] < 300).slice(0, 4)
  const sounds = {
    fountain: [[BASIN.x, 1.2, BASIN.z, 1.5, 4.5]], birds: pick(1).map(([x, z]) => [x, 6, z, 1, 9]), coo: [[31, 17, 44, 0.9, 10], [18, 14, 122, 0.8, 8]],
    traffic: [[-60, 2, -330, 1.4, 45], [330, 2, 560, 1.4, 45], [150, 2, 60, 0.8, 35]],
  }
  const models = [1, 0.36, 0.13].map((q) => trees(q)), tall = { linden: 11.5, yew: 9.5, column: 13, spruce: 13.5, pine: 14, plum: 5.6, globe: 4.4, dome: 3.6 }, forest = new Forest(app)
  for (const kind of Object.keys(models[0])) if (spots.items[kind]) forest.add(models.map((m) => m[kind]), (part) => mats.get(part === "leaf" ? "tree" : part === "wood" ? "bark" : part), spots.items[kind], tall[kind] || 2)
  const kinds = { bench: kit.bench, stool: kit.stool, lamp: kit.lamp, "globe-lamp": kit.globe, bin: kit.bin, bollard: kit.bollard, fence: kit.fence, cafe: kit.cafe }
  for (const [kind, list] of Object.entries(spots.items)) if (kinds[kind]) for (const [part, m] of Object.entries(kinds[kind])) addInstances(app, m, mats.get(kind === "fence" && part === "metal" ? "thin" : part), new Float32Array(list), part !== "lamp")
  return { benches, sounds, forest }
}
function fail(e) { console.error(e); $("start").disabled = true; $("start").textContent = "Hru sa nepodarilo spustiť"; $("error").textContent = e.message || String(e); document.body.classList.remove("playing") }
main().catch(fail)
