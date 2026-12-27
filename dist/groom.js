// Root positions come from the actual deformed MakeHuman surface, in helmet space.
function makeGroom(points, faces) {
  const rand = seeded(572),
    layers = [[], [], []]
  const randomOffset = (r) => (rand() - 0.5) * r
  let triangles = faces[0],
    local = points.map((p) => V(p[0] - 0.04703, p[1] - 0.78335, p[2]))
  for (let i = 0; i < triangles.length; i += 3) {
    let a = local[triangles[i]],
      b = local[triangles[i + 1]],
      c = local[triangles[i + 2]]
    if (a.y < -0.104 || a.y > 0.105) continue
    let ab = b.clone().sub(a),
      ac = c.clone().sub(a),
      normal = ab.clone().cross(ac)
    let area = normal.length() / 2
    normal.normalize()
    let count = Math.floor(area * 226000 + rand())
    for (let j = 0; j < count; j++) {
      let t = sqrt(rand()),
        f = rand(),
        p = a
          .clone()
          .addScaledVector(ab, t * (1 - f))
          .addScaledVector(ac, t * f)
      let { x, y, z } = p,
        d = abs(z)
      let hair =
        (x < -0.045 && y > 0.002 && d < 0.069) ||
        (x < 0.019 &&
          x > -0.01 &&
          d > 0.059 &&
          d < 0.073 &&
          y > 0.008 &&
          y < 0.082)
      let beard =
        x > 0.004 &&
        y < min(0.024, -0.047 + 0.91 * d) &&
        y > -0.094 &&
        x > 0.035 - 0.4 * d &&
        y < -0.014 + 0.65 * (d - 0.032) &&
        d < 0.075
      let moustache =
        x > 0.093 && d < 0.03 && y < -0.012 - 0.19 * d && y > -0.025 - 0.24 * d
      let lips = y < -0.023 && y > -0.046 && d < 0.026 && x > 0.074
      if (
        (d > 0.072 && x < 0.02) ||
        (y < -0.03 && x < 0.02) ||
        (y < -0.055 && x < 0.044 && d < 0.022) ||
        abs(z) > 0.1
      )
        continue
      if ((!hair && !beard && !moustache) || (lips && !moustache)) {
        if (y > -0.065 && y < 0.04 && d > 0.023 && x > 0.021 && rand() < 0.08)
          layers[2].push([
            p,
            normal
              .clone()
              .multiplyScalar(0.0018)
              .add(V(0, -0.0017, 0)),
            0.00011,
          ])
        continue
      }
      if (normal.x < -0.2 && x > 0.03) continue
      let len = hair
        ? 0.014 + rand() * 0.015
        : moustache
          ? 0.005 + rand() * 0.005
          : 0.0065 + rand() * 0.009 + max(0, -y) * 0.053
      let direction = V(
        hair ? -0.67 : randomOffset(0.4),
        -1,
        (moustache ? 0.65 * Math.sign(z) : 0) + randomOffset(0.42),
      )
        .normalize()
        .addScaledVector(normal, hair ? 0.16 : 0.36)
        .multiplyScalar(len)
      p.addScaledVector(normal, 0.0007)
      layers[rand() < 0.25 ? 0 : 1].push([
        p,
        direction,
        0.00053 + rand() * 0.00058,
      ])
    }
  }
  for (let sign of [-1, 1])
    for (let i = 0; i < 135; i++) {
      let t = rand(),
        y = 0.054 + 0.004 * sin(t * pi) - 0.002 * t + randomOffset(0.005)
      layers[0].push([
        V(0.112 - 0.015 * t ** 1.7, y, sign * (0.012 + t * 0.038)),
        V(-0.001, 0.004 - 0.006 * t, sign * 0.007),
        0.00042,
      ])
      if (i < 45)
        layers[1].push([
          V(
            0.1 - 0.005 * (2 * t - 1) ** 2,
            0.039 + 0.004 * sin(t * pi),
            sign * (0.017 + 0.024 * t),
          ),
          V(0.003, 0.002, 0.001 * sign),
          0.00023,
        ])
    }
  let wind = 0,
    vel = 0,
    lastYaw = 0
  const batches = layers.map((layer, l) => {
    let verts = [],
      idx = [],
      tangents = [],
      colors = [],
      tips = [],
      randoms = []
    for (let [root, d, width] of layer) {
      let start = verts.length / 3,
        dir = d.clone().normalize(),
        right = V(0.65 + rand(), 0.13, randomOffset(1.7))
          .cross(dir)
          .normalize()
      let hue =
        l === 2
          ? new T.Color(0xc58b60)
          : new T.Color(
              rand() < 0.055 ? 0x7d6853 : rand() < 0.32 ? 0x493326 : 0x261b17,
            )
      hue.multiplyScalar(0.62 + rand() * 0.69)
      if (l === 0) width *= 2.15
      let jitter = rand()
      for (let step = 0; step < 3; step++)
        for (let sign of [-1, 1]) {
          let t = step * 0.5,
            point = root
              .clone()
              .addScaledVector(d, t)
              .addScaledVector(right, sign * width * (1 - 0.96 * t) * 0.5)
          if (step === 1) point.x += 0.0006
          verts.push(...point.toArray())
          tangents.push(...dir.toArray())
          tips.push(t)
          colors.push(...hue.toArray())
          randoms.push(jitter)
        }
      for (let j of [start, start + 2])
        idx.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
    }
    const geo = new T.BufferGeometry()
    for (let [key, arr, k] of [
      ["position", verts, 3],
      ["strandDir", tangents, 3],
      ["strandT", tips, 1],
      ["color", colors, 3],
      ["seed", randoms, 1],
    ])
      geo.setAttribute(key, new T.Float32BufferAttribute(arr, k))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    let material = new T.MeshStandardMaterial({
      color: l === 2 ? 0xa57b53 : 0x33231a,
      side: T.DoubleSide,
      roughness: 0.72,
      vertexColors: true,
    })
    const bending = { value: 0 },
      coverage = { value: 1 }
    material.customProgramCacheKey = () => "ride-groom-" + l
    material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, {
        bend: bending,
        weather: human.uniform.weather,
        coverage,
      })
      sh.vertexShader =
        "attribute vec3 strandDir;attribute float strandT,seed;uniform float bend,coverage;uniform vec4 weather;varying vec3 strand;varying float tip;\n" +
        sh.vertexShader
          .replace(
            "#include <begin_vertex>",
            `
 #include <begin_vertex>
 tip=strandT;strand=normalize(normalMatrix*strandDir);
 transformed.x-=bend*strandT*strandT*(.55+seed)*${l === 2 ? ".04" : "1."};
 transformed.z+=.001*sin(seed*30.)*strandT*weather.y;
 gl_Position=vec4(0.);
 `,
          )
          .replace(
            "#include <project_vertex>",
            "#include <project_vertex>\nif(seed>coverage)gl_Position=vec4(2.,2.,2.,1.);",
          )
      sh.fragmentShader =
        "varying vec3 strand;varying float tip;uniform vec4 weather;\n" +
        sh.fragmentShader
          .replace(
            "#include <color_fragment>",
            "diffuseColor.rgb=vColor.rgb*(.56+.61*tip)*(1.-weather.y*.35);",
          )
          .replace(
            "#include <opaque_fragment>",
            `
 #if NUM_DIR_LIGHTS>0
 vec3 halfHair=normalize(normalize(vViewPosition)+directionalLights[0].direction);
 float d=dot(normalize(strand),halfHair);
 vec2 lobes=pow(max(vec2(0.),1.-pow(abs(vec2(d+.09,d-.16)),vec2(2.))),vec2(45.,16.));
 outgoingLight+=directionalLights[0].color*(vec3(.032)*lobes.x+diffuseColor.rgb*lobes.y*.43)*(.33+.67*tip);
 #endif
 #include <opaque_fragment>`,
          )
    }
    let m = mesh(head, geo, material)
    m.castShadow = false
    return { m, bending, coverage }
  })
  human.updateGroom = () => {
    const h = human,
      dt = h.dt
    let target =
      clamp(
        v * 0.00048 +
          (head.rotation.y - lastYaw) * 0.018 +
          poseState.ax * 0.00021,
        -0.006,
        0.009,
      ) * characterConfig.hairWindStrength
    lastYaw = head.rotation.y
    vel += ((target - wind) * 130 - vel * 14) * dt
    wind += vel * dt
    for (let i = 0; i < 3; i++) {
      let { m, bending, coverage } = batches[i]
      coverage.value = i ? clamp(h.detail * (i === 2 ? 1 : 1.55), 0, 1) : 1
      m.visible = coverage.value > 0.01
      bending.value = wind * (1 - 0.4 * characterConfig.wetnessFactor)
    }
  }
}
