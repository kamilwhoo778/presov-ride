// Engine set-up: device, camera, sun, sky, post-processing and quality levels.
import * as pc from "../lib/playcanvas.min.mjs"
import { Film } from "./film.js"
import { Turns } from "./sight.js"
import { AIR, SUN, loadTexture } from "./materials.js"
import { LITE, APP } from "./device.js"
import { weld } from "./geometry.js"

export const LEVELS = {
  safe: { ratio: 1, samples: 1, shadow: 1024, cascades: 1, distance: 36, far: 240, soft: [8, 5], ssao: 0, shafts: 0, scale: 0.8, people: 24 },
  low: { ratio: 1, samples: 4, shadow: 1024, cascades: 2, distance: 60, far: 320, soft: [18, 8], ssao: 0, shafts: 0, scale: 0.85, people: 50 },
  medium: { ratio: 1.25, samples: 4, shadow: 2048, cascades: 3, distance: 110, far: 560, soft: [26, 12], ssao: 0, fine: true, shafts: 8, scale: 1, people: 54 },
  high: { ratio: 1.5, samples: 4, shadow: 2048, cascades: 4, distance: 190, far: 1100, soft: [32, 16], ssao: 0, fine: true, shafts: 14, scale: 1, people: 60 },
}
export function guessLevel() {
  if (LITE) return "low"
  if (APP) return APP.memory > 7.2 ? "high" : "medium"
  const gl = document.createElement("canvas").getContext("webgl2"), info = gl?.getExtension("WEBGL_debug_renderer_info"), name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : ""
  gl?.getExtension("WEBGL_lose_context")?.loseContext()
  return /Intel|SwiftShader|llvmpipe|Mali|Adreno/i.test(name) && !/Arc/i.test(name) ? "medium" : "high"
}

