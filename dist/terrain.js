function roadSurface() {
  const kt = own(
    new Basis.KTX2Loader()
      .setTranscoderPath("basis/")
      .setWorkerLimit(1)
      .detectSupport(renderer),
  )
  const fallback = new T.TextureLoader()
  async function texture(name) {
    let tex
    try {
      tex = await kt.loadAsync(name + ".ktx2")
    } catch {
      tex = await fallback.loadAsync(name + ".png")
      tex.flipY = false
    }
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.colorSpace = name === "base" ? T.SRGBColorSpace : T.NoColorSpace
    tex.anisotropy = min(4, renderer.capabilities.getMaxAnisotropy())
    tex.needsUpdate = true
    if (closed) tex.dispose()
    else own(tex)
    return tex
  }
  const mirror = own(
    new T.WebGLRenderTarget(480, 270, {
      type: renderer.extensions.has("EXT_color_buffer_float")
        ? T.HalfFloatType
        : T.UnsignedByteType,
    }),
  )
  const virtual = camera.clone(),
    project = new T.Matrix4(),
    wet = { value: 0 },
    use = { value: 0 }
  let tick = 0
  Promise.all(["base", "normal", "orm", "macro"].map(texture))
    .then(([base, normal, orm, macro]) => {
      if (closed) return
      const mat = new T.MeshStandardMaterial({
        map: base,
        normalMap: normal,
        normalScale: new T.Vector2(0.45, 0.45),
        aoMap: orm,
        aoMapIntensity: 0.7,
        roughnessMap: orm,
        metalnessMap: orm,
        metalness: 1,
      })
      base.repeat.set(143, 2.86)
      orm.repeat.copy(base.repeat)
      normal.repeat.set(364, 7.28)
      mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, {
          wet,
          macro: { value: macro },
          reflection: { value: mirror.texture },
          reproject: { value: project },
          planar: use,
        })
        shader.vertexShader =
          "varying vec3 roadP;\n" +
          shader.vertexShader.replace(
            "#include <project_vertex>",
            "#include <project_vertex>\n roadP=(modelMatrix*vec4(transformed,1.)).xyz;",
          )
        shader.fragmentShader =
          "varying vec3 roadP;uniform sampler2D macro,reflection;uniform mat4 reproject;uniform float wet,planar;\n" +
          shader.fragmentShader
            .replace(
              "#include <map_fragment>",
              `
 #include <map_fragment>
 vec2 pos=roadP.xz;
 vec3 field=texture2D(macro,pos*.036).rgb;
 vec3 detail=texture2D(macro,pos*.185+field.rg*.18).rgb;
 float damp=wet*smoothstep(.18,.73,field.x*.76+detail.y*.24);
 float pool=smoothstep(.865,.93,field.x*.66+detail.z*.13+wet*.62)*smoothstep(.26,.65,wet);
 float widthAA=clamp(fwidth(pos.y),.004,.2);
 float edge=1.-smoothstep(.055-widthAA,.055+widthAA,abs(abs(pos.y)-3.60));
 float dash=(1.-smoothstep(.06-widthAA,.06+widthAA,abs(pos.y)))*(1.-smoothstep(1.47,1.56,abs(mod(pos.x+4.,8.)-4.)));
 float paint=max(edge,dash);
 float seam=1.-smoothstep(.005,.012+widthAA,abs(pos.y-.27*field.g-.04*detail.b-1.08));
 diffuseColor.rgb*=mix(.67,1.29,field.g)*mix(.91,1.09,detail.r)*(1.-seam*.63);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.78,.69),paint*(.88+.12*detail.g));
 diffuseColor.rgb*=1.-.52*damp-.22*pool;
 `,
            )
            .replace(
              "#include <roughnessmap_fragment>",
              `
 #include <roughnessmap_fragment>
 roughnessFactor=mix(clamp(roughnessFactor+.21*(field.b-.5)-.55*damp-.24*seam,.14,.98),.035,pool);
 `,
            )
            .replace(
              "#include <normal_fragment_maps>",
              `
 #include <normal_fragment_maps>
 normal=normalize(mix(normal,normalize(vNormal),max(pool*.99,smoothstep(8.,45.,length(vViewPosition))*.85)));
 `,
            )
            .replace(
              "#include <opaque_fragment>",
              `
 if(planar>0.&&pool+damp>.02){
 vec4 proj=reproject*vec4(roadP,1.);
 vec2 st=.5+.5*proj.xy/proj.w+normal.xy*.003;
 float valid=smoothstep(.0,.08,min(min(st.x,st.y),min(1.-st.x,1.-st.y)));
 float fresnel=.025+.94*pow(1.-max(0.,dot(normal,normalize(vViewPosition))),5.);
 outgoingLight=mix(outgoingLight,texture2D(reflection,st).rgb,valid*fresnel*(pool*.88+damp*.11));
 }
 #include <opaque_fragment>
 `,
            )
      }
      const old = floor.material
      floor.material = mat
      old.map.dispose()
      old.dispose()
      // Floor has its own material because it is installed asynchronously.
      const setup = mat.onBeforeCompile
      mat.onBeforeCompile = (shader) => {
        setup(shader)
        shader.uniforms.roadFog = { value: tuning.fogDensity }
        mat.userData.density = shader.uniforms.roadFog
        shader.fragmentShader =
          "uniform float roadFog;\n" +
          shader.fragmentShader.replace(
            "#include <opaque_fragment>",
            "float haze=roadFog*length(vViewPosition);outgoingLight=mix(outgoingLight,vec3(.69,.78,.88),1.-exp(-haze*haze));\n#include <opaque_fragment>",
          )
      }
    })
    .catch((e) => console.warn("Using uncompressed road fallback", e))
  return () => {
    wet.value = tuning.wetnessFactor
    if (floor.material.userData.density)
      floor.material.userData.density.value = tuning.fogDensity
    use.value = +(
      tuning.reflections &&
      quality > 0.81 &&
      wet.value > 0.38 &&
      camera.position.y > 0.1
    )
    if (!use.value) return
    if (++tick % 2 === 0 && v < 0.05) return
    const dir = camera.getWorldDirection(V())
    dir.y *= -1
    virtual.position.copy(camera.position)
    virtual.position.y *= -1
    virtual.up.set(0, -1, 0)
    virtual.lookAt(dir.add(virtual.position))
    virtual.projectionMatrix.copy(camera.projectionMatrix)
    virtual.updateMatrixWorld()
    project.multiplyMatrices(
      virtual.projectionMatrix,
      virtual.matrixWorldInverse,
    )
    floor.visible = vergeLeft.visible = verge.visible = false
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(mirror)
    renderer.render(scene, virtual)
    renderer.setRenderTarget(null)
    renderer.shadowMap.autoUpdate = true
    floor.visible = vergeLeft.visible = verge.visible = true
  }
}
function vegetation() {
  let seed = 7241,
    random = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  let data = [],
    matrix = new T.Matrix4(),
    q = new T.Quaternion(),
    items = []
  for (let side of [-1, 1])
    for (let i = -16; i < 16; i++) {
      let h = 2 + random() * 3.5
      data.push([i * 8 + random() * 4, side * (7 + random() * 13), h])
    }
  const leaf = new T.MeshStandardMaterial({
    color: 0x70863c,
    roughness: 0.89,
    side: T.DoubleSide,
  })
  const bark = new T.MeshStandardMaterial({ color: 0x554539, roughness: 0.94 })
  function batch(geo, mat, n) {
    let o = new T.InstancedMesh(geo, mat, n)
    scene.add(o)
    o.receiveShadow = true
    items.push(o)
    cleaners.push(() => o.dispose())
    return o
  }
  let trunk = batch(new T.CylinderGeometry(0.065, 0.16, 1, 7), bark, 64)
  let near = batch(new T.IcosahedronGeometry(1, 1), leaf, 512),
    far = batch(new T.IcosahedronGeometry(1, 0), leaf, 64)
  let shade = batch(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        "varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 p;void main(){vec2 uv=2.*(p-.5);gl_FragColor=vec4(.04,.05,.01,.34*max(0.,1.-dot(uv,uv)));}",
    }),
    64,
  )
  const clusters = Array.from({ length: 8 }, (_, i) => [
    cos(i * 2.39) * 0.205,
    random() * 0.37,
    sin(i * 2.39) * 0.21,
    0.25 + random() * 0.15,
  ])
  let prev = Infinity
  function put(o, x, y, z, w, h, d) {
    matrix.compose(V(x, y, z), q, V(w, h, d))
    o.setMatrixAt(o.count++, matrix)
  }
  return () => {
    if (abs(prev - x) < 1) return
    prev = x
    items.forEach((o) => (o.count = 0))
    q.identity()
    for (let [a, b, h] of data) {
      let distance = Math.hypot(a - x, b - z)
      if (distance > 80) continue
      put(trunk, a, h * 0.43, b, 1, h * 0.87, 1)
      if (distance < 24 * quality)
        for (let [dx, dy, dz, r] of clusters)
          put(
            near,
            a + h * dx,
            h * (0.78 + dy),
            b + h * dz,
            r * h,
            r * h * 1.14,
            r * h,
          )
      else put(far, a, h * 0.94, b, h * 0.53, h * 0.61, h * 0.51)
      q.setFromAxisAngle(V(1, 0, 0), -pi / 2)
      put(shade, a, -0.012, b, h * 1.65, h * 1.24, 1)
      q.identity()
    }
    for (let o of items) {
      o.instanceMatrix.needsUpdate = true
      o.computeBoundingSphere()
    }
  }
}
