function effects(src, vertexShader, pass) {
  const rt = () =>
    own(
      new T.WebGLRenderTarget(1, 1, {
        depthBuffer: false,
        type: T.HalfFloatType,
      }),
    )
  const ping = rt(),
    pong = rt(),
    meter = [rt(), rt()],
    dust = rt()
  const material = (uniforms, body) =>
    own(
      new T.ShaderMaterial({
        uniforms,
        vertexShader,
        fragmentShader: "varying vec2 coord;\n" + body,
      }),
    )
  const pick = material(
    { hdr: { value: src.texture }, threshold: { value: 0 } },
    `
 uniform sampler2D hdr;uniform float threshold;
 void main(){
 vec4 c=texture2D(hdr,coord);
 float l=max(max(c.r,c.g),c.b);
 float factor=1.-smoothstep(.72,.93,c.a);
 gl_FragColor=vec4(c.rgb*factor*smoothstep(.72*threshold,threshold*1.35,l),1.);
 }`,
  )
  const blur = material(
    { img: { value: null }, stepUV: { value: new T.Vector2() } },
    `
 uniform sampler2D img;uniform vec2 stepUV;
 void main(){
 vec3 c=texture2D(img,coord).rgb*.227027;
 c+=.316216*(texture2D(img,coord+stepUV*1.384615).rgb+texture2D(img,coord-stepUV*1.384615).rgb);
 c+=.07027*(texture2D(img,coord+stepUV*3.230769).rgb+texture2D(img,coord-stepUV*3.230769).rgb);
 gl_FragColor=vec4(c,1.);}
 `,
  )
  const adapt = material(
    { hdr: { value: src.texture }, old: { value: null }, amount: { value: 1 } },
    `
 uniform sampler2D hdr,old;uniform float amount;
 void main(){
 float total=0.;
 for(int i=0;i<8;i++)for(int j=0;j<6;j++){
 vec2 uv=(vec2(float(i),float(j))+.5)/vec2(8.,6.);
 float Y=dot(texture2D(hdr,uv).rgb,vec3(.2126,.7152,.0722));
 total+=log(.01+(Y>=0.?min(Y,32.):.2));
 }
 float goal=clamp(.54/pow(exp(total/48.),.47),.78,1.43);
 gl_FragColor=vec4(mix(texture2D(old,vec2(.5)).r,goal,amount),0.,0.,1.);}
 `,
  )
  const output = material(
    {
      img: { value: null },
      bloom: { value: ping.texture },
      particles: { value: dust.texture },
      ae: { value: null },
      seed: { value: 0 },
    },
    `
 uniform sampler2D img,bloom,ae,particles;uniform float seed;
 void main(){
 vec4 puff=texture2D(particles,coord);
 vec3 c=texture2D(img,coord).rgb*(1.-puff.a)+puff.rgb+texture2D(bloom,coord).rgb*.105;
 vec2 r=coord-.5;
 c*=texture2D(ae,vec2(.5)).r*(1.-.24*dot(r,r));
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 float noise=fract(52.982*fract(dot(gl_FragCoord.xy+seed,vec2(.06711056,.00583715))));
 gl_FragColor.rgb+=(noise-.5)*.004;
 }`,
  )
  let flip = 0,
    first = true
  const spray = makeSpray(src)
  return (image, dt) => {
    let w = Math.ceil(src.width / 4),
      h = Math.ceil(src.height / 4)
    ping.setSize(w, h)
    pong.setSize(w, h)
    dust.setSize(w * 2, h * 2)
    pick.uniforms.threshold.value = tuning.bloomThreshold
    pass(pick, ping)
    blur.uniforms.img.value = ping.texture
    blur.uniforms.stepUV.value.set(1 / w, 0)
    pass(blur, pong)
    blur.uniforms.img.value = pong.texture
    blur.uniforms.stepUV.value.set(0, 1 / h)
    pass(blur, ping)
    adapt.uniforms.old.value = meter[1 - flip].texture
    adapt.uniforms.amount.value = first ? 1 : 1 - Math.exp(-dt * 1.5)
    pass(adapt, meter[flip])
    first = false
    spray(dust)
    output.uniforms.img.value = image
    output.uniforms.ae.value = meter[flip].texture
    output.uniforms.seed.value = clock % 50
    flip = 1 - flip
    renderer.toneMappingExposure = tuning.exposure
    pass(output, null)
  }
}
function makeSpray(src) {
  let fx = new T.Scene(),
    N = mobileGPU ? 95 : 240,
    geom = own(new T.BufferGeometry()),
    a = new Float32Array(N * 3)
  for (let i = 0; i < a.length; i++) a[i] = Math.random()
  geom.setAttribute("position", new T.BufferAttribute(a, 3))
  let mat = own(
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        depthTex: { value: src.depthTexture },
        sizePx: { value: new T.Vector2() },
        time: { value: 0 },
        speed: { value: 0 },
        kind: { value: 0 },
        intensity: { value: 0 },
      },
      vertexShader: `
 uniform float time,speed,kind,intensity;uniform vec2 sizePx;
 varying float fade,eyeZ;varying vec3 tint;
 void main(){
 float t=fract(position.x+time*(kind>2.5?3.5:1.75));
 float age=t*.5;
 vec3 p=vec3(-age*(speed*.79+position.y*1.3),age*(1.4+position.z*1.48)-4.9*age*age,(position.y-.5)*age*2.);
 vec4 view=modelViewMatrix*vec4(p,1.);
 eyeZ=-view.z;gl_Position=projectionMatrix*view;
 float width=kind<.5?.15:kind<1.5?.024:kind<2.5?.067:.018;
 gl_PointSize=clamp(width*(.5+t)*sizePx.y/max(eyeZ,.1),1.,48.);
 tint=kind<.5?vec3(.42,.29,.145):kind<1.5?vec3(.17,.13,.09):kind<2.5?vec3(.76,.87,.94):vec3(3.9,.7,.08);
 fade=(1.-t)*intensity*smoothstep(-.02,.04,p.y);
 }`,
      fragmentShader: `
 uniform sampler2D depthTex;uniform vec2 sizePx;varying float fade,eyeZ;varying vec3 tint;
 void main(){
 float depth=texture2D(depthTex,gl_FragCoord.xy/sizePx).r;
 float dist=.025*200./(200.-depth*(200.-.025));
 vec2 q=gl_PointCoord*2.-1.;
 gl_FragColor=vec4(tint,fade*smoothstep(.0,.13,dist-eyeZ)*pow(max(0.,1.-dot(q,q)),2.));
 }`,
    }),
  )
  let points = new T.Points(geom, mat)
  points.frustumCulled = false
  fx.add(points)
  return (target) => {
    let u = mat.uniforms,
      s = poseState
    u.time.value = clock
    u.speed.value = v
    u.sizePx.value.set(target.width, target.height)
    u.kind.value =
      brake > 0.8 && s.slip < -0.72 && v > 6 && tuning.wetnessFactor < 0.2
        ? 3
        : s.material === "gravel"
          ? 1
          : s.material === "wet"
            ? 2
            : 0
    u.intensity.value =
      (v / 10) *
      s.ground *
      (u.kind.value === 3
        ? 1
        : s.material === "wet"
          ? 0.43 * tuning.wetnessFactor
          : s.material === "asphalt"
            ? 0.017
            : 0.46)
    points.position.set(
      x - (skating ? 0.12 : physics.wheelbase / 2) * cos(yaw),
      roadHeight(x, z) + 0.02,
      z - (skating ? 0.12 : physics.wheelbase / 2) * sin(yaw),
    )
    points.rotation.y = -yaw
    renderer.setRenderTarget(target)
    renderer.setClearColor(0, 0)
    renderer.render(fx, camera)
  }
}
