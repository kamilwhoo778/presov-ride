// Engine set-up: device, camera, sun, sky, post-processing and quality levels.
import * as pc from "../lib/playcanvas.min.mjs"
import { MotionBlur, Film } from "./film.js"
import { AIR, SUN, loadTexture } from "./materials.js"
import { LITE } from "./device.js"

export const LEVELS = {
  safe: { ratio: 1, samples: 1, shadow: 1024, cascades: 1, distance: 36, far: 240, soft: [4, 4], ssao: 0, taa: false, shafts: 0, scale: 0.8, people: 24 },
  low: { ratio: 1, samples: 4, shadow: 1024, cascades: 2, distance: 60, far: 300, soft: [8, 8], ssao: 0, taa: false, shafts: 0, scale: 0.85, people: 50 },
  medium: { ratio: 1.5, samples: 1, shadow: 2048, cascades: 3, distance: 110, far: 520, soft: [16, 12], ssao: 0.5, taa: true, shafts: 0, scale: 1, people: 54 },
  high: { ratio: 2, samples: 1, shadow: 2048, cascades: 4, distance: 190, far: 1100, soft: [32, 20], ssao: 1, taa: true, shafts: 20, scale: 1.4, people: 60 },
}
export function guessLevel() {
  if (LITE) return "low"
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
    scene.exposure = 0.62
    scene.skyboxIntensity = 0.86
    this.camera = new pc.Entity("camera")
    this.camera.addComponent("camera", { fov: 58, nearClip: 0.08, farClip: 700, clearColor: new pc.Color(0.6, 0.68, 0.84) })
    app.root.addChild(this.camera)
    this.sun = new pc.Entity("sun")
    this.sun.addComponent("light", { type: "directional", color: new pc.Color(1, 0.79, 0.55), intensity: 5.2, castShadows: true, shadowType: pc.SHADOW_PCSS_32F, normalOffsetBias: 0.025, shadowBias: 0.1, cascadeDistribution: 0.62, cascadeBlend: 0.15 })
    this.sun.setPosition(0, 0, 0)
    // A directional light shines along its negative Y axis.
    this.sun.setRotation(new pc.Quat().setFromDirections(new pc.Vec3(0, 1, 0), new pc.Vec3(...SUN)))
    app.root.addChild(this.sun)
    this.frame = new pc.CameraFrame(app, this.camera.camera)
    const f = this.frame
    f.rendering.toneMapping = pc.TONEMAP_ACES2
    f.bloom.intensity = 0.014
    f.bloom.blurLevel = 14
    f.vignette.intensity = 0.42
    f.vignette.inner = 0.55
    f.vignette.outer = 1.25
    f.vignette.curvature = 0.6
    f.grading.enabled = true
    f.grading.brightness = 1.04
    f.grading.contrast = 1.04
    f.grading.saturation = 1.06
    f.ssao.radius = 1.6
    f.ssao.samples = 12
    f.ssao.intensity = 0.62
    f.ssao.power = 2.2
    f.ssao.minAngle = 8
    f.ssao.scale = 1
    // The lens: far things fall slightly out of focus, colours part at the edge of the picture.
    f.fringing.intensity = 0.8
    f.dof.highQuality = true
    f.dof.nearBlur = false
    this.focus = { d: 8, range: 150, blur: 1.5 }
    // Light shafts: sunlight caught by the evening haze between the shadows of houses and trees.
    const v = f.volumetricFog
    Object.assign(v, { light: this.sun, density: 0.008, heightBase: 0, heightFalloff: 0.045, extinction: 0.25, anisotropy: 0.72, intensity: 0.7, ambientIntensity: 0, maxDistance: 160, scale: 0.5 })
    v.tint = new pc.Color(1, 0.86, 0.68)
    this.motion = new MotionBlur(this.device); this.film = new Film(this.device)
    f.addEffect(this.motion); f.addEffect(this.film)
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
    f.taa.enabled = q.taa
    f.dof.enabled = this.motion.enabled = q.taa
    f.volumetricFog.enabled = q.shafts > 0
    f.volumetricFog.steps = q.shafts || 8
    f.ssao.type = q.ssao ? pc.SSAOTYPE_LIGHTING : pc.SSAOTYPE_NONE
    f.ssao.scale = q.ssao || 1
    f.ssao.blurEnabled = true
    f.update()
    this.resize()
  }
  setScale(k) { this.scale = k; const r = this.frame.rendering; r.renderTargetScale = k; r.sharpness = k < 1 ? 0.5 : 0.12 }
  // Once a frame, when the camera stands where it should. subject: what the camera follows, close: distance of a face
  // that is being talked to.
  shoot(dt, subject, close = 0) {
    const f = this.frame, want = close ? [close, 2.6, 3.6] : [8, 170, 1.4], k = 1 - Math.exp(-dt * 3.5), g = this.focus, log = (a, b) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * k)
    g.d = log(g.d, want[0]); g.range = log(g.range, want[1]); g.blur = log(g.blur, want[2])
    f.dof.focusDistance = g.d; f.dof.focusRange = g.range; f.dof.blurRadius = g.blur
    this.shot = ((this.shot || 0) + 1) % 64
    this.device.scope.resolve("uShot").setValue(this.q.taa ? this.shot : 0)
    const e = this.camera.getPosition(); this.device.scope.resolve("uEye").setValue([e.x, e.y, e.z])
    if (this.motion.enabled) this.motion.shoot(this.camera, dt, subject)
    f.update()
  }
  // Drops the resolution a little whenever the machine cannot keep up.
  pace(dt) {
    this.slow = (this.slow ?? 0) + (dt > 1 / 40 && dt < 0.2 ? 1 : -0.7)
    if (this.slow < 0) this.slow = 0
    if (this.slow > 90 && this.scale > 0.7) { this.setScale(Math.max(0.7, this.scale - 0.12)); this.frame.update(); this.slow = 0 }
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
    this.app.scene.skyboxIntensity = 0.82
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
          vec3 c = pow(textureLod(uSky, uv, 0.0).rgb, vec3(2.6)) * uTone.x;
          c = max(mix(vec3(dot(c, vec3(0.25, 0.65, 0.1))), c, uTone.y), 0.0);
          float s = max(dot(d, uSun), 0.0);
          c += vec3(1.0, 0.72, 0.42) * (0.25 * pow(s, 24.0) + 1.2 * pow(s, 400.0) + 30.0 * smoothstep(0.99985, 0.99995, s));
          c = mix(c, airColor(d), (e < 0.0 ? 1.0 : uTone.z * exp(-e * 26.0)));
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
    m.setParameter("uSky", sky)
    m.setParameter("uTone", [5, 1.3, 0.4, 0])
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
export function toMesh(device, m) {
  const mesh = new pc.Mesh(device), n = m.count, uv = m.uv.slice(), color = m.color, col = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    uv[i * 2 + 1] = 1 - uv[i * 2 + 1]
    for (let k = 0; k < 3; k++) col[i * 4 + k] = Math.max(0, Math.min(255, color[i * 3 + k] * 255))
    col[i * 4 + 3] = 255
  }
  mesh.setPositions(m.position)
  mesh.setNormals(m.normal)
  mesh.setUvs(0, uv)
  mesh.setColors32(col)
  mesh.setIndices(n > 65535 ? m.index : new Uint16Array(m.index))
  mesh.update(pc.PRIMITIVE_TRIANGLES)
  // The graphics card has it now; the engine's own copy would only take the same room again.
  for (const b of [mesh.vertexBuffer, ...mesh.indexBuffer]) if (b) b.storage = new ArrayBuffer(0)
  return mesh
}
export function addCollector(app, collector, materials, parent = app.root) {
  for (const { material, cell, mesh } of collector.entries()) {
    const e = new pc.Entity(`${material} ${cell}`), mi = new pc.MeshInstance(toMesh(app.graphicsDevice, mesh), materials.get(material))
    e.addComponent("render", { meshInstances: [mi], castShadows: !NO_SHADOW.has(material), receiveShadows: true })
    parent.addChild(e)
    mesh.clear()
  }
}
export function addInstances(app, mesh, material, matrices, shadows = true) {
  const mi = new pc.MeshInstance(toMesh(app.graphicsDevice, mesh), material), n = matrices.length / 16, d = app.graphicsDevice
  const vb = new pc.VertexBuffer(d, pc.VertexFormat.getDefaultInstancingFormat(d), n, { data: matrices.buffer })
  mi.setInstancing(vb)
  const e = new pc.Entity("instances")
  e.addComponent("render", { meshInstances: [mi], castShadows: shadows, receiveShadows: true })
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
        e.addComponent("render", { meshInstances: list.map(([mesh, mat]) => { const mi = new pc.MeshInstance(mesh, mat); mi.setInstancing(vb, true); return mi }), castShadows: true, receiveShadows: true })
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
