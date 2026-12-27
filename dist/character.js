// Character parameters are independent of road wetness until the rain slider changes.
const characterConfig = (window.characterConfig = {
  sssIntensity: 0.78,
  microNormalStrength: 0.53,
  sweatAmount: 0.28,
  dirtFactor: 0.19,
  wetnessFactor: 0.18,
  hairWindStrength: 0.8,
  expressionIntensity: 0.85,
  speech: 0,
})
const human = {
  uniform: {
    weather: { value: new THREE.Vector4() },
    performanceAU: { value: new THREE.Vector4() },
    qualityFace: { value: 0 },
    diffusionStrength: { value: 0.8 },
    poreStrength: { value: 0.5 },
  },
  blink: [0, 0],
  jaw: 0,
  squint: 0,
  tension: 0,
  breath: 0,
  detail: 0,
  dust: 0,
  settle: 0,
  velocity: 0,
  last: 0,
  lookX: 0,
  lookY: 0,
  eyes: [],
  updateGroom: () => {},
  cloth: () => {},
}
function advanceHuman() {
  const h = human,
    c = characterConfig,
    s = poseState
  let dt = clamp(clock - h.last, 0, 0.06)
  if (clock < h.last || clock === 0) {
    h.dust = h.settle = h.velocity = h.tension = 0
  }
  h.last = clock
  h.dt = dt
  const fade = 1 - Math.exp(-dt * 9)
  h.detail = mode === 4 ? 1 : clamp((3.65 - dist) / 1.8, 0, 1)
  h.tension +=
    (clamp(s.brace * 1.6 + drive * 0.45 + brake * 0.25 + v * 0.025, 0, 1) -
      h.tension) *
    fade
  h.breath = sin(clock * 2.7) * 0.0019 * (1 + drive)
  h.velocity += (s.brace * 4.2 - h.settle * 179 - h.velocity * 16) * dt
  h.settle += h.velocity * dt
  h.squint = clamp(
    (0.045 + 0.28 * h.tension + 0.1 * max(0, sin(clock * 0.9))) *
      c.expressionIntensity,
    0,
    0.7,
  )
  h.jaw = clamp(
    (0.09 +
      0.19 * drive +
      0.12 * h.tension +
      0.12 * sin(clock * 3.1) * drive +
      c.speech) *
      c.expressionIntensity,
    0,
    1,
  )
  h.dust = clamp(
    h.dust +
      dt * (s.material === "dirt" || s.material === "gravel" ? v * 0.009 : 0) -
      dt * c.wetnessFactor * 0.006,
    0,
    1,
  )
  const gaze = Math.floor(clock * 1.45)
  h.lookX +=
    (sin(gaze * 86.31) * 0.049 - steer * 0.17 - h.lookX) * min(1, dt * 32)
  h.lookY += (sin(gaze * 35.19) * 0.026 + 0.036 - h.lookY) * min(1, dt * 32)
  for (let i = 0; i < 2; i++) {
    let cycle = (clock % 8.67) - 0.017 * i
    let b = max(
      ...[1.82, 5.63, 5.99].map((at) =>
        Math.exp(-((cycle - at) ** 2) / (cycle < at ? 0.0016 : 0.005)),
      ),
    )
    h.blink[i] = clamp(h.squint * 0.48 + b * (1 - i * 0.017), 0, 1)
  }
  h.uniform.weather.value.set(
    clamp(c.sweatAmount + 0.31 * h.tension, 0, 1),
    c.wetnessFactor,
    clamp(c.dirtFactor + h.dust, 0, 1),
    s.distance,
  )
  h.uniform.performanceAU.value.set(h.squint, h.jaw, h.tension, max(...h.blink))
  h.uniform.qualityFace.value = h.detail
  h.uniform.diffusionStrength.value = c.sssIntensity
  h.uniform.poreStrength.value = c.microNormalStrength
  h.updateEyes?.()
  h.updateGroom()
  h.cloth()
}
// Radially integrate a normalized two-exponential diffusion profile over a curved patch.
// RGB lengths are in millimetres. LUT axes are incident angle and tissue curvature.
function diffusionTable() {
  let pixels = new Uint8Array(128 * 32 * 4)
  for (let j = 0; j < 32; j++)
    for (let i = 0; i < 128; i++) {
      let mu = (i / 127) * 2 - 1,
        theta = Math.acos(mu),
        radius = 2.8 + 42 * (1 - j / 31) ** 2
      for (let c = 0; c < 3; c++) {
        let length = [1.58, 0.72, 0.36][c],
          sum = 0,
          norm = 0
        for (let k = -48; k <= 48; k++) {
          let r = k * 0.23,
            a = abs(r) / length,
            w = Math.exp(-a) + Math.exp(-a / 3) / 3
          sum += w * max(0, cos(theta + r / radius))
          norm += w
        }
        pixels[(j * 128 + i) * 4 + c] = Math.round((255 * sum) / norm)
      }
      pixels[(j * 128 + i) * 4 + 3] = 255
    }
  let tex = own(new T.DataTexture(pixels, 128, 32))
  tex.magFilter = tex.minFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}
