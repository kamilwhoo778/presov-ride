// Decides what is drawn. The engine already drops what lies outside the camera's view; here everything that stands
// behind houses goes too, small things end at a distance where nobody can tell, and shadows are only cast by what is
// big enough to leave a mark on that part of the shadow map.
import * as pc from "../lib/playcanvas.min.mjs"

const BINS = 1440, TURN = BINS / (Math.PI * 2)
export class Sight {
  constructor(city) {
    this.items = []; this.high = new Float32Array(BINS); this.wait = 0; this.at = [1e9, 0, 0]
    this.houses = city.buildings.filter((b) => b.top > 4).map((b) => {
      const xs = b.r.map((p) => p[0]), zs = b.r.map((p) => p[1]), x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2
      return { b, ring: b.r, top: b.top, x, z, size: Math.max(...b.r.map((p) => Math.hypot(p[0] - x, p[1] - z))) }
    })
  }
  // camera: the view that is shown on the screen; every other camera belongs to a shadow.
  set camera(c) { this.main = c }
  // reach: how far away it is still drawn; shade: 0 no shadow, 1 near ones only, 2 always.
  watch(mi, { reach = 1e9, shade = 2, box = null, still = true } = {}) {
    if (box) mi.setCustomAabb(box)
    const item = { mi, reach, hidden: false, still, d: 0, a: null }
    if (shade < 2) mi.shadowCascadeMask = 3
    mi.isVisibleFunc = (cam) => {
      if (cam === this.main) return !item.hidden && cam.frustum.containsAabb(mi.aabb)
      if (still) { const h = mi.aabb.halfExtents; if (item.d > reach || Math.max(h.x, h.y, h.z) < cam.orthoHeight * 0.012) return false }
      return cam.frustum.containsAabb(mi.aabb)
    }
    this.items.push(item)
    return item
  }
  forget(items) { const gone = new Set(items); this.items = this.items.filter((i) => !gone.has(i)) }
  // Is a thing of this size at this place covered by houses? Works on the horizon made in update().
  covered(x, z, r, top, near) {
    const [ex, ey, ez] = this.at, dx = x - ex, dz = z - ez, d = Math.hypot(dx, dz)
    near ??= d - r; if (near < 3) return false
    const mid = Math.atan2(dx, dz), half = Math.asin(Math.min(1, r / d)) + 0.004, tan = (top - ey) / near
    const from = Math.floor((mid - half + Math.PI) * TURN), to = Math.ceil((mid + half + Math.PI) * TURN), shell = this.shell(near)
    for (let i = from; i <= to; i++) if (shell[(i + BINS) % BINS] < tan) return false
    return true
  }
  shell(d) { let k = 0; while (k < this.shells.length - 1 && this.steps[k + 1] <= d) k++; return this.shells[k] }
  // The skyline of the houses around the eye, once for everything nearer than each of a few distances.
  update(eye, force = false) {
    const moved = Math.hypot(eye.x - this.at[0], eye.z - this.at[2]) + Math.abs(eye.y - this.at[1])
    if (!force && (this.wait-- > 0 || moved < 0.25) && moved < 6) return
    this.wait = 2; this.at = [eye.x, eye.y, eye.z]
    this.steps ??= [0, 20, 32, 46, 62, 80, 100, 125, 155, 200, 260]
    this.shells ??= this.steps.map(() => new Float32Array(BINS))
    this.shells.forEach((s) => s.fill(-1e9))
    for (const h of this.houses) {
      const away = Math.hypot(h.x - eye.x, h.z - eye.z); if (away - h.size > 200) continue
      let far = 0, lo = 1e9, hi = -1e9, first = 0
      for (const [i, p] of h.ring.entries()) {
        const dx = p[0] - eye.x, dz = p[1] - eye.z; far = Math.max(far, Math.hypot(dx, dz))
        let a = Math.atan2(dx, dz); if (!i) first = a; else { while (a - first > Math.PI) a -= Math.PI * 2; while (a - first < -Math.PI) a += Math.PI * 2 }
        lo = Math.min(lo, a); hi = Math.max(hi, a)
      }
      if (hi - lo > 2.9 || h.b.hollow) continue
      let k = this.steps.findIndex((s) => s >= far); if (k < 0) continue
      const tan = (h.top - eye.y) / far, s = this.shells[k]
      for (let i = Math.round((lo + Math.PI) * TURN); i < Math.round((hi + Math.PI) * TURN); i++) { const j = ((i % BINS) + BINS) % BINS; if (s[j] < tan) s[j] = tan }
    }
    for (let k = 1; k < this.shells.length; k++) for (let i = 0; i < BINS; i++) if (this.shells[k][i] < this.shells[k - 1][i]) this.shells[k][i] = this.shells[k - 1][i]
    for (const q of this.items) {
      if (!q.still) continue
      const { center: c, halfExtents: h } = q.mi.aabb, dx = Math.max(0, Math.abs(c.x - eye.x) - h.x), dz = Math.max(0, Math.abs(c.z - eye.z) - h.z)
      q.d = Math.hypot(dx, dz)
      q.hidden = q.d > q.reach || (q.d > 6 && this.covered(c.x, c.z, Math.hypot(h.x, h.z), c.y + h.y, q.d))
    }
  }
}
// Shadow maps of the sun: the nearest one is drawn in every frame, those further out take turns, because a shadow at
// eighty metres that is two frames old looks the same.
export class Turns {
  constructor(light) { this.light = light; this.n = 0; this.last = [] }
  step(eye, forward) {
    const l = this.light, count = l.numCascades, now = [eye.x, eye.z, Math.atan2(forward.x, forward.z), forward.y], old = (l.shadowUpdateOverrides ??= [])
    this.n++
    let left = 1
    const due = [...Array(count).keys()].slice(1).map((i) => {
      const o = this.last[i]; if (!o) return [i, 1e9]
      let turn = Math.abs(now[2] - o[2]) % (Math.PI * 2); if (turn > Math.PI) turn = Math.PI * 2 - turn
      return [i, (this.n - o[4]) / (1 << i) + (turn + Math.abs(now[3] - o[3])) * 9 + Math.hypot(now[0] - o[0], now[1] - o[1]) / (1 + i * 2)]
    }).sort((a, b) => b[1] - a[1])
    old.length = count; old[0] = pc.SHADOWUPDATE_REALTIME
    for (const [i, need] of due) { const go = need >= 1e9 || (need >= 1 && left-- > 0); old[i] = go ? pc.SHADOWUPDATE_THISFRAME : pc.SHADOWUPDATE_NONE; if (go) this.last[i] = [...now, this.n] }
  }
  reset() { this.last = [] }
}
