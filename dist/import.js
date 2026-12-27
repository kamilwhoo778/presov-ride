// Local-only skinned FBX importer. No URLs from a model are fetched.
let localRider = null
function scanTransform(mesh) {
  const geometry = mesh.geometry,
    skin = geometry.attributes.skinIndex,
    weights = geometry.attributes.skinWeight
  if (!skin || !weights || !mesh.skeleton)
    throw Error("Choose Rigged People FBX with skin weights.")
  const joints = mesh.skeleton.bones.map((b, i) => ({
    name: b.name.toLowerCase().replace(/[^a-z0-9]/g, ""),
    p: V().setFromMatrixPosition(
      mesh.skeleton.boneInverses[i].clone().invert(),
    ),
  }))
  const source = geometry.attributes.position
    .clone()
    .applyMatrix4(mesh.bindMatrix)
  const box = new T.Box3().setFromBufferAttribute(source),
    center = box.getCenter(V()),
    extent = box.getSize(V())
  const zUp = extent.z > extent.y,
    scale = 1.77 / (zUp ? extent.z : extent.y)
  function canonical(a) {
    let orig = a.clone().sub(center)
    return a
      .set(zUp ? -orig.y : orig.z, zUp ? orig.z : orig.y, -orig.x)
      .multiplyScalar(scale)
      .add(V(0, 0.886, 0))
  }
  const rest = new Float32Array(source.count * 3),
    pt = V()
  for (let i = 0; i < source.count; i++)
    canonical(pt.fromBufferAttribute(source, i)).toArray(rest, i * 3)
  joints.forEach((j) => canonical(j.p))
  const hipCenter = V(0, 0.93, 0)
  const bones = [],
    indices = new Uint8Array(skin.count * 4)
  const add = (a, b) => bones.push({ a, b, m: new T.Matrix4() }) - 1
  const pelvis = add(hipCenter),
    trunk = add(hipCenter),
    face = add(V(0, 1.49, 0))
  let limbs = []
  for (let s of [-1, 1]) {
    const near = (re, x, y, z) => {
      let p = V(x, y, z * s),
        best = 0.3
      for (let j of joints) {
        if (
          j.p.z * s < 0.03 ||
          !re.test(j.name) ||
          /twist|roll|helper|end/.test(j.name)
        )
          continue
        let dist = j.p.distanceTo(V(x, y, z * s))
        if (dist < best) {
          best = dist
          p = j.p
        }
      }
      return p
    }
    let hip = near(/thigh|upleg|upperleg/, 0, 0.93, 0.1),
      k = near(/leg|knee|calf/, 0, 0.5, 0.105),
      ankle = near(/ankle|foot/, 0, 0.09, 0.12)
    let arm = near(/arm|shoulder/, 0, 1.45, 0.19),
      elbow = near(/forearm|lowerarm|elbow/, 0, 1.34, 0.48),
      hand = near(/hand|wrist/, 0, 1.22, 0.71)
    limbs.push({
      thigh: add(hip, k),
      shin: add(k, ankle),
      foot: add(ankle),
      arm: add(arm, elbow),
      fore: add(elbow, hand),
      hand: add(hand),
    })
  }
  let map = joints.map(({ p, name }) => {
    let L = limbs[p.z > 0 ? 1 : 0]
    if (/head|eye|jaw|neck|hair|face/.test(name)) return face
    if (/finger|wrist|hand|thumb|pinky|index|middle|ring/.test(name))
      return L.hand
    if (/elbow|forearm|lowerarm/.test(name)) return L.fore
    if (/arm|bicep/.test(name)) return L.arm
    if (/foot|ankle|toe/.test(name)) return L.foot
    if (/thigh|upleg|upperleg/.test(name)) return L.thigh
    if (/shin|leg|calf|knee/.test(name)) return L.shin
    return p.y > 1.5 ? face : p.y > 1 ? trunk : pelvis
  })
  if (
    !limbs.every(
      (l) =>
        map.includes(l.thigh) && map.includes(l.shin) && map.includes(l.fore),
    )
  )
    throw Error(
      "Unsupported skeleton. Use a standard humanoid FBX with named arm and leg bones.",
    )
  for (let i = 0; i < indices.length; i++)
    indices[i] = map[skin.array[i]] ?? pelvis
  const output = geometry.clone()
  output.deleteAttribute("skinIndex")
  output.deleteAttribute("skinWeight")
  if (!output.index)
    output.setIndex(Array.from({ length: source.count }, (_, i) => i))
  const dst = output.attributes.position,
    q = new T.Quaternion(),
    tmp = V(),
    sum = V()
  function target(i, a, b, rotation) {
    let o = bones[i]
    if (b)
      q.setFromUnitVectors(
        o.b.clone().sub(o.a).normalize(),
        b.clone().sub(a).normalize(),
      )
    else q.copy(rotation)
    o.m
      .makeRotationFromQuaternion(q)
      .setPosition(tmp.copy(o.a).applyQuaternion(q).negate().add(a))
  }
  return {
    output,
    animate(hip) {
      target(pelvis, hip, null, new T.Quaternion())
      target(trunk, hip, null, torso.quaternion)
      target(
        face,
        V(0, 0.56, 0).applyQuaternion(torso.quaternion).add(hip),
        null,
        torso.quaternion.clone().multiply(head.quaternion),
      )
      sides.forEach((side, i) => {
        let l = limbs[i],
          k = side.knee.position,
          a = side.foot.position,
          e = side.elbow.position,
          w = side.hand.position
        target(l.thigh, hip.clone().add(V(0, 0, 0.1 * side.s)), k)
        target(l.shin, k, a)
        target(l.foot, a, null, side.foot.quaternion)
        target(l.arm, side.shoulder.position, e)
        target(l.fore, e, w)
        target(l.hand, w, null, side.hand.quaternion)
      })
      for (let i = 0; i < source.count; i++) {
        sum.set(0, 0, 0)
        for (let j = i * 4; j < i * 4 + 4; j++)
          if (weights.array[j])
            sum.addScaledVector(
              tmp.fromArray(rest, i * 3).applyMatrix4(bones[indices[j]].m),
              weights.array[j],
            )
        dst.setXYZ(i, sum.x, sum.y, sum.z)
      }
      dst.needsUpdate = true
      output.computeVertexNormals()
    },
  }
}
async function loadLocalRig(files) {
  if (!files.length) return
  const status = $("importStatus"),
    urls = [],
    entries = {}
  status.textContent = "Reading model on this device…"
  try {
    if (!window.ScanIO)
      await new Promise((ok, fail) => {
        let script = document.createElement("script")
        script.onload = ok
        script.onerror = () => fail(Error("Loader unavailable"))
        script.src = "fbx.js"
        document.head.append(script)
      })
    for (const file of files) {
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (/\.zip$/i.test(file.name)) {
        let total = 0
        const unpacked = ScanIO.unzipSync(bytes, {
          filter: (f) => {
            if (
              !/\.(fbx|jpe?g|png|webp)$/i.test(f.name) ||
              /__MACOSX/.test(f.name)
            )
              return false
            total += f.originalSize
            if (total > 480 * 1024 * 1024)
              throw Error(
                "Please select one extracted FBX and its textures instead.",
              )
            return true
          },
        })
        Object.assign(entries, unpacked)
      } else entries[file.name] = bytes
    }
    let name = Object.keys(entries).find((s) => /\.fbx$/i.test(s))
    if (!name) throw Error("Choose an FBX or ZIP containing a rigged FBX.")
    const fbx = entries[name],
      manager = new T.LoadingManager()
    const localURL = (bytes) => {
      let u = URL.createObjectURL(new Blob([bytes]))
      urls.push(u)
      return u
    }
    manager.setURLModifier((path) => {
      const key = Object.keys(entries).find(
        (n) =>
          n.split("/").pop().toLowerCase() ===
          path.split(/[\\/]/).pop().toLowerCase(),
      )
      if (key) return localURL(entries[key])
      if (path.startsWith("blob:") || path.startsWith("data:image/"))
        return path
      return "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="
    })
    const model = new ScanIO.FBXLoader(manager).parse(
      fbx.buffer.slice(fbx.byteOffset, fbx.byteOffset + fbx.length),
      "",
    )
    const skinned = []
    model.traverse((o) => {
      if (o.isSkinnedMesh) skinned.push(o)
    })
    if (!skinned.length)
      throw Error("No skinned mesh found. Choose Rigged People FBX.")
    let src = skinned.sort(
      (a, b) =>
        b.geometry.attributes.position.count -
        a.geometry.attributes.position.count,
    )[0]
    if (src.geometry.attributes.position.count > 450000)
      throw Error("Choose a lower resolution FBX.")
    let { output, animate } = scanTransform(src)
    const texName =
      Object.keys(entries).find(
        (k) =>
          /diffuse|albedo|basecolor/i.test(k) &&
          /\.(jpe?g|png|webp)$/i.test(k) &&
          k
            .toLowerCase()
            .includes(name.split("/").pop().split("_rigged")[0].toLowerCase()),
      ) ||
      Object.keys(entries).find(
        (k) =>
          /diffuse|albedo|basecolor/i.test(k) && /\.(jpe?g|png|webp)$/i.test(k),
      )
    let mat = new T.MeshStandardMaterial({ color: 0xb79579, roughness: 0.72 })
    if (texName) {
      let img = new Image()
      img.src = localURL(entries[texName])
      await img.decode()
      let c = document.createElement("canvas"),
        s = Math.min(1, 2048 / Math.max(img.width, img.height))
      c.width = img.width * s
      c.height = img.height * s
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height)
      attachSurface(mat, c, 2)
    } else {
      let original = Array.isArray(src.material)
        ? src.material[0]
        : src.material
      if (original?.map) {
        mat.map = original.map
        mat.map.colorSpace = T.SRGBColorSpace
        mat.color.setHex(0xffffff)
      }
    }
    clearLocalRig()
    const rider = mesh(body, output, mat)
    rider.frustumCulled = false
    localRider = { rider, animate }
    status.textContent =
      "Local rider · " + name.split("/").pop() + ". Reloading clears it."
    $("stock").hidden = false
  } catch (e) {
    status.textContent = e.message
  } finally {
    for (let url of urls) URL.revokeObjectURL(url)
  }
}
function clearLocalRig() {
  if (!localRider) return
  let { rider } = localRider
  body.remove(rider)
  rider.geometry.dispose()
  rider.material.map?.dispose()
  rider.material.dispose()
  localRider = null
  $("stock").hidden = true
  $("importStatus").textContent = ""
}
document.getElementById("localFile").onchange = (e) => {
  loadLocalRig(Array.from(e.target.files))
  e.target.value = ""
}
document.getElementById("stock").onclick = clearLocalRig
