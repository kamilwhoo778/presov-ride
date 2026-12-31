// Engine set-up: device, camera, sun, sky, post-processing and quality levels.
import * as pc from "../lib/playcanvas.min.mjs"
import { EdgeResolve, Film } from "./film.js"
import { Turns } from "./sight.js"
import { AIR, SUN, PAINT_KINDS, PALETTE, srgb } from "./materials.js"
import { LITE } from "./device.js"

export const LEVELS = {
  safe: { ratio: 1, samples: 1, shadow: 1024, cascades: 1, distance: 36, far: 240, soft: [8, 5], ssao: 0, shafts: 0, scale: 0.8, people: 24 },
  low: { ratio: 1, samples: 4, shadow: 1024, cascades: 1, distance: 45, far: 320, soft: [18, 8], ssao: 0, shafts: 0, scale: 0.85, people: 50 },
  medium: { ratio: 1.25, samples: 4, shadow: 2048, cascades: 2, distance: 80, far: 500, soft: [26, 12], ssao: 0, fine: true, shafts: 0, scale: 1, people: 54 },
  high: { ratio: 1.5, samples: 4, shadow: 2048, cascades: 2, distance: 110, far: 650, soft: [32, 16], ssao: 0, fine: true, shafts: 0, scale: 1, people: 60 },
}
export function guessLevel() {
  if (LITE) return "low"
  const gl = document.createElement("canvas").getContext("webgl2"), info = gl?.getExtension("WEBGL_debug_renderer_info"), name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : ""
  gl?.getExtension("WEBGL_lose_context")?.loseContext()
  return /Intel|SwiftShader|llvmpipe|Mali|Adreno/i.test(name) && !/Arc/i.test(name) ? "medium" : "high"
}

export async function createApp(canvas) {
  // ?gpu=webgpu tries WebGPU first and falls back to WebGL 2 (Safari before 26, or no adapter). WebGL 2 stays the
  // default: the shader overrides in materials.js and film.js are written in GLSL only.
  const webgpu = new URLSearchParams(location.search).get("gpu") === "webgpu" && !!navigator.gpu
  const device = await pc.createGraphicsDevice(canvas, { deviceTypes: webgpu ? [pc.DEVICETYPE_WEBGPU, pc.DEVICETYPE_WEBGL2] : [pc.DEVICETYPE_WEBGL2], antialias: false, powerPreference: "high-performance" })
  const app = new pc.Application(canvas, { graphicsDevice: device })
  app.setCanvasFillMode(pc.FILLMODE_NONE)
  app.setCanvasResolution(pc.RESOLUTION_AUTO)
  return app
}

