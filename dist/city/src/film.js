// The colours of the picture (STYLE-v2.md rule 9): a gradient-ramp grade after tone mapping. Shadows lean to the
// palette's shade, highlights to its warm light, mid tones keep the colours of the houses. No grain.
import * as pc from "../lib/playcanvas.min.mjs"
import { PALETTE, srgb } from "./materials.js"

export class Film extends pc.CameraFrameEffect {
  constructor(device) {
    super(device, "film", { slot: pc.COMPOSESLOT_LDR, glsl: `
      uniform vec4 uFilm; // unused, strength of the look, unused, unused
      uniform vec3 uGradeLow;
      uniform vec3 uGradeHigh;
      vec3 applyFilm(vec3 c, vec2 uv) {
        vec3 raw = c;
        float l = dot(c, vec3(0.25, 0.65, 0.1));
        c = max(mix(vec3(l), c, 0.96), 0.0);
        c = mix(c, uGradeLow * (0.45 + 1.1 * l), (1.0 - smoothstep(0.0, 0.42, l)) * 0.38);
        c = mix(c, uGradeHigh * max(l, 0.8), smoothstep(0.72, 1.0, l) * 0.2);
        c = clamp(c, 0.0, 1.0);
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
        return mix(raw, c, uFilm.y);
      }` })
    this.v = new Float32Array([0, 1, 0, 0]); this.low = new Float32Array(srgb(PALETTE.under)); this.high = new Float32Array(srgb(PALETTE.over))
  }
  update() { this.setUniform("uFilm", this.v); this.setUniform("uGradeLow", this.low); this.setUniform("uGradeHigh", this.high) }
}
// Resolve diagonal steps and isolated highlights after MSAA, before tone mapping.
// Work in the existing compose pass so there is no history buffer or extra scene draw.
export class EdgeResolve extends pc.CameraFrameEffect {
  constructor(device) {
    super(device, "edgeResolve", { slot: pc.COMPOSESLOT_SCENE, glsl: `
      float edgeValue(vec3 c) {
        float y = max(dot(c, vec3(0.25, 0.65, 0.10)), 0.0);
        return sqrt(y / (1.0 + y));
      }
      vec4 applyEdgeResolve(vec4 scene, vec2 uv) {
        vec2 px = 1.0 / vec2(textureSize(sceneTexture, 0));
        vec3 n = texture2DLod(sceneTexture, uv + vec2(0.0, px.y), 0.0).rgb;
        vec3 s = texture2DLod(sceneTexture, uv - vec2(0.0, px.y), 0.0).rgb;
        vec3 e = texture2DLod(sceneTexture, uv + vec2(px.x, 0.0), 0.0).rgb;
        vec3 w = texture2DLod(sceneTexture, uv - vec2(px.x, 0.0), 0.0).rgb;
        vec4 l = vec4(edgeValue(n), edgeValue(s), edgeValue(e), edgeValue(w));
        float mid = edgeValue(scene.rgb);
        float lo = min(mid, min(min(l.x, l.y), min(l.z, l.w)));
        float hi = max(mid, max(max(l.x, l.y), max(l.z, l.w)));
        float span = hi - lo;
        float contrast = smoothstep(0.04, 0.14, span);
        if (contrast > 0.0) {
          vec2 slope = abs(l.xz - l.yw);
          float diagonal = min(slope.x, slope.y) / span;
          float peak = abs(mid - dot(l, vec4(0.25))) / span;
          float coverage = max(0.44 * diagonal, 0.5 * smoothstep(0.29, 0.82, peak));
          vec3 adjacent = min(0.25 * (n + s + e + w), scene.rgb * 2.0 + 0.28);
          scene.rgb = mix(scene.rgb, adjacent, coverage * contrast);
        }
        return scene;
      }` })
  }
}
