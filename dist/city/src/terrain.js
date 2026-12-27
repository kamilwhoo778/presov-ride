// Raised pavement in front of Hlavná 61-77 with its planted bank and steps, and the outline of the fountain park.
const { hypot, max, min } = Math
// House fronts from north to south, and how high each house stands above the promenade.
const FRONT = [[-21.09, 41.88], [-12.6, 57.87], [-1.39, 76.29], [15.86, 101.21], [24.36, 113.81], [34.4, 129.0], [39.18, 135.15], [47.98, 147.77], [54.3, 157.2], [56.44, 160.61], [63.29, 170.05], [69, 177.92], [73.53, 185.2]]
const HIGH = [0, 0.5, 1.3, 1.2, 1.1, 1.05, 0.95, 0.8, 0.8, 0.45, 0.15, 0]
export const FLAT = 8.4, BANK = 11.6
const at = [0]; for (let i = 1; i < FRONT.length; i++) at.push(at[i - 1] + hypot(FRONT[i][0] - FRONT[i - 1][0], FRONT[i][1] - FRONT[i - 1][1]))
export const LENGTH = at[at.length - 1]
const side = (i) => { const [a, b] = [FRONT[i], FRONT[i + 1]], l = at[i + 1] - at[i]; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l] }
export function level(s) {
  let i = 0; while (i < HIGH.length - 1 && s > at[i + 1]) i++
  // Short ramps where neighbouring houses stand at different heights.
  const w = 2.6, blend = (k, t) => HIGH[k] + (HIGH[k + 1] - HIGH[k]) * (t * t * (3 - 2 * t))
  if (i < HIGH.length - 1 && s > at[i + 1] - w) return blend(i, (s - at[i + 1] + w) / (2 * w))
  if (i > 0 && s < at[i] + w) return blend(i - 1, (s - at[i] + w) / (2 * w))
  return HIGH[i]
}
// Along the street, and out from the fronts.
export function locate(x, z) {
  if (x < -45 || x > 95 || z < 30 || z > 200) return null
  let best = null
  for (let i = 0; i < FRONT.length - 1; i++) {
    const [a, b] = [FRONT[i], FRONT[i + 1]], l = at[i + 1] - at[i], ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, t = (x - a[0]) * ux + (z - a[1]) * uz, c = max(0, min(l, t)), d = hypot(x - a[0] - ux * c, z - a[1] - uz * c), n = side(i)
    if (!best || d < best.r) best = { r: d, s: at[i] + c, d: d * ((x - a[0]) * n[0] + (z - a[1]) * n[1] < 0 ? -1 : 1), over: t < -0.5 && i === 0 || t > l + 0.5 && i === FRONT.length - 2 }
  }
  return best.over ? null : best
}
export function point(s, d) {
  let i = 0; while (i < FRONT.length - 2 && s > at[i + 1]) i++
  const l = at[i + 1] - at[i], t = (s - at[i]) / l, [a, b] = [FRONT[i], FRONT[i + 1]], n = side(i), p = side(max(0, i - 1)), q = side(min(FRONT.length - 2, i + 1))
  // Blend the direction near corners so the bank has no gaps.
  const w = min(0.5, 3 / l), k = t < w ? 0.5 - (0.5 * t) / w : t > 1 - w ? 0.5 - (0.5 * (1 - t)) / w : 0, o = t < w ? p : q, m = [n[0] * (1 - k) + o[0] * k, n[1] * (1 - k) + o[1] * k], j = hypot(...m)
  return [a[0] + (b[0] - a[0]) * t + (m[0] / j) * d, a[1] + (b[1] - a[1]) * t + (m[1] / j) * d]
}
// Steps: by the town hall, in front of the Senator house and of number 65.
export const STEPS = [[15.0, 99.6], [44.2, 142.4], [54.6, 157.6]].map(([x, z]) => ({ s: locate(x, z).s, w: 2.1 }))
export function raised(x, z) {
  const q = locate(x, z)
  if (!q || q.d > BANK || q.d < -14) return 0
  const h = level(q.s)
  if (q.d < 0) return h * (1 + q.d / 14)
  return q.d <= FLAT ? h : (h * (BANK - q.d)) / (BANK - FLAT)
}
export function onBank(x, z) { const q = locate(x, z); return !!q && q.d > FLAT - 0.5 && q.d < BANK + 0.3 && level(q.s) > 0.08 }
export function lift(ring, front) { const q = locate(front[0], front[1]); return q && q.d > -3 && q.d < 3 ? level(q.s) : 0 }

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
