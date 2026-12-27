// Progressive triangle ray tracing worker. Positions and normals arrive in world space.
const { min, max, sqrt, random, abs, floor } = Math
let images,
  texcoords,
  v,
  n,
  ids,
  materials,
  idx,
  nodes = [],
  centers,
  closest,
  face,
  u,
  vv
function build(a, b) {
  let node = { a, b, l: null, r: null },
    x = Infinity,
    y = x,
    z = x,
    X = -x,
    Y = X,
    Z = X
  for (let k = a; k < b; k++) {
    let i = idx[k] * 9
    for (let j = i; j < i + 9; j += 3) {
      x = min(x, v[j])
      y = min(y, v[j + 1])
      z = min(z, v[j + 2])
      X = max(X, v[j])
      Y = max(Y, v[j + 1])
      Z = max(Z, v[j + 2])
    }
  }
  Object.assign(node, {
    x: x - 0.00001,
    y: y - 0.00001,
    z: z - 0.00001,
    X: X + 0.00001,
    Y: Y + 0.00001,
    Z: Z + 0.00001,
  })
  if (b - a > 7) {
    let d = X - x > Y - y ? 0 : 1
    if (Z - z > (d ? Y - y : X - x)) d = 2
    let cut = [(X + x) / 2, (Y + y) / 2, (Z + z) / 2][d],
      m = a
    for (let i = a; i < b; i++)
      if (centers[3 * idx[i] + d] < cut) {
        let h = idx[m]
        idx[m++] = idx[i]
        idx[i] = h
      }
    if (m === a || m === b) m = (a + b) >> 1
    node.l = build(a, m)
    node.r = build(m, b)
  }
  return node
}
let tree,
  stack = []
