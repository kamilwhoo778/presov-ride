// Small synthesised soundscape: air, footsteps, freewheel and bell. Starts with the first key or touch.
export class Sound {
  start() {
    if (this.ctx) return this.ctx.resume()
    const c = (this.ctx = new (window.AudioContext || window.webkitAudioContext)()), n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0)
    let b = 0
    for (let i = 0; i < d.length; i++) { b = b * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = b * 6 }
    this.noise = n
    this.out = c.createGain(); this.out.gain.value = 0.55; this.out.connect(c.destination)
    const s = c.createBufferSource(); s.buffer = n; s.loop = true
    this.filter = c.createBiquadFilter(); this.filter.type = "bandpass"; this.filter.frequency.value = 320; this.filter.Q.value = 0.4
    this.wind = c.createGain(); this.wind.gain.value = 0.05
    s.connect(this.filter).connect(this.wind).connect(this.out); s.start()
  }
  set muted(v) { this.off = v; if (this.out) this.out.gain.value = v ? 0 : 0.55 }
  burst(freq, q, gain, time, rate = 1) {
    if (!this.ctx) return
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime
    s.buffer = this.noise; s.playbackRate.value = rate; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + time)
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + time + 0.02)
  }
  step(speed) { const v = 0.8 + Math.random() * 0.4; this.burst(170 * v, 0.9, 0.34 + speed * 0.09, 0.09); this.burst(1500 * v, 0.7, 0.07 + speed * 0.02, 0.05, 1.4) }
  click() { this.burst(3600, 5, 0.16, 0.018, 2) }
  bell() {
    if (!this.ctx) return
    const c = this.ctx
    for (const at of [0, 0.17]) for (const [f, g, l] of [[2140, 0.16, 1.3], [4480, 0.08, 0.8], [6890, 0.04, 0.45]]) { const o = c.createOscillator(), a = c.createGain(), t = c.currentTime + at; o.frequency.value = f; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + 0.003); a.gain.exponentialRampToValueAtTime(0.0004, t + l); o.connect(a).connect(this.out); o.start(t); o.stop(t + l) }
  }
  update(speed) { if (this.wind) { const t = this.ctx.currentTime; this.wind.gain.setTargetAtTime(0.045 + Math.min(0.5, speed * speed * 0.005), t, 0.3); this.filter.frequency.setTargetAtTime(300 + speed * 60, t, 0.3) } }
}
