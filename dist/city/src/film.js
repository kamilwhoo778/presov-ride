// What a film camera adds to the picture: motion blur and grain. The rest (focus, vignette, colour fringes, light
// shafts) comes with the engine and is set up in render.js.
import * as pc from "../lib/playcanvas.min.mjs"

// Every pixel is smeared along the way it travelled since the last frame, as long as the shutter stayed open.
// The person or bicycle the camera follows moves with it and stays sharp.
export class MotionBlur extends pc.CameraFrameEffect {
  constructor(device) {
    super(device, "motionBlur", { slot: pc.COMPOSESLOT_SCENE, requires: ["depth"], glsl: `
      uniform mat4 uTravel;
      uniform vec4 uLens;    // tangents of half the view, shutter, longest streak
      uniform vec4 uSubject; // where the subject is on the screen, its half width there, its distance
      vec4 applyMotionBlur(vec4 scene, vec2 uv) {
        float far = min(getLinearScreenDepth(uv), 400.0);
        vec2 ndc = uv * 2.0 - 1.0;
        vec4 old = uTravel * vec4(ndc * uLens.xy * far, -far, 1.0);
        vec2 way = (uv - (old.xy / old.w * 0.5 + 0.5)) * uLens.z;
        vec2 off = (uv - uSubject.xy) / vec2(uSubject.z, uSubject.z * 2.6);
        float mine = (1.0 - smoothstep(0.75, 1.25, length(off))) * (1.0 - smoothstep(1.0, 1.8, abs(far - uSubject.w)));
        way *= (1.0 - mine) * smoothstep(0.7, 1.6, far);
        float l = length(way);
        way *= min(1.0, uLens.w / max(l, 1e-5));
        if (l < 0.0007) return scene;
        float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
        vec3 sum = scene.rgb;
        float all = 1.0;
        for (int i = 0; i < 10; i++) {
          vec2 at = uv + way * ((float(i) + 0.5 + n) / 10.0 - 0.5);
          // What stands in front and holds still does not bleed into the moving background.
          float w = getLinearScreenDepth(at) < far - 1.0 - far * 0.1 ? 0.08 : 1.0;
          sum += texture2DLod(sceneTexture, at, 0.0).rgb * w;
          all += w;
        }
        return vec4(sum / all, scene.a);
      }` })
    this.strength = 1; this.old = null; this.view = new pc.Mat4(); this.now = new pc.Mat4(); this.travel = new pc.Mat4()
    this.lens = new Float32Array(4); this.subject = new Float32Array([0.5, 0.5, 0.1, 1])
  }
  // Called once a frame, after the camera has been placed.
  shoot(entity, dt, subject) {
    const cam = entity.camera, p = cam.projectionMatrix.data, world = entity.getWorldTransform()
    this.view.copy(world).invert(); this.now.mul2(cam.projectionMatrix, this.view)
    const jump = this.last ? entity.getPosition().distance(this.last) : 99
    this.travel.mul2(this.old && jump < 3 ? this.old : this.now, world)
    this.lens[0] = 1 / p[0]; this.lens[1] = 1 / p[5]; this.lens[2] = this.strength * Math.min(1.2, 0.0145 / Math.max(dt, 0.004)); this.lens[3] = 0.035
    if (subject) {
      const v = this.now.transformVec4(new pc.Vec4(subject.x, subject.y + 0.95, subject.z, 1))
      this.subject.set([(v.x / v.w) * 0.5 + 0.5, (v.y / v.w) * 0.5 + 0.5, (0.75 * p[0]) / Math.max(v.w, 0.4) / 2 * 1.3, v.w])
    }
    this.setUniform("uTravel", this.travel.data); this.setUniform("uLens", this.lens); this.setUniform("uSubject", this.subject)
    this.old = (this.old || new pc.Mat4()).copy(this.now); this.last = (this.last || new pc.Vec3()).copy(entity.getPosition())
  }
}
// Fine grain, strongest in the mid tones, and a slight warm glow in the highlights with cool shadows.
export class Film extends pc.CameraFrameEffect {
  constructor(device) {
    super(device, "film", { slot: pc.COMPOSESLOT_LDR, glsl: `
      uniform vec4 uFilm; // grain, tone, frame, unused
      float filmNoise(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      vec3 applyFilm(vec3 c, vec2 uv) {
        float l = dot(c, vec3(0.3, 0.6, 0.1));
        c = mix(c, c * mix(vec3(0.94, 0.99, 1.08), vec3(1.035, 1.0, 0.955), smoothstep(0.05, 0.65, l)), uFilm.y);
        vec2 p = floor(gl_FragCoord.xy) + uFilm.z;
        float g = filmNoise(p) + filmNoise(p + 17.3) - 1.0;
        return max(c + g * uFilm.x * (0.35 + 0.65 * sqrt(max(l * (1.0 - l), 0.0)) * 2.0), 0.0);
      }` })
    this.v = new Float32Array([0.011, 0.6, 0, 0]); this.n = 0
  }
  update() { this.v[2] = (this.n = (this.n + 1) % 61) * 3.7; this.setUniform("uFilm", this.v) }
}
