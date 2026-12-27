// Engine set-up: device, camera, sun, sky, post-processing and quality levels.
import * as pc from "../lib/playcanvas.min.mjs"
import { AIR, SUN, loadTexture } from "./materials.js"

export const LEVELS = {
  low: { ratio: 1, samples: 1, shadow: 1024, cascades: 2, distance: 60, far: 260, ssao: false, bloom: true, fog: false, scale: 0.8, people: 7 },
  medium: { ratio: 1.25, samples: 4, shadow: 2048, cascades: 3, distance: 100, far: 420, ssao: false, bloom: true, fog: false, scale: 1, people: 11 },
  high: { ratio: 1.75, samples: 4, shadow: 2048, cascades: 4, distance: 170, far: 700, ssao: true, bloom: true, fog: false, scale: 1, people: 16 },
}
export function guessLevel() {
  const touch = matchMedia("(pointer: coarse)").matches
  if (touch) return (navigator.hardwareConcurrency || 4) >= 8 ? "medium" : "low"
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
    this.camera = new pc.Entity("camera")
    this.camera.addComponent("camera", { fov: 58, nearClip: 0.08, farClip: 700, clearColor: new pc.Color(0.6, 0.68, 0.84) })
    app.root.addChild(this.camera)
    this.sun = new pc.Entity("sun")
    this.sun.addComponent("light", { type: "directional", color: new pc.Color(1, 0.79, 0.55), intensity: 5, castShadows: true, shadowType: pc.SHADOW_PCF5_32F, normalOffsetBias: 0.06, shadowBias: 0.12, cascadeDistribution: 0.62, cascadeBlend: 0.15 })
    this.sun.setPosition(0, 0, 0)
    // A directional light shines along its negative Y axis.
    this.sun.setRotation(new pc.Quat().setFromDirections(new pc.Vec3(0, 1, 0), new pc.Vec3(...SUN)))
    app.root.addChild(this.sun)
    this.frame = new pc.CameraFrame(app, this.camera.camera)
    const f = this.frame
    f.rendering.toneMapping = pc.TONEMAP_ACES2
    f.bloom.intensity = 0.014
    f.bloom.blurLevel = 14
    f.vignette.intensity = 0.32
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
    f.rendering.samples = q.samples
    f.rendering.renderTargetScale = q.scale
    f.rendering.sharpness = q.scale < 1 ? 0.5 : 0.15
    f.ssao.type = q.ssao ? pc.SSAOTYPE_LIGHTING : pc.SSAOTYPE_NONE
    f.ssao.blurEnabled = true
    f.update()
    this.resize()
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
    this.app.scene.skyboxIntensity = 1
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
  const mesh = new pc.Mesh(device), n = m.position.length / 3, uv = new Float32Array(n * 2), col = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    uv[i * 2] = m.uv[i * 2]
    uv[i * 2 + 1] = 1 - m.uv[i * 2 + 1]
    for (let k = 0; k < 3; k++) col[i * 4 + k] = Math.max(0, Math.min(255, m.color[i * 3 + k] * 255))
    col[i * 4 + 3] = 255
  }
  mesh.setPositions(new Float32Array(m.position))
  mesh.setNormals(new Float32Array(m.normal))
  mesh.setUvs(0, uv)
  mesh.setColors32(col)
  mesh.setIndices(n > 65535 ? new Uint32Array(m.index) : new Uint16Array(m.index))
  mesh.update(pc.PRIMITIVE_TRIANGLES)
  return mesh
}
export function addCollector(app, collector, materials, parent = app.root) {
  for (const { material, cell, mesh } of collector.entries()) {
    const e = new pc.Entity(`${material} ${cell}`), mi = new pc.MeshInstance(toMesh(app.graphicsDevice, mesh), materials.get(material))
    e.addComponent("render", { meshInstances: [mi], castShadows: !NO_SHADOW.has(material), receiveShadows: true })
    parent.addChild(e)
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
