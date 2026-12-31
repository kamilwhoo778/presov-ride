// Materials, atmosphere and shader hooks. Everything the light touches is defined here.
import * as pc from "../lib/playcanvas.min.mjs"
import { fit, take, mode } from "./device.js"

import { SUN } from "./sun.js"
import { AREA } from "./bounce.js"
export { SUN }

// Painted air (STYLE-v2.md): a gradient sky with a soft sun glow, and haze in bands that ends in the sky's horizon.
// Colours come from the palette of the time of day (PALETTES below), set once as uniforms.
export const AIR = `
#ifndef AIR_GLSL
#define AIR_GLSL
#ifndef SUN_UNIFORM
#define SUN_UNIFORM
uniform vec3 uSun;
#endif
uniform vec3 uSkyTop;
uniform vec3 uSkyLow;
uniform vec3 uGlow;
uniform vec3 uHazeWarm;
uniform vec3 uHazeCool;
uniform vec4 uBands; // warm band, cool band, start and end of the horizon band, in metres
vec3 skyColor(vec3 d) {
  float e = clamp(d.y, 0.0, 1.0), s = max(dot(d, uSun), 0.0);
  vec3 c = mix(uSkyLow, uSkyTop, smoothstep(0.0, 0.6, pow(e, 0.65)));
  return c + uGlow * (0.3 * pow(s, 6.0) + 0.5 * pow(s, 48.0));
}
// The colour the far haze takes in a direction: the sky just above the horizon there.
vec3 airColor(vec3 d) { return skyColor(normalize(vec3(d.x, 0.04, d.z))); }
float airAmount(vec3 from, vec3 to) { float len = length(to - from); return smoothstep(uBands.z, uBands.w, len); }
#endif
`
const FOG = `
${AIR}
#ifndef VIEW_POSITION_FOG
uniform vec3 view_position;
#endif
float dBlendModeFogFactor = 1.0;
vec3 addFog(vec3 color) {
  vec3 dir = vPositionW - view_position;
  float len = length(dir), low = exp(-max(vPositionW.y, 0.0) * 0.035);
  // Layers like painted flats: a warm veil, then a cool one, then the horizon colour of the sky.
  float a = smoothstep(uBands.x, uBands.x * 1.7, len) * (0.16 + 0.14 * low);
  float b = smoothstep(uBands.y, uBands.y * 1.5, len) * (0.26 + 0.16 * low);
  vec3 c = mix(color, uHazeWarm * dBlendModeFogFactor, a);
  c = mix(c, uHazeCool * dBlendModeFogFactor, b);
  return mix(c, airColor(dir / max(len, 1e-3)) * dBlendModeFogFactor, smoothstep(uBands.z, uBands.w, len));
}
`
// Light that has already met the town: cool shade from the sky, as far as the houses leave it free, and a warm
// bounce from sunlit ground. No environment map: the palette gives both colours.
const INDIRECT = `
uniform sampler2D uTown;
uniform vec4 uRoomGlow; // light inside the building the player is in, and how much of it there is
uniform vec3 uShade;
uniform vec3 uBounce;
float dOpen = 1.0;
vec3 modifyAmbient(vec3 ambient, vec3 n) {
  vec2 at = (vPositionW.xz + n.xz * 4.0 - vec2(${AREA.x.toFixed(1)}, ${AREA.z.toFixed(1)})) / vec2(${AREA.w.toFixed(1)}, ${AREA.h.toFixed(1)});
  vec4 town = texture2DLod(uTown, at, 0.0);
  float y = max(vPositionW.y, 0.0), close = max(town.r * 31.9 - y, 0.0), wide = max(town.g * 31.9 - y, 0.0);
  float open = 1.0 / (1.0 + pow(wide * 0.11, 1.35) + pow(close * 0.06, 1.5));
  float up = 0.5 + 0.5 * n.y, low = exp(-y * 0.16);
  vec3 sky = uShade * mix(1.0, open, 0.8) * (0.6 + 0.4 * up);
  vec3 glow = uBounce * (town.b * (0.15 + (1.0 - up)) * (0.25 + 0.75 * low));
  float in_ = town.a * uRoomGlow.a;
  float foot = (1.0 - abs(n.y)) * exp(-y * 4.5);
  return mix((sky + glow) * (1.0 - 0.25 * foot), 1.35 * uRoomGlow.rgb * (0.72 + 0.28 * n.y), in_);
}
float getReflectionOcclusion() { return 0.0; }
`
// Sunlight in painted bands: a soft wrap, then three steps (shade, half light, full light) with soft edges.
// Shared by every lit material, people and vehicles included.
const BANDS = `
float getLightDiffuse(vec3 n, vec3 v, vec3 l) {
  float w = (dot(n, -l) + 0.2) / 1.2;
  return 0.14 * smoothstep(0.0, 0.1, w) + 0.36 * smoothstep(0.16, 0.26, w) + 0.5 * smoothstep(0.48, 0.6, w);
}
`
// No specular highlights, reflections, sheen or clear coat: paint only (STYLE-v2.md rule 3). Emission is added by the engine.
const COMBINE = `
vec3 combineColor(vec3 albedo, vec3 sheenSpecularity, float clearcoatSpecularity) {
  vec3 ret = albedo * dDiffuseLight;
#ifdef LIT_DIFFUSE_TRANSMISSION
  ret += litArgs_diffuseTransmission_color * dDiffuseTransmissionLight;
#endif
  return ret;
}
`
// Sunlight: a shadow is sharp where it touches its object and softens with distance, because the sun is a disc and
// not a point. Thin cloud drifts across the light. Lengths are in metres; the light passes (samples, search samples,
// width of the penumbra per metre, widest penumbra).
const SHADOW = `
uniform sampler2D uNoise;
uniform float uTime;
uniform vec3 uSun;
uniform float uCloud;
uniform float uShot;
float cloudShade() {
  vec2 p = (vPositionW.xz - uSun.xz / uSun.y * vPositionW.y) * 0.0021 + uTime * vec2(0.0016, 0.0007);
  float c = texture2DLod(uNoise, p, 0.0).r * 0.65 + texture2DLod(uNoise, p * 2.7 + 0.37, 0.0).g * 0.35;
  return 1.0 - uCloud * smoothstep(0.5, 0.78, c);
}
vec2 discPoint(int i, float n, float turn) {
  float r = sqrt((float(i) + 0.5) / n), a = float(i) * 2.399963 + turn;
  return vec2(cos(a), sin(a)) * r;
}
float getShadowPCSS(TEXTURE_ACCEPT(shadowMap), vec3 at, vec4 shadowParams, vec4 cam, vec4 soft, vec3 lightDir) {
  float range = cam.y - cam.z, uvPerMetre = 0.5 / cam.x, texel = 1.0 / (float(textureSize(shadowMap, 0).x) * uvPerMetre);
  // Where the graphics card tells rows apart, four neighbouring pixels share one random turn, each takes a different
  // quarter of it, and they average. Elsewhere every pixel turns on its own.
  vec2 cell = floor(gl_FragCoord.xy * 0.5), side = mod(floor(gl_FragCoord.xy), 2.0);
  bool team = abs(dFdy(dFdx(side.x * side.y))) > 0.5 && abs(dFdx(at.z)) + abs(dFdy(at.z)) < 0.35 / range; // not across outlines
  if (!team) { cell = gl_FragCoord.xy; side = vec2(0.0); }
  float turn = 6.2831853 * (fract(52.9829189 * fract(dot(cell, vec2(0.06711056, 0.00583715))) + uShot * 0.618034) + (side.x + 2.0 * side.y) * 0.25 / 2.399963);
  float facing = clamp(abs(dot(dVertexNormalW, uSun)), 0.12, 1.0), slope = sqrt(1.0 - facing * facing) / facing;
  float z = min(at.z, 0.9999), search = soft.w;
  // This very spot counts first: without it single pixels of a shadow whose search misses would light up as dots.
  vec2 found = vec2(0.0); float straight = (z - texture2DLod(shadowMap, at.xy, 0.0).r) * range;
  if (straight > texel * slope * 0.5 + 0.006) found = vec2(straight, 1.0);
  for (int i = 0; i < int(soft.y); i++) {
    vec2 o = discPoint(i, soft.y, turn);
    o *= length(o); // most of the samples stay close, so that fine contact shadows are not missed
    float r = length(o) * search, d = texture2DLod(shadowMap, at.xy + o * search * uvPerMetre, 0.0).r;
    float gap = (z - d) * range;
    // Only something high enough above this spot can throw its half-shadow this far.
    if (gap > (r + texel) * slope * 0.5 + 0.004 && gap * soft.z * 1.7 + texel * 2.5 > r) found += vec2(gap, 1.0);
  }
  vec2 pair = found + (0.5 - side.x) * dFdx(found), four = pair + (0.5 - side.y) * dFdy(pair); if (team) found = max(four, 0.0);
  float radius = clamp(found.x / max(found.y, 0.01) * soft.z, texel * 1.3, search), lit = 1.0;
  if (found.y > 0.1) {
    // Taken in scattered order: deep inside a shadow the first ones settle it and the rest is saved.
    int n = int(soft.x), done = 0; lit = 0.0; bool deep = found.y > soft.y * 0.9;
    for (int i = 0; i < n; i++) {
      vec2 o = discPoint((i * 5) % n, soft.x, turn + 1.7);
      float d = texture2DLod(shadowMap, at.xy + o * radius * uvPerMetre, 0.0).r;
      lit += step((z - d) * range, length(o) * radius * slope * 0.75 + texel * slope * 0.5 + 0.006); done++;
      if (done == 7 && lit == 0.0 && deep) break;
    }
    lit /= float(done);
  }
  lit = clamp(lit, 0.0, 1.0);
  float row = lit + (0.5 - side.x) * dFdx(lit), all = row + (0.5 - side.y) * dFdy(row); if (team) lit = clamp(all, 0.0, 1.0);
  return mix(lit, lit * lit * (3.0 - 2.0 * lit), 0.5) * cloudShade();
}
`
// Clothes of passers-by are dyed per person: rgb tint and a turn of the hue. Skin is recognised by its colour and left alone.
const TONE = `
uniform vec4 uTone;
void getAlbedo() {
  dAlbedo = material_diffuse.rgb;
  #ifdef STD_DIFFUSE_TEXTURE
    vec3 c = {STD_DIFFUSE_TEXTURE_DECODE}(texture2DBias({STD_DIFFUSE_TEXTURE_NAME}, {STD_DIFFUSE_TEXTURE_UV}, {STD_TEXTURE_BIAS})).{STD_DIFFUSE_TEXTURE_CHANNEL};
    float top = max(c.r, 1e-3), skin = smoothstep(0.12, 0.3, (c.r - c.g) / top) * smoothstep(0.02, 0.1, (c.g - c.b) / top) * smoothstep(0.1, 0.22, c.r);
    vec3 axis = vec3(0.57735), dyed = c * cos(uTone.w) + cross(axis, c) * sin(uTone.w) + axis * dot(axis, c) * (1.0 - cos(uTone.w));
    dAlbedo *= mix(max(dyed, 0.0) * uTone.rgb, c * vec3(0.86, 0.83, 0.815), skin);
  #endif
}
`
// Flat paint (STYLE-v2.md rules 1-2): the vertex colour times the material colour, a broad watercolour wash, and,
// near the eye only, the joints of paving and painted windows. Merged city meshes carry their pattern in the vertex
// alpha (kind * 32 + 8); other meshes have alpha 1 and take uPattern.
const PAINT = `
uniform sampler2D uNoise;
uniform vec2 uPaint; // wash strength, pattern for meshes without one in their vertices
float paintHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// Rounded stones or slabs in a running bond; s: size in metres. Returns 0 on the joint, 1 on the stone, and fades out
// when a stone gets smaller than a few pixels.
float paintJoints(vec2 p, vec2 s, float width) {
  vec2 g = p / s; g.x += 0.5 * mod(floor(g.y), 2.0);
  vec2 f = abs(fract(g) - 0.5) * s, e = fwidth(p) + 1e-4;
  float j = max(smoothstep(width + e.x, width, 0.5 * s.x - f.x), smoothstep(width + e.y, width, 0.5 * s.y - f.y));
  float fade = 1.0 - smoothstep(0.12, 0.3, max(e.x, e.y) / min(s.x, s.y));
  return 1.0 - j * fade * (0.9 + 0.1 * paintHash(floor(g)));
}
void getAlbedo() {
  dAlbedo = material_diffuse.rgb;
  float kind = uPaint.y;
  #ifdef STD_DIFFUSE_VERTEX
    dAlbedo *= saturate(vVertexColor.rgb);
    if (vVertexColor.a < 0.99) kind = floor(vVertexColor.a * 8.0);
  #endif
  vec3 wn = abs(dVertexNormalW);
  vec2 flat_ = wn.y > 0.6 ? vPositionW.xz : vec2(vPositionW.x + vPositionW.z, vPositionW.y);
  float a = texture2D(uNoise, flat_ * 0.017).r, b = texture2D(uNoise, flat_ * 0.083).g;
  dAlbedo *= 1.0 + uPaint.x * ((a - 0.5) * 1.0 + (b - 0.5) * 0.4);
  vec2 g = vPositionW.xz;
  if (kind == 1.0) dAlbedo *= 0.7 + 0.3 * paintJoints(g, vec2(0.2, 0.17), 0.018) * (0.93 + 0.14 * paintHash(floor(g / vec2(0.2, 0.17))));
  else if (kind == 2.0) dAlbedo *= 0.74 + 0.26 * paintJoints(g, vec2(0.14, 0.12), 0.014);
  else if (kind == 3.0) dAlbedo *= 0.8 + 0.2 * paintJoints(g, vec2(0.9, 0.6), 0.012);
  #ifdef PAINT_WINDOW
  else if (kind == 4.0) {
    // A window painted in four flat shapes: frame, two upper and two lower panes with a band of sky in them.
    vec2 u = fract(vUv0) * vec2(128.0, 192.0), e = fwidth(u) + 1e-3;
    vec2 q = vec2(abs(u.x - 64.0), u.y);
    float pane = smoothstep(4.0 - e.x, 4.0, q.x) * (1.0 - smoothstep(48.0 - e.x, 48.0, q.x)) * smoothstep(16.0 - e.y, 16.0, q.y) * (1.0 - smoothstep(172.0 - e.y, 172.0, q.y)) * (1.0 - smoothstep(-e.y, 0.0, 4.0 - abs(q.y - 64.0)));
    float frame = smoothstep(8.0 - e.x, 8.0, u.x) * (1.0 - smoothstep(120.0 - e.x, 120.0, u.x)) * smoothstep(8.0 - e.y, 8.0, u.y) * (1.0 - smoothstep(180.0 - e.y, 180.0, u.y));
    vec3 glass = mix(vec3(0.33, 0.39, 0.45), vec3(0.12, 0.14, 0.17), smoothstep(30.0, 110.0, u.y + 0.3 * u.x));
    dAlbedo = mix(dAlbedo * mix(vec3(0.82, 0.79, 0.72), vec3(0.92, 0.9, 0.85), frame), glass, pane);
  }
  #endif
}
`
// The haze between the houses lies in the shadow of the same clouds as the ground.
const cloudyHaze = (code) => code.replace("void main() {", `
  uniform sampler2D uNoise;
  uniform float uTime;
  uniform vec3 uSun;
  uniform float uCloud;
  float hazeLight(vec3 at) {
    vec2 p = (at.xz - uSun.xz / uSun.y * at.y) * 0.0021 + uTime * vec2(0.0016, 0.0007);
    float c = texture2DLod(uNoise, p, 0.0).r * 0.65 + texture2DLod(uNoise, p * 2.7 + 0.37, 0.0).g * 0.35;
    return 1.0 - min(1.0, uCloud * 1.8) * smoothstep(0.5, 0.78, c);
  }
  void main() {`).replace("vec3 radiance = sunLight * shadow", "vec3 radiance = sunLight * shadow * hazeLight(pos)")
