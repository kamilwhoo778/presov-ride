// Raised pavements in front of the houses with their planted banks, steps and ramps, and the outline of the fountain park.
const { hypot, max, min } = Math

// One raised pavement. front: feet of the houses, the street on the left hand; high: how far each house stands above
// the street; flat: width of the pavement; bank: where the slope ends, one number or one for every front point.
class Terrace {
  constructor({ front, high, flat, bank, box, planted = false }) {
    Object.assign(this, { front, high, flat, box, planted, steps: [], gates: [], cuts: [] })
    this.banks = Array.isArray(bank) ? bank : front.map(() => bank)
    this.at = [0]; for (let i = 1; i < front.length; i++) this.at.push(this.at[i - 1] + hypot(front[i][0] - front[i - 1][0], front[i][1] - front[i - 1][1]))
    this.length = this.at[this.at.length - 1]
  }
  side(i) { const [a, b] = [this.front[i], this.front[i + 1]], l = this.at[i + 1] - this.at[i]; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l] }
  segment(s) { let i = 0; while (i < this.front.length - 2 && s > this.at[i + 1]) i++; return i }
  bank(s) { const i = this.segment(s), t = max(0, min(1, (s - this.at[i]) / (this.at[i + 1] - this.at[i]))); return this.banks[i] + (this.banks[i + 1] - this.banks[i]) * t }
  level(s) {
    const { at, high } = this
    let i = 0; while (i < high.length - 1 && s > at[i + 1]) i++
    // Short ramps where neighbouring houses stand at different heights.
    const w = 2.6, blend = (k, t) => high[k] + (high[k + 1] - high[k]) * (t * t * (3 - 2 * t))
    if (i < high.length - 1 && s > at[i + 1] - w) return blend(i, (s - at[i + 1] + w) / (2 * w))
    if (i > 0 && s < at[i] + w) return blend(i - 1, (s - at[i] + w) / (2 * w))
    return high[i]
  }
  // Along the street, and out from the fronts.
  locate(x, z) {
    const { box, front, at } = this
    if (x < box[0] || x > box[2] || z < box[1] || z > box[3]) return null
    let best = null
    for (let i = 0; i < front.length - 1; i++) {
      const [a, b] = [front[i], front[i + 1]], l = at[i + 1] - at[i], ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, t = (x - a[0]) * ux + (z - a[1]) * uz, c = max(0, min(l, t)), d = hypot(x - a[0] - ux * c, z - a[1] - uz * c), n = this.side(i)
      if (!best || d < best.r) best = { r: d, s: at[i] + c, d: d * ((x - a[0]) * n[0] + (z - a[1]) * n[1] < 0 ? -1 : 1), over: t < -0.5 && i === 0 || t > l + 0.5 && i === front.length - 2 }
    }
    return best.over ? null : best
  }
  point(s, d) {
    const { front, at } = this, i = this.segment(s), l = at[i + 1] - at[i], t = (s - at[i]) / l, [a, b] = [front[i], front[i + 1]], n = this.side(i), p = this.side(max(0, i - 1)), q = this.side(min(front.length - 2, i + 1))
    // Blend the direction near corners so the bank has no gaps.
    const w = min(0.5, 3 / l), k = t < w ? 0.5 - (0.5 * t) / w : t > 1 - w ? 0.5 - (0.5 * (1 - t)) / w : 0, o = t < w ? p : q, m = [n[0] * (1 - k) + o[0] * k, n[1] * (1 - k) + o[1] * k], j = hypot(...m)
    return [a[0] + (b[0] - a[0]) * t + (m[0] / j) * d, a[1] + (b[1] - a[1]) * t + (m[1] / j) * d]
  }
  height(s, d) {
    const h = this.level(s), b = this.bank(s)
    if (this.cuts.some((q) => Math.abs(s - q.s) < q.w)) return 0
    return d > b || d < -14 ? 0 : d < 0 ? h * (1 + d / 14) : d <= this.flat ? h : (h * (b - d)) / (b - this.flat)
  }
  open(s, more = 0) { return [...this.steps, ...this.gates, ...this.cuts].some((q) => Math.abs(s - q.s) < q.w + more) }
}
// West: Hlavná 61-77 above the promenade, with stairs by the town hall, by the Senator house and by number 65.
export const WEST = new Terrace({
  front: [[-21.09, 41.88], [-12.6, 57.87], [-1.39, 76.29], [15.86, 101.21], [24.36, 113.81], [34.4, 129.0], [39.18, 135.15], [47.98, 147.77], [54.3, 157.2], [56.44, 160.61], [63.29, 170.05], [69, 177.92], [73.53, 185.2]],
  high: [0, 0.5, 1.3, 1.2, 1.1, 1.05, 0.95, 0.8, 0.8, 0.45, 0.15, 0], flat: 8.4, bank: 11.6, box: [-45, 30, 95, 200],
})
WEST.steps = [[15.0, 99.6], [44.2, 142.4], [54.6, 157.6]].map(([x, z]) => ({ s: WEST.locate(x, z).s, w: 2.1 }))
// The way into the arch of the town hall lies at the level of the square, between walls.
WEST.steps.push({ s: WEST.locate(24.1, 113.5).s, w: 7.1 })
WEST.cuts = [{ s: WEST.locate(19.9, 104.7).s, w: 2.55 }]
// East: Hlavná 50-78 above the carriageway, behind a strip of juniper and round maples. Ramps lead to the crossings.
export const EAST = new Terrace({
  front: [[156.59, 215.32], [148.9, 200.06], [144.96, 191.99], [141.29, 184.66], [137.39, 176.7], [134.48, 169.34], [131.46, 161.72], [125.53, 146.12], [124.14, 142.67], [122.66, 138.1], [120.11, 130.22], [117.59, 122.82], [114.67, 115.2], [108.81, 99.47], [105.3, 91.74], [102.12, 84.63], [98.66, 77.28], [92.7, 64.18]],
  high: [0, 0.3, 0.45, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.55, 0.6, 0.65, 0.65, 0.65, 0.6, 0.45, 0],
  bank: [12.5, 12.5, 12.2, 11.7, 11.3, 11.3, 11.5, 11.8, 12, 12.4, 13, 13.4, 13.9, 14.1, 14.1, 13.9, 13.6, 13], flat: 6.6, box: [75, 55, 185, 235], planted: true,
})
EAST.gates = [[120, 146.6], [146, 203]].map(([x, z]) => ({ s: EAST.locate(x, z).s, w: 2.6 }))
export const TERRACES = [WEST, EAST]
const find = (x, z) => { for (const t of TERRACES) { const q = t.locate(x, z); if (q && q.d > -14 && q.d < t.bank(q.s) + 0.3) return { t, ...q } } return null }
export function raised(x, z) { const q = find(x, z); return q ? q.t.height(q.s, q.d) : 0 }
// On the slope between pavement and street. planting: may trees and lamps stand there?
export function onBank(x, z, planting = false) { const q = find(x, z); return !!q && q.d > q.t.flat - 0.5 && q.t.level(q.s) > 0.08 && !(planting && q.t.planted) && !(q.t.planted && q.t.open(q.s, -0.3)) }
export function lift(ring, front) { for (const t of TERRACES) { const q = t.locate(front[0], front[1]); if (q && q.d > -3 && q.d < 3) return t.level(q.s) } return 0 }
// Clipped hedge between carriageway and pavement in front of Rákóczi's palace.
export const HEDGES = [[[73.6, 31.5], [76.4, 40], [79.4, 49.5], [81.2, 54.5]]]