function seeded(seed) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
function tissueNoise() {
  let rand = seeded(9163),
    p = new Uint8Array(256 * 256 * 4)
  for (let i = 0; i < p.length; i += 4) {
    p[i] = 255 * rand()
    p[i + 1] = 255 * rand()
    p[i + 2] = 255 * rand() ** 7
    p[i + 3] = 255
  }
  let tex = own(new T.DataTexture(p, 256, 256))
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}
function characterShaders(mats) {
  const noise = tissueNoise(),
    diffusion = diffusionTable()
  const shared = {
    ...human.uniform,
    cellular: { value: noise },
    profileLUT: { value: diffusion },
  }
  const declare = `
 varying vec3 restP;varying vec2 restUV;
 uniform sampler2D profileLUT,cellular;
 uniform vec4 weather,performanceAU;
 uniform float diffusionStrength,poreStrength,qualityFace;
 float bell(float v){return exp(-v*v);}
 `
  for (let i = 0; i < mats.length; i++) {
    let m = mats[i]
    m.customProgramCacheKey = () => "athlete-" + i
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared)
      shader.vertexShader =
        "attribute vec3 restPosition;varying vec3 restP;varying vec2 restUV;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nrestP=restPosition;restUV=uv;",
        )
      shader.fragmentShader = declare + shader.fragmentShader
      if (i === 0) {
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <map_fragment>",
            `
 #include <map_fragment>
 vec3 face=restP-vec3(.047,.783,0.);
 float headMask=smoothstep(.625,.69,restP.y);
 float side=abs(face.z);
 float cheek=bell((side-.042)*54.)*bell((face.y-.008)*48.)*headMask;
 float nose=bell(side*89.)*bell(face.y*65.)*step(.103,face.x);
 float ear=smoothstep(.065,.078,side)*bell(face.y*28.)*headMask;
 float lips=bell((face.y+.034)*98.)*bell(side*48.)*step(.095,face.x);
 float lid=bell((side-.03)*79.)*bell((face.y-.039)*120.)*step(.082,face.x);
 float thin=clamp(ear+.69*nose+.76*lips+lid,0.,1.);
 vec2 skinUV=restUV;
 vec3 patches=texture2D(cellular,skinUV*.27).rgb;
 vec3 pores=texture2D(cellular,skinUV*12.).rgb;
 float speck=smoothstep(.45,.83,texture2D(cellular,skinUV*4.13).b);
 float tanLine=bell(face.y*20.)*headMask;
 float beardMask=smoothstep(.01,.05,-face.y+side*.37)*headMask*step(-.01,face.x)*(1.-lips);
 float scar=bell((face.y+.4*face.z-.046)*870.)*bell((face.z-.051)*140.)*step(.081,face.x);
 float veins=bell((patches.r-.49)*43.)*.045*(1.-headMask);
 diffuseColor.rgb*=vec3(1.+.11*(cheek+thin),1.-.10*thin,1.-.09*cheek);
 diffuseColor.rgb*=1.-.28*speck*(.2+cheek+tanLine*.33)-.29*beardMask+.075*(patches.g-.5);
 diffuseColor.rgb+=vec3(.061,.014,.009)*scar+vec3(-.6,.15,.22)*veins;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.105,.058,.031),weather.z*smoothstep(.53,.87,patches.g)*.42);
 float moisture=clamp(weather.x*(.47+.4*nose+.2*patches.r)+weather.y*.49,0.,1.);
 float lines=sin(face.y*1320.+sin(150.*face.z)+3.*patches.g)*bell((face.y-.072)*97.)*performanceAU.z;
 lines+=sin(atan(face.y-.038,side-.044)*17.)*bell((side-.053)*116.)*bell((face.y-.035)*97.)*(performanceAU.x+performanceAU.w);
 lines+=bell((side+.32*face.y-.013)*820.)*bell((face.y+.024)*57.)*performanceAU.y;
 float wrinkles=lines*headMask*qualityFace*step(.05,face.x);
 diffuseColor.rgb*=1.-.13*max(0.,wrinkles);
 `,
          )
          .replace(
            "#include <roughnessmap_fragment>",
            "#include <roughnessmap_fragment>\nroughnessFactor=clamp(.61-.28*moisture+.075*(pores.g-.5),.28,.72);",
          )
          .replace(
            "#include <normal_fragment_maps>",
            `
 #include <normal_fragment_maps>
 vec3 macroN=normal;
 vec2 micro=(pores.rg-.5)*.24+vec2(dFdx(wrinkles),dFdy(wrinkles))*.09;
 normal=normalize(normal+vec3(micro,0.)*poreStrength*qualityFace);
 `,
          )
          .replace(
            "#include <opaque_fragment>",
            `
 #if NUM_DIR_LIGHTS > 0
 vec3 L=directionalLights[0].direction,VV=normalize(vViewPosition);
 float NL=dot(macroN,L);
 vec3 skinIrradiance=texture2D(profileLUT,vec2(.5+.5*NL,.14+.83*thin)).rgb;
 vec3 scatter=max(vec3(0.),skinIrradiance-vec3(max(0.,NL)));
 vec3 trans=vec3(1.,.165,.078)*pow(max(0.,-NL),1.6)*thin*.14;
 outgoingLight+=diffusionStrength*diffuseColor.rgb*directionalLights[0].color*(scatter*.32+trans);
 float NH=max(0.,dot(normal,normalize(L+VV)));
 float fres=.028+.972*pow(clamp(1.-dot(normal,VV),0.,1.),5.);
 float lobes=.27*pow(NH,22.)+(.43+1.7*moisture)*pow(NH,182.);
 outgoingLight+=directionalLights[0].color*fres*lobes*max(0.,NL);
 #endif
 #include <opaque_fragment>
 `,
          )
      } else {
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <map_fragment>",
            `
 #include <map_fragment>
 vec2 coords=restP.zy+restP.xx*.63;
 float splash=texture2D(cellular,coords*.44).b;
 float dust=weather.z*clamp(.48-restP.y,0.,1.)*smoothstep(.15,.58,splash);
 diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.33*weather.y),vec3(.128,.062,.025),dust);
 `,
          )
          .replace(
            "#include <roughnessmap_fragment>",
            "#include <roughnessmap_fragment>\nroughnessFactor=max(.27,roughnessFactor-.32*weather.y+.13*dust);",
          )
      }
    }
  }
  return noise
}
