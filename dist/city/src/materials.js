// Materials, atmosphere and shader hooks. Everything the light touches is defined here.
import * as pc from "../lib/playcanvas.min.mjs"
import { fit, take, mode } from "./device.js"

import { SUN } from "./sun.js"
import { AREA } from "./bounce.js"
export { SUN }

// Air: haze that is warm towards the sun and cool away from it, thicker near the ground.
export const AIR = `
#ifndef AIR_GLSL
#define AIR_GLSL
uniform vec3 uSun;
uniform float uHaze;
vec3 airColor(vec3 dir) {
  float s = max(dot(normalize(vec3(dir.x, dir.y * 0.6, dir.z)), uSun), 0.0);
  vec3 c = mix(vec3(0.50, 0.57, 0.66), vec3(0.80, 0.77, 0.72), smoothstep(0.0, 1.0, s * 0.5 + 0.5 * dot(normalize(dir.xz + 1e-5), normalize(uSun.xz)) + 0.1));
  // Beams between the clouds: they all run together in the sun, so they depend only on the angle around it.
  vec3 side = normalize(cross(uSun, vec3(0.0, 1.0, 0.0))), up = cross(side, uSun);
  float a = atan(dot(dir, up), dot(dir, side)), beam = sin(a * 9.0 + 0.7) * sin(a * 14.0 + 2.1) + 0.5 * sin(a * 31.0) * sin(a * 23.0 + 1.0);
  return c + vec3(1.25, 1.06, 0.84) * (0.42 * pow(s, 6.0) * (1.0 + 0.55 * beam * (1.0 - smoothstep(0.97, 1.0, s))) + 0.7 * pow(s, 40.0));
}
float airAmount(vec3 from, vec3 to) {
  vec3 d = to - from;
  float len = length(d), k = 0.022, y0 = max(from.y, 0.0) * k, dy = d.y * k;
  float h = exp(-y0) * (abs(dy) < 1e-3 ? 1.0 : (1.0 - exp(-dy)) / dy);
  return 1.0 - exp(-pow(max(len - 6.0, 0.0) * uHaze * h, 1.12));
}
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
  return mix(color, airColor(normalize(dir)) * dBlendModeFogFactor, airAmount(view_position, vPositionW));
}
`
// Light that has bounced around the town. For walls and paving it was traced beforehand (tools/light) and is read from
// one picture: BAKED surfaces carry their place in it as a second pair of coordinates, the ground is a map from above.
// Everything that moves or stands on the ground takes the light of the paving under it. The rest falls back to an
// estimate: the sky as far as the houses leave it free (bounce.js) and the glow of sunlit ground.
const INDIRECT = `
uniform sampler2D uTown;
uniform sampler2D uLight;
uniform vec4 uGround; // corner of the ground map in metres, points per metre, margin
uniform vec4 uLightSize; // points of the picture, extent of the ground map in metres (x, z)
uniform vec4 uRoomGlow; // light inside the building the player is in, and how much of it there is
float dOpen = 1.0;
const vec3 SKY_UP = vec3(0.80, 0.86, 0.94);
vec3 stored(vec2 at) { vec3 c = texture2DLod(uLight, at, 0.0).rgb; c *= c * 2.4; return mix(vec3(dot(c, vec3(0.25, 0.65, 0.1))), c, 0.75); }
vec3 modifyAmbient(vec3 ambient, vec3 n) {
  vec2 at = (vPositionW.xz + n.xz * 4.0 - vec2(${AREA.x.toFixed(1)}, ${AREA.z.toFixed(1)})) / vec2(${AREA.w.toFixed(1)}, ${AREA.h.toFixed(1)});
  vec4 town = texture2DLod(uTown, at, 0.0);
  float y = max(vPositionW.y, 0.0), in_ = town.a * uRoomGlow.a;
  vec3 found = vec3(0.0); float known = 0.0;
  #ifdef BAKED
  if (vUv1.x > 0.0) {
    // The planes were traced as if they were flat; ledges and grain get their light from above and below.
    found = stored(vUv1) * (1.0 + 0.62 * n.y); known = 1.0;
    dOpen = clamp(dot(found, vec3(0.7)), 0.08, 1.0);
  }
  #endif
  if (known < 0.5) {
    float close = max(town.r * 31.9 - y, 0.0), wide = max(town.g * 31.9 - y, 0.0), open = 1.0 / (1.0 + pow(wide * 0.11, 1.35) + pow(close * 0.06, 1.5));
    float ground = 0.5 - 0.5 * n.y, low = exp(-y * 0.16);
    dOpen = mix(1.0, open, 0.85);
    found = SKY_UP * mix(1.0, open, 0.9) * (1.0 - 0.6 * ground) + vec3(0.92, 0.80, 0.66) * (town.b * (0.05 + ground) * (0.25 + 0.75 * low) * 0.95);
    vec2 g = (vPositionW.xz - uGround.xy);
    float near = (1.0 - smoothstep(2.2, 4.5, y)) * step(0.0, min(min(g.x, g.y), min(uLightSize.z - g.x, uLightSize.w - g.y)));
    if (near > 0.0) {
      vec3 paving = stored(vec2(g.y, g.x) * uGround.z / uLightSize.xy + uGround.w / uLightSize.xy);
      #ifdef BAKED
        bool floor_ = dVertexNormalW.y > 0.6;
      #else
        bool floor_ = false;
      #endif
      vec3 here = floor_ ? paving * (1.0 + 0.6 * (n.y - 1.0)) : paving * (1.0 - 0.78 * ground) + vec3(0.42, 0.36, 0.29) * town.b * ground;
      found = mix(found, here, near); dOpen = mix(dOpen, clamp(dot(paving, vec3(0.5)), 0.08, 1.0), near);
    }
  }
  dOpen = mix(dOpen, 0.25, in_);
  return mix(found, 1.35 * uRoomGlow.rgb * (0.72 + 0.28 * n.y), in_);
}
float getReflectionOcclusion() { return dOpen; }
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
  #ifndef THIN
  float towards = dot(dVertexNormalW, uSun);
  #ifdef FLAT
  // Walls and paving: where the sun only grazes them the shadow map cannot tell rough from shaded and draws a raster.
  float graze = smoothstep(0.0, 0.13, towards); if (graze <= 0.0) return 0.0;
  #else
  if (towards < -0.32) return 0.0; // turned away from the sun: no need to look for shadows
  #endif
  #endif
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
  #ifdef FLAT
  lit *= graze;
  #endif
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
// Large-scale variation hides tiling; walls pick up grime near the pavement and rain streaks below ledges.
const WEATHER = `
uniform sampler2D uNoise;
uniform vec4 uWeather; // variation, grime, streaks, wetness
void getAlbedo() {
  dAlbedo = material_diffuse.rgb;
  #ifdef STD_DIFFUSE_TEXTURE
    vec3 albedoTexture = {STD_DIFFUSE_TEXTURE_DECODE}(texture2DBias({STD_DIFFUSE_TEXTURE_NAME}, {STD_DIFFUSE_TEXTURE_UV}, {STD_TEXTURE_BIAS})).{STD_DIFFUSE_TEXTURE_CHANNEL};
    dAlbedo *= albedoTexture;
  #endif
  #ifdef STD_DIFFUSE_VERTEX
    dAlbedo *= saturate(vVertexColor.{STD_DIFFUSE_VERTEX_CHANNEL});
  #endif
  vec3 wn = abs(dVertexNormalW);
  #ifdef STD_DIFFUSE_TEXTURE
    dAlbedo *= 0.9 + 0.2 * texture2D(uNoise, {STD_DIFFUSE_TEXTURE_UV} * 5.3).g;
  #endif
  vec2 flat_ = wn.y > 0.6 ? vPositionW.xz : vec2(vPositionW.x + vPositionW.z, vPositionW.y);
  float a = texture2D(uNoise, flat_ * 0.021).r, b = texture2D(uNoise, flat_ * 0.137).g;
  dAlbedo *= 1.0 + uWeather.x * ((a - 0.5) * 1.1 + (b - 0.5) * 0.6);
  if (wn.y < 0.4) {
    float streak = texture2D(uNoise, vec2((vPositionW.x + vPositionW.z) * 0.33, vPositionW.y * 0.018)).b;
    float low = exp(-max(vPositionW.y, 0.0) * 1.7) * (0.55 + 0.9 * b);
    dAlbedo *= mix(vec3(1.0), vec3(0.50, 0.45, 0.39), clamp(low * uWeather.y + smoothstep(0.56, 0.85, streak) * uWeather.z, 0.0, 0.85));
  } else {
    float worn = texture2D(uNoise, flat_ * 0.06).b;
    dAlbedo *= mix(vec3(1.0), vec3(0.80, 0.77, 0.73), smoothstep(0.55, 0.8, worn) * uWeather.y);
  }
}
`
// Roughness: the scanned map, broken up by the same noise as the colour. Hands and rain polish some places, dust dulls others.
const ROUGH = (code) => code.replace("void getGlossiness() {", "uniform sampler2D uNoise;\nvoid getGlossiness() {").replace("dGlossiness += 0.0000001;", `
  vec2 gp = abs(dVertexNormalW.y) > 0.6 ? vPositionW.xz : vec2(vPositionW.x + vPositionW.z, vPositionW.y);
  dGlossiness = clamp(dGlossiness * (0.72 + 0.62 * texture2D(uNoise, gp * 0.093 + 0.3).r) + 0.16 * (texture2D(uNoise, gp * 0.61).g - 0.5), 0.02, 0.98);`)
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
  const t = new pc.Texture(device, { width, height, format: options.srgb ? pc.PIXELFORMAT_SRGBA8 : pc.PIXELFORMAT_RGBA8, mipmaps: true, anisotropy: 8, flipY: false, addressU: pc.ADDRESS_REPEAT, addressV: pc.ADDRESS_REPEAT, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, ...options })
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

// name: [texture set, metres per repeat, bumpiness, gloss scale, [variation, grime, streaks, wet], tint]
const SETS = {
  asphalt: ["asphalt", 5.5, 0.7, 0.85, [0.35, 0.4, 0, 0], [1.12, 1.1, 1.1]],
  slabs: ["setts", 3, 1, 0.85, [0.4, 0.45, 0, 0], [1.43, 1.37, 1.33]],
  cobble: ["cobble", 2.4, 1, 0.8, [0.35, 0.5, 0, 0], [0.94, 0.96, 1]],
  setts: ["cobble", 2.4, 1, 0.8, [0.35, 0.5, 0, 0], [0.96, 0.96, 0.98]],
  grass: ["grass", 2.2, 0.8, 0.5, [0.7, 0.3, 0, 0], [0.58, 0.68, 0.54]],
  gravel: ["plaster", 1.3, 1, 0.4, [0.35, 0.45, 0, 0], [0.8, 0.77, 0.68]],
  sculpt: ["plaster", 0.9, 0.7, 0.75, [0.3, 0.35, 0.15, 0], [1, 1, 1]],
  tiles: ["tiles", 2.3, 1, 0.7, [0.6, 0.4, 0.2, 0], [1.05, 0.95, 0.9]],
  slate: ["slate", 2, 1, 0.8, [0.4, 0.4, 0, 0], [1, 1, 1]],
  plaster: ["plaster", 3.2, 0.55, 0.45, [0.2, 0.5, 0.2, 0], [0.94, 1.01, 1.06]], // the scan is warm, the paint on it should not be
  stone: ["granite", 1.8, 0.5, 0.8, [0.4, 0.6, 0.35, 0], [1, 1, 1]],
  masonry: ["stone", 3, 0.7, 0.6, [0.4, 0.6, 0.4, 0], [0.92, 0.98, 1.2]],
  wood: ["wood", 1.6, 0.6, 0.9, [0.2, 0.4, 0, 0], [1, 1, 1]],
  slabbed: ["travertine", 2.4, 0.9, 0.7, [0.25, 0.4, 0.22, 0], [1, 1, 1]],
  timber: ["oak", 2.2, 0.8, 0.75, [0.25, 0.25, 0.12, 0], [1, 1, 1]],
  concrete: ["concrete", 3.4, 1, 0.6, [0.4, 0.55, 0.45, 0], [1, 1, 1]],
  bark: ["bark", 1.2, 1, 0.5, [0.2, 0.2, 0, 0], [1, 1, 1]],
}
// Average brightness of the source textures, so façade colours come out as specified.
const LEVEL = { plaster: 0.86, granite: 0.5, wood: 0.42, stone: 0.5, travertine: 0.6, oak: 0.6, concrete: 0.6, parquet: 0.6 }
// Joints and grain that belong to a surface; p: place on it in metres.
const JOINTS = {
  slabbed: "vec2 s = p / vec2(1.2, 0.6); s.x += 0.5 * mod(floor(s.y), 2.0); vec2 d = abs(fract(s + 0.5) - 0.5) * vec2(1.2, 0.6), e = max(fwidth(p), 1e-4) + 0.004; dAlbedo *= (0.9 + 0.2 * fract(sin(dot(floor(s), vec2(12.9, 78.2))) * 43758.5)) * (1.0 - 0.55 * max(smoothstep(e.x, 0.0, d.x) * min(1.0, 0.012 / e.x), smoothstep(e.y, 0.0, d.y) * min(1.0, 0.012 / e.y)));",
}

export class Materials {
  constructor(app, quality) {
    this.app = app
    this.device = app.graphicsDevice
    this.quality = quality
    this.map = new Map()
    const scope = this.device.scope
    scope.resolve("uSun").setValue(SUN)
    scope.resolve("uHaze").setValue(0.0014)
    scope.resolve("uTime").setValue(0)
    scope.resolve("uNoise").setValue(this.noise = noiseTexture(this.device))
    pc.ShaderChunks.get(this.device, pc.SHADERLANGUAGE_GLSL).set("fogPS", FOG)
    const chunks = pc.ShaderChunks.get(this.device, pc.SHADERLANGUAGE_GLSL), set = chunks.set.bind(chunks)
    chunks.set = (name, code) => set(name, name === "volumetricFogPS" ? cloudyHaze(code) : code) // the engine registers it late
    set("shadowSoftPS", SHADOW)
    set("ambientModifierPS", INDIRECT)
    scope.resolve("uRoomGlow").setValue([0, 0, 0, 0])
    scope.resolve("uEye").setValue([0, 0, 0])
    scope.resolve("uCloud").setValue(0.38)
    scope.resolve("uShot").setValue(0); scope.resolve("uWithin").setValue(0); scope.resolve("uWithinSun").setValue(0)
  }
  async load(base, progress = () => {}) {
    const names = [...new Set(Object.values(SETS).map((s) => s[0])), "parquet"], d = this.device
    this.tex = {}
    const jobs = names.flatMap((n) => [["diff", true], ["nor", false], ["arm", false]].map(async ([k, srgb]) => { this.tex[`${n}_${k}`] = await loadTexture(d, `${base}/${n}_${k}.webp`, srgb); progress() }))
    jobs.push(loadTexture(d, `${base}/leaf.webp`, true).then((t) => { this.tex.leaf = t; progress() }))
    await Promise.all(jobs)
    for (const [name, s] of Object.entries(SETS)) this.map.set(name, this.surface(name, ...s))
    this.map.set("paint", this.plain({ gloss: 0.55, weather: [0.1, 0.4, 0.25, 0] }))
    this.map.set("metal", this.plain({ gloss: 0.62, metalness: 0.25, weather: [0.25, 0.2, 0, 0] }))
    this.map.set("thin", this.thin(this.plain({ gloss: 0.5, metalness: 0.2, weather: [0.25, 0.2, 0, 0] })))
    this.map.set("copper", this.plain({ gloss: 0.35, weather: [0.5, 0, 0.75, 0] }))
    this.map.set("sheet", this.plain({ gloss: 0.45, metalness: 0.1, weather: [0.6, 0, 0.4, 0] }))
    this.map.set("gold", this.plain({ gloss: 0.8, metalness: 1, weather: [0.05, 0, 0, 0] }))
    this.map.set("bronze", this.plain({ gloss: 0.6, metalness: 0.7, weather: [0.5, 0, 0.3, 0] }))
    this.map.set("cloth", this.plain({ gloss: 0.12, weather: [0.1, 0, 0, 0] }))
    this.map.set("lamp", this.plain({ gloss: 0.7, emissive: [4.3, 3.4, 2.2] }))
    this.map.set("glass", this.glass())
    this.map.set("window", this.windows())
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
    m.occludeSpecular = pc.SPECOCC_GLOSSDEPENDENT
    m.enableGGXSpecular = false
    m.useFog = true
    return m
  }
  chunk(m, name, code) { m.getShaderChunks(pc.SHADERLANGUAGE_GLSL).set(name, code); m.shaderChunksVersion = pc.CHUNKAPI_2_8 ?? "2.8" }
  // Asks the engine for the second pair of coordinates; the picture itself is the same for all, see light().
  baked(m, slot = "emissiveMap") {
    m[slot] = this.noise; m[slot + "Uv"] = 1
    if (slot === "aoMap") this.chunk(m, "aoPS", "void getAO() { dAo = 1.0; }\n"); else this.chunk(m, "emissivePS", "void getEmission() { dEmission = vec3(0.0); }\n")
    this.chunk(m, "ambientModifierPS", "#define BAKED\n" + INDIRECT)
    this.chunk(m, "shadowSoftPS", "#define FLAT\n" + SHADOW)
  }
  async light(url, { size, ground: [x, z, k, pad] }) {
    const t = await loadTexture(this.device, url, false, { mipmaps: false, minFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE }), set = (n, v) => this.device.scope.resolve(n).setValue(v)
    set("uLight", t); set("uGround", [x, z, k, pad]); set("uLightSize", [...size, 470, 980])
  }
  weather(m, w, more) { this.chunk(m, "diffusePS", uniformsFirst(more ? WEATHER.replace(/\}\s*$/, `  vec2 p = wn.y > 0.6 ? vPositionW.xz : vec2(dot(vPositionW.xz, normalize(vec2(-dVertexNormalW.z, dVertexNormalW.x) + 1e-5)), vPositionW.y);\n  ${more}\n}`) : WEATHER)); m.setParameter("uWeather", w) }
  surface(name, set, metres, bump, gloss, weather, tint) {
    const m = this.base(), k = 1 / metres, g = 1 / (LEVEL[set] || 1)
    m.name = name
    m.diffuse.set(...tint.map((v) => Math.min(2.4, Math.pow(g, 1) * v)))
    for (const [slot, key] of [["diffuseMap", "diff"], ["normalMap", "nor"], ["glossMap", "arm"], ["aoMap", "arm"]]) { m[slot] = this.tex[`${set}_${key}`]; m[slot + "Tiling"] = new pc.Vec2(set === "travertine" ? k / 4 : k, k) }
    m.glossMapChannel = "g"
    m.aoMapChannel = "r"
    m.bumpiness = bump
    m.gloss = gloss
    this.weather(m, weather, JOINTS[name])
    this.chunk(m, "glossPS", ROUGH(pc.ShaderChunks.get(this.device, pc.SHADERLANGUAGE_GLSL).get("glossPS")))
    this.baked(m)
    m.update()
    return m
  }
  plain({ gloss = 0.5, metalness = 0, weather, emissive }) {
    const m = this.base()
    m.gloss = gloss
    m.metalness = metalness
    m.lean = true
    if (emissive) m.emissive.set(...emissive); else this.baked(m)
    if (weather) this.weather(m, weather)
    m.update()
    return m
  }
  // Panes: dark rooms with curtains behind a mirror of the sky; every pane is tilted slightly so reflections break up.
  glass() {
    const m = this.base()
    m.emissiveMap = this.noise // never read: it only makes the engine hand over the texture coordinates
    m.gloss = 0.97
    m.metalness = 0
    m.reflectivity = 1.35
    this.baked(m, "aoMap")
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
  if (vUv0.x < -0.5) { // lead glass of the church: small panes, each a little different, before a dark nave
    vec2 g = vUv0 / vec2(0.17, 0.21), e = fract(g), a = fwidth(g); float id = roomHash(floor(g)), near = 1.0 - smoothstep(0.15, 0.5, max(a.x, a.y));
    float lead = max(smoothstep(0.07, 0.03, min(e.x, 1.0 - e.x)), smoothstep(0.06, 0.025, min(e.y, 1.0 - e.y)));
    vec3 pane = mix(vec3(0.05, 0.058, 0.062), mix(vec3(0.075, 0.085, 0.07), vec3(0.09, 0.07, 0.045), step(0.72, id)), near * (0.35 + 0.65 * id));
    dAlbedo = mix(pane, vec3(0.025), lead * near); dRoomLight = vec3(0.0);
  }
}`))
    this.chunk(m, "emissivePS", "void getEmission() { dEmission = dRoomLight; }\n")
    this.chunk(m, "normalMapPS", `
void getNormal() {
  vec2 cell = floor(vec2((vPositionW.x + vPositionW.z) * 1.15, vPositionW.y * 0.8));
  vec3 r = fract(sin(vec3(dot(cell, vec2(12.9, 78.2)), dot(cell, vec2(39.3, 11.1)), dot(cell, vec2(73.1, 52.2)))) * 43758.5) - 0.5;
  dNormalW = normalize(dVertexNormalW + r * 0.035);
}`)
    m.update()
    return m
  }
  // Distant and side windows in one quad.
  windows() {
    const c = document.createElement("canvas")
    c.width = 128; c.height = 192
    const g = c.getContext("2d")
    g.fillStyle = "#d8d2c4"; g.fillRect(0, 0, 128, 192)
    g.fillStyle = "#e9e5da"; g.fillRect(8, 8, 112, 172)
    const sky = g.createLinearGradient(0, 0, 60, 192)
    sky.addColorStop(0, "#66727d"); sky.addColorStop(0.5, "#2c3238"); sky.addColorStop(1, "#1d2023")
    g.fillStyle = sky
    for (const [x, y, w, h] of [[16, 16, 44, 44], [68, 16, 44, 44], [16, 68, 44, 104], [68, 68, 44, 104]]) g.fillRect(x, y, w, h)
    g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(8, 8, 112, 7); g.fillRect(0, 180, 128, 3)
    const m = this.base()
    m.diffuseMap = texture(this.device, 128, 192, c, { srgb: true })
    m.gloss = 0.8
    this.weather(m, [0.1, 0, 0.2, 0])
    m.update()
    return m
  }
  water() {
    const m = this.base()
    m.diffuseVertexColor = false
    m.diffuse.set(0.1, 0.17, 0.16)
    m.gloss = 0.94
    m.reflectivity = 1.2
    this.chunk(m, "normalMapPS", `
uniform float uTime;
void getNormal() {
  vec2 p = vPositionW.xz, n = vec2(0.0);
  for (int i = 0; i < 5; i++) { float a = float(i) * 1.9 + 0.4, k = 3.0 + float(i) * 2.7; vec2 d = vec2(cos(a), sin(a)); n += d * cos(dot(p, d) * k + uTime * (1.4 + float(i) * 0.6)) * 0.035; }
  dNormalW = normalize(vec3(n.x, 1.0, n.y));
}`)
    // Sky seen in the surface: brighter the flatter you look.
    this.chunk(m, "emissivePS", `
void getEmission() {
  float k = 0.04 + 0.96 * pow(1.0 - saturate(dot(dNormalW, dViewDirW)), 4.0);
  vec3 r = reflect(-dViewDirW, dNormalW);
  dEmission = mix(vec3(0.95, 0.9, 0.82), vec3(0.32, 0.52, 0.85), saturate(r.y * 1.6)) * k * 0.55;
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
    m.alphaTest = 0.42
    m.alphaToCoverage = true
    m.cull = pc.CULLFACE_NONE
    m.gloss = 0.14
    m.twoSidedLighting = false
    this.chunk(m, "shadowSoftPS", "#define THIN\n" + SHADOW)
    // Light shines through leaves when they hang between the viewer and the sun.
    this.chunk(m, "lightDiffuseLambertPS", `
float getLightDiffuse(vec3 worldNormal, vec3 viewDir, vec3 lightDirNorm) {
  float d = dot(worldNormal, -lightDirNorm);
  float through = pow(max(dot(viewDir, lightDirNorm), 0.0), 3.0);
  return max(d * 0.72 + 0.28, 0.0) * 0.85 + through * 0.9;
}`)
    if (tree) this.sway(m)
    m.update()
    return m
  }
  // Wires and railings never get thinner than about a pixel, so they stay whole lines in the distance.
  thin(m, least = 0.00055) {
    this.chunk(m, "normalVS", `
      uniform vec3 uEye;
      ${pc.ShaderChunks.get(this.device, pc.SHADERLANGUAGE_GLSL).get("normalVS").replace("return normalize(dNormalMatrix * localNormal);", `
        vec3 n = normalize(dNormalMatrix * localNormal);
        gl_Position = matrix_viewProjection * vec4(dPositionW + n * clamp(distance(dPositionW, uEye) * ${least} - 0.006, 0.0, 0.05), 1.0);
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
  // The parts of the character and pedestrians.
  async person(base, name, hero, hair = true) {
    const d = this.device, t = {}, clamp = { addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE }
    await Promise.all(["body", "head"].flatMap((p) => [["", true], ["_n", false], ["_g", false]].map(async ([s, srgb]) => { t[p + s] = await loadTexture(d, `${base}/${name}_${p}${s}.webp`, srgb) })).concat(!hair ? [] : [loadTexture(d, `${base}/${name}_hair.webp`, true, clamp).then((x) => (t.hair = x))]))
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
        m.gloss = 0.45
        // Two shifted highlights along the strands, as light does on real hair.
        this.chunk(m, "lightDiffuseLambertPS", `
float getLightDiffuse(vec3 n, vec3 v, vec3 l) {
  vec3 strand = normalize(cross(n, cross(vec3(0.0, 1.0, 0.0), n)) + n * 0.1);
  vec3 h = normalize(v - l);
  float s = sqrt(max(0.0, 1.0 - pow(dot(strand, h), 2.0)));
  return max(dot(n, -l) * 0.75 + 0.25, 0.0) * 0.9 + 1.4 * pow(s, 60.0) + 1.0 * pow(s, 14.0) * 0.35 + 0.8 * pow(max(dot(v, l), 0.0), 4.0);
}`)
      } else {
        m.normalMap = t[part + "_n"]
        m.glossMap = t[part + "_g"]
        m.glossMapChannel = "r"
        m.gloss = 1
        m.bumpiness = part === "head" ? 0.85 : 1.1
      }
      // Films hold a white board under a face in the shade: people get a little more of the light from the sky.
      if (part !== "hair") this.chunk(m, "ambientModifierPS", INDIRECT.replace("return mix(found,", "return 1.12 * mix(found,"))
      if (part === "head") {
        // The scans are bright; in the evening sun skin has to keep its colour instead of burning out.
        m.diffuse = hero ? new pc.Color(0.93, 0.91, 0.9) : new pc.Color(0.86, 0.83, 0.815)
        // Skin: light bleeds past the terminator, red furthest.
        this.chunk(m, "lightDiffuseLambertPS", `
float getLightDiffuse(vec3 n, vec3 v, vec3 l) { return ${hero ? 1.1 : 0.98} * max((dot(n, -l) + 0.22) / 1.22, 0.0)
  + 0.55 * pow(max(dot(v, l), 0.0), 5.0) * pow(1.0 - max(dot(n, v), 0.0), 1.5); } // sun behind thin skin: ears, nostrils, fingers`)
        this.chunk(m, "combinePS", pc.ShaderChunks.get(d, pc.SHADERLANGUAGE_GLSL).get("combinePS").replace("ret += albedo * dDiffuseLight;", `
  float lum = dot(dDiffuseLight, vec3(0.33));
  float band = exp(-pow((lum - 0.75) * 1.5, 2.0));
  ret += albedo * dDiffuseLight * mix(vec3(1.0), vec3(1.16, 0.97, 0.92), band);
  float rim = pow(1.0 - max(dot(dViewDirW, litArgs_worldNormal), 0.0), 3.0);
  ret += albedo * vec3(1.0, 0.36, 0.22) * rim * lum * 0.45;`))
      }
      if (part === "body" && !hero) {
        this.chunk(m, "lightDiffuseLambertPS", "float getLightDiffuse(vec3 n, vec3 v, vec3 l) { return 0.98 * max(dot(n, -l), 0.0); }"); this.chunk(m, "diffusePS", uniformsFirst(TONE)); m.setParameter("uTone", [1, 1, 1, 0]) }
      if (part === "body" && hero) {
        // Woven cloth catches light at grazing angles.
        m.useSheen = true
        m.sheen.set(0.055, 0.055, 0.06)
        m.sheenGloss = 0.35
      }
      m.update()
      return m
    }
    return { body: make("body"), head: make("head"), opacity: make("hair") }
  }
}