const SUN_UNIFORM = `
#ifndef SUN_UNIFORM
#define SUN_UNIFORM
uniform vec3 uSun;
#endif
`
const uniformsFirst = (body) => "uniform vec3 material_diffuse;\n" + body

function noiseTexture(device) {
  const n = 256, data = new Uint8Array(n * n * 4)
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const layer = (cells) => {
    const g = Array.from({ length: cells * cells }, rnd), s = (t) => t * t * (3 - 2 * t)
    return (x, y) => {
      const fx = (x / n) * cells, fy = (y / n) * cells, i = Math.floor(fx), j = Math.floor(fy), u = s(fx - i), v = s(fy - j), at = (a, b) => g[(b % cells) * cells + (a % cells)]
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
    }
  }
  for (let c = 0; c < 3; c++) {
    const o = [4, 9, 19, 41, 83].map((k) => layer(k + c))
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) data[(y * n + x) * 4 + c] = 255 * Math.min(1, Math.max(0, (o[0](x, y) * 0.4 + o[1](x, y) * 0.27 + o[2](x, y) * 0.17 + o[3](x, y) * 0.1 + o[4](x, y) * 0.06 - 0.5) * 1.7 + 0.5))
  }
  return texture(device, n, n, data)
}
export function texture(device, width, height, data, options = {}) {
  const t = new pc.Texture(device, { width, height, format: options.srgb ? pc.PIXELFORMAT_SRGBA8 : pc.PIXELFORMAT_RGBA8, mipmaps: true, anisotropy: Math.min(device.maxAnisotropy || 8, mode.half ? 8 : 16), flipY: false, addressU: pc.ADDRESS_REPEAT, addressV: pc.ADDRESS_REPEAT, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, ...options })
  if (data instanceof Uint8Array) { const p = t.lock(); p.set(data); t.unlock() } else {
    // Straight to the graphics card; the decoded picture is not needed after that.
    t.setSource(data); t.releaseSourceAfterUpload = true; t.upload()
    if (data instanceof HTMLCanvasElement && options.once) { t._levels[0] = null; data.width = data.height = 0 }
  }
  return t
}
export async function loadTexture(device, url, srgb = false, options = {}) {
  return take(async () => {
    const r = await fetch(fit(url))
    if (!r.ok) throw new Error(`${url}: ${r.status}`)
    let bitmap = await createImageBitmap(await r.blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" })
    if (mode.half && bitmap.height > 128) {
      const whole = bitmap
      bitmap = await createImageBitmap(whole, { resizeWidth: whole.width / 2, resizeHeight: whole.height / 2, resizeQuality: "high", premultiplyAlpha: "none", colorSpaceConversion: "none" })
      whole.close()
    }
    return texture(device, bitmap.width, bitmap.height, bitmap, { srgb, ...options })
  })
}

// Every city material in style v2 (STYLE-v2.md section 3): [shared group, sRGB tint times the vertex colour, pattern].
// Groups: @solid casts shadows, @trim is small detail (near shadows, ends at 170 m), @ground casts none.
// Patterns: 0 wash only, 1 cobbles, 2 setts, 3 slabs, 4 window.
export const PAINT_KINDS = {
  plaster: ["@solid", 0xfff7ec, 0], sculpt: ["@solid", 0xf3ead8, 0], stone: ["@solid", 0xf0e4d2, 0], masonry: ["@solid", 0xe2d8c8, 0],
  slabbed: ["@solid", 0xf4ecdc, 0], concrete: ["@solid", 0xd8d4cc, 0], tiles: ["@solid", 0xd0623e, 0], slate: ["@solid", 0xc9d0d4, 0],
  wood: ["@solid", 0xffffff, 0], timber: ["@solid", 0xe0a878, 0], sheet: ["@solid", 0xffffff, 0], copper: ["@solid", 0xffffff, 0],
  window: ["@solid", 0xffffff, 4],
  paint: ["@trim", 0xffffff, 0], metal: ["@trim", 0xffffff, 0], cloth: ["@trim", 0xffffff, 0], gold: ["@trim", 0xffffff, 0], bronze: ["@trim", 0xffffff, 0],
  asphalt: ["@ground", 0x6e6c72, 0], cobble: ["@ground", 0x9c9186, 1], setts: ["@ground", 0x958b82, 2], slabs: ["@ground", 0xbdb09c, 3],
  grass: ["@ground", 0xa3b866, 0], gravel: ["@ground", 0xc4b190, 0],
}
export const srgb = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255]
const linear = (h, k = 1) => srgb(h).map((v) => Math.pow(v, 2.2) * k)
// Palettes per time of day (STYLE-v2.md section 2). Light colours are linear and scaled to the scene's exposure.
export const PALETTES = {
  morning: { key: 0xffe6d0, shade: 0x7f93b8, bounce: 0xc9a586, top: 0x6e93c4, low: 0xf4d2be, glow: 0xffe6c8, lit: 0xfff3e6, dark: 0xc7b9c2, warm: 0xebcdb6, cool: 0xaeb8d0, under: 0x3b4660, over: 0xfff1de },
  day: { key: 0xffebcc, shade: 0x7189ae, bounce: 0xc29a70, top: 0x4f86be, low: 0xefddba, glow: 0xfff0c8, lit: 0xfff6e4, dark: 0xc6c3c6, warm: 0xe9d2ae, cool: 0xaebbcb, under: 0x3a4a5e, over: 0xfff4dc },
  evening: { key: 0xffc489, shade: 0x5e5e92, bounce: 0xb9805e, top: 0x3f4c88, low: 0xf5a56c, glow: 0xffc27a, lit: 0xffd2a0, dark: 0xa9809a, warm: 0xefa57e, cool: 0x8b7fa8, under: 0x3a3458, over: 0xffe0b8 },
}
export const TOD = (() => { const t = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("tod"); return PALETTES[t] ? t : "day" })()
export const PALETTE = PALETTES[TOD]
// Linear light: sky and haze share one scale so that the haze ends exactly in the sky.
const SKY = 1.75
export function paletteUniforms(p = PALETTE) {
  return { uShade: linear(p.shade, 3.0), uBounce: linear(p.bounce, 1.1), uSkyTop: linear(p.top, SKY), uSkyLow: linear(p.low, SKY), uGlow: linear(p.glow, SKY * 0.9), uHazeWarm: linear(p.warm, SKY), uHazeCool: linear(p.cool, SKY), uCloudLit: linear(p.lit, SKY * 1.05), uCloudDark: linear(p.dark, SKY * 0.85) }
}
// Average brightness of the old source textures; interiors still use it to keep their colours.
const LEVEL = { plaster: 0.86, granite: 0.5, wood: 0.42, stone: 0.5, travertine: 0.6, oak: 0.6, concrete: 0.6, parquet: 0.6 }
// Materials that are not in the city merge but keep a flat colour of their own: [tint, wash].
const OWN = { bark: [0x6b5444, 0.12] }

