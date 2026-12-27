// Values are metres, degrees, seconds, or unitless ratios. All shading is linear.
const mobileGPU =
  matchMedia("(pointer:coarse)").matches || navigator.maxTouchPoints > 1
const tuning = (window.rideConfig = {
  sunElevation: 34,
  fogDensity: 0.012,
  exposure: 1.04,
  bloomThreshold: 1.65,
  motionBlurStrength: 0.45,
  wetnessFactor: 0.29,
  shadowDistances: [5, 12, 32],
  headlights: true,
  adaptive: true,
  reflections: !mobileGPU,
  pixelLimit: mobileGPU ? 960000 : 2150000,
})
const cleaners = [],
  own = (x) => (cleaners.push(() => x.dispose()), x)
let closed = false,
  quality = 1
function hdrSky() {
  const width = 512,
    height = 256,
    data = new Uint16Array(width * height * 4)
  const sky = own(
    new T.DataTexture(data, width, height, T.RGBAFormat, T.HalfFloatType),
  )
  sky.mapping = T.EquirectangularReflectionMapping
  sky.magFilter = sky.minFilter = T.LinearFilter
  sky.wrapS = T.RepeatWrapping
  let env,
    old = "",
    nextTime = 0
  const gen = own(new T.PMREMGenerator(renderer))
  cleaners.push(() => env?.dispose())
  function update(force = false) {
    const key = tuning.sunElevation + "/" + lightAngle
    if (!force && (key === old || performance.now() < nextTime)) return
    nextTime = performance.now() + 240
    old = key
    const elevation = (tuning.sunElevation * pi) / 180,
      sy = sin(elevation),
      sx = cos(elevation) * cos(lightAngle),
      sz = cos(elevation) * sin(lightAngle)
    const warmth = 1 - sy,
      day = 0.25 + 0.75 * sqrt(sy)
    sun.color.setRGB(1, 0.99 - 0.28 * warmth ** 2, 0.96 - 0.5 * warmth ** 2)
    sun.intensity = 3.1 * day
    for (let j = 0; j < height; j++) {
      let lat = ((j + 0.5) / height - 0.5) * pi,
        h = sin(lat),
        radius = cos(lat),
        air = 1 / (max(h, 0) + 0.16)
      for (let i = 0; i < width; i++) {
        let lon = ((i + 0.5) / width - 0.5) * 2 * pi,
          mu = clamp(
            sx * radius * cos(lon) + sy * h + sz * radius * sin(lon),
            -1,
            1,
          )
        let ray = 0.75 * (1 + mu * mu),
          mie =
            (0.038 * (1 - 0.82 ** 2)) / Math.pow(1 + 0.82 ** 2 - 1.64 * mu, 1.5)
        let glow =
          13 * Math.exp((mu - 1) * 950) + 60 * Math.exp((mu - 1) * 30000)
        let k = 4 * (j * width + i),
          horizon = Math.exp(-abs(h) * 7)
        for (let a = 0; a < 3; a++) {
          let scatter = ray * (1 - Math.exp(-[0.12, 0.28, 0.59][a] * air))
          let skyL =
            day *
            (scatter +
              [0.64, 0.52, 0.33][a] * horizon +
              (mie + glow) * sun.color["rgb"[a]])
          let ground = day * (0.12 + 0.57 * horizon)
          data[k + a] = T.DataUtils.toHalfFloat(h < 0 ? ground : skyL)
        }
        data[k + 3] = 15360
      }
    }
    sky.needsUpdate = true
    env = gen.fromEquirectangular(sky, env)
    scene.environment = env.texture
    // Mapping a fresh equirectangular background avoids Three's cached cube conversion.
    if (!scene.userData.dome) {
      const m = new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        uniforms: { sky: { value: sky } },
        vertexShader: `varying vec3 dir;void main(){dir=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.0);gl_Position=p.xyww;}`,
        fragmentShader: `varying vec3 dir;uniform sampler2D sky;
 void main(){vec3 d=normalize(dir);vec2 st=vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5);gl_FragColor=vec4(texture2D(sky,st).rgb,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
      })
      let dome = new T.Mesh(new T.SphereGeometry(1, 32, 20), m)
      scene.add(dome)
      dome.frustumCulled = false
      dome.renderOrder = 10
      scene.userData.dome = dome
    }
  }
  update(true)
  return update
}
function setupLights() {
  const lamp = new T.SpotLight(0xffefd7, 12, 24, 0.34, 0.58, 2),
    tail = new T.PointLight(0xff1704, 0.2, 2, 2)
  lamp.position.set(-0.018, 0.27, 0)
  lamp.target.position.set(6, 0.03, 0)
  tail.position.set(-0.754, 0.758, 0)
  vintage.nodes.fork.add(lamp, lamp.target)
  vintage.nodes.frame.add(tail)
  lamp.target.position.y = -0.67
  const front = ball(
    vintage.nodes.fork,
    new T.MeshStandardMaterial({ color: white, emissive: 0xffe6bc }),
    -0.035,
    0.27,
    0,
    0.026,
    0.025,
    0.037,
  )
  const back = ball(
    vintage.nodes.frame,
    new T.MeshStandardMaterial({ color: 0x9b1609, emissive: 0xff1402 }),
    -0.736,
    0.758,
    0,
    0.019,
    0.027,
    0.039,
  )
  const ao = []
  for (let a of [-physics.wheelbase / 2, physics.wheelbase / 2]) {
    let pad = mesh(
      root,
      new T.PlaneGeometry(0.53, 0.19),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader:
          "varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        fragmentShader:
          "varying vec2 q;void main(){vec2 p=(q-.5)*2.;gl_FragColor=vec4(.018,.014,.012,.76*exp(-4.*dot(p,p)));}",
      }),
      a,
      0.003,
      0,
    )
    pad.rotation.x = -pi / 2
    pad.castShadow = false
    ao.push(pad)
  }
  let shadow = sun.shadow,
    sc = shadow.camera,
    res = mobileGPU ? 1024 : 2048
  shadow.mapSize.set(res, res)
  shadow.bias = -0.00006
  shadow.normalBias = 0.0011
  return () => {
    let elev = (tuning.sunElevation * pi) / 180
    let range = tuning.shadowDistances[dist < 5.5 ? 0 : dist < 8 ? 1 : 2]
    const span = range * 0.5
    if (sc.right !== span) {
      Object.assign(sc, {
        left: -span,
        right: span,
        top: span,
        bottom: -span,
        near: 0.1,
        far: 66,
      })
      sc.updateProjectionMatrix()
    }
    let t = range / res
    sun.target.position.set(Math.round(x / t) * t, 0, Math.round(z / t) * t)
    sun.position
      .set(cos(elev) * cos(lightAngle), sin(elev), cos(elev) * sin(lightAngle))
      .multiplyScalar(32)
      .add(sun.target.position)
    lamp.intensity = tuning.headlights ? 24 : 0
    tail.intensity = (tuning.headlights ? 0.13 : 0) + brake * 0.93
    front.material.emissiveIntensity = tuning.headlights ? 8 : 0
    back.material.emissiveIntensity = tail.intensity * 15
    if (skating)
      for (let i = 0; i < 2; i++) {
        let p = sides[i].foot.position
        ao[i].position.set(p.x, 0.003, p.z)
        ao[i].visible = p.y < 0.205
      }
    else
      for (let i = 0; i < 2; i++) {
        let ax = ((i ? 1 : -1) * physics.wheelbase) / 2
        ao[i].visible = poseState[i ? "frontLoad" : "rearLoad"] > 1
        ao[i].position.set(
          ax,
          roadHeight(x + ax * cos(yaw), z + ax * sin(yaw)) +
            0.004 -
            root.position.y,
          0,
        )
      }
  }
}
function atmosphericMaterials() {
  const density = { value: tuning.fogDensity },
    visited = new Set()
  scene.traverse((o) => {
    let m = o.material
    if (!m?.isMeshStandardMaterial || visited.has(m)) return
    visited.add(m)
    let prior = m.onBeforeCompile,
      priorKey = m.customProgramCacheKey()
    let mask =
      m.emissive.getHex() !== 0 ? ".65" : m.metalness > 0.5 ? ".35" : "1."
    m.onBeforeCompile = function (shader, r) {
      prior.call(this, shader, r)
      shader.uniforms.heightDensity = density
      shader.fragmentShader =
        "uniform float heightDensity;\n" +
        shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `
 float distanceM=length(vViewPosition);
 float worldY=cameraPosition.y-(vec4(vViewPosition,0.)*viewMatrix).y;
 float haze=heightDensity*distanceM*exp(-.073*max(0.,(cameraPosition.y+worldY)*.5));
 outgoingLight=mix(outgoingLight,vec3(.69,.78,.88),1.-exp(-haze*haze));
 #include <opaque_fragment>
 gl_FragColor.a=${m.transparent ? "diffuseColor.a" : mask};
 `,
        )
    }
    m.customProgramCacheKey = () => priorKey + mask
  })
  return () => (density.value = tuning.fogDensity)
}
function initWorld() {
  if (renderer.software || !renderer.capabilities.isWebGL2) return () => {}
  scene.fog = null
  rim.intensity = 0.16
  scene.children.find((o) => o.isHemisphereLight).intensity = 0.19
  const sky = hdrSky(),
    lights = setupLights(),
    surface = roadSurface(),
    trees = vegetation(),
    air = atmosphericMaterials()
  return (dt) => {
    sky()
    lights()
    trees()
    air()
    let fov = 36 + min(8, v * 0.59) * tuning.motionBlurStrength
    camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 5))
    camera.updateProjectionMatrix()
    surface()
  }
}
function disposeLab() {
  if (closed) return
  closed = true
  stopTrace()
  const resources = new Set()
  scene.traverse((o) => {
    if (o.geometry) resources.add(o.geometry)
    if (o.material) {
      resources.add(o.material)
      for (let t of Object.values(o.material))
        if (t?.isTexture) resources.add(t)
    }
    o.shadow?.dispose()
  })
  resources.forEach((o) => o.dispose())
  cleaners.reverse().forEach((fn) => fn())
  renderer.dispose?.()
}
window.addEventListener("pagehide", (e) => {
  if (!e.persisted) disposeLab()
})