// The fountain park, traced from the aerial photograph (counter-clockwise from above).
export const PARK = [[72.4, 79], [64.5, 80.7], [44.9, 91.4], [41.2, 94.2], [39.9, 97], [76, 150], [102.6, 150]]
export function inPark(x, z) { let c = false; for (let i = 0, j = PARK.length - 1; i < PARK.length; j = i++) { const [a, b] = [PARK[i], PARK[j]]; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c } return c }
export const BASIN = { x: 72.62, z: 117.95, yaw: 0.4 }
// Paths: centre line and width.
export const PATHS = [
  [2.3, [[46.6, 96.6], [48.9, 101.9], [53.6, 109.8], [59.2, 117.8], [64.0, 123.8], [68.0, 130.0], [71.5, 136.2], [75.0, 141.9], [80.3, 150.2]]],
  [2.7, [[46.4, 97.4], [49.8, 94.8], [54.5, 94.0], [58.3, 93.1], [61.3, 90.3], [64.5, 87.6], [68.1, 85.6], [71.2, 84.2]]],
  [2.3, [[70.6, 84.0], [73.7, 90.8], [76.7, 98.0], [78.8, 103.6], [81.0, 109.5], [83.3, 116.4], [86.3, 122.3], [88.8, 127.9], [92.5, 135.2], [95.5, 142.0], [98.4, 150.2]]],
  [1.1, [[57.1, 85.0], [57.2, 88.8], [57.7, 93]]], [4.0, [[61.5, 121.4], [67, 120.2]]], [4.4, [[78, 114.6], [83.2, 113.9]]],
]
// Iron fence with its gates left open.
export const FENCE = [[[56.0, 85.4], [40.6, 93.8]], [[39.4, 96.9], [80.9, 159.6]], [[83.3, 163.2], [115.4, 207.9], [119, 205.9]], [[121.8, 204.3], [126.2, 201.8], [105.7, 152.6]], [[104.1, 148.8], [72.9, 78.2], [70.4, 77.6], [58.2, 84.1]]]
