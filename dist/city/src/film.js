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
        c = max(mix(vec3(l), c, 0.9 - 0.34 * yellow - 0.24 * smoothstep(0.5, 0.9, chroma)), 0.0);
        // Cold shade against neutral light.
        c *= mix(vec3(0.88, 0.99, 1.09), vec3(1.01, 1.0, 0.985), smoothstep(0.04, 0.55, l));
        // Film: deep but readable shadows, strong middle, highlights that roll off softly.
        c = clamp(c, 0.0, 1.0);
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.62 * (1.0 - 0.85 * smoothstep(0.45, 0.85, l)));
        // Sunlit walls keep their colour and drawing: only lamps, the sun and glints come near white.
        float lit = dot(c, vec3(0.25, 0.65, 0.1)), held = lit < 0.6 ? lit : 0.6 + 0.4 * (1.0 - exp(-(lit - 0.6) * 1.55)) / 0.7;
        c = mix(vec3(held), c * held / max(lit, 1e-3), 1.0 + 0.35 * smoothstep(0.6, 0.95, lit));
        c = vec3(0.012, 0.014, 0.016) + 0.965 * c;
        c = mix(raw, c, uFilm.y);
        vec2 p = floor(gl_FragCoord.xy) + uFilm.z;
        float g = filmNoise(p) + filmNoise(p + 17.3) - 1.0, m = dot(c, vec3(0.3, 0.6, 0.1));
        return max(c + g * uFilm.x * (0.18 + 2.7 * m * (1.0 - m)), 0.0);
      }` })
    this.v = new Float32Array([0.026, 1, 0, 0]); this.n = 0
  }
  update() { this.v[2] = (this.n = (this.n + 1) % 61) * 3.7; this.setUniform("uFilm", this.v) }
}