export class Materials {
  constructor(app, quality) {
    this.app = app
    this.device = app.graphicsDevice
    this.quality = quality
    this.map = new Map()
    const scope = this.device.scope
    scope.resolve("uSun").setValue(SUN)
    scope.resolve("uTime").setValue(0)
    scope.resolve("uNoise").setValue(this.noise = noiseTexture(this.device))
    for (const [k, v] of Object.entries(paletteUniforms())) scope.resolve(k).setValue(v)
    scope.resolve("uBands").setValue([35, 110, 230, 480])
    const chunks = pc.ShaderChunks.get(this.device, pc.SHADERLANGUAGE_GLSL), set = chunks.set.bind(chunks)
    chunks.set = (name, code) => set(name, name === "volumetricFogPS" ? cloudyHaze(code) : code) // the engine registers it late
    // One lighting look for every lit material (STYLE-v2.md): banded sun, palette shade and bounce, no specular.
    set("fogPS", FOG)
    set("shadowSoftPS", SHADOW)
    set("ambientModifierPS", INDIRECT)
    set("lightDiffuseLambertPS", BANDS)
    set("combinePS", COMBINE)
    scope.resolve("uRoomGlow").setValue([0, 0, 0, 0])
    scope.resolve("uLineRadius").setValue(0.00065)
    scope.resolve("uEye").setValue([0, 0, 0])
    scope.resolve("uCloud").setValue(0.38)
    scope.resolve("uShot").setValue(0); scope.resolve("uWithin").setValue(0); scope.resolve("uWithinSun").setValue(0)
  }
  async load(base, progress = () => {}) {
    const d = this.device
    this.tex = {}
    // Style v2 has no photo maps: only the leaf cut-out is loaded. The load bar still counts the 20 steps it had.
    this.tex.leaf = await loadTexture(d, `${base}/leaf.webp`, true)
    for (let i = 0; i < 20; i++) progress()
    for (const [name, [group, tint, pattern]] of Object.entries(PAINT_KINDS)) this.map.set(name, this.flat(srgb(tint), { pattern, name }))
    for (const [name, [tint, wash]] of Object.entries(OWN)) this.map.set(name, this.flat(srgb(tint), { wash, name }))
    for (const group of ["@solid", "@trim", "@ground"]) this.map.set(group, this.flat([1, 1, 1], { name: group, window: group === "@solid" }))
    this.map.set("thin", this.thin(this.flat([1, 1, 1], { wash: 0 })))
    this.map.set("lamp", this.plain({ emissive: [4.3, 3.4, 2.2] }))
    this.map.set("glass", this.glass())
    this.map.set("pane", this.pane())
    this.map.set("leaf", this.leaves(false))
    this.map.set("tree", this.leaves(true))
    this.map.set("water", this.water())
  }
  base() {
    const m = new pc.StandardMaterial()
    m.useMetalness = true
    m.metalness = 0
    m.diffuseVertexColor = true
    m.vertexColorGamma = true
    m.diffuse.set(1, 1, 1)
    m.gloss = 0.2
    m.enableGGXSpecular = false
    m.useFog = true
    return m
  }
  chunk(m, name, code) { m.getShaderChunks(pc.SHADERLANGUAGE_GLSL).set(name, code); m.shaderChunksVersion = pc.CHUNKAPI_2_8 ?? "2.8" }
  // Flat paint: colour, wash strength, pattern (see PAINT); window: merged meshes may hold painted windows.
  flat(color, { wash = 0.12, pattern = 0, window = false, name } = {}) {
    const m = this.base()
    if (name) m.name = name
    m.diffuse.set(...color)
    if (window || pattern === 4) {
      m.emissiveMap = this.noise // never read: it only makes the engine hand over the texture coordinates
      this.chunk(m, "emissivePS", "void getEmission() { dEmission = vec3(0.0); }\n")
    }
    this.chunk(m, "diffusePS", uniformsFirst((window || pattern === 4 ? "#define PAINT_WINDOW\n" : "") + PAINT))
    m.setParameter("uPaint", [wash, pattern])
    m.update()
    return m
  }
  plain({ emissive } = {}) {
    const m = this.base()
    if (emissive) m.emissive.set(...emissive)
    this.chunk(m, "diffusePS", uniformsFirst(PAINT)); m.setParameter("uPaint", [0.08, 0])
    m.update()
    return m
  }
  // Panes: dark rooms with curtains behind a mirror of the sky; every pane is tilted slightly so reflections break up.
  glass() {
    const m = this.base()
    m.emissiveMap = this.noise // never read: it only makes the engine hand over the texture coordinates
    this.chunk(m, "diffusePS", uniformsFirst(`
float roomHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 dRoomLight; // emissive map of the room: what shines by itself, whatever the light in the street
vec3 roomTint(float h) { vec3 t = 0.5 + 0.27 * cos(6.2832 * (h + vec3(0.0, 0.33, 0.67))); t.g = max(t.g, 0.88 * min(t.r, t.b)); return t; } // paints people buy: no violet, nothing loud
void getAlbedo() {
  // The room behind the pane, found by following the line of sight into a box. Every house has a number of its own
  // (vUv0.x, with the height of the floor in the fraction; vUv0.y: metres along the front), and from it come the size
  // of its rooms, walls, floors, lamps, furniture and goods.
  vec3 c = saturate(vVertexColor.rgb), n = normalize(dVertexNormalW), t = vec3(n.z, 0.0, -n.x), ray = -dViewDirW;
  bool shop = c.b > 0.95, known = vUv0.x > 1.5;
  float kind = floor(c.r * 8.0), S = known ? floor(vUv0.x) : 7.0, base = known ? fract(vUv0.x) * 64.0 - 4.0 : shop ? c.g * 2.0 : floor((vPositionW.y - 3.7) / 3.6) * 3.6 + 3.7;
  #define OWN(k) roomHash(vec2(S, k))
  float a1 = OWN(1.0), a2 = OWN(2.0), a3 = OWN(3.0), a4 = OWN(4.0), a5 = OWN(5.0), a6 = OWN(6.0);
  vec3 size = shop ? vec3((kind == 2.0 ? 4.2 : 3.2) + 1.8 * a1, 3.4 + 0.5 * a2, 2.8 + 2.6 * a3) : vec3(2.9 + 1.7 * a1, 2.8 + 0.4 * a2, 2.6 + 1.6 * a3);
  vec2 q = vec2(known ? vUv0.y : dot(vPositionW, t), vPositionW.y - base); float cell = floor(q.x / size.x);
  vec2 p = vec2(q.x - cell * size.x, clamp(q.y, 0.0, size.y - 0.01));
  vec3 d = vec3(dot(ray, t), ray.y, max(dot(ray, -n), 0.05));
  vec3 far = vec3(((d.x > 0.0 ? size.x : 0.0) - p.x) / (d.x > 0.0 ? max(d.x, 1e-3) : min(d.x, -1e-3)), ((d.y > 0.0 ? size.y : 0.0) - p.y) / (d.y > 0.0 ? max(d.y, 1e-3) : min(d.y, -1e-3)), size.z / d.z);
  float k = min(far.x, min(far.y, far.z)), id = roomHash(vec2(cell + S * 1.7, floor(base + 0.5) + 3.0)), id2 = fract(id * 57.31);
  vec3 h = vec3(p, 0.0) + d * k;
  bool cafe = kind == 2.0, wear = kind == 3.0, desk = kind == 4.0, white = kind == 5.0, salon = kind == 6.0, shut = kind == 7.0;
  vec3 tone = shop ? (cafe ? vec3(0.34, 0.21, 0.12) : wear ? vec3(0.42, 0.39, 0.35) : desk ? vec3(0.46, 0.47, 0.48) : white ? vec3(0.62, 0.62, 0.6) : salon ? vec3(0.5, 0.46, 0.43) : vec3(0.36, 0.33, 0.28)) : vec3(0.5, 0.46, 0.4);
  // The colour the owner has chosen, and what hangs on or covers the wall.
  float grey = dot(tone, vec3(0.33)), choice = shop ? a4 : fract(a4 + id2);
  tone = mix(tone, grey * (0.45 + 1.1 * roomTint(choice)), shop ? (white ? 0.2 : 0.45) : 0.3);
  if (shop && a5 > 0.8) tone *= 0.55;
  vec3 plain = tone; float light = 0.0, along = k == far.z ? h.x : h.z;
  if (k == far.y) {
    if (d.y > 0.0) {
      tone = plain * 0.35 + (shop ? 0.24 : 0.3);
      vec2 g = h.xz; float sort = floor(a6 * 3.0);
      if (shop && !shut) light = sort == 0.0 ? smoothstep(0.24, 0.06, length(fract(vec2(g.x / (0.9 + 0.5 * a1), g.y / 1.0)) - 0.5))
        : sort == 1.0 ? step(abs(fract(g.x / (1.3 + a2)) - 0.5), 0.045) * step(0.12, fract(g.y / 1.5))
        : step(abs(fract(g.x / 1.8) - 0.5), 0.17) * step(abs(fract(g.y / 1.8) - 0.5), 0.17) * 0.55;
    } else {
      // Boards, chequered tiles, large slabs or plain stone.
      float sort = floor(a5 * 4.0); vec2 g = h.xz; vec3 wood = mix(vec3(0.2, 0.12, 0.07), vec3(0.4, 0.29, 0.18), a3);
      tone = sort == 0.0 || !shop && sort != 1.0 ? wood * (0.75 + 0.5 * roomHash(vec2(floor(g.x / 0.14), floor(g.y / 1.1 + 3.0 * roomHash(vec2(floor(g.x / 0.14), S))))))
        : sort == 1.0 ? mix(vec3(0.1), vec3(0.5, 0.48, 0.44), mod(floor(g.x / 0.4) + floor(g.y / 0.4), 2.0))
        : vec3(0.36, 0.34, 0.31) * (sort == 2.0 ? 0.85 + 0.15 * step(0.03, min(fract(g.x / 0.6), fract(g.y / 0.6))) : 1.0);
    }
  } else {
    float cover = floor(a2 * 5.0);
    if (cover == 0.0) tone *= h.y < 1.1 ? 0.5 : 1.0; // panelling up to the waist
    else if (cover == 1.0) tone *= 0.8 + 0.2 * step(0.5, fract(along / 0.24)); // stripes
    else if (cover == 2.0) { vec2 b = vec2(along / 0.26 + 0.5 * mod(floor(h.y / 0.09), 2.0), h.y / 0.09); tone *= 0.65 + 0.35 * step(0.08, fract(b.x)) * step(0.16, fract(b.y)) * (0.75 + 0.25 * roomHash(floor(b))); } // brick
    else if (cover == 3.0 && k == far.z) tone = roomTint(a4 + 0.4) * grey * 1.1; // one wall in another colour
    if (shop && !shut) {
      float w = (kind == 1.0 ? 0.05 : cafe ? 0.09 : wear ? 0.075 : white ? 0.13 : 0.24) * (0.8 + 0.6 * a3), tall = (wear ? 1.25 : white ? 0.34 : 0.42) * (0.85 + 0.35 * a1);
      float row = (h.y - (cafe ? 1.15 : 0.1)) / tall, bay = 0.9 + 0.7 * a6;
      vec2 item = vec2(floor(along / w), floor(row));
      float r1 = roomHash(item + id * 31.0), r2 = roomHash(item + 1.3 + S), r3 = roomHash(item + 2.9), top = wear ? 0.62 + 0.25 * r2 : cafe ? 0.72 : 0.45 + 0.42 * roomHash(item + 7.7), gap = fract(along / w), up = fract(row);
      vec3 goods = mix(vec3(0.1 + 0.45 * r1), mix(vec3(r1, r2, r3), roomTint(a1 + 0.25 * r1), 0.5) * 0.6, wear ? 0.55 : 0.6);
      if (cafe) goods = mix(vec3(0.05, 0.1, 0.05), mix(vec3(0.32, 0.12, 0.05), roomTint(a1) * 0.3, 0.4), r1) * (up > 0.5 ? smoothstep(0.42, 0.3, abs(gap - 0.5)) * 0.6 + 0.4 : 1.0);
      if (white) goods = mix(vec3(0.75), goods, 0.55);
      bool rack = row > 0.0 && h.y < (cafe ? 2.35 : 2.1 + 0.6 * a5) && !(cafe && k != far.z) && (a4 < 0.55 || k == far.z || cafe) && roomHash(vec2(floor(along / bay), S + (k == far.z ? 0.0 : 5.0))) > 0.08;
      if (desk || salon) {
        // Posters, or mirrors over a counter.
        float step_ = 1.0 + 0.7 * a1, u = fract(along / step_), low = salon ? 0.95 : 0.9 + 0.5 * a3; bool frame = u > 0.14 && u < 0.86 && h.y > low && h.y < 2.0 + 0.4 * a6;
        if (frame) tone = salon ? vec3(0.62, 0.64, 0.66) * (0.7 + 0.3 * h.y / 2.2) : mix(roomTint(a5 + 0.3 * floor(along / step_)) * 0.35, roomTint(a5 + 0.45 + 0.2 * floor(along / step_)) * 0.75, clamp((h.y - low) + 0.5 * roomHash(vec2(floor(along / step_), id)) - 0.3, 0.0, 1.0));
        else if (h.y < 0.9) tone *= 0.55;
      } else if (rack) tone = up < 0.05 || fract(along / bay) < 0.03 ? plain * 1.25 : up < top && gap > (kind == 1.0 ? 0.06 : 0.14) ? goods : plain * 0.6;
    } else if (!shop) {
      // A flat: a door, a cupboard or bookcase, pictures.
      float place = fract(id * 13.7) * (size.x - 1.2), x = along - place;
      if (k == far.z && id2 < 0.35 && x > 0.0 && x < 0.95 && h.y < 2.1) tone = vec3(0.62, 0.59, 0.53) * (x < 0.07 || x > 0.88 || h.y > 2.02 ? 0.7 : 1.0);
      else if (id2 > 0.35 && id2 < 0.75 && x > 0.0 && x < 1.3 && h.y < 1.9) { vec2 b = vec2(floor(x / 0.05), floor(h.y / 0.36)); tone = fract(h.y / 0.36) < 0.08 || x < 0.04 || x > 1.26 ? vec3(0.22, 0.14, 0.08) : roomTint(roomHash(b + S)) * 0.3 * (0.4 + 0.6 * roomHash(b + 4.0)); }
      else { vec2 b = vec2(abs(fract((along + place) / 1.7) - 0.5) * 1.7, abs(h.y - 1.65)); if (b.x < 0.36 && b.y < 0.27) tone = b.x > 0.32 || b.y > 0.23 ? vec3(0.16, 0.1, 0.05) : roomTint(id2 + h.y * 0.35) * 0.5; }
    }
  }
  // What stands half way into the room: tables and lamps, a counter, or a lamp over the table of a flat.
  float kz = size.z * (cafe ? 0.35 + 0.2 * a5 : 0.3 + 0.15 * a5) / d.z; vec3 m = vec3(p, 0.0) + d * kz;
  if (kz < k && m.y > 0.0) {
    if (shop && !shut && !desk && !salon) {
      float gapx = 1.2 + 0.8 * a6, s = (fract(m.x / gapx) - 0.5) * gapx, hang = 1.75 + 0.45 * a3;
      if (cafe && (abs(m.y - 0.74) < 0.02 && abs(s) < 0.36 || m.y < 0.74 && abs(s) < 0.022 || m.y < 0.9 && abs(abs(s) - 0.5) < 0.026)) { tone = mix(vec3(0.12, 0.07, 0.04), roomTint(a4) * 0.12, 0.5); light = 0.0; k = kz; }
      else if (cafe && length(vec2(s, m.y - hang)) < 0.07 + 0.05 * a2) { light = 1.0; k = kz; }
      else if (cafe && abs(s) < 0.008 && m.y > hang) { tone = vec3(0.03); light = 0.0; k = kz; }
      else if (!cafe && id > 0.35 && m.y < 1.0 && m.x > 0.5 + a1 && m.x < 2.2 + a1) { tone = m.y > 0.95 ? vec3(0.5) : mix(wear || white ? vec3(0.45, 0.43, 0.4) : vec3(0.24, 0.17, 0.11), roomTint(a5) * 0.4, 0.45); light = 0.0; k = kz; }
    } else if (!shop) {
      vec2 b = vec2(m.x - size.x * (0.35 + 0.3 * id2), size.y - m.y);
      if (abs(b.x) < 0.01 && b.y < 0.6 || b.y > 0.6 && b.y < 0.84 && abs(b.x) < 0.08 + (b.y - 0.6) * (0.4 + 0.5 * a6)) { tone = mix(vec3(0.6, 0.55, 0.45), roomTint(a5) * 0.6, 0.4); k = kz; }
    }
    h = vec3(p, 0.0) + d * k;
  }
  tone = tone * (shop ? (shut ? 0.16 : cafe ? 0.7 : 0.55) : 0.26) * exp(-h.z * (shop ? 0.14 : 0.35));
  // Curtains: each household has its own cloth, drawn differently in every room.
  float drawn = shop ? 0.0 : smoothstep(0.18, 0.55, c.r) * step(0.32, fract(q.x * 0.31 + c.g * 7.0)), blind = shop || a6 < 0.72 ? 0.0 : step(0.55, id2) * step(size.y * (0.35 + 0.4 * id), q.y);
  float fold = 0.82 + 0.18 * sin(q.x * (30.0 + 26.0 * a1) + sin(q.y * 1.3) * 1.5);
  vec3 cloth = mix(c, dot(c, vec3(0.33)) * (0.55 + 0.9 * roomTint(a5)), 0.35 * a3);
  dAlbedo = mix(tone, cloth * fold * 0.55, drawn);
  if (blind > 0.0) dAlbedo = vec3(0.42, 0.4, 0.36) * (0.7 + 0.3 * step(0.25, fract(q.y / 0.05)));
  // Lamps over the shelves, their light on the goods, and now and then a lit room upstairs.
  vec3 lamp = cafe ? vec3(1.5, 0.92, 0.45) : wear || salon ? vec3(1.15, 1.0, 0.8) : vec3(1.05, 1.03, 0.98);
  lamp *= mix(vec3(1.0), vec3(1.12, 0.96, 0.76), a2); if (!shop) lamp = vec3(1.35, 0.9, 0.5);
  float lit = shop ? (shut ? 0.0 : (0.65 + 0.6 * exp(-abs(h.y - 2.4) * 0.9)) * (0.85 + 0.4 * a3) * (cafe ? 1.5 : 1.0)) : step(0.88, id) * 2.4;
  dRoomLight = lamp * (light * 4.5 + dAlbedo * lit); dAlbedo *= shop ? 0.4 : 0.8; // the sun hardly reaches the back of a shop
}`))
    // A faint painted sky in the pane instead of a mirror (STYLE-v2.md rule 3).
    this.chunk(m, "emissivePS", `${AIR}
void getEmission() { vec3 r = reflect(-dViewDirW, dNormalW); dEmission = dRoomLight + skyColor(normalize(vec3(r.x, abs(r.y) + 0.05, r.z))) * 0.05; }\n`)
    this.chunk(m, "normalMapPS", `
void getNormal() {
  vec2 cell = floor(vec2((vPositionW.x + vPositionW.z) * 1.15, vPositionW.y * 0.8));
  vec3 r = fract(sin(vec3(dot(cell, vec2(12.9, 78.2)), dot(cell, vec2(39.3, 11.1)), dot(cell, vec2(73.1, 52.2)))) * 43758.5) - 0.5;
  dNormalW = normalize(dVertexNormalW + r * 0.035);
}`)
    m.update()
    return m
  }
  // Painted water: a flat teal, the sky colour in the ripples' slopes and a few hard light flecks.
  water() {
    const m = this.base()
    m.diffuseVertexColor = false
    m.diffuse.set(...srgb(0x3f7f86))
    this.chunk(m, "normalMapPS", `
uniform float uTime;
void getNormal() {
  vec2 p = vPositionW.xz, n = vec2(0.0);
  for (int i = 0; i < 5; i++) { float a = float(i) * 1.9 + 0.4, k = 3.0 + float(i) * 2.7; vec2 d = vec2(cos(a), sin(a)); n += d * cos(dot(p, d) * k + uTime * (1.4 + float(i) * 0.6)) * 0.035; }
  dNormalW = normalize(vec3(n.x, 1.0, n.y));
}`)
    this.chunk(m, "emissivePS", `
${AIR}
void getEmission() {
  float k = 0.06 + 0.5 * pow(1.0 - saturate(dot(dNormalW, dViewDirW)), 3.0);
  vec3 r = reflect(-dViewDirW, dNormalW);
  float fleck = smoothstep(0.93, 0.95, dot(r, uSun));
  dEmission = skyColor(normalize(vec3(r.x, abs(r.y), r.z))) * k * 0.35 + vec3(0.81, 0.9, 0.87) * fleck * 0.6;
}`)
    m.update()
    return m
  }
  // Surfaces inside buildings. Their light is stored in the corners of the mesh (see rooms.js), so they cost next to
  // nothing; pattern: what makes a floor or a wall, written for q, the place on the surface in metres. sun: sunbeams
  // that fall in through the windows are added by the real sun.
  room(name, { set, metres = 2, pattern = "", turn = 0, sun = false, back = false, relief = 0 } = {}) {
    if (this.map.has(name)) return this.map.get(name)
    const m = new pc.StandardMaterial(), t = set && this.tex[`${set}_diff`]
    m.name = name; m.diffuse.set(sun ? 6.5 : 0, sun ? 6.5 : 0, sun ? 6.5 : 0); m.specular.set(0, 0, 0); m.useMetalness = false
    m.emissive.set(1, 1, 1); m.emissiveVertexColor = true; m.vertexColorGamma = true; if (sun) m.diffuseVertexColor = true
    m.useSkybox = false; m.useLighting = sun; m.useFog = false; m.gloss = 0.2; if (back) m.cull = pc.CULLFACE_NONE
    if (sun) this.chunk(m, "ambientModifierPS", "vec3 modifyAmbient(vec3 ambient, vec3 n) { return vec3(0.0); }\nfloat getReflectionOcclusion() { return 0.0; }\n")
    if (sun) this.chunk(m, "lightDiffuseLambertPS", "uniform float uWithinSun;\nfloat getLightDiffuse(vec3 n, vec3 v, vec3 l) { return max(dot(n, -l), 0.0) * mix(0.16, 1.0, uWithinSun); }\n")
    this.chunk(m, "emissivePS", uniformsFirst(`
uniform sampler2D uRoomMap;
uniform sampler2D uRoomNor;
uniform float uTime;
uniform float uWithin; // 1 inside, 0 for somebody who looks in from the daylight
uniform vec4 uRoom;
uniform vec3 uEye;
float roomHash1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float seam(float x, float w) { float d = abs(fract(x + 0.5) - 0.5), a = max(fwidth(x), 1e-4); return smoothstep(w + a, w, d) * clamp(w / a, 0.25, 1.0); }
void getEmission() {
  vec3 at = vPositionW, n = normalize(cross(dFdx(at), dFdy(at))), view = normalize(at - uEye), c = saturate(vVertexColor.rgb) * 3.0;
  if (dot(n, view) > 0.0) n = -n;
  float turn = floor(atan(n.z, n.x) * 150.0 + 0.5) / 150.0; // steady although n is measured on the screen
  vec2 g = vec2(at.x * uRoom.z + at.z * uRoom.w, at.z * uRoom.z - at.x * uRoom.w);
  vec2 q = abs(n.y) > 0.6 ? g : vec2(dot(at.xz, vec2(-sin(turn), cos(turn))), at.y);
  ${t ? "vec3 tex = texture2D(uRoomMap, q * uRoom.x).rgb; c *= tex * uRoom.y;" : ""}
  vec3 bump = vec3(0.0, 0.0, 1.0);
  ${t && relief ? `bump = texture2D(uRoomNor, q * uRoom.x).xyz * 2.0 - 1.0; c *= 1.0 + ${relief.toFixed(2)} * (bump.x * 0.5 + bump.y * 0.8);` : ""}
  ${pattern}
  dEmission = c * mix(0.4, 1.5, uWithin);
}`))
    if (t) m.setParameter("uRoomMap", t)
    if (t && relief) m.setParameter("uRoomNor", this.tex[`${set}_nor`])
    m.setParameter("uRoom", [1 / metres, 1 / (LEVEL[set] || 1) ** 2.2, Math.cos(turn), Math.sin(turn)])
    m.update(); this.map.set(name, m); return m
  }
  // Clear glass one can look through: balustrades, shelters.
  pane() {
    const m = this.base(); m.gloss = 0.96; m.reflectivity = 0.6; m.opacity = 0.16; m.blendType = pc.BLEND_NORMAL; m.depthWrite = false; m.cull = pc.CULLFACE_NONE; m.opacityFadesSpecular = false; m.update()
    return m
  }
  printed(name, canvas, { lit = 0, vertex = 0, cut = false } = {}) {
    const m = this.base(), t = texture(this.device, canvas.width, canvas.height, canvas, { srgb: true, once: true })
    if (lit || vertex) { const k = lit || vertex; m.diffuse.set(0, 0, 0); m.diffuseVertexColor = false; m.emissiveMap = t; m.emissive.set(k, k, k); m.emissiveVertexColor = !!vertex; m.useLighting = m.useSkybox = m.useFog = false } else { m.diffuseMap = t; m.gloss = 0.7 }
    if (cut) { m.opacityMap = t; m.opacityMapChannel = "a"; m.alphaTest = 0.5; m.alphaToCoverage = true }
    m.update(); this.map.set(name, m); return m
  }
  town(map) { this.device.scope.resolve("uTown").setValue(texture(this.device, map.w, map.h, map.data, { mipmaps: false, minFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE, once: true })) }
  signs(canvas) {
    const m = this.base()
    m.diffuseMap = texture(this.device, canvas.width, canvas.height, canvas, { srgb: true, once: true })
    m.gloss = 0.6
    // Emissive map: the pale parts of a sign, letters or light box, are lit from behind. Taken from the same picture.
    m.emissiveMap = m.diffuseMap; m.emissive.set(1, 1, 1); m.diffuse.set(0.6, 0.6, 0.6)
    this.chunk(m, "emissivePS", "void getEmission() { float k = dot(dAlbedo, vec3(0.3, 0.59, 0.11)); dEmission = dAlbedo * (0.2 + 1.3 * smoothstep(0.12, 0.42, k)); }\n")
    m.update()
    this.map.set("sign", m)
  }
  leaves(tree) {
    const m = this.base()
    m.name = "leaves"
    m.diffuseMap = this.tex.leaf
    m.opacityMap = this.tex.leaf
    m.opacityMapChannel = "a"
    m.diffuseMapTiling = m.opacityMapTiling = new pc.Vec2(0.125, 1)
    // Let partial mip coverage reach MSAA. A single-sample target still needs a cutout.
    m.alphaTest = mode.half ? 0.36 : 0.14
    m.alphaToCoverage = true
    m.cull = pc.CULLFACE_NONE
    m.twoSidedLighting = false
    // Foliage in two flat greens (STYLE-v2.md): the cut-out keeps the shape, its picture only picks light or dark leaf.
    m.diffuse.set(...srgb(0x7a9446))
    this.chunk(m, "diffusePS", uniformsFirst(`
void getAlbedo() {
  dAlbedo = material_diffuse.rgb;
  #ifdef STD_DIFFUSE_VERTEX
    dAlbedo *= saturate(vVertexColor.rgb) * 1.6;
  #endif
  vec3 c = {STD_DIFFUSE_TEXTURE_DECODE}(texture2DBias({STD_DIFFUSE_TEXTURE_NAME}, {STD_DIFFUSE_TEXTURE_UV}, 1.5)).rgb;
  dAlbedo *= mix(0.78, 1.08, smoothstep(0.1, 0.2, dot(c, vec3(0.3, 0.6, 0.1))));
}`))
    if (tree) this.sway(m)
    m.update()
    return m
  }
  // Wires and railings never get thinner than about a pixel, so they stay whole lines in the distance.
  thin(m, radius = 0.006, cap = 0.062) {
    this.chunk(m, "normalVS", `
      uniform vec3 uEye;
      uniform float uLineRadius;
      ${pc.ShaderChunks.get(this.device, pc.SHADERLANGUAGE_GLSL).get("normalVS").replace("return normalize(dNormalMatrix * localNormal);", `
        vec3 n = normalize(dNormalMatrix * localNormal);
        gl_Position = matrix_viewProjection * vec4(dPositionW + n * clamp(distance(dPositionW, uEye) * uLineRadius - ${radius}, 0.0, ${cap}), 1.0);
        return n;`)}`)
    m.update()
    return m
  }
  sway(m) {
    this.chunk(m, "transformVS", pc.ShaderChunks.get(this.device, pc.SHADERLANGUAGE_GLSL).get("transformVS").replace("return posW;", `
      vec3 root = modelMatrix[3].xyz;
      float lift = max(posW.y - root.y - 1.5, 0.0), t = uTime + dot(root.xz, vec2(0.13, 0.07));
      posW.x += (sin(t * 0.9) * 0.012 + sin(t * 2.3 + posW.z * 1.7 + posW.y) * 0.010) * lift;
      posW.z += (cos(t * 0.7) * 0.010 + sin(t * 2.9 + posW.x * 1.9 + posW.y * 1.3) * 0.010) * lift;
      return posW;`).replace("vec4 evalWorldPosition", "uniform float uTime;\nvec4 evalWorldPosition"))
  }
  get(name) { const m = this.map.get(name); if (!m) throw new Error("No material " + name); return m }
  // The parts of the character and pedestrians. Style v2: colour maps only, read at a coarse level so that clothes and
  // faces become flat shapes of colour; the shared banded light, and a warm rim of key light on the silhouette.
  async person(base, name, hero, hair = true) {
    const d = this.device, t = {}, clamp = { addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE }
    await Promise.all(["body", "head"].map(async (p) => { t[p] = await loadTexture(d, `${base}/${name}_${p}.webp`, true) }).concat(!hair ? [] : [loadTexture(d, `${base}/${name}_hair.webp`, true, clamp).then((x) => (t.hair = x))]))
    const FLAT = (bias) => uniformsFirst(`
void getAlbedo() {
  dAlbedo = material_diffuse.rgb * {STD_DIFFUSE_TEXTURE_DECODE}(texture2DBias({STD_DIFFUSE_TEXTURE_NAME}, {STD_DIFFUSE_TEXTURE_UV}, ${bias})).{STD_DIFFUSE_TEXTURE_CHANNEL};
}`)
    const RIM = `
uniform vec3 uRim;
vec3 combineColor(vec3 albedo, vec3 sheenSpecularity, float clearcoatSpecularity) {
  float rim = smoothstep(0.55, 0.8, 1.0 - max(dot(dViewDirW, litArgs_worldNormal), 0.0)) * (0.5 + 0.5 * max(dot(litArgs_worldNormal, uSun), 0.0));
  return albedo * (dDiffuseLight + uRim * rim);
}`
    const make = (part) => {
      const m = this.base()
      m.diffuseVertexColor = false
      m.name = part
      m.diffuseMap = t[part]
      if (part === "hair") {
        m.opacityMap = t.hair
        m.opacityMapChannel = "a"
        m.alphaTest = 0.35
        m.alphaToCoverage = true
        m.cull = pc.CULLFACE_NONE
      }
      // Films hold a white board under a face in the shade: people get a little more of the light from the sky.
      this.chunk(m, "ambientModifierPS", INDIRECT.replace("return mix((sky + glow)", "return 1.12 * mix((sky + glow)"))
      this.chunk(m, "combinePS", SUN_UNIFORM + RIM)
      // The scans are bright; in the sun skin has to keep its colour instead of burning out.
      if (part === "head") m.diffuse = hero ? new pc.Color(0.93, 0.91, 0.9) : new pc.Color(0.86, 0.83, 0.815)
      this.chunk(m, "diffusePS", part === "body" && !hero ? uniformsFirst(TONE.replace("{STD_TEXTURE_BIAS}", "2.5")) : FLAT(part === "head" ? 1.5 : 2.5))
      if (part === "body" && !hero) m.setParameter("uTone", [1, 1, 1, 0])
      m.setParameter("uRim", PALETTE.rimLight || linear(PALETTE.key, 0.6))
      m.update()
      return m
    }
    return { body: make("body"), head: make("head"), opacity: make("hair") }
  }
}