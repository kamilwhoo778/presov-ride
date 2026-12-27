let job, preview, wasPaused
function stopTrace() {
  if (!job) return
  window.traceActive = false
  job.terminate()
  job = null
  preview.remove()
  $("trace").classList.remove("on")
  $("trace").textContent = "Ray trace"
  $("note").style.opacity = 0
  setPause(wasPaused)
}
function inspect() {
  if (job) {
    stopTrace()
    return
  }
  wasPaused = paused
  setPause(true)
  pose()
  root.updateMatrixWorld(true)
  camera.updateMatrixWorld()
  let uv = [],
    v = [],
    n = [],
    ids = [],
    materials = [],
    p = V(),
    normal = V()
  root.traverseVisible((o) => {
    if (!o.isMesh || o.material.transparent || o.material.isMeshBasicMaterial)
      return
    let g = o.geometry,
      mat = o.material,
      mi =
        materials.push([
          ...mat.color.toArray(),
          mat.roughness,
          mat.metalness,
          mat.userData.surface,
        ]) - 1,
      N = new T.Matrix3().getNormalMatrix(o.matrixWorld)
    for (let i = 0; i < g.index.count; i++) {
      let k = g.index.array[i]
      p.fromBufferAttribute(g.attributes.position, k).applyMatrix4(
        o.matrixWorld,
      )
      normal.fromBufferAttribute(g.attributes.normal, k).applyNormalMatrix(N)
      v.push(p.x, p.y - roadHeight(x, z), p.z)
      uv.push(g.attributes.uv?.getX(k) || 0, g.attributes.uv?.getY(k) || 0)
      n.push(normal.x, normal.y, normal.z)
      if (i % 3 === 0) ids.push(mi)
    }
  })
  let scale = min(1.6, 1280 / innerWidth, 1100 / innerHeight),
    W = Math.round(innerWidth * scale),
    H = Math.round(innerHeight * scale)
  preview = document.createElement("canvas")
  preview.width = W
  preview.height = H
  preview.style.cssText =
    "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1"
  document.body.append(preview)
  let context = preview.getContext("2d")
  window.traceActive = true
  job = new Worker("rays.js")
  $("trace").classList.add("on")
  $("trace").textContent = "Exit RT"
  $("note").style.opacity = 1
  $("note").textContent = "Building ray tracer…"
  job.onerror = () => {
    stopTrace()
    alert("Ray tracing unavailable in this browser.")
  }
  job.onmessage = ({ data: { out, top, pass, rows } }) => {
    context.putImageData(new ImageData(out, W, rows), 0, top)
    $("note").textContent =
      pass === 12 && top + rows === H
        ? "Ray traced · 12 samples"
        : pass
          ? "Ray tracing · " + pass + " / 12"
          : "Tracing preview…"
  }
  let m = camera.matrixWorld.elements.slice()
  m[13] -= roadHeight(x, z)
  job.postMessage({
    texcoords: new Float32Array(uv),
    images: riderImages,
    v: new Float32Array(v),
    n: new Float32Array(n),
    ids: new Uint16Array(ids),
    materials,
    W,
    H,
    m,
    f: (2 * Math.tan((camera.fov * pi) / 360)) / H,
    angle: lightAngle,
  })
}
$("trace").onclick = inspect
addEventListener(
  "pointerdown",
  (e) => {
    if (!e.target.closest("#trace")) stopTrace()
  },
  true,
)
addEventListener("keydown", stopTrace, true)
addEventListener("resize", stopTrace)