function ray(x, y, z, dx, dy, dz, limit = 100, any = false) {
  face = -1
  closest = limit
  let ix = 1 / (dx || 1e-14),
    iy = 1 / (dy || 1e-14),
    iz = 1 / (dz || 1e-14),
    count = 1
  stack[0] = tree
  while (count) {
    let o = stack[--count],
      a = (o.x - x) * ix,
      b = (o.X - x) * ix,
      c = (o.y - y) * iy,
      d = (o.Y - y) * iy,
      e = (o.z - z) * iz,
      f = (o.Z - z) * iz
    if (
      max(0, min(a, b), min(c, d), min(e, f)) >
      min(closest, max(a, b), max(c, d), max(e, f))
    )
      continue
    if (o.l) {
      stack[count++] = o.l
      stack[count++] = o.r
      continue
    }
    for (let k = o.a; k < o.b; k++) {
      let j = idx[k],
        i = j * 9,
        ax = v[i],
        ay = v[i + 1],
        az = v[i + 2],
        bx = v[i + 3] - ax,
        by = v[i + 4] - ay,
        bz = v[i + 5] - az,
        cx = v[i + 6] - ax,
        cy = v[i + 7] - ay,
        cz = v[i + 8] - az
      let px = dy * cz - dz * cy,
        py = dz * cx - dx * cz,
        pz = dx * cy - dy * cx,
        det = bx * px + by * py + bz * pz
      if (abs(det) < 1e-11) continue
      let sx = x - ax,
        sy = y - ay,
        sz = z - az,
        U = (sx * px + sy * py + sz * pz) / det
      if (U < 0 || U > 1) continue
      let qx = sy * bz - sz * by,
        qy = sz * bx - sx * bz,
        qz = sx * by - sy * bx,
        W = (dx * qx + dy * qy + dz * qz) / det
      if (W < 0 || U + W > 1) continue
      let t = (cx * qx + cy * qy + cz * qz) / det
      if (t > 0.00008 && t < closest) {
        face = j
        closest = t
        u = U
        vv = W
        if (any) return true
      }
    }
  }
  return face >= 0
}
function norm(x, y, z) {
  let s = 1 / (Math.hypot(x, y, z) || 1)
  return [x * s, y * s, z * s]
}
let lx, lz
function trace(x, y, z, dx, dy, dz, depth) {
  let floorT = dy < 0 ? -y / dy : 1e6,
    ground = !ray(x, y, z, dx, dy, dz, min(60, floorT))
  if (ground && floorT > 45) {
    let glow = dy > 0.64 || (abs(dx) > 0.88 && dy > 0.08) ? 2.8 : 0.84
    return [glow, glow, glow * 1.03]
  }
  let t = ground ? floorT : closest
  x += dx * t
  y += dy * t
  z += dz * t
  let nx = 0,
    ny = 1,
    nz = 0,
    r = 0.58,
    g = 0.59,
    b = 0.6,
    rough = 0.48,
    metal = 0
  if (!ground) {
    let i = face * 9,
      h = 1 - u - vv
    ;[nx, ny, nz] = norm(
      ...[0, 1, 2].map(
        (k) => h * n[i + k] + u * n[i + k + 3] + vv * n[i + k + 6],
      ),
    )
    if (nx * dx + ny * dy + nz * dz > 0) {
      nx = -nx
      ny = -ny
      nz = -nz
    }
    ;[r, g, b, rough, metal] = materials[ids[face]]
    let img = images[materials[ids[face]][5]]
    if (img) {
      let j = face * 6,
        uv = texcoords
      const ix = min(
        img.w - 1,
        max(0, floor((h * uv[j] + u * uv[j + 2] + vv * uv[j + 4]) * img.w)),
      )
      const iy = min(
        img.h - 1,
        max(
          0,
          floor((1 - h * uv[j + 1] - u * uv[j + 3] - vv * uv[j + 5]) * img.h),
        ),
      )
      let k = 4 * (iy * img.w + ix)
      r = (img.pixels[k] / 255) ** 2.2
      g = (img.pixels[k + 1] / 255) ** 2.2
      b = (img.pixels[k + 2] / 255) ** 2.2
    }
  } else {
    let az = abs(z)
    r = 0.087 + random() * 0.014
    g = r + 0.008
    b = r + 0.016
    rough = 0.82
    if (az > 4) {
      r = 0.42
      g = 0.47
      b = 0.32
    }
    if (abs(az - 3.6) < 0.055 || (az < 0.056 && (x + 200) % 8 < 3.05)) {
      r = 0.89
      g = 0.86
      b = 0.78
    }
    let fade = min(1, t / 33)
    r += fade * (0.84 - r)
    g += fade * (0.84 - g)
    b += fade * (0.86 - b)
  }
  x += nx * 0.00027
  y += ny * 0.00027
  z += nz * 0.00027
  let [a, c, d] = norm(
      lx + 0.21 * (random() - 0.5),
      0.86,
      lz + 0.21 * (random() - 0.5),
    ),
    nl = max(0, nx * a + ny * c + nz * d)
  let lit = nl > 0 && !ray(x, y, z, a, c, d, 8, true) ? 1 : 0
  let [rx, ry, rz] = norm(random() - 0.5, random() - 0.5, random() - 0.5)
  let [ox, oy, oz] = norm(nx + rx, ny + ry, nz + rz)
  let occ =
    !depth && ray(x, y, z, ox, oy, oz, 0.42, true)
      ? 0.36 * (1 - closest / 0.42)
      : 0
  let diff = (0.48 + 0.19 * ny) * (1 - occ) + 0.7 * lit * nl
  let nd = max(0, -(nx * dx + ny * dy + nz * dz)),
    fres = 0.035 + 0.88 * (1 - nd) ** 5,
    amount = metal + (1 - metal) * fres * (1 - rough * 0.65)
  let color = [r, g, b],
    out = color.map((q) => q * diff * (1 - amount))
  if (!depth && (!ground || t < 10)) {
    let spread = rough * rough,
      [sx, sy, sz] = norm(
        dx + 2 * nd * nx + spread * rx,
        dy + 2 * nd * ny + spread * ry,
        dz + 2 * nd * nz + spread * rz,
      )
    let reflection = trace(x, y, z, sx, sy, sz, 1)
    for (let j = 0; j < 3; j++)
      out[j] += amount * reflection[j] * (1 - metal + metal * color[j])
  } else for (let j = 0; j < 3; j++) out[j] += amount * 0.68
  return out
}
onmessage = ({ data }) => {
  let { W, H, m, f, angle } = data
  v = data.v
  n = data.n
  ids = data.ids
  images = data.images
  texcoords = data.texcoords
  materials = data.materials
  lx = 0.65 * Math.cos(angle)
  lz = 0.65 * Math.sin(angle)
  idx = Uint32Array.from(ids, (_, i) => i)
  centers = new Float32Array(ids.length * 3)
  for (let i = 0; i < ids.length; i++)
    for (let j = 0; j < 3; j++) {
      let k = i * 9 + j
      centers[i * 3 + j] = (v[k] + v[k + 3] + v[k + 6]) / 3
    }
  tree = build(0, ids.length)
  let sum = new Float32Array(W * H * 3)
  for (let pass = 0; pass <= 12; pass++) {
    let stride = pass ? 1 : 3
    for (let top = 0; top < H; top += 24) {
      let rows = min(24, H - top),
        out = new Uint8ClampedArray(W * rows * 4)
      for (let j = top; j < top + rows; j += stride)
        for (let i = 0; i < W; i += stride) {
          let a = (i + random() * stride - W / 2) * f,
            b = (H / 2 - j - random() * stride) * f
          let dir = norm(
            a * m[0] + b * m[4] - m[8],
            a * m[1] + b * m[5] - m[9],
            a * m[2] + b * m[6] - m[10],
          )
          let rgb = trace(m[12], m[13], m[14], ...dir, 0),
            p = (j * W + i) * 3
          for (let k = 0; k < 3; k++) {
            let value = pass ? (sum[p + k] += rgb[k]) / pass : rgb[k]
            rgb[k] =
              255 *
              Math.pow(min(1, (value / (1 + 0.24 * value)) * 1.12), 1 / 2.2)
          }
          for (let y = j; y < min(j + stride, top + rows); y++)
            for (let x = i; x < min(i + stride, W); x++) {
              let q = ((y - top) * W + x) * 4
              out[q] = rgb[0]
              out[q + 1] = rgb[1]
              out[q + 2] = rgb[2]
              out[q + 3] = 255
            }
        }
      postMessage({ out, top, pass, rows }, [out.buffer])
    }
  }
}