export class View {
  constructor(app, level) {
    this.app = app
    this.device = app.graphicsDevice
    const scene = app.scene
    scene.ambientLight = new pc.Color(0, 0, 0)
    scene.exposure = 0.6
    scene.skyboxIntensity = 2.25
    this.camera = new pc.Entity("camera")
    this.camera.addComponent("camera", { fov: 58, nearClip: 0.08, farClip: 700, clearColor: new pc.Color(0.6, 0.68, 0.84) })
    app.root.addChild(this.camera)
    this.sun = new pc.Entity("sun")
    this.sun.addComponent("light", { type: "directional", color: new pc.Color(...srgb(PALETTE.key)), intensity: 3.14, castShadows: true, shadowType: pc.SHADOW_PCSS_32F, normalOffsetBias: 0.025, shadowBias: 0.1, cascadeDistribution: 0.62, cascadeBlend: 0.15 })
    this.sun.setPosition(0, 0, 0)
    // A directional light shines along its negative Y axis.
    this.sun.setRotation(new pc.Quat().setFromDirections(new pc.Vec3(0, 1, 0), new pc.Vec3(...SUN)))
    app.root.addChild(this.sun)
    this.frame = new pc.CameraFrame(app, this.camera.camera)
    const f = this.frame
    f.rendering.toneMapping = pc.TONEMAP_NEUTRAL
    // Only what shines by itself, or mirrors the sun, glows: a wall in full sun stays below the threshold.
    f.bloom.intensity = 0.085
    f.bloom.threshold = 3
    f.bloom.blurLevel = 14
    f.vignette.intensity = 0.14
    f.vignette.inner = 0.7
    f.vignette.outer = 1.5
    f.vignette.curvature = 0.6
    f.ssao.radius = 1.08
    f.ssao.samples = 12
    f.ssao.intensity = 0.78
    f.ssao.power = 2.2
    f.ssao.minAngle = 8
    f.ssao.scale = 1
    // Everything is in focus, as the eye sees it. Only while talking does the street behind the face soften a little.
    f.dof.highQuality = true
    f.dof.nearBlur = false
    this.focus = { d: 2, range: 30, blur: 0 }
    // Light shafts: sunlight caught by the evening haze between the shadows of houses and trees.
    const v = f.volumetricFog
    Object.assign(v, { light: this.sun, density: 0.008, heightBase: 0, heightFalloff: 0.045, extinction: 0.25, anisotropy: 0.72, intensity: 0.7, ambientIntensity: 0, maxDistance: 160, scale: 0.5 })
    v.tint = new pc.Color(1, 0.92, 0.8)
    f.addEffect(new EdgeResolve(this.device))
    this.film = new Film(this.device); f.addEffect(this.film)
    this.turns = new Turns(this.sun.light)
    f.enabled = true
    this.setLevel(level)
  }
  setLevel(name) {
    const q = (this.q = LEVELS[name]), l = this.sun.light, f = this.frame
    this.level = name
    this.beat = null
    // Native filtered depth comparisons avoid a blocker search per pixel on mobile.
    const lean = name === "low" || name === "safe"
    // Illustrated style (STYLE.md): one crisp filtered shadow and no bloom on every tier.
    l.shadowType = lean ? pc.SHADOW_PCF3_16F : pc.SHADOW_PCF3_32F
    l.shadowBias = lean ? 0.18 : 0.12
    f.bloom.intensity = 0
    this.device.maxPixelRatio = Math.min(window.devicePixelRatio || 1, q.ratio)
    this.camera.camera.farClip = q.far
    // Haze bands (STYLE-v2.md rule 6): warm and cool veils, then the sky's horizon, ending just inside the far clip.
    this.device.scope.resolve("uBands").setValue([35, 110, q.far * 0.46, q.far * 0.96])
    l.shadowResolution = q.shadow
    l.numCascades = q.cascades
    l.shadowDistance = q.distance
    l.shadowSamples = q.soft[0]
    l.shadowBlockerSamples = q.soft[1]
    l.penumbraSize = 0.016
    l.penumbraFalloff = 0.6
    f.rendering.samples = q.samples
    // Screens with few pixels get more samples per pixel, dense ones do not need them.
    this.scale = q.scale > 1 ? Math.max(1, Math.min(q.scale, 2 / this.device.maxPixelRatio)) : q.scale
    this.setScale(this.scale)
    // Every picture stands on its own: edges are sampled four times instead of being mixed from earlier pictures, which
    // left a trail behind everything that moved.
    f.taa.enabled = false
    f.dof.enabled = false
    this.turns.reset()
    f.volumetricFog.enabled = q.shafts > 0
    f.volumetricFog.steps = q.shafts || 8
    f.ssao.type = q.ssao ? pc.SSAOTYPE_LIGHTING : pc.SSAOTYPE_NONE
    f.ssao.scale = q.ssao || 1
    f.ssao.blurEnabled = true
    f.update()
    this.resize()
  }
  setScale(k) { this.scale = k; const r = this.frame.rendering; r.renderTargetScale = k; r.sharpness = 0 }
  // Once a frame, when the camera stands where it should. close: distance of a face that is being talked to.
  shoot(dt, close = 0) {
    const f = this.frame, g = this.focus, k = 1 - Math.exp(-dt * 3)
    g.blur += ((close ? 2.2 : 0) - g.blur) * k; if (close) g.d += (close - g.d) * (g.blur < 0.2 ? 1 : k)
    const soft = this.q.fine && g.blur > 0.06
    f.dof.enabled = soft; f.dof.focusDistance = g.d; f.dof.focusRange = 7; f.dof.blurRadius = g.blur
    // Radius of a 1.2-pixel cylinder at unit depth, including dynamic resolution.
    const height = Math.max(1, this.device.height * this.scale)
    this.device.scope.resolve("uLineRadius").setValue(1.2 * Math.tan(this.camera.camera.fov * Math.PI / 360) / height)
    const e = this.camera.getPosition(), eye = (this.eyePosition ??= new Float32Array(3))
    eye[0] = e.x; eye[1] = e.y; eye[2] = e.z
    this.device.scope.resolve("uEye").setValue(eye)
    this.turns.step(e, this.camera.forward)
    f.update()
  }
  // The eye gets used to the light: slowly in the dark, quickly in the sun. seen: { room, sunlit, towards }.
  adapt(dt, { room = 1, sunlit = 1, towards = 0 }) {
    const want = room * (1.5 - 0.5 * sunlit) * (1 - 0.14 * towards), k = 1 - Math.exp(-dt / (want > (this.eye ?? want) ? 1.6 : 0.6))
    this.eye = (this.eye ?? want) + (want - (this.eye ?? want)) * k
    this.app.scene.exposure = 0.6 * this.eye
  }
  // Holds sixty frames a second: the resolution gives way first, in small steps, and comes back when there is room.
  pace(dt) {
    if (!(dt > 0 && dt < 0.2)) { this.beat = null; return }
    const p = (this.beat ??= { t: 0, n: 0, late: 0, good: 0, wait: 6 })
    p.t += dt; p.n++; if (dt > 0.0195) p.late++
    if (p.n < 36) return
    const mean = p.t / p.n, late = p.late / p.n; p.t = p.n = p.late = 0
    const floor = this.q.scale * 0.85
    // Only change presets after three consecutive slow windows at the scale floor.
    p.slow = mean > 0.019 && late > 0.15 && this.scale <= floor + 0.01 ? (p.slow || 0) + 1 : 0
    if (mean > 0.0176 && late > 0.11) {
      if (p.rose) { p.wait = Math.min(120, p.wait * 2.5); p.rose = false }
      p.good = 0
      if (this.scale > floor + 0.01) { this.setScale(Math.max(floor, this.scale * Math.max(0.84, Math.min(0.95, 0.0166 / mean)))); this.frame.update() }
    } else if (late < 0.04 && this.scale < this.q.scale && (p.good += 36 * mean) > p.wait) { p.good = 0; p.rose = true; this.setScale(Math.min(this.q.scale, this.scale + 0.06)); this.frame.update() }
    else if (late >= 0.04) p.good = 0
    return p.slow >= 3
  }
  resize() { this.app.resizeCanvas(window.innerWidth, window.innerHeight) }
  // The painted sky (STYLE-v2.md rule 7): the palette's gradient and sun glow, and two layers of flat cloud shapes, lit
  // on the side of the sun. Nothing is downloaded; the scene has no environment map, the palette lights the shade.
  async loadSky() {
    this.app.scene.layers.getLayerById(pc.LAYERID_SKYBOX).enabled = false
    const m = new pc.ShaderMaterial({
      uniqueName: "PaintedSky", attributes: { vertex_position: pc.SEMANTIC_POSITION },
      vertexGLSL: `
        attribute vec3 vertex_position;
        uniform mat4 matrix_view;
        uniform mat4 matrix_projection;
        varying vec3 vDir;
        void main() { vDir = vertex_position; vec4 p = matrix_projection * vec4(mat3(matrix_view) * vertex_position, 1.0); gl_Position = p.xyww; gl_Position.z = p.w * 0.99999; }`,
      fragmentGLSL: `
        precision highp float; varying vec3 vDir; uniform sampler2D uNoise; uniform float uTime; uniform vec3 uCloudLit; uniform vec3 uCloudDark;
        ${AIR}
        void main() {
          vec3 d = normalize(vDir);
          vec3 c = d.y < 0.0 ? airColor(d) : skyColor(d);
          if (d.y > 0.0) {
            // Clouds on a flat ceiling: far ones crowd towards the horizon, as painted on a backdrop.
            vec2 p = d.xz / (d.y + 0.12) * 0.11 + vec2(uTime * 0.0015, uTime * 0.0006);
            float n = texture2D(uNoise, p).r * 0.62 + texture2D(uNoise, p * 2.3 + 0.31).g * 0.38;
            float cover = smoothstep(0.6, 0.625, n) * smoothstep(0.02, 0.16, d.y);
            vec2 q = p + uSun.xz * 0.03;
            float lit = 1.0 - smoothstep(0.62, 0.66, texture2D(uNoise, q).r * 0.62 + texture2D(uNoise, q * 2.3 + 0.31).g * 0.38);
            vec3 cloud = mix(uCloudDark, uCloudLit, lit) * (1.0 + 0.25 * pow(max(dot(d, uSun), 0.0), 4.0));
            c = mix(c, mix(cloud, airColor(d), 0.5 * (1.0 - smoothstep(0.02, 0.3, d.y))), cover * 0.92);
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
    this.skyMaterial = m
    m.cull = pc.CULLFACE_NONE
    m.depthWrite = false
    m.update()
    const dome = new pc.Entity("sky"), mi = new pc.MeshInstance(pc.Mesh.fromGeometry(this.device, new pc.SphereGeometry({ radius: 1, latitudeBands: 24, longitudeBands: 48 })), m)
    mi.cull = false
    dome.addComponent("render", { meshInstances: [mi], castShadows: false, receiveShadows: false })
    this.app.root.addChild(dome)
  }
}

const NO_SHADOW = new Set(["glass", "sign", "decal", "lamp", "water", "marks", "fallen", "@ground"])
export function toMesh(device, m) {
  const mesh = new pc.Mesh(device), n = m.count, uv = m.uv.slice(), color = m.color, col = new Uint8Array(n * 4), alpha = m.alpha
  for (let i = 0; i < n; i++) {
    uv[i * 2 + 1] = 1 - uv[i * 2 + 1]
    for (let k = 0; k < 3; k++) col[i * 4 + k] = Math.max(0, Math.min(255, color[i * 3 + k] * 255))
    col[i * 4 + 3] = alpha ? alpha[i] : 255
  }
  mesh.setPositions(m.position)
  // A third of the usual size: directions need no more than a byte each on a phone, two elsewhere.
  const k = LITE ? 127 : 32767, dir = new (LITE ? Int8Array : Int16Array)(n * 4)
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) dir[i * 4 + a] = Math.round(Math.max(-1, Math.min(1, m.normal[i * 3 + a])) * k)
  mesh.setVertexStream(pc.SEMANTIC_NORMAL, dir, 4, n, LITE ? pc.TYPE_INT8 : pc.TYPE_INT16, true)
  mesh.setUvs(0, uv)
  mesh.setColors32(col)
  mesh.setIndices(n > 65535 ? m.index : new Uint16Array(m.index))
  mesh.update(pc.PRIMITIVE_TRIANGLES)
  // The graphics card has it now; the engine's own copy would only take the same room again.
  for (const b of [mesh.vertexBuffer, ...mesh.indexBuffer]) if (b) b.storage = new ArrayBuffer(0)
  return mesh
}
// How far away a material still matters, and whether its shadows do (see Sight).
const DETAIL = { board: [120, 0], pane: [90, 0], thin: [170, 0], sign: [170, 0], decal: [90, 0], marks: [150, 0], lamp: [170, 0], "@trim": [170, 1] }
const rule = (name) => ({ reach: DETAIL[name]?.[0], shade: DETAIL[name]?.[1] })
// Style v2 (STYLE-v2.md rule 11): the kinds of one cell are merged into their shared painted material. The kind's tint
// goes into the vertex colour and its pattern into the vertex alpha, so a cell costs three draws instead of up to twenty.
function merge(parts) {
  let count = 0, links = 0
  for (const { mesh } of parts) { count += mesh.count; links += mesh.links }
  const out = { count, position: new Float32Array(count * 3), normal: new Float32Array(count * 3), uv: new Float32Array(count * 2), color: new Float32Array(count * 3), alpha: new Uint8Array(count), index: new Uint32Array(links) }
  let v = 0, l = 0
  for (const { name, mesh } of parts) {
    const [, tint, pattern] = PAINT_KINDS[name], t = srgb(tint), c = mesh.color, idx = mesh.index
    out.position.set(mesh.position, v * 3); out.normal.set(mesh.normal, v * 3); out.uv.set(mesh.uv, v * 2)
    for (let i = 0; i < mesh.count; i++) for (let k = 0; k < 3; k++) out.color[(v + i) * 3 + k] = c[i * 3 + k] * t[k]
    out.alpha.fill(pattern * 32 + 8, v, v + mesh.count)
    for (let i = 0; i < idx.length; i++) out.index[l + i] = idx[i] + v
    v += mesh.count; l += idx.length
    mesh.clear()
  }
  return out
}
export function addCollector(app, collector, materials, parent = app.root) {
  const cells = new Map(), list = []
  for (const { material, cell, mesh } of collector.entries()) {
    const group = PAINT_KINDS[material]?.[0]
    if (!group) { list.push([material, cell, mesh]); continue }
    const key = group + "|" + cell; if (!cells.has(key)) cells.set(key, []); cells.get(key).push({ name: material, mesh })
  }
  for (const [key, parts] of cells) { const [group, cell] = key.split("|"); list.push([group, cell, merge(parts)]) }
  // One entity holds them all: thousands of entities would cost a walk through the scene graph in every frame.
  const e = new pc.Entity("city"), shadow = [], lit = []
  for (const [material, , mesh] of list) {
    const mi = new pc.MeshInstance(toMesh(app.graphicsDevice, mesh), materials.get(material))
    app.sight?.watch(mi, rule(material))
    ;(NO_SHADOW.has(material) ? lit : shadow).push(mi)
    mesh.clear?.()
  }
  for (const [mis, cast] of [[shadow, true], [lit, false]]) if (mis.length) {
    const c = new pc.Entity(cast ? "city shadows" : "city lit")
    c.addComponent("render", { meshInstances: mis, castShadows: cast, receiveShadows: true })
    e.addChild(c)
  }
  parent.addChild(e)
}
// Copies of one thing, bundled by plots of the town so that those behind the viewer or behind houses are left out.
export function addInstances(app, mesh, material, matrices, shadows = true, { reach = 170, plot = 48, shade = 1 } = {}) {
  const d = app.graphicsDevice, shape = toMesh(d, mesh), cells = new Map(), one = shape.aabb, r = Math.hypot(Math.abs(one.center.x) + one.halfExtents.x, Math.abs(one.center.z) + one.halfExtents.z)
  for (let i = 0; i < matrices.length; i += 16) { const k = matrices.length > 16 ? `${Math.floor(matrices[i + 12] / plot)},${Math.floor(matrices[i + 14] / plot)}` : "0"; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i) }
  const e = new pc.Entity("instances"), list = [], boxes = []
  for (const ids of cells.values()) {
    const data = new Float32Array(ids.length * 16), box = new pc.BoundingBox(), lo = new pc.Vec3(1e9, 1e9, 1e9), hi = new pc.Vec3(-1e9, -1e9, -1e9)
    ids.forEach((i, k) => {
      data.set(matrices.subarray(i, i + 16), k * 16)
      const [x, y, z] = [matrices[i + 12], matrices[i + 13], matrices[i + 14]], s = Math.hypot(matrices[i], matrices[i + 2]), t = matrices[i + 5]
      lo.min(new pc.Vec3(x - r * s, y + one.getMin().y * t, z - r * s)); hi.max(new pc.Vec3(x + r * s, y + one.getMax().y * t, z + r * s))
    })
    box.setMinMax(lo, hi)
    const mi = new pc.MeshInstance(shape, material); mi.setInstancing(new pc.VertexBuffer(d, pc.VertexFormat.getDefaultInstancingFormat(d), ids.length, { data: data.buffer }), true)
    app.sight?.watch(mi, { reach, shade }); list.push(mi); boxes.push(box)
  }
  e.addComponent("render", { meshInstances: list, castShadows: shadows, receiveShadows: true })
  list.forEach((mi, i) => mi.setCustomAabb(boxes[i])) // the component forgets boxes that were set before
  app.root.addChild(e)
  return e
}

// Plants stand in square plots. Each plot draws the model that suits its distance and drops out when it is off screen.
export class Forest {
  constructor(app, plot = 40, reach = [26, 85]) { Object.assign(this, { app, plot, reach, plots: [], wait: 0 }) }
  // models: finest first, each { part: mesh }; list: matrices.
  add(models, material, list, tall) {
    const d = this.app.graphicsDevice, cells = new Map()
    for (let i = 0; i < list.length; i += 16) { const k = Math.floor(list[i + 12] / this.plot) + "," + Math.floor(list[i + 14] / this.plot); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(...list.slice(i, i + 16)) }
    const meshes = models.map((m) => Object.entries(m).filter(([, g]) => g.index.length).map(([part, g]) => [toMesh(d, g), material(part)]))
    for (const m of cells.values()) {
      const data = new Float32Array(m), n = m.length / 16, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
      for (let i = 0; i < m.length; i += 16) for (let j = 0; j < 3; j++) { const o = j === 1 ? [0, tall * 1.6] : [-tall * 0.6, tall * 0.6]; lo[j] = Math.min(lo[j], m[i + 12 + j] + o[0]); hi[j] = Math.max(hi[j], m[i + 12 + j] + o[1]) }
      const box = new pc.BoundingBox(new pc.Vec3(...lo.map((v, j) => (v + hi[j]) / 2)), new pc.Vec3(...lo.map((v, j) => (hi[j] - v) / 2)))
      const vb = new pc.VertexBuffer(d, pc.VertexFormat.getDefaultInstancingFormat(d), n, { data: data.buffer })
      const levels = meshes.map((list, k) => {
        const e = new pc.Entity("plants")
        e.addComponent("render", { meshInstances: list.map(([mesh, mat]) => { const mi = new pc.MeshInstance(mesh, mat); mi.setInstancing(vb, true); this.app.sight?.watch(mi, { box }); return mi }), castShadows: true, receiveShadows: true })
        e.render.customAabb = box
        for (const mi of e.render.meshInstances) mi.setCustomAabb(box)
        e.enabled = k === meshes.length - 1
        this.app.root.addChild(e)
        return e
      })
      this.plots.push({ x: box.center.x, z: box.center.z, r: Math.hypot(box.halfExtents.x, box.halfExtents.z), size: Math.max(0.8, Math.min(1.6, tall / 5)), levels })
    }
  }
  update(eye, scale = 1) {
    if (this.wait-- > 0) return
    this.wait = 6
    for (const p of this.plots) { const d = Math.max(0, Math.hypot(eye.x - p.x, eye.z - p.z) - p.r) / scale / p.size, k = d < this.reach[0] ? 0 : d < this.reach[1] ? 1 : 2; if (p.now !== k) { p.now = k; p.levels.forEach((e, i) => (e.enabled = i === k)) } }
  }
}
