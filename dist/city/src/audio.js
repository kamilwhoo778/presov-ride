// Sound of the street: recorded loops placed in space, footsteps on stone, the bicycle, and spoken Slovak lines.
const LOOPS = ["murmur", "fountain", "birds", "coo", "leaves", "traffic", "freewheel", "chain"], SHOTS = ["steps", "bell", "wings", "creak", "church"]

// A spoken line. It runs on game time, so subtitles and lips also work with the sound off.
class Line {
  constructor(text, near) { this.text = text; this.near = near; this.t = 0; this.length = 0.7 + text.length * 0.062; this.loaded = false }
  get done() { return this.t > this.length + 0.12 }
  // How the mouth looks right now, read from the loudness and brightness of the recording.
  get mouth() {
    if (this.t > this.length) return { open: 0, wide: 0, round: 0 }
    if (!this.shape) { const a = Math.max(0, Math.sin(this.t * 17) * Math.sin(this.t * 7.3) + 0.25); return { open: a * 0.7, wide: 0.2, round: Math.max(0, Math.sin(this.t * 5)) * 0.4 } }
    const i = Math.min(this.shape.length / 2 - 1, Math.floor((this.t + 0.03) * 50)) * 2, open = this.shape[i], hiss = this.shape[i + 1]
    return { open, wide: Math.min(1, hiss * 1.6) * Math.min(1, open * 3), round: Math.max(0, 0.5 - hiss * 2) * Math.min(1, open * 2.5) }
  }
}

