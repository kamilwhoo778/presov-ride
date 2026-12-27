// Fabric load is applied to an attached back pocket. Nodes are in torso space.
function apparel(noise) {
  const weather = human.uniform.weather
  function worn(color, metal) {
    let m = new T.MeshPhysicalMaterial({
      color,
      roughness: metal ? 0.36 : 0.71,
      metalness: metal ? 0.91 : 0.025,
      clearcoat: metal ? 0.1 : 0.16,
      clearcoatRoughness: 0.44,
      bumpMap: noise,
      bumpScale: metal ? 0.00018 : 0.00046,
    })
    m.customProgramCacheKey = () => (metal ? "brass" : "leather")
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { weather, wearMap: { value: noise } })
      sh.fragmentShader =
        "uniform vec4 weather;uniform sampler2D wearMap;\n" +
        sh.fragmentShader
          .replace(
            "#include <map_fragment>",
            `
 #include <map_fragment>
 vec2 st=vBumpMapUv;
 float patina=texture2D(wearMap,st*.074).r;
 float cut=smoothstep(.72,.93,texture2D(wearMap,st*vec2(.21,1.9)).g);
 float chip=pow(abs(dot(normalize(vNormal),normalize(vViewPosition)))*-1.+1.,3.);
 float grime=smoothstep(.39,.84,texture2D(wearMap,st*.25).b)*weather.z;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.27,.15),.19*chip+.17*cut);
 diffuseColor.rgb=mix(diffuseColor.rgb,${metal ? "vec3(.055,.107,.079)" : "vec3(.106,.06,.025)"},clamp(grime+patina*.21,0.,.75));
 diffuseColor.rgb*=1.-.3*weather.y;
 `,
          )
          .replace(
            "#include <roughnessmap_fragment>",
            "#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor-.26*weather.y+.23*grime+cut*.13,.12,.97);",
          )
    }
    return m
  }
  let leather = worn(0x30251e, false),
    brass = worn(0xb78a4c, true)
  for (let o of sides) {
    o.hand.material = leather
    o.boot.children
      .filter((m) => m.isMesh && m.geometry === sphere)
      .slice(0, 2)
      .forEach((m) => (m.material = leather))
    ball(o.boot, brass, -0.017, 0.02, o.s * 0.075, 0.011, 0.011, 0.004)
  }
  let pocket = group(torso, -0.12, 0.166, 0)
  let pouch = ball(pocket, leather, 0, 0, 0, 0.033, 0.062, 0.105)
  box(pocket, brass, -0.032, 0.023, 0.064, 0.006, 0.009, 0.014)
  let N = 13,
    K = 6,
    idx = [],
    uv = [],
    p = [],
    old = []
  for (let j = 0; j < K; j++)
    for (let i = 0; i < N; i++) {
      let k = j * N + i,
        z = (i / (N - 1) - 0.5) * 0.19
      p.push(V(-0.029 - (0.009 * j) / K, 0.057 - (0.057 * j) / K, z))
      old.push(p[k].clone())
      uv.push(i / (N - 1), j / (K - 1))
      if (j && i) idx.push(k - N - 1, k - N, k, k - N - 1, k, k - 1)
    }
  let geo = new T.BufferGeometry(),
    attr = new T.BufferAttribute(new Float32Array(p.length * 3), 3)
  geo.setIndex(idx)
  geo.setAttribute("position", attr)
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2))
  let mat = fabric(0x30281f)
  mat.side = T.DoubleSide
  let flap = mesh(pocket, geo, mat)
  flap.frustumCulled = false
  let capsules = sides.map(() => [V(), V()]),
    ab = V(),
    delta = V(),
    tmp = V()
  function constrain(i, j, len, pinned) {
    let d = delta.subVectors(p[i], p[j]),
      w = (d.length() - len) / max(0.00001, d.length())
    p[i].addScaledVector(d, -w * (pinned ? 1 : 0.5))
    if (!pinned) p[j].addScaledVector(d, w * 0.5)
  }
  let remainder = 0
  human.cloth = () => {
    pocket.rotation.z = clamp(
      0.17 * human.settle - 0.002 * poseState.ax,
      -0.1,
      0.1,
    )
    let active = dist < 6 || mode === 4
    if (!active) return
    const inverse = torso.quaternion.clone().invert()
    sides.forEach((s, i) =>
      [s.shoulder, s.elbow].forEach((m, j) =>
        capsules[i][j]
          .copy(m.position)
          .sub(torso.position)
          .applyQuaternion(inverse)
          .sub(pocket.position),
      ),
    )
    remainder += human.dt
    while (remainder >= 1 / 90) {
      remainder -= 1 / 90
      for (let k = N; k < p.length; k++) {
        let a = p[k]
        tmp.copy(a)
        a.addScaledVector(delta.subVectors(a, old[k]), 0.91)
        old[k].copy(tmp)
        a.y -= 0.0012
        a.x -= 0.000016 * v * v + 0.00012 * poseState.ax
      }
      for (let step = 0; step < 4; step++)
        for (let k = N; k < p.length; k++) {
          constrain(k, k - N, 0.057 / K, k < 2 * N)
          if (k % N) constrain(k, k - 1, 0.19 / (N - 1), false)
          let a = p[k]
          a.x = min(a.x, -0.032)
          for (let [start, end] of capsules) {
            ab.subVectors(end, start)
            let t = clamp(
              delta.subVectors(a, start).dot(ab) / max(0.001, ab.lengthSq()),
              0,
              1,
            )
            delta.addScaledVector(ab, -t)
            let d = delta.length()
            if (d < 0.071)
              a.addScaledVector(delta, (0.071 - d) / max(0.0001, d))
          }
        }
    }
    p.forEach((a, i) => attr.setXYZ(i, a.x, a.y, a.z))
    attr.needsUpdate = true
    geo.computeVertexNormals()
  }
}
