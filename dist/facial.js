// Sparse, artist-defined AU-style weights in original mesh coordinates.
function facialDeformation(points) {
  const clamp = T.MathUtils.clamp,
    bell = (t) => Math.exp(-t * t),
    mask = []
  points.forEach(([px, py, pz], i) => {
    const x = px - 0.047,
      y = py - 0.783,
      z = abs(pz)
    if (py < 0.21) return
    const front = clamp((x - 0.063) / 0.03, 0, 1)
    if (py > 0.686) {
      const eye = front * bell((z - 0.029) / 0.015) * bell((y - 0.039) / 0.011)
      const mouth = front * bell(z / 0.026) * bell((y + 0.034) / 0.014)
      const lower = clamp((-0.033 - y) / 0.008, 0, 1)
      const jaw = front * lower * bell((y + 0.053) / 0.046)
      const cheek =
        front * bell((y - 0.012) / 0.023) * bell((z - 0.041) / 0.019)
      const brow = front * bell((y - 0.057) / 0.009) * bell((z - 0.029) / 0.02)
      const asym = front * bell((y + 0.018) / 0.045) * sin(37 * pz + 1.1)
      mask.push([
        i,
        0,
        eye * (y > 0.038 ? -0.007 : 0.0023),
        mouth * (lower ? -0.006 : 0.001),
        jaw,
        cheek,
        brow,
        pz < 0 ? 0 : 1,
        asym,
      ])
    } else if (py > 0.592) {
      mask.push([
        i,
        1,
        bell((z - 0.043) / 0.012) * bell((px - 0.036) / 0.04),
        Math.sign(pz),
      ])
    } else {
      let delt = bell((z - 0.174) / 0.061) * bell((py - 0.536) / 0.079)
      mask.push([
        i,
        2,
        clamp((px + 0.04) / 0.16, 0, 1) * bell((py - 0.439) / 0.108),
        delt,
        Math.sign(pz),
      ])
    }
  })
  return (buffer) => {
    const h = human
    for (let a of mask) {
      let i = a[0] * 3
      if (a[1] === 0) {
        buffer[i] +=
          a[5] * h.squint * 0.0026 - 0.003 * a[4] * h.jaw + 0.00072 * a[8]
        buffer[i + 1] +=
          a[2] * h.blink[a[7]] +
          (a[3] - 0.005 * a[4]) * h.jaw +
          0.0027 * a[5] * h.squint -
          0.003 * a[6] * h.tension +
          0.00053 * a[8] -
          0.035 * a[5] * h.settle
      } else if (a[1] === 1) {
        buffer[i] += 0.0034 * a[2] * (h.tension + abs(head.rotation.y))
        buffer[i + 2] += 0.002 * a[3] * a[2] * h.tension
      } else {
        buffer[i] += h.breath * a[2] + a[3] * 0.002 * h.tension
        buffer[i + 1] += a[3] * (h.breath + 0.003 * h.tension - 0.1 * h.settle)
        buffer[i + 2] += a[3] * a[4] * 0.003 * h.tension
      }
    }
  }
}
function opticalRig() {
  const eyes = [],
    close = group(head)
  const enamel = new T.MeshPhysicalMaterial({
    color: 0xe9d9bd,
    roughness: 0.27,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
  })
  const gums = new T.MeshPhysicalMaterial({
    color: 0x9b443d,
    roughness: 0.39,
    clearcoat: 0.49,
  })
  const jaw = group(close, 0, 0, 0)
  for (let row of [-1, 1]) {
    let arch = row === 1 ? close : jaw
    ball(arch, gums, 0.093, -0.035 + row * 0.009, 0, 0.009, 0.006, 0.026)
    for (let i = -3; i <= 3; i++) {
      let tooth = enamel.clone()
      tooth.color.multiplyScalar(0.94 - 0.017 * abs(i) + 0.016 * sin(19 * i))
      ball(
        arch,
        tooth,
        0.102 - 0.00081 * i * i,
        -0.035 + row * 0.005 + 0.00038 * sin(7 * i),
        i * 0.0064,
        0.004,
        0.005,
        0.0033,
      )
    }
  }
  for (let s of [-1, 1]) {
    let eye = group(head, 0.083, 0.039 + s * 0.00035, s * 0.0293)
    const sclera = new T.MeshPhysicalMaterial({
      color: 0xd9cbb7,
      roughness: 0.34,
      clearcoat: 0.65,
      clearcoatRoughness: 0.09,
    })
    sclera.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        "#include <map_fragment>",
        `
 #include <map_fragment>
 vec2 posEye=vNormal.xy;
 float vein=pow(.5+.5*sin(58.*posEye.x+8.*sin(4.*posEye.y)+1.4*sin(24.*posEye.y)),32.);
 diffuseColor.rgb*=mix(vec3(1.),vec3(.99,.69,.66),vein*.45);
 diffuseColor.rgb*=1.-.52*smoothstep(-.02,.58,posEye.y);
 `,
      )
    }
    let globe = ball(eye, sclera, 0, 0, 0, 0.017, 0.0132, 0.016)
    const geo = new T.CircleGeometry(0.0063, 40)
    geo.rotateY(pi / 2)
    geo.attributes.position.setX(0, -0.00125)
    geo.computeVertexNormals()
    let irisMat = new T.MeshPhysicalMaterial({
      color: 0x497575,
      roughness: 0.32,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
    })
    irisMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        "#include <map_fragment>",
        `
 #include <map_fragment>
 vec2 disc=vUv-.5;float radius=length(disc);
 float angle=atan(disc.y,disc.x);
 float radial=.55+.19*sin(83.*angle+radius*8.)+.16*sin(56.*angle-12.*radius);
 diffuseColor.rgb*=radial*(1.-.84*smoothstep(.39,.5,radius));
 `,
      )
    }
    irisMat.defines = { USE_UV: "" }
    let iris = mesh(eye, geo, irisMat, 0.01784, 0, 0)
    let pupil = ball(eye, 0x09090c, 0.01795, 0, 0, 0.00061, 0.003, 0.003)
    let shell = new T.MeshPhysicalMaterial({
      color: 0xf7ffff,
      transparent: true,
      opacity: 0.23,
      roughness: 0.023,
      ior: 1.376,
      clearcoat: 1,
      clearcoatRoughness: 0.021,
      depthWrite: false,
    })
    shell.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
 vec3 ray=refract(-normalize(vViewPosition),normal,1./1.376);
 float focus=pow(max(0.,dot(ray,normalize(vec3(.26,-.29,-1.)))),85.);
 outgoingLight=outgoingLight*.34+vec3(.075,.19,.16)*focus;
 #include <opaque_fragment>
 `,
      )
    }
    let cornea = ball(eye, shell, 0.013, 0, 0, 0.0063, 0.0075, 0.0075)
    cornea.castShadow = false
    let glint = ball(eye, white, 0.019, 0.0016, 0.0014, 0.00068)
    let line = new T.CatmullRomCurve3([
      V(0.096, 0.038, s * 0.018),
      V(0.099, 0.0353, s * 0.03),
      V(0.095, 0.038, s * 0.042),
    ])
    let tear = mesh(
      close,
      new T.TubeGeometry(line, 13, 0.00048, 5),
      new T.MeshPhysicalMaterial({
        color: 0xb67c68,
        roughness: 0.06,
        clearcoat: 1,
      }),
    )
    eyes.push({ eye, globe, iris, pupil, cornea, glint, tear })
  }
  human.updateEyes = () => {
    close.visible = human.detail > 0.12
    jaw.position.y = -human.jaw * 0.007
    let intensity = clamp(
      sin((tuning.sunElevation * pi) / 180) * tuning.exposure,
      0,
      1,
    )
    eyes.forEach(({ eye, pupil, iris, cornea, glint }, i) => {
      const b = human.blink[i]
      eye.rotation.y = human.lookX
      eye.rotation.z = human.lookY
      eye.scale.y = max(0.17, 1 - 0.94 * b)
      eye.position.y = 0.039 - 0.0017 * b + i * 0.00025
      eye.position.x = 0.083 - 0.006 * b
      pupil.scale.y = pupil.scale.z = 0.0039 - 0.00185 * intensity
      cornea.visible = !renderer.software && human.detail > 0.18
      iris.visible = glint.visible = pupil.visible = b < 0.78
    })
  }
}
