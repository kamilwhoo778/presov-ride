function installAthlete() {
  let [points, faces, j] = athlete,
    M = T.Matrix4,
    bind = Array.from({ length: 13 }, () => new M()),
    pos = new T.BufferAttribute(new Float32Array(points.length * 3), 3),
    all = new T.BufferGeometry()
  all.setAttribute("position", pos)
  all.setIndex(faces.flat())
  all.computeVertexNormals()
  let materials = [
    finish(skin),
    new T.MeshPhysicalMaterial({
      color: orange,
      roughness: 0.74,
      sheen: 0.4,
      sheenColor: new T.Color(orange),
    }),
    finish(navy),
    finish(white),
    finish(black),
  ]
  riderMaterials(materials)
  const rest = new T.Float32BufferAttribute(
    points.flatMap((p) => p.slice(0, 3)),
    3,
  )
  const deformFace = facialDeformation(points)
  const noise = characterShaders(materials)
  const skinUV = new T.Float32BufferAttribute(athlete[3], 2)
  function clampJersey(x) {
    return x > 0.018 ? -1 : 1
  }
  const jerseyUV = new T.Float32BufferAttribute(
    points.flatMap(([x, y, z]) => [
      0.5 + (z / 0.38) * clampJersey(x),
      (y - 0.18) / 0.5,
    ]),
    2,
  )
  const meshes = []
  faces.forEach((f, i) => {
    let g = new T.BufferGeometry()
    g.setAttribute("position", pos)
    g.setAttribute("normal", all.attributes.normal)
    g.setAttribute("uv", i === 1 ? jerseyUV : skinUV)
    g.setAttribute("restPosition", rest)
    g.setIndex(f)
    let m = mesh(body, g, materials[i])
    meshes.push(m)
    m.frustumCulled = false
  })
  for (let m of torso.children) m.visible = m === head
  head.clear()
  apparel(noise)
  for (let o of sides)
    for (let k of [
      "thigh",
      "quad",
      "knee",
      "calf",
      "sock",
      "cuff",
      "arm",
      "shoulder",
      "upper",
      "elbow",
      "fore",
    ])
      o[k].visible = false
  let helmet = group(head, 0, 0.01, 0)
  ball(helmet, black, -0.021, 0.088, 0, 0.127, 0.066, 0.099)
  ball(helmet, white, -0.018, 0.099, 0, 0.139, 0.076, 0.105)
  for (let i = -3; i <= 3; i++) {
    let a = i * 0.35,
      h = group(helmet, -0.015, 0.099, 0)
    h.rotation.x = a
    ball(h, black, -0.015, 0.072, 0, 0.077, 0.009, 0.009)
  }
  for (let i = -3; i <= 3; i++) {
    let pts = []
    for (let j = 0; j <= 12; j++) {
      let q = -1.24 + j * 0.181,
        angle = i * 0.32
      pts.push(
        V(
          -0.018 + 0.139 * sin(q),
          0.099 + 0.076 * cos(q) * cos(angle),
          0.105 * cos(q) * sin(angle),
        ),
      )
    }
    const rib = new T.CatmullRomCurve3(pts)
    mesh(helmet, new T.TubeGeometry(rib, 20, 0.005, 7), black)
  }
  const glasses = riderFace()
  makeGroom(points, faces)
  for (let s of [-1, 1]) {
    let lens = ball(glasses, blue, 0.11, 0.036, s * 0.04, 0.018, 0.026, 0.049)
    lens.rotation.y = s * 0.37
    rod(glasses, black, V(0.103, 0.058, 0), V(0.068, 0.056, s * 0.087), 0.004)
    rod(glasses, black, V(0.103, 0.041, 0), V(0.101, 0.041, s * 0.016), 0.004)
  }
  for (let s of [-1, 1]) {
    rod(
      glasses,
      black,
      V(0.09, 0.043, s * 0.097),
      V(-0.043, 0.038, s * 0.085),
      0.006,
    )
    rod(
      head,
      black,
      V(-0.077, 0.074, s * 0.09),
      V(0.038, -0.086, s * 0.031),
      0.005,
    )
    rod(
      head,
      black,
      V(0.06, 0.069, s * 0.091),
      V(0.038, -0.086, s * 0.031),
      0.005,
    )
    ball(head, orange, -0.082, 0.074, s * 0.091, 0.033, 0.007, 0.006)
  }
  function bone(i, a, b, c, d) {
    let start = V(...j[a]),
      dir = V(...j[b])
        .sub(start)
        .normalize(),
      q = new T.Quaternion().setFromUnitVectors(
        dir,
        d.clone().sub(c).normalize(),
      )
    bind[i]
      .makeRotationFromQuaternion(q)
      .setPosition(c.clone().sub(start.applyQuaternion(q)))
  }
  let temp = V(),
    sum = V()
  return function (hip) {
    advanceHuman()
    glasses.visible = mode !== 4
    let neck = V(0, 0.558, 0).applyQuaternion(torso.quaternion).add(hip)
    bind[0].makeTranslation(hip.x + 0.004, hip.y - 0.115, hip.z)
    bind[1]
      .makeRotationFromQuaternion(torso.quaternion)
      .setPosition(
        hip.clone().sub(V(0.001, 0.12, 0).applyQuaternion(torso.quaternion)),
      )
    let q = torso.quaternion.clone().multiply(head.quaternion)
    bind[2]
      .makeRotationFromQuaternion(q)
      .setPosition(neck.clone().sub(V(...j.neck).applyQuaternion(q)))
    head.position.copy(
      V(0.032, 0.097, 0)
        .applyQuaternion(head.quaternion)
        .add(V(0, 0.558, 0)),
    )
    for (let o of sides) {
      let i = o.s === 1 ? 8 : 3,
        k = o.s === 1 ? "r-" : "l-",
        knee = o.knee.position,
        elbow = o.elbow.position,
        hand = o.hand.position,
        shoulder = o.shoulder.position
      let wrist = hand.clone().lerp(elbow, 0.15)
      bone(
        i,
        k + "upper-leg",
        k + "knee",
        hip.clone().add(V(0, 0, o.s * 0.104)),
        knee,
      )
      bone(i + 1, k + "knee", k + "ankle", knee, o.foot.position)
      bone(i + 2, k + "shoulder", k + "elbow", shoulder, elbow)
      bone(i + 3, k + "elbow", k + "hand", elbow, wrist)
      bind[i + 4].copy(bind[i + 3])
      o.hand.position.lerp(elbow, 0.055)
      o.hand.scale.set(0.06, 0.036, 0.042)
      o.hand.quaternion.setFromUnitVectors(
        V(1, 0, 0),
        hand.clone().sub(elbow).normalize(),
      )
    }
    for (let o of meshes) o.visible = !localRider
    torso.visible = !localRider
    for (let o of sides) {
      o.hand.visible = !localRider
      o.shoe.visible = !skating && !localRider
    }
    if (localRider) {
      localRider.animate(hip)
      return
    }
    for (let i = 0; i < points.length; i++) {
      let a = points[i]
      sum.set(0, 0, 0)
      for (let n = 3; n < a.length; n += 2)
        sum.addScaledVector(
          temp.fromArray(a).applyMatrix4(bind[a[n]]),
          a[n + 1],
        )
      pos.setXYZ(i, sum.x, sum.y, sum.z)
    }
    deformFace(pos.array)
    pos.needsUpdate = true
    all.computeVertexNormals()
  }
}
function equipment() {
  function cable(parent, c, r, ...p) {
    mesh(parent, new T.TubeGeometry(new T.CatmullRomCurve3(p), 24, r, 8), c)
  }
  for (let s of [-1, 1]) {
    let hub = s === 1 ? slider : swing,
      disc = group(hub, s === 1 ? 0 : -0.48, s === 1 ? 0 : 0.05, -0.05)
    ring(disc, steel, 0, 0, 0, 0.077, 0.007)
    for (let i = 0; i < 7; i++) {
      let a = (i * 2 * pi) / 7
      rod(
        disc,
        steel,
        V(0.01 * cos(a), 0.01 * sin(a), 0),
        V(0.074 * cos(a + 0.27), 0.074 * sin(a + 0.27), 0),
        0.005,
      )
    }
    box(disc, black, -0.032, 0.073, 0, 0.052, 0.025, 0.023)
    let o = sides.find((o) => o.s === s),
      boot = o.boot
    for (let j = 0; j < 4; j++)
      ball(o.hand, navy, 0.53, -0.42, (j - 1.5) * 0.4, 0.51, 0.51, 0.218)
    ball(o.hand, black, 0.18, 0.39, -s * 0.66, 0.63, 0.36, 0.33)
    for (let j of [-1, 1]) {
      let z = j * 0.038
      box(boot, black, 0.045, -0.114, z, 0.287, 0.037, 0.008)
      for (let n = 0; n < 4; n++) {
        let x = -0.083 + n * 0.085
        ball(boot, steel, x, -0.126, z, 0.009, 0.009, 0.007)
        ring(boot, steel, x, -0.128, j * 0.015, 0.022, 0.003)
      }
      ball(boot, steel, -0.018, 0.016, j * 0.068, 0.017, 0.017, 0.006)
      cable(
        boot,
        orange,
        0.005,
        V(-0.08, 0.063, z),
        V(-0.043, 0.05, j * 0.062),
        V(0.036, 0.054, j * 0.057),
        V(0.054, 0.06, z),
      )
      cable(
        boot,
        navy,
        0.009,
        V(-0.09, -0.03, z),
        V(-0.055, -0.05, j * 0.059),
        V(0.077, -0.064, j * 0.047),
        V(0.166, -0.044, z),
      )
    }
    for (let k = 0; k < 5; k++)
      for (let j of [-1, 1])
        rod(
          boot,
          black,
          V(0.038 + 0.019 * k, 0.049 - k * 0.004, 0.032 * j),
          V(0.054 + 0.019 * k, 0.046 - k * 0.004, -0.032 * j),
          0.0035,
        )
    box(boot, orange, -0.004, 0.064, s * 0.066, 0.048, 0.019, 0.016)
    box(boot, steel, 0.047, 0.036, s * 0.052, 0.023, 0.016, 0.018)
    ball(o.shoe, navy, 0.012, 0.003, s * 0.04, 0.021, 0.009, 0.018)
  }
  for (let i = 0; i < 8; i++)
    ring(swing, steel, -0.48, 0.05, 0.037 + i * 0.004, 0.061 - i * 0.005, 0.002)
  let mech = group(swing, -0.48, 0.05, 0.076)
  rod(mech, navy, V(), V(0.06, -0.116, 0), 0.014)
  ring(mech, steel, 0.06, -0.116, 0, 0.022, 0.004)
  rod(mech, black, V(0.06, -0.138, 0), V(0.48, -0.152, 0), 0.004)
  for (let i = 0; i < 44; i++)
    for (let s of [-1, 1])
      ball(
        swing,
        steel,
        -0.48 + i * 0.011,
        0.05 + s * 0.046 + ((0.29 + s * 0.101 - 0.34 - s * 0.046) * i) / 44,
        0.076,
        0.003,
      )
  for (let i = 0; i < 3; i++)
    rod(
      cycle,
      i === 1 ? white : navy,
      V(0.211 + i * 0.024, 0.461 + i * 0.0195),
      V(0.222 + i * 0.024, 0.47 + i * 0.0195),
      0.041,
    )
}
