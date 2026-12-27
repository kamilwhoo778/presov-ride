function temporal(r) {
  if (
    r.software ||
    !r.capabilities.isWebGL2 ||
    !r.extensions.has("EXT_color_buffer_float")
  )
    return null
  let src = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  })
  let history = [0, 1].map(
    () =>
      new T.WebGLRenderTarget(1, 1, {
        type: T.HalfFloatType,
        depthBuffer: false,
      }),
  )
  let ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    screen = new T.Scene(),
    size = new T.Vector2(),
    frame = 0,
    last = new T.Matrix4(),
    previous = new T.Matrix4(),
    lastView = -1,
    prevX = 0
  let U = {
    bikeCenter: { value: new T.Vector3() },
    current: { value: src.texture },
    zmap: { value: src.depthTexture },
    past: { value: null },
    pixel: { value: new T.Vector2() },
    inv: { value: new T.Matrix4() },
    prev: { value: last },
    motion: { value: new T.Matrix4() },
    trust: { value: 0 },
  }
  let vertexShader =
    "varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}"
  let resolve = new T.ShaderMaterial({
    uniforms: U,
    vertexShader,
    fragmentShader: `
 varying vec2 coord;
 uniform sampler2D current,zmap,past;
 uniform vec2 pixel;
 uniform mat4 inv,prev,motion;
 uniform float trust; uniform vec3 bikeCenter;
 void main(){
 float depth=texture2D(zmap,coord).x;
 vec4 point=inv*vec4(coord*2.-1.,depth*2.-1.,1.);
 point/=point.w;
 vec4 old=prev*(point.y>.017&&depth<.99999&&distance(point.xyz,bikeCenter)<1.55?motion*point:point);
 vec2 uv0=old.xy/max(.0001,old.w)*.5+.5;
 vec3 color=texture2D(current,coord).rgb,low=color,high=color;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
 vec3 adj=texture2D(current,coord+vec2(float(i),float(j))*pixel).rgb;
 low=min(low,adj);high=max(high,adj);}
 vec4 h=trust>0. && old.w>0.?texture2D(past,clamp(uv0,0.,1.)):vec4(color,0.);
 float blend=trust;
 if(any(lessThan(uv0,vec2(0.)))||any(greaterThan(uv0,vec2(1.)))||abs(h.a-old.w)>.04*max(1.,old.w))blend=0.;
 gl_FragColor=vec4(mix(color,clamp(h.rgb,low,high),blend),1./gl_FragCoord.w);
 gl_FragColor.a=1./max(.005,inv[2][3]*(depth*2.-1.)+inv[3][3]);
 }`,
  })
  let quad = new T.Mesh(new T.PlaneGeometry(2, 2), resolve)
  quad.frustumCulled = false
  screen.add(quad)
  function halton(n, b) {
    let s = 0,
      f = 1
    while (n) {
      f /= b
      s += f * (n % b)
      n = Math.floor(n / b)
    }
    return s - 0.5
  }
  const pass = (m, target) => {
    quad.material = m
    r.setRenderTarget(target)
    r.render(screen, ortho)
  }
  const post = effects(src, vertexShader, pass)
  cleaners.push(() => {
    for (let resource of [src, ...history, resolve, quad.geometry])
      resource.dispose()
  })
  return function (dt) {
    U.bikeCenter.value.copy(root.position)
    U.bikeCenter.value.y += 0.9
    r.getDrawingBufferSize(size)
    size.multiplyScalar(quality).floor().max(new T.Vector2(1, 1))
    if (src.width !== size.x || src.height !== size.y) {
      for (let t of [src, ...history]) t.setSize(size.x, size.y)
      frame = 0
      U.pixel.value.set(1 / size.x, 1 / size.y)
    }
    if (mode !== lastView || abs(x - prevX) > 5) frame = 0
    lastView = mode
    prevX = x
    let i = (frame % 16) + 1
    camera.setViewOffset(
      size.x,
      size.y,
      halton(i, 2),
      halton(i, 3),
      size.x,
      size.y,
    )
    r.setRenderTarget(src)
    r.render(scene, camera)
    let vp = new T.Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    )
    U.inv.value.copy(vp).invert()
    U.motion.value.copy(previous).multiply(root.matrixWorld.clone().invert())
    U.trust.value = frame ? (paused || v < 0.05 ? 0.89 : 0.68) : 0
    let target = history[frame % 2]
    U.past.value = history[(frame + 1) % 2].texture
    quad.material = resolve
    r.setRenderTarget(target)
    r.render(screen, ortho)
    post(target.texture, dt)
    last.copy(vp)
    previous.copy(root.matrixWorld)
    frame++
    camera.clearViewOffset()
  }
}
