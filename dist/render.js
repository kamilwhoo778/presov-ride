function createRenderer() {
  let canvas = document.createElement("canvas"),
    gl =
      canvas.getContext("webgl2", { antialias: true }) ||
      canvas.getContext("webgl", { antialias: true })
  if (!gl) return cpu(canvas)
  const r = new T.WebGLRenderer({ canvas, context: gl, antialias: true })
  r.toneMapping = T.ACESFilmicToneMapping
  r.toneMappingExposure = 1.05
  r.outputColorSpace = T.SRGBColorSpace
  return r
}
function cpu(canvas) {
  let c = canvas.getContext("2d"),
    W,
    H,
    buf,
    depth,
    px,
    scale
  function size(w, h) {
    scale = min(1.12, 1080 / w, 820 / h)
    W = canvas.width = Math.round(w * scale)
    H = canvas.height = Math.round(h * scale)
    canvas.style.width = w + "px"
    canvas.style.height = h + "px"
    buf = c.createImageData(W, H)
    px = new Uint32Array(buf.data.buffer)
    depth = new Float32Array(W * H)
  }
  function tri(a, b, d, col, overlay, image) {
    let ax = a[0],
      ay = a[1],
      bx = b[0] - ax,
      by = b[1] - ay,
      dx = d[0] - ax,
      dy = d[1] - ay,
      det = bx * dy - by * dx
    if (det >= 0) return
    let l = max(0, Math.floor(min(ax, b[0], d[0]))),
      r = min(W - 1, Math.ceil(max(ax, b[0], d[0]))),
      t = max(0, Math.floor(min(ay, b[1], d[1]))),
      f = min(H - 1, Math.ceil(max(ay, b[1], d[1])))
    for (let y = t; y <= f; y++)
      for (let x = l; x <= r; x++) {
        let u = ((x - ax) * dy - (y - ay) * dx) / det,
          v = ((y - ay) * bx - (x - ax) * by) / det
        if (u < 0 || v < 0 || u + v > 1) continue
        let i = y * W + x,
          z = a[2] + (b[2] - a[2]) * u + (d[2] - a[2]) * v
        if (z >= depth[i] && !overlay) continue
        depth[i] = z
        let s = a[3] + (b[3] - a[3]) * u + (d[3] - a[3]) * v
        if (image) {
          const tx = clamp(
            Math.floor((a[4] * (1 - u - v) + b[4] * u + d[4] * v) * image.w),
            0,
            image.w - 1,
          )
          const ty = clamp(
            Math.floor(
              (1 - a[5] * (1 - u - v) - b[5] * u - d[5] * v) * image.h,
            ),
            0,
            image.h - 1,
          )
          const t = 4 * (ty * image.w + tx),
            rgb = image.pixels
          px[i] =
            0xff000000 |
            min(255, rgb[t] * s) |
            (min(255, rgb[t + 1] * s) << 8) |
            (min(255, rgb[t + 2] * s) << 16)
          continue
        }
        px[i] =
          0xff000000 |
          min(255, col.r * s * 255) |
          (min(255, col.g * s * 255) << 8) |
          (min(255, col.b * s * 255) << 16)
      }
  }
  function render(scene, cam) {
    scene.updateMatrixWorld()
    cam.updateMatrixWorld()
    depth.fill(2)
    let vp = new T.Matrix4().multiplyMatrices(
        cam.projectionMatrix,
        cam.matrixWorldInverse,
      ),
      m = cam.matrixWorld.elements,
      cp = cam.position,
      k = (2 * Math.tan((cam.fov * pi) / 360)) / H
    for (let j = 0; j < H; j++) {
      let dy = (H / 2 - j) * k,
        lambda = -(cp.y - roadHeight(x, z)) / (dy * m[5] - m[9]),
        fog = lambda < 0 ? 1 : min(1, lambda / 27)
      for (let i = 0; i < W; i++) {
        let dx = (i - W / 2) * k,
          X = cp.x + lambda * (dx * m[0] + dy * m[4] - m[8]),
          Z = cp.z + lambda * (dx * m[2] + dy * m[6] - m[10])
        let az = abs(Z),
          val = az < 4 ? 85 + 1.5 * Math.sin(X * 146 + Z * 191) : 172
        if (abs(az - 3.6) < 0.055 || (az < 0.056 && (X + 200) % 8 < 3.05))
          val = 234
        if (az > 4 && fog < 1) {
          let edge = Math.abs(X - Math.round(X / 16) * 16)
          if (edge < 0.07 && az < 4.64) val = 209
        }
        val += (228 - val) * fog
        if (fog < 1) {
          let u = X - x,
            w = Z - z,
            lon = u * cos(yaw) + w * sin(yaw),
            lat = w * cos(yaw) - u * sin(yaw)
          val -=
            39 *
            max(
              0,
              1 -
                (lon * lon) / (skating ? 0.21 : 1.04) -
                (lat * lat) / (skating ? 0.24 : 0.066),
            ) **
              2
        }
        px[j * W + i] =
          0xff000000 |
          val |
          ((val + 4) << 8) |
          ((val + (az > 4 ? -19 : 6) * (1 - fog)) << 16)
      }
    }
    root.traverseVisible((o) => {
      if (!o.isMesh) return
      let g = o.geometry,
        mat = o.material,
        col = mat.color.clone().convertLinearToSRGB(),
        atlas = riderImages[mat.userData.surface],
        P = g.attributes.position,
        N = g.attributes.normal,
        M = new T.Matrix4().multiplyMatrices(vp, o.matrixWorld),
        R = new T.Matrix3().getNormalMatrix(o.matrixWorld),
        arr = [],
        p = V(),
        n = V()
      for (let i = 0; i < P.count; i++) {
        p.fromBufferAttribute(P, i).applyMatrix4(M)
        n.fromBufferAttribute(N, i).applyNormalMatrix(R)
        let light =
          0.66 +
          0.38 *
            max(
              0,
              0.64 * cos(lightAngle) * n.x +
                0.77 * n.y +
                0.64 * sin(lightAngle) * n.z,
            ) +
          0.1 * n.y
        arr.push([
          ((p.x + 1) * W) / 2,
          ((1 - p.y) * H) / 2,
          p.z,
          light,
          atlas ? g.attributes.uv.getX(i) : 0,
          atlas ? g.attributes.uv.getY(i) : 0,
        ])
      }
      let idx = g.index.array
      for (let i = 0; i < idx.length; i += 3) {
        let a = arr[idx[i]],
          b = arr[idx[i + 1]],
          d = arr[idx[i + 2]]
        if (max(a[2], b[2], d[2]) < 1) {
          if (
            mat.side === T.DoubleSide &&
            (b[0] - a[0]) * (d[1] - a[1]) > (b[1] - a[1]) * (d[0] - a[0])
          )
            tri(a, d, b, col, !mat.depthTest, atlas)
          else tri(a, b, d, col, !mat.depthTest, atlas)
        }
      }
    })
    c.putImageData(buf, 0, 0)
  }
  return {
    domElement: canvas,
    setSize: size,
    setPixelRatio() {},
    shadowMap: {},
    render,
    software: true,
  }
}
function finish(c) {
  let glossy = c === blue || c === orange || c === white,
    metal = c === steel
  return new T.MeshPhysicalMaterial({
    color: c,
    roughness: metal
      ? 0.26
      : c === blue
        ? 0.1
        : glossy
          ? 0.35
          : c === skin
            ? 0.56
            : 0.78,
    anisotropy:
      metal &&
      typeof renderer !== "undefined" &&
      !renderer.software &&
      renderer.capabilities.isWebGL2
        ? 0.48
        : 0,
    anisotropyRotation: Math.PI * 0.5,
    metalness: metal ? 0.88 : c === blue ? 0.57 : 0.01,
    clearcoat: glossy ? 0.66 : 0,
    clearcoatRoughness: 0.16,
  })
}
function fabric(c) {
  let a = new Uint8Array(64 * 64)
  for (let i = 0; i < a.length; i++) {
    let x = i % 64,
      y = i >> 6
    a[i] = 125 + 70 * sin((x * pi) / 2) * cos((y * pi) / 2) + 26 * Math.random()
  }
  let tex = new T.DataTexture(a, 64, 64, T.RedFormat)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(10, 6)
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return new T.MeshPhysicalMaterial({
    color: c,
    roughness: 0.82,
    sheen: 0.46,
    sheenColor: new T.Color(c),
    bumpMap: tex,
    bumpScale: 0.001,
  })
}
