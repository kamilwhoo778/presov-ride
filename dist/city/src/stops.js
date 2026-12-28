// Stops of the trolleybuses and buses: the blue sign with its board, bench, bin and, where the map has one, a shelter.
import { Frame } from "./facade.js"

const STEEL = [0.24, 0.25, 0.27], DARK = [0.1, 0.105, 0.115], WOOD = [0.42, 0.29, 0.18]
const PAGE = 1024, CELL = 256

// One picture with the faces of the signs and a timetable for every stop.
export function stopBoards(platforms, k = 1) {
  const c = document.createElement("canvas"); c.width = c.height = PAGE * k
  const g = c.getContext("2d"); g.scale(k, k); g.fillStyle = "#f4f4f0"; g.fillRect(0, 0, PAGE, PAGE)
  const uv = (x, y, w, h) => [[x / PAGE, 1 - (y + h) / PAGE], [(x + w) / PAGE, 1 - (y + h) / PAGE], [(x + w) / PAGE, 1 - y / PAGE], [x / PAGE, 1 - y / PAGE]]
  // The sign itself: white bus on blue.
  g.fillStyle = "#1552a0"; g.fillRect(0, 0, CELL, CELL); g.strokeStyle = "#fff"; g.lineWidth = 7; g.strokeRect(9, 9, CELL - 18, CELL - 18)
  g.fillStyle = "#fff"; g.beginPath(); g.roundRect(44, 74, 168, 100, 14); g.fill(); g.fillStyle = "#1552a0"
  for (let i = 0; i < 4; i++) g.fillRect(56 + i * 38, 88, 30, 36)
  g.fillStyle = "#fff"; for (const x of [84, 172]) { g.beginPath(); g.arc(x, 176, 17, 0, 7); g.fill() }
  const faces = { sign: uv(0, 0, CELL, CELL), stops: {} }
  const names = [...new Map(platforms.map((p) => [p.name, p])).values()].slice(0, 14)
  names.forEach((p, i) => {
    const n = i + 1, x = (n % 4) * CELL, y = Math.floor(n / 4) * CELL
    // Upper part: name and lines. Lower part: columns of departures behind glass.
    g.fillStyle = "#c51f2b"; g.fillRect(x, y, CELL, 62); g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"
    let s = 27; do g.font = `700 ${s--}px Helvetica,Arial,sans-serif`; while (g.measureText(p.name).width > CELL - 18)
    g.fillText(p.name, x + CELL / 2, y + 21); g.font = "700 19px Helvetica,Arial,sans-serif"; g.fillText(p.lines.join("  "), x + CELL / 2, y + 47)
    g.fillStyle = "#fbfbf8"; g.fillRect(x, y + 64, CELL, CELL - 64)
    p.lines.slice(0, 6).forEach((l, j) => {
      const cx = x + 8 + (j % 3) * 82, cy = y + 70 + Math.floor(j / 3) * 92
      g.fillStyle = "#1552a0"; g.fillRect(cx, cy, 76, 14); g.fillStyle = "#fff"; g.font = "700 11px Arial"; g.fillText(`Linka ${l}`, cx + 38, cy + 7.5)
      g.fillStyle = "#333"; g.textAlign = "left"; g.font = "6px Arial"
      for (let h = 5; h < 16; h++) g.fillText(`${String(h).padStart(2)}  ${[0, 1, 2].map((q) => String((h * 7 + q * 19 + +l) % 60).padStart(2, "0")).join(" ")}`, cx + 4, cy + 20 + (h - 5) * 6.2)
      g.textAlign = "center"
    })
    faces.stops[p.name] = { name: uv(x, y, CELL, 62), table: uv(x, y + 64, CELL, CELL - 64) }
  })
  return { canvas: c, faces }
}
// yaw points at the road. Local axes: u along the kerb, d towards the road.
export function stops(out, platforms, faces, world) {
  const benches = []
  for (const p of platforms) {
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw), at = (u, d) => [p.x + c * u + s * d, p.z - s * u + c * d], face = faces.stops[p.name], y0 = Math.max(0, world.height(p.x, p.z))
    out.at(p.x, p.z)
    const m = out.get("metal"), b = out.get("board"), wood = out.get("wood")
    const post = (u, d, h, r = 0.032) => { const [x, z] = at(u, d); m.lathe(x, y0, z, [[r * 2, 0], [r * 2, 0.02], [r, 0.03], [r, h], [0, h + 0.02]], 10, STEEL); world.addCircle(x, z, 0.07) }
    // Panel between two points of the plan, printed on both sides.
    const panel = (A, B, v0, v1, uv, t = 0.014) => { for (const [a, q] of [[A, B], [B, A]]) { const f = new Frame(a, q); f.rect(b, 0, f.w, y0 + v0, y0 + v1, t, [1, 1, 1], uv); f.block(m, -0.012, f.w + 0.012, y0 + v1, y0 + v1 + 0.012, -t, t, STEEL); f.block(m, -0.012, f.w + 0.012, y0 + v0 - 0.012, y0 + v0, -t, t, STEEL) } }
    post(0, 0, 2.95)
    // Seen by whoever comes along the street, so the faces stand across it.
    panel(at(0.035, 0.27), at(0.035, -0.27), 2.38, 2.92, faces.sign)
    panel(at(0.035, 0.27), at(0.035, -0.27), 2.2, 2.34, face.name)
    panel(at(0.035, 0.22), at(0.035, -0.22), 1.1, 1.72, face.table)
    const seat = (u, d) => {
      for (const o of [-0.13, 0, 0.13]) wood.slat([...at(u - 0.85, d + o)].toSpliced(1, 0, y0 + 0.46), [...at(u + 0.85, d + o)].toSpliced(1, 0, y0 + 0.46), [0, 0.035, 0], [s * 0.11, 0, c * 0.11], WOOD)
      for (const e of [-0.6, 0.6]) { const [x, z] = at(u + e, d); m.bar([x, y0, z], [x, y0 + 0.44, z], 0.028, 0.028, 8, DARK) }
      for (const e of [-0.6, 0, 0.6]) world.addCircle(...at(u + e, d), 0.24)
      const [bx, bz] = at(u, d); benches.push({ x: bx, y: y0, z: bz, yaw: p.yaw })
    }
    if (p.shelter) {
      const W = 2.1, back = -2.0, front = -0.75, H = 2.45, g = out.get("pane")
      for (const u of [-W, 0, W]) { post(u + 3, back, H, 0.03); if (u) post(u + 3, front, H, 0.03) }
      const glaze = (A, B) => { for (const [a, q] of [[A, B], [B, A]]) { const f = new Frame(a, q); f.rect(g, 0.05, f.w - 0.05, y0 + 0.25, y0 + 2.2, 0.004, [0.7, 0.76, 0.78]) } const f = new Frame(A, B); for (const v of [0.22, 2.2]) f.block(m, 0, f.w, y0 + v, y0 + v + 0.05, -0.02, 0.02, STEEL) }
      glaze(at(3 - W, back), at(3, back)); glaze(at(3, back), at(3 + W, back)); glaze(at(3 - W, back), at(3 - W, front)); glaze(at(3 + W, front), at(3 + W, back))
      const f = new Frame(at(3 - W - 0.15, back - 0.2), at(3 + W + 0.15, back - 0.2)); f.block(out.get("sheet"), 0, f.w, y0 + H, y0 + H + 0.1, -(front - back + 0.55), 0, DARK); f.block(out.get("sheet"), 0, f.w, y0 + H, y0 + H + 0.1, 0, front - back + 0.55, DARK)
      panel(at(3 + W + 0.01, back + 0.2), at(3 + W + 0.01, front - 0.1), 0.8, 1.9, face.table)
      for (let u = -W; u <= W; u += 0.35) world.addCircle(...at(3 + u, back), 0.08)
      for (const u of [-W, W]) for (let d = back; d <= front; d += 0.35) world.addCircle(...at(3 + u, d), 0.08)
      seat(2.4, back + 0.35)
    } else if (p.bench) seat(-2.1, -1.5)
    if (p.bin) { const [x, z] = at(p.shelter ? 0.6 : -0.55, p.shelter ? -1.6 : -1.5); m.lathe(x, y0, z, [[0.17, 0.1], [0.2, 0.82], [0.22, 0.86], [0.13, 0.95], [0, 0.96]], 14, DARK); m.lathe(x, y0, z, [[0.05, 0], [0.05, 0.12]], 8, DARK); world.addCircle(x, z, 0.24) }
  }
  return benches
}