// The soundtrack. Songs are streamed, never decoded as a whole, so phones have room for the rest. Each place has its
// own; between two songs the street has a moment to itself.
const SONGS = { foot: ["ulica", "ulica2"], ride: ["bicykel", "bicykel2"], church: ["kostol"], novum: ["novum"] }
class Music {
  constructor(ctx, out) { this.ctx = ctx; this.gain = ctx.createGain(); this.gain.gain.value = 1; this.gain.connect(out); this.tracks = new Map(); this.on = true; this.mood = null; this.wait = 3; this.held = 0 }
  track(name) {
    if (!this.tracks.has(name)) {
      const el = new Audio(`./assets/music/${name}.mp3`), g = this.ctx.createGain(); el.preload = "auto"; g.gain.value = 0
      this.ctx.createMediaElementSource(el).connect(g).connect(this.gain); this.tracks.set(name, { el, g })
      el.addEventListener("ended", () => { if (this.now === name) { this.now = null; this.wait = this.mood === "church" || this.mood === "novum" ? 1.5 : 35 } })
    }
    return this.tracks.get(name)
  }
  leave() { const q = this.tracks.get(this.now); this.now = null; if (q) { q.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.7); setTimeout(() => { if (q !== this.tracks.get(this.now)) q.el.pause() }, 3000) } }
  update(dt, mood, talking) {
    const t = this.ctx.currentTime, level = { foot: 0.2, ride: 0.26, church: 0.42, novum: 0.17 }
    // Getting on or off for a moment does not change the song.
    this.held = mood === this.mood ? 0 : this.held + dt
    if (mood !== this.mood && (this.held > (mood === "church" || mood === "novum" || !this.mood ? 0 : 4))) { this.mood = mood; this.leave(); this.wait = 1.2 }
    if (!this.on) { if (this.now) this.leave(); return }
    if (!this.now && this.mood && (this.wait -= dt) < 0) { const list = SONGS[this.mood], q = this.track((this.now = list[Math.floor(Math.random() * list.length)])); q.el.currentTime = 0; q.el.play().catch(() => { this.now = null; this.wait = 5 }) }
    if (this.now) this.tracks.get(this.now).g.gain.setTargetAtTime(level[this.mood] * (talking ? 0.35 : 1), t, 0.8)
  }
}
export class Sound {
  constructor() { this.buffers = new Map(); this.lines = []; this.level = 0.8; this.quiet = 1; this.off = false; this.at = [0, 0, 0]; this.nextBell = 45 }
  start() {
    if (this.ctx) return this.ctx.resume()
    const C = window.AudioContext || window.webkitAudioContext
    if (!C) return
    const c = (this.ctx = new C()), n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0)
    for (let i = 0, b = 0; i < d.length; i++) { b = b * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = b * 6 }
    this.noise = n
    this.out = c.createGain(); this.out.gain.value = this.off ? 0 : this.level
    const soft = c.createDynamicsCompressor(); soft.threshold.value = -16; soft.ratio.value = 5; this.out.connect(soft).connect(c.destination)
    this.fx = c.createGain(); this.fx.connect(this.out); this.voice = c.createGain(); this.voice.connect(this.out) // volume stages for the settings
    this.street = c.createGain(); this.street.connect(this.fx) // everything that ducks under speech
    // Voices of everybody the player is not talking to; they fall back while somebody answers the player.
    this.others = c.createGain(); this.dull = c.createBiquadFilter(); this.dull.type = "lowpass"; this.dull.frequency.value = 18000; this.others.connect(this.dull).connect(this.voice)
    // The street answers with a short reverberation between the house fronts.
    const ir = c.createBuffer(2, c.sampleRate * 1.1, c.sampleRate)
    for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * 0.2)) * (i < 900 ? i / 900 : 1) }
    this.room = c.createConvolver(); this.room.buffer = ir; const wet = c.createGain(); wet.gain.value = 0.16; this.room.connect(wet).connect(this.out)
    // Sends into it, one per volume stage, so a stage at 0 also silences its echo.
    this.fxRoom = c.createGain(); this.fxRoom.connect(this.room); this.voiceRoom = c.createGain(); this.voiceRoom.connect(this.room)
    // A breath of air on the bicycle: low and round, no hiss, and quieter than the tyres and the chain.
    const s = c.createBufferSource(), soften = c.createBiquadFilter(); s.buffer = n; s.loop = true; s.playbackRate.value = 0.6
    this.filter = c.createBiquadFilter(); this.filter.type = "lowpass"; this.filter.frequency.value = 160; this.filter.Q.value = 0.1
    soften.type = "highpass"; soften.frequency.value = 55; this.wind = c.createGain(); this.wind.gain.value = 0
    s.connect(this.filter).connect(soften).connect(this.wind).connect(this.street); s.start()
    // Tyres on stone: a soft patter that follows the speed.
    const y = c.createBufferSource(); y.buffer = n; y.loop = true; this.rolling = y; this.tread = c.createBiquadFilter(); this.tread.type = "bandpass"; this.tread.frequency.value = 240; this.tread.Q.value = 0.9
    this.tyre = c.createGain(); this.tyre.gain.value = 0; y.connect(this.tread).connect(this.tyre).connect(this.street); y.start()
    this.beds = {}
    this.songs = new Music(c, this.out); this.songs.on = this.music
    document.addEventListener("visibilitychange", () => { const q = this.songs.tracks.get(this.songs.now); if (q) document.hidden ? q.el.pause() : q.el.play().catch(() => {}) })
    for (const name of LOOPS) this.load(name).then((b) => b && this.place(name, b))
    for (const name of SHOTS) this.load(name)
  }
  // Under the loading screen: fetch and decode every street sound, so that start() only wires them up. An offline
  // context decodes before the first click; its buffers play in the real one. Spoken lines stay streamed, the next one
  // ahead (people.js): 1921 files, 26 MB, about 56 minutes, some 650 MB decoded. So do the six songs (Music).
  async prefetch() {
    const C = window.OfflineAudioContext || window.webkitOfflineAudioContext
    if (!C) return
    const off = new C(2, 1, 48000)
    await Promise.all([...LOOPS, ...SHOTS].map(async (name) => {
      const key = `sounds/${name}`
      try {
        const r = await fetch(`./assets/${key}.mp3`), b = r.ok && (await off.decodeAudioData(await r.arrayBuffer()))
        if (b && !this.buffers.has(key)) { const p = Promise.resolve(b); p.ready = b; this.buffers.set(key, p) }
      } catch { /* start() fetches it again */ }
    }))
  }
  async load(name, folder = "sounds") {
    const key = `${folder}/${name}`
    if (!this.ctx) return null
    if (!this.buffers.has(key)) this.buffers.set(key, fetch(`./assets/${key}.mp3`).then((r) => r.arrayBuffer()).then((b) => this.ctx.decodeAudioData(b)).then((b) => { this.buffers.get(key).ready = b; return b }).catch(() => null))
    return this.buffers.get(key)
  }
  ready(name) { return this.ctx ? this.buffers.get(`sounds/${name}`)?.ready : undefined }
  panner([x, y, z], ref, rolloff = 1.2, model = "equalpower") {
    const p = this.ctx.createPanner(); p.panningModel = model; p.distanceModel = "inverse"; p.refDistance = ref; p.rolloffFactor = rolloff
    p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z
    return p
  }
  // Where the loops come from; places: { name: [[x, y, z, loudness, reference distance], ...] }
  set places(v) { this.map = v; if (this.beds) for (const n of LOOPS) if (this.ready(n)) this.place(n, this.ready(n)) }
  place(name, buffer) {
    if (this.beds[name]) return
    const c = this.ctx, bed = (this.beds[name] = c.createGain()), spots = this.map?.[name]
    bed.gain.value = spots ? 1 : 0; bed.connect(this.street)
    for (const [k, spot] of (spots || [null]).entries()) {
      const s = c.createBufferSource(), g = c.createGain(); s.buffer = buffer; s.loop = true; s.playbackRate.value = 1 + (k % 5) * 0.03 - 0.05 * (spots?.length > 1)
      if (spot) { g.gain.value = spot[3]; s.connect(g).connect(this.panner(spot, spot[4], 1.5)).connect(bed) } else s.connect(g).connect(bed)
      s.start(0, (k * 3.7) % buffer.duration)
      if (!spot) (this.rates ??= {})[name] = s
    }
  }
  set muted(v) { this.off = v; if (this.out) this.out.gain.setTargetAtTime(v ? 0 : this.level, this.ctx.currentTime, 0.05) }
  get muted() { return this.off }
  set music(v) { this.wanted = v; if (this.songs) this.songs.on = v }
  get music() { return this.wanted ?? true }
  shot(name, { gain = 1, rate = 1, at = null, ref = 3, from = 0, length, room = 0.5 } = {}) {
    const b = this.ready(name); if (!b) return
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = gain; s.connect(g)
    const end = at ? g.connect(this.panner(at, ref, 1.6)) : g
    end.connect(this.street); if (room) { const w = c.createGain(); w.gain.value = room; end.connect(w).connect(this.fxRoom) }
    s.start(0, from, length)
  }
  burst(freq, q, gain, time, rate = 1) {
    if (!this.ctx) return
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime
    s.buffer = this.noise; s.playbackRate.value = rate; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + time * 0.3); g.gain.exponentialRampToValueAtTime(0.0005, t + time)
    s.connect(f).connect(g).connect(this.street); s.start(t, Math.random()); s.stop(t + time + 0.02)
  }
  // Never the same recording twice in a row; softer for other people and with distance.
  step(speed, at = null) {
    let k = Math.floor(Math.random() * 4); if (k === this.lastStep) k = (k + 1) % 4; this.lastStep = k
    this.shot("steps", { gain: (at ? 0.4 : 0.3) * Math.min(1.7, 0.6 + speed * 0.22) * (0.85 + Math.random() * 0.3), rate: 0.92 + Math.random() * 0.16, from: k * 0.4, length: 0.39, at, ref: 2, room: 0.35 })
  }
  cloth(gain = 0.16) { this.burst(900, 0.5, gain, 0.32, 1.3) }
  creak() { this.shot("creak", { gain: 0.28, rate: 0.9 + Math.random() * 0.2 }) }
  tick() { this.burst(3600, 5, 0.1, 0.018, 2) }
  bell(at = null) { this.shot("bell", { gain: at ? 0.8 : 0.45, at, ref: 4, rate: 1 + Math.random() * 0.03 }); setTimeout(() => this.shot("bell", { gain: at ? 0.7 : 0.38, at, ref: 4, rate: 1.01 }), 190) }
  wings(at) { this.shot("wings", { gain: 0.8, at, ref: 5 }) }
  // A trolleybus hums and whines with its speed, a diesel rumbles; tyres hiss on both.
  vehicle(electric) {
    if (!this.ctx) return null
    const c = this.ctx, out = this.panner([0, 0, 0], 5, 1.3), osc = (type, f) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.value = 0; o.connect(g).connect(low); o.start(); return { o, g } }
    const low = c.createBiquadFilter(); low.type = "lowpass"; low.frequency.value = electric ? 2600 : 420; low.connect(out); out.connect(this.street)
    const tones = electric ? [osc("sine", 90), osc("triangle", 180), osc("sine", 420)] : [osc("sawtooth", 38), osc("square", 57), osc("sawtooth", 76)]
    const n = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain(); n.buffer = this.noise; n.loop = true; nf.type = "bandpass"; nf.frequency.value = 700; nf.Q.value = 0.5; ng.gain.value = 0; n.connect(nf).connect(ng).connect(out); n.start()
    const set = (p, v, k = 0.12) => p.setTargetAtTime(v, c.currentTime, k)
    return {
      update: (p, v, a) => {
        set(out.positionX, p[0], 0.05); set(out.positionY, p[1], 0.05); set(out.positionZ, p[2], 0.05); set(ng.gain, Math.min(0.5, v * 0.05)); set(nf.frequency, 420 + v * 60)
        const load = Math.min(1, Math.abs(a))
        if (electric) { set(tones[0].o.frequency, 70 + v * 42); set(tones[0].g.gain, 0.05 + load * 0.08); set(tones[1].o.frequency, 140 + v * 88); set(tones[1].g.gain, v > 0.2 ? 0.015 + load * 0.05 : 0.004); set(tones[2].o.frequency, 380 + v * 150); set(tones[2].g.gain, v > 0.2 ? 0.006 + load * 0.022 : 0) }
        else { const gear = v < 3 ? v / 3 : v < 6 ? (v - 2) / 4 : (v - 4) / 7, rpm = 1 + gear * 1.1 + Math.max(0, a) * 0.35; tones.forEach((q, i) => { set(q.o.frequency, [27, 40.5, 54][i] * rpm); set(q.g.gain, [0.2, 0.05, 0.08][i] * (0.75 + Math.max(0, a) * 0.6)) }); set(low.frequency, 260 + rpm * 120) }
      },
      stop: () => { set(ng.gain, 0); tones.forEach((q) => { set(q.g.gain, 0); q.o.stop(c.currentTime + 1) }); n.stop(c.currentTime + 1) },
    }
  }
  tone(freq, at, gain, start, length, type = "sine") {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + start; o.type = type; o.frequency.value = freq
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.02); g.gain.setValueAtTime(gain, t + length - 0.03); g.gain.linearRampToValueAtTime(0, t + length); o.connect(g).connect(this.panner(at, 4, 1.4)).connect(this.street); o.start(t); o.stop(t + length + 0.05)
  }
  horn(at) { if (this.ctx) for (const f of [311, 370]) for (const s of [0, 0.42]) this.tone(f, at, 0.16, s, 0.32, "sawtooth") }
  // Compressed air and the closing signal.
  door(event, at) {
    if (!this.ctx) return
    if (event === "warn") for (let k = 0; k < 4; k++) this.tone(1250, at, 0.07, k * 0.3, 0.16, "square")
    const hiss = (gain, time, freq) => { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.noise; s.playbackRate.value = 2; f.type = "highpass"; f.frequency.value = freq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.04); g.gain.exponentialRampToValueAtTime(0.001, t + time); s.connect(f).connect(g).connect(this.panner(at, 4, 1.4)).connect(this.street); s.start(t, Math.random()); s.stop(t + time + 0.05) }
    if (event === "kneel") hiss(0.9, 1.3, 1800); if (event === "open" || event === "close") hiss(0.5, 0.7, 900); if (event === "rise") hiss(0.35, 0.9, 2400)
  }
  church() { this.shot("church", { gain: 1, at: this.tower || [25, 40, 29], ref: 34, room: 1 }) }
  // Speak a line. at: a function giving the speaker's position, or null for the player.
  say([key, text], at = null, who = null) {
    const line = new Line(text, at), aside = !!at && !(this.focus && who === this.focus); this.lines.push(line)
    if (!this.ctx || !key) return line
    this.load(key, "voices").then((b) => {
      if (!b || line.t > line.length || line.cut) return
      const c = this.ctx, s = c.createBufferSource(), g = c.createGain()
      line.length = b.duration; line.t = 0; line.shape = this.shape(key, b)
      s.buffer = b; g.gain.value = at ? 1.15 : 0.85; s.connect(g); let end = g
      if (at) { line.panner = this.panner(at(), 2.4, 1.5, "HRTF"); end = g.connect(line.panner) }
      end.connect(aside ? this.others : this.voice); const w = c.createGain(); w.gain.value = 0.5; end.connect(w).connect(aside ? this.others : this.voiceRoom)
      s.start(); line.source = s
    })
    return line
  }
  stop(line) { if (line && !line.done) { line.cut = true; line.t = 1e9; try { line.source?.stop() } catch { /* not started */ } } }
  preload(lines) { for (const [key] of lines) if (key) this.load(key, "voices") }
  shape(key, b) {
    this.shapes ??= new Map(); if (this.shapes.has(key)) return this.shapes.get(key)
    const d = b.getChannelData(0), n = Math.floor(b.sampleRate / 50), m = Math.floor(d.length / n), out = new Float32Array(m * 2); let top = 0.01
    for (let i = 0; i < m; i++) { let e = 0, h = 0; for (let j = i * n + 1; j < (i + 1) * n; j++) { e += d[j] * d[j]; h += (d[j] - d[j - 1]) ** 2 } out[i * 2] = Math.sqrt(e / n); out[i * 2 + 1] = e > 1e-6 ? Math.min(1, Math.sqrt(h / e)) : 0; top = Math.max(top, out[i * 2]) }
    for (let i = 0; i < m; i++) out[i * 2] = Math.min(1, (out[i * 2] / top) * 1.25) * (1 - Math.min(0.7, out[i * 2 + 1] * 0.8))
    for (let i = 1; i < m; i++) out[i * 2] = out[i * 2] * 0.6 + out[i * 2 - 2] * 0.4
    this.shapes.set(key, out); return out
  }
  // ear: { p, f, u }, ride: { speed, effort, on }, crowd: number of people nearby
  update(dt, ear, ride, crowd = 0, room = null) {
    for (const l of this.lines) { l.t += dt; if (l.panner && l.near) { const p = l.near(); l.panner.positionX.value = p[0]; l.panner.positionY.value = p[1]; l.panner.positionZ.value = p[2] } }
    this.lines = this.lines.filter((l) => !l.done)
    if (!this.ctx || !this.beds) return
    const t = this.ctx.currentTime, L = this.ctx.listener, set = (g, v, k = 0.25) => g?.gain.setTargetAtTime(v, t, k)
    if (L.positionX) { [L.positionX.value, L.positionY.value, L.positionZ.value] = ear.p;[L.forwardX.value, L.forwardY.value, L.forwardZ.value] = ear.f;[L.upX.value, L.upY.value, L.upZ.value] = ear.u } else { L.setPosition(...ear.p); L.setOrientation(...ear.f, ...ear.u) }
    const talking = this.lines.some((l) => !l.near || Math.hypot(l.near()[0] - ear.p[0], l.near()[2] - ear.p[2]) < 6)
    set(this.street, talking ? 0.5 : 1, 0.3); this.songs.update(dt, room || (ride.on ? "ride" : "foot"), talking)
    set(this.others, this.focus ? 0.14 : 1, 0.2); this.dull.frequency.setTargetAtTime(this.focus ? 1500 : 18000, t, 0.2)
    const v = ride.on ? ride.speed : 0
    const rush = Math.max(0, Math.min(1, (v - 5) / 7)), gust = 0.8 + 0.2 * Math.sin(t * 0.7) * Math.sin(t * 0.31)
    set(this.wind, 0.05 * rush * rush * gust, 0.9); this.filter.frequency.setTargetAtTime(130 + rush * 90, t, 0.9)
    set(this.tyre, v > 0.4 ? Math.min(0.055, 0.012 + v * 0.005) : 0, 0.2); this.tread.frequency.setTargetAtTime(170 + v * 16, t, 0.3)
    const b = this.beds, out = room ? 0.12 : 1 // walls keep the street outside
    set(b.murmur, room === "novum" ? 0.42 : room ? 0.04 : 0.1 + Math.min(0.22, crowd * 0.018), 1); set(b.leaves, (0.12 + 0.07 * Math.sin(t * 0.21)) * out, 1); set(b.birds, 0.2 * out, 1); set(b.traffic, 0.09 * out, 1); set(b.fountain, out, 0.6)
    set(b.freewheel, ride.on && ride.effort < 0.06 && v > 0.8 ? Math.min(0.32, v * 0.06) : 0, 0.05); set(b.chain, ride.on && ride.effort > 0.06 ? Math.min(0.16, 0.04 + v * 0.014) : 0, 0.08)
    if (this.rates?.freewheel) this.rates.freewheel.playbackRate.setTargetAtTime(0.45 + Math.min(1.1, v * 0.13), t, 0.1)
    if (this.rates?.chain) this.rates.chain.playbackRate.setTargetAtTime(0.7 + Math.min(0.8, v * 0.08), t, 0.1)
    // The church clock strikes now and then.
    this.nextBell -= dt; if (this.nextBell < 0 && this.ready("church")) { this.nextBell = 240; this.church() }
  }
}
