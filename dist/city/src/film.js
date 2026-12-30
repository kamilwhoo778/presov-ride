// The colours of the picture: muted and hard-edged like film stock, neutral light, cold shade, a little grain.
import * as pc from "../lib/playcanvas.min.mjs"

export class Film extends pc.CameraFrameEffect {
  constructor(device) {
    super(device, "film", { slot: pc.COMPOSESLOT_LDR, glsl: `
      uniform vec4 uFilm; // grain, strength of the look, frame, unused
      float filmNoise(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      vec3 applyFilm(vec3 c, vec2 uv) {
        vec3 raw = c;
        float l = dot(c, vec3(0.25, 0.65, 0.1));
        // Yellows and greens are held back: old paving and plaster turn stone grey, leaves turn olive.
        float top = max(c.r, max(c.g, c.b)), low = min(c.r, min(c.g, c.b)), chroma = (top - low) / max(top, 0.05);
        float yellow = smoothstep(0.0, 0.35, (min(c.r, c.g) - c.b) / max(top, 0.05)) * (1.0 - smoothstep(0.25, 0.6, (c.r - c.g) / max(top, 0.05)));
        c = max(mix(vec3(l), c, 1.06 - 0.06 * yellow - 0.1 * smoothstep(0.5, 0.9, chroma)), 0.0);
        // Cold shade against neutral light.
        c *= mix(vec3(0.95, 0.99, 1.045), vec3(0.995, 1.0, 1.02), smoothstep(0.04, 0.55, l));
        // Film: deep but readable shadows, strong middle, highlights that roll off softly.
        c = clamp(c, 0.0, 1.0);
        // Mostly on brightness alone, so that paint in the shade does not turn darker and louder than it is.
        l = dot(c, vec3(0.25, 0.65, 0.1)); float k = 0.55 * (1.0 - 0.7 * smoothstep(0.55, 0.95, l));
        c = mix(mix(c, c * c * (3.0 - 2.0 * c), k), c * mix(1.0, l * (3.0 - 2.0 * l), k), 0.65);
        c = vec3(0.006, 0.008, 0.01) + 0.975 * c;
        c = mix(raw, c, uFilm.y);
        vec2 p = floor(gl_FragCoord.xy) + uFilm.z;
        float g = filmNoise(p) + filmNoise(p + 17.3) - 1.0, m = dot(c, vec3(0.3, 0.6, 0.1));
        return max(c + g * uFilm.x * (0.18 + 2.7 * m * (1.0 - m)), 0.0);
      }` })
    this.v = new Float32Array([0, 1, 0, 0]); this.n = 0 // no grain: the picture is meant to look painted (STYLE.md)
  }
  update() { this.v[2] = (this.n = (this.n + 1) % 61) * 3.7; this.setUniform("uFilm", this.v) }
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
