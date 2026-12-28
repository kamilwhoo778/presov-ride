// Indirect light. A map of the town seen from above tells every point how much sky the houses leave it and how much
// warm light the sunlit ground in front of it throws back. Pure arrays; render.js hands the result to the shaders.
import { SUN } from "./sun.js"
import { WELLS } from "./passages.js"

export const AREA = { x: -420, z: -680, w: 1024, h: 1600, cell: 2 } // metres; the texture has w / cell by h / cell points
const W = AREA.w / AREA.cell, H = AREA.h / AREA.cell

function fill(map, ring, value, put = Math.max) {
  // Scan lines through the middle of the cells.
  const zs = ring.map((p) => p[1]), from = Math.max(0, Math.floor((Math.min(...zs) - AREA.z) / AREA.cell)), to = Math.min(H - 1, Math.ceil((Math.max(...zs) - AREA.z) / AREA.cell))
  for (let j = from; j <= to; j++) {
    const z = AREA.z + (j + 0.5) * AREA.cell, cuts = []
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; if (a[1] > z !== b[1] > z) cuts.push(a[0] + ((z - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) })
    cuts.sort((a, b) => a - b)
    for (let k = 0; k + 1 < cuts.length; k += 2) for (let i = Math.max(0, Math.ceil((cuts[k] - AREA.x) / AREA.cell - 0.5)); i <= Math.min(W - 1, Math.floor((cuts[k + 1] - AREA.x) / AREA.cell - 0.5)); i++) map[j * W + i] = put(map[j * W + i], value)
  }
}
function blur(map, r) {
  const one = (src, n, m, step, jump) => {
    const out = new Float32Array(src.length), k = 2 * r + 1
    for (let a = 0; a < m; a++) { let s = 0; const at = (i) => src[a * jump + Math.max(0, Math.min(n - 1, i)) * step]; for (let i = -r; i <= r; i++) s += at(i); for (let i = 0; i < n; i++) { out[a * jump + i * step] = s / k; s += at(i + r + 1) - at(i - r) } }
    return out
  }
  return one(one(map, W, H, 1, W), H, W, W, 1)
}
export function bounce(city) {
  const high = new Float32Array(W * H), rooms = new Float32Array(W * H), sunny = new Float32Array(W * H)
  for (const b of city.buildings) { fill(high, b.r, (b.top || b.high || 6) + (b.small ? 0 : 1.5)); if (b.nr === "141" || b.id === 82412536) fill(rooms, b.r, 1) }
  for (const b of city.buildings) for (const q of b.ways || []) for (const [a, e] of WELLS[q.look] || []) fill(high, [q.at(a, -q.w / 2), q.at(e, -q.w / 2), q.at(e, q.w / 2), q.at(a, q.w / 2)], 0, Math.min)
  for (const [x, z, needle] of city.trees) { const r = needle ? 2.4 : 2; fill(high, [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]], needle ? 5 : 3) }
  const flat = Math.hypot(SUN[0], SUN[2]), rise = (SUN[1] / flat) * AREA.cell, dx = SUN[0] / flat, dz = SUN[2] / flat
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i; if (high[k] > 5.5) continue
    let lit = 1
    for (let s = 1; s < 34; s++) { const x = Math.round(i + dx * s), z = Math.round(j + dz * s); if (x < 0 || z < 0 || x >= W || z >= H) break; if (high[z * W + x] > s * rise) { lit = 0; break } }
    sunny[k] = lit
  }
  const near = blur(high, 2), wide = blur(blur(high, 5), 4), warm = blur(sunny, 3), data = new Uint8Array(W * H * 4)
  for (let k = 0; k < W * H; k++) { data[k * 4] = Math.min(255, near[k] * 8); data[k * 4 + 1] = Math.min(255, wide[k] * 8); data[k * 4 + 2] = warm[k] * 255; data[k * 4 + 3] = rooms[k] * 255 }
  return { data, w: W, h: H, sunlit: (x, z) => sunny[Math.floor((z - AREA.z) / AREA.cell) * W + Math.floor((x - AREA.x) / AREA.cell)] ?? 1 }
}