export async function createApp(canvas) {
  const device = await pc.createGraphicsDevice(canvas, { deviceTypes: [pc.DEVICETYPE_WEBGL2], antialias: false, powerPreference: "high-performance" })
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
    scene.exposure = 0.78
    scene.skyboxIntensity = 2.25
    this.camera = new pc.Entity("camera")
    this.camera.addComponent("camera", { fov: 58, nearClip: 0.08, farClip: 700, clearColor: new pc.Color(0.6, 0.68, 0.84) })
    app.root.addChild(this.camera)
    this.sun = new pc.Entity("sun")
    this.sun.addComponent("light", { type: "directional", color: new pc.Color(1, 0.965, 0.905), intensity: 2.8, castShadows: true, shadowType: pc.SHADOW_PCSS_32F, normalOffsetBias: 0.025, shadowBias: 0.1, cascadeDistribution: 0.62, cascadeBlend: 0.15 })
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
    f.ssao.radius = 1.6
    f.ssao.samples = 12
    f.ssao.intensity = 0.62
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
    this.film = new Film(this.device); f.addEffect(this.film)
    this.turns = new Turns(this.sun.light)
    f.enabled = true
    this.setLevel(level)
  }
  setLevel(name) {
    const q = (this.q = LEVELS[name]), l = this.sun.light, f = this.frame
    this.level = name
    this.device.maxPixelRatio = Math.min(window.devicePixelRatio || 1, q.ratio)
    this.camera.camera.farClip = q.far
    l.shadowResolution = q.shadow
    l.numCascades = q.cascades
    l.shadowDistance = q.distance
    l.shadowSamples = q.soft[0]
    l.shadowBlockerSamples = q.soft[1]
    l.penumbraSize = 0.014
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
  setScale(k) { this.scale = k; const r = this.frame.rendering; r.renderTargetScale = k; r.sharpness = k < 1 ? 0.25 : 0 }
  // Once a frame, when the camera stands where it should. close: distance of a face that is being talked to.
  shoot(dt, close = 0) {
    const f = this.frame, g = this.focus, k = 1 - Math.exp(-dt * 3)
    g.blur += ((close ? 2.2 : 0) - g.blur) * k; if (close) g.d += (close - g.d) * (g.blur < 0.2 ? 1 : k)
    const soft = this.q.fine && g.blur > 0.06
    f.dof.enabled = soft; f.dof.focusDistance = g.d; f.dof.focusRange = 7; f.dof.blurRadius = g.blur
    const e = this.camera.getPosition(); this.device.scope.resolve("uEye").setValue([e.x, e.y, e.z])
    this.turns.step(e, this.camera.forward)
    f.update(); this.coarse()
  }
  // Light shafts need to know how far away things are, and the engine draws the whole town a second time for that. Half
  // the resolution and a soft effect: walls, ground, crowns and people are enough, mouldings and window bars are not missed.
  coarse() {
    const p = this.frame.renderPassCamera?.prePass ?? this.frame.framePassCamera?.prePass; if (!p || p.thinned) return
    const all = p.execute.bind(p), cam = this.camera.camera.camera, layers = this.app.scene.layers.layerList; p.thinned = true
    p.execute = () => {
      if (this.frame.dof.enabled) return all()
      const kept = (p._qualifiedLayerIndices || []).map((i) => layers[i].getCulledInstances(cam)).map((c) => [c, c.opaque])
      for (const [c, list] of kept) c.opaque = list.filter((m) => m.coarse || (m.skinInstance && m.material.name !== "hair"))
      all(); for (const [c, list] of kept) c.opaque = list
    }
  }
  // The eye gets used to the light: slowly in the dark, quickly in the sun. seen: { room, sunlit, towards }.
  adapt(dt, { room = 1, sunlit = 1, towards = 0 }) {
    const want = room * (1.4 - 0.4 * sunlit) * (1 - 0.14 * towards), k = 1 - Math.exp(-dt / (want > (this.eye ?? want) ? 1.6 : 0.6))
    this.eye = (this.eye ?? want) + (want - (this.eye ?? want)) * k
    this.app.scene.exposure = 0.78 * this.eye
  }
  // Holds sixty frames a second: the resolution gives way first, in small steps, and comes back when there is room.
  pace(dt) {
    if (dt > 0.2) return
    const p = (this.beat ??= { t: 0, n: 0, late: 0, good: 0, wait: 6 })
    p.t += dt; p.n++; if (dt > 0.0195) p.late++
    if (p.n < 40) return
    const mean = p.t / p.n, late = p.late / p.n; p.t = p.n = p.late = 0
    const floor = this.q.scale * 0.62
    if (mean > 0.0181 && late > 0.2) {
      if (p.rose) { p.wait = Math.min(120, p.wait * 2.5); p.rose = false }
      p.good = 0
      if (this.scale > floor + 0.01) { this.setScale(Math.max(floor, this.scale * Math.max(0.84, Math.min(0.95, 0.0166 / mean)))); this.frame.update() }
    } else if (late < 0.08 && this.scale < this.q.scale - 0.01 && (p.good += 40 * mean) > p.wait) { p.good = 0; p.rose = true; this.setScale(Math.min(this.q.scale, this.scale + 0.06)); this.frame.update() }
    else if (late < 0.08) p.rose = p.good < p.wait * 0.5 && p.rose
  }
  resize() { this.app.resizeCanvas(window.innerWidth, window.innerHeight) }
  async loadSky(base) {
    const [sky, env] = await Promise.all([
      loadTexture(this.device, `${base}/sky.webp`, false, { addressV: pc.ADDRESS_CLAMP_TO_EDGE, mipmaps: false, minFilter: pc.FILTER_LINEAR }),
      new Promise((ok, no) => this.app.assets.loadFromUrl(`${base}/env.hdr`, "texture", (e, a) => (e ? no(new Error(e)) : ok(a.resource)))),
    ])
    env.projection = pc.TEXTUREPROJECTION_EQUIRECT
    env.addressV = pc.ADDRESS_CLAMP_TO_EDGE
    const source = pc.EnvLighting.generateLightingSource(env)
    this.app.scene.envAtlas = pc.EnvLighting.generateAtlas(source)
    this.app.scene.skyboxIntensity = 2.25
    // The engine's own sky is replaced by the photograph below.
    source.destroy()
    this.app.scene.layers.getLayerById(pc.LAYERID_SKYBOX).enabled = false
    const m = new pc.ShaderMaterial({
      uniqueName: "PhotoSky", attributes: { vertex_position: pc.SEMANTIC_POSITION },
      vertexGLSL: `
        attribute vec3 vertex_position;
        uniform mat4 matrix_view;
        uniform mat4 matrix_projection;
        varying vec3 vDir;
        void main() { vDir = vertex_position; vec4 p = matrix_projection * vec4(mat3(matrix_view) * vertex_position, 1.0); gl_Position = p.xyww; gl_Position.z = p.w * 0.99999; }`,
      fragmentGLSL: `
        precision highp float; varying vec3 vDir; uniform sampler2D uSky; uniform vec4 uTone;
        ${AIR}
        void main() {
          vec3 d = normalize(vDir);
          float e = asin(clamp(d.y, -1.0, 1.0)) / 1.5707963;
          vec2 uv = vec2(atan(-d.x, d.z) / 6.2831853 + 0.5, clamp(1.0 - e, 0.0005, 0.9995));
          vec3 c = pow(textureLod(uSky, uv, 0.0).rgb, vec3(2.3)) * uTone.x * 1.2;
          c = max(mix(vec3(dot(c, vec3(0.25, 0.65, 0.1))), c, uTone.y), 0.0);
          float s = max(dot(d, uSun), 0.0);
          c += vec3(1.0, 0.72, 0.42) * (0.25 * pow(s, 24.0) + 1.2 * pow(s, 400.0) + 30.0 * smoothstep(0.99985, 0.99995, s));
          c = mix(c, airColor(d), (e < 0.0 ? 1.0 : uTone.z * exp(-e * 26.0)));
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
    m.setParameter("uSky", sky)
    m.setParameter("uTone", [4.7, 0.92, 0.36, 0])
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

const NO_SHADOW = new Set(["glass", "window", "sign", "decal", "lamp", "asphalt", "slabs", "cobble", "setts", "gravel", "grass", "water", "marks", "fallen"])
export function toMesh(device, m, lean = false) {
  // lean: the material never looks at the first pair of texture coordinates.
  const mesh = new pc.Mesh(device), lists = [[m.position, 3], [m.normal, 3], [m.color, 3], [m.lit, 2]]; if (!lean) lists.push([m.uv, 2])
  const { keep, index } = weld(m.count, lists, m.index), n = keep.length, pos = new Float32Array(n * 3), uv = lean ? null : new Float32Array(n * 2), lit = new Uint16Array(n * 2), col = new Uint8Array(n * 4)
  // A third of the usual size: directions need no more than a byte each on a phone, two elsewhere.
  const k = LITE ? 127 : 32767, dir = new (LITE ? Int8Array : Int16Array)(n * 4)
  for (let i = 0; i < n; i++) {
    const o = keep[i]
    for (let a = 0; a < 3; a++) {
      pos[i * 3 + a] = m.position[o * 3 + a]
      col[i * 4 + a] = Math.max(0, Math.min(255, m.color[o * 3 + a] * 255))
      dir[i * 4 + a] = Math.round(Math.max(-1, Math.min(1, m.normal[o * 3 + a])) * k)
    }
    col[i * 4 + 3] = 255; lit[i * 2] = m.lit[o * 2]; lit[i * 2 + 1] = m.lit[o * 2 + 1]
    if (uv) { uv[i * 2] = m.uv[o * 2]; uv[i * 2 + 1] = 1 - m.uv[o * 2 + 1] }
  }
  mesh.setPositions(pos)
  mesh.setVertexStream(pc.SEMANTIC_NORMAL, dir, 4, n, LITE ? pc.TYPE_INT8 : pc.TYPE_INT16, true)
  if (uv) mesh.setUvs(0, uv)
  mesh.setVertexStream(pc.SEMANTIC_TEXCOORD1, lit, 2, n, pc.TYPE_UINT16, true)
  mesh.setColors32(col)
  mesh.setIndices(n > 65535 ? index : new Uint16Array(index))
  mesh.update(pc.PRIMITIVE_TRIANGLES)
  // The graphics card has it now; the engine's own copy would only take the same room again.
  for (const b of [mesh.vertexBuffer, ...mesh.indexBuffer]) if (b) b.storage = new ArrayBuffer(0)
  return mesh
}
// How far away a material still matters, and whether its shadows do (see Sight).
const DETAIL = { board: [120, 0], pane: [90, 0], paint: [170, 1], metal: [130, 1], thin: [170, 0], wood: [150, 1], sign: [170, 0], decal: [90, 0], marks: [150, 0], cloth: [200, 1], frame: [130, 1], lamp: [170, 0] }
const COARSE = new Set(["plaster", "stone", "masonry", "tiles", "slate", "sheet", "asphalt", "slabs", "cobble", "setts", "grass", "gravel", "copper"])
const rule = (name) => ({ reach: DETAIL[name]?.[0], shade: DETAIL[name]?.[1] })
export function addCollector(app, collector, materials, parent = app.root) {
  for (const { material, cell, mesh } of collector.entries()) {
    const e = new pc.Entity(`${material} ${cell}`), skin = materials.get(material), mi = new pc.MeshInstance(toMesh(app.graphicsDevice, mesh, skin.lean), skin)
    app.sight?.watch(mi, rule(material)); mi.coarse = COARSE.has(material)
    e.addComponent("render", { meshInstances: [mi], castShadows: !NO_SHADOW.has(material), receiveShadows: true })
    parent.addChild(e)
    mesh.clear()
  }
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
        e.addComponent("render", { meshInstances: list.map(([mesh, mat]) => { const mi = new pc.MeshInstance(mesh, mat); mi.setInstancing(vb, true); mi.coarse = mat.name === "leaves"; this.app.sight?.watch(mi, { box }); return mi }), castShadows: true, receiveShadows: true })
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
