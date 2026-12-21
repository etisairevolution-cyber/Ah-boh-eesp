import * as THREE from 'three';

// Unified Mediterranean Island geometry constants shared by 3D terrain, sea shader, Lido Valverde, marina, lighthouse & 2D minimap
export const SEA_LEVEL = -1.6;
export const ISLAND_CENTER_X = 240;
export const ISLAND_CENTER_Z = -120;

// Authoritative Lido Valverde Beach & Nautical Dock coordinates (#102, #136-#138)
export const LIDO_DOCK_POS = { x: -46, z: -1042 };
export const LIDO_KIOSK_POS = { x: -16, z: -982 };

// 4-Wave Gerstner-lite CPU water elevation matching the GPU sea shader verbatim (#197, #210)
export function waterHeight(x, z, timeSec = 0) {
  const w1 = Math.sin(x * 0.045 + z * 0.022 + timeSec * 1.45) * 0.12;
  const w2 = Math.sin(-x * 0.031 + z * 0.052 + timeSec * 1.15) * 0.09;
  const w3 = Math.sin(x * 0.075 - z * 0.068 + timeSec * 1.95) * 0.045;
  const w4 = Math.cos(x * 0.024 + z * 0.041 - timeSec * 0.85) * 0.065;
  return SEA_LEVEL + w1 + w2 + w3 + w4;
}

// Organic elliptical island coastline enclosing Metropoli, Valverde, Pietralta, and Coastal Airport
export function getIslandCoastRadius(theta) {
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const baseR = 1.0 / Math.hypot(cosT / 990, sinT / 915);
  const organic = 42 * Math.sin(3 * theta) + 24 * Math.cos(5 * theta + 0.8);
  const southAirportBay = Math.exp(-Math.pow((theta - 1.88) / 0.42, 2)) * 135;
  return baseR + organic - southAirportBay;
}

// Signed radial distance relative to island shoreline (< 0 = on land, > 0 = out at sea)
export function getIslandSignedDistance(x, z) {
  const dx = x - ISLAND_CENTER_X;
  const dz = z - ISLAND_CENTER_Z;
  const r = Math.hypot(dx, dz);
  const theta = Math.atan2(dz, dx);
  return r - getIslandCoastRadius(theta);
}

export function sampleIslandCoastPolygon(steps = 96) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const r = getIslandCoastRadius(theta);
    pts.push({
      x: ISLAND_CENTER_X + Math.cos(theta) * r,
      z: ISLAND_CENTER_Z + Math.sin(theta) * r
    });
  }
  return pts;
}

// Procedural 512x512 tiled Mediterranean grass & earth texture
export function makeNaturalGroundTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c8d2bc';
  ctx.fillRect(0, 0, 512, 512);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 180; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 18 + rand() * 48;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const warm = rand() > 0.55;
    g.addColorStop(0, warm ? 'rgba(176, 168, 134, 0.24)' : 'rgba(116, 154, 98, 0.22)');
    g.addColorStop(1, 'rgba(150, 160, 140, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 8000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const pick = rand();
    if (pick < 0.45) ctx.fillStyle = 'rgba(84, 124, 68, 0.24)';
    else if (pick < 0.78) ctx.fillStyle = 'rgba(218, 224, 192, 0.20)';
    else ctx.fillStyle = 'rgba(128, 112, 82, 0.22)';
    ctx.fillRect(x, y, pick < 0.5 ? 2 : 3, pick < 0.5 ? 4 : 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(64, 64);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 1 shared procedural tileable wave/ripple map sampled twice with crossed UVs in the sea ShaderMaterial (#197)
function makeSeaWaveTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(256, 256);
  const d = img.data;
  for (let y = 0; y < 256; y++) {
    const ny = (y / 256) * Math.PI * 2;
    for (let x = 0; x < 256; x++) {
      const nx = (x / 256) * Math.PI * 2;
      const v1 = Math.sin(nx * 2 + Math.cos(ny * 2)) * 0.5 + 0.5;
      const v2 = Math.sin(nx * 5 - ny * 3) * 0.5 + 0.5;
      const v3 = Math.cos(nx * 3 + ny * 6) * 0.5 + 0.5;
      const val = Math.floor((v1 * 0.45 + v2 * 0.35 + v3 * 0.20) * 255);
      const idx = (y * 256 + x) * 4;
      d[idx] = val;
      d[idx + 1] = Math.floor((v2 * 0.6 + v3 * 0.4) * 255);
      d[idx + 2] = 255;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeReedTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  const blades = [
    [64, 126, 48, 22, 5, '#7e9948'],
    [60, 126, 30, 38, 4, '#92aa54'],
    [68, 126, 86, 26, 5, '#8ca34c'],
    [72, 126, 102, 44, 4, '#a2b25c'],
    [54, 126, 18, 52, 4, '#6f8a40'],
    [64, 126, 66, 14, 5, '#9db15a'],
    [76, 126, 110, 58, 3.5, '#899f49']
  ];
  for (const [x0, y0, x1, y1, w, col] of blades) {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) * 0.5, y0 - 44, x1, y1);
    ctx.stroke();
    ctx.fillStyle = '#d6c89a';
    ctx.beginPath();
    ctx.ellipse(x1, y1, 3.5, 8, (x1 - x0) * 0.008, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Build Realistic Depth-Shaded Mediterranean Ocean (#197), Boundary Buoys (#184), Marina Pier, Relocated Headland Lighthouse & Lido Valverde (#136-#138)
export function buildMediterraneanSeaAndCoastFeatures(scene, getGroundHeightFn, registerBoxFn, registerCircleFn) {
  const anim = {
    oceanMesh: null,
    seaUniforms: null,
    foamMesh: null,
    boats: [],
    buoys: [],
    lighthouseBeam: null,
    reedUniforms: null,
    seaDetail: 'waves'
  };

  // 1. Realistic 56x56 Mediterranean Sea ShaderMaterial (turquoise shallows -> deep blue, shore foam, sun glint, ZERO water under inland bridges!)
  const seaGeo = new THREE.PlaneGeometry(3800, 3800, 56, 56);
  seaGeo.rotateX(-Math.PI / 2);
  const seaPos = seaGeo.attributes.position;
  const aDepth = new Float32Array(seaPos.count);
  const aCoastDist = new Float32Array(seaPos.count);
  for (let i = 0; i < seaPos.count; i++) {
    const wx = seaPos.getX(i) + ISLAND_CENTER_X;
    const wz = seaPos.getZ(i) + ISLAND_CENTER_Z;
    const gY = getGroundHeightFn(wx, wz);
    const cd = getIslandSignedDistance(wx, wz);
    // Keep airport south beach open to sea too
    const southBeach = (wz > 632 && wx > -365 && wx < 280) ? (wz - 635) : -999;
    aCoastDist[i] = Math.max(cd, southBeach);
    aDepth[i] = SEA_LEVEL - gY;
  }
  seaGeo.setAttribute('aDepth', new THREE.BufferAttribute(aDepth, 1));
  seaGeo.setAttribute('aCoastDist', new THREE.BufferAttribute(aCoastDist, 1));

  const waveTex = makeSeaWaveTexture();
  const seaUniforms = {
    uTime: { value: 0 },
    uWaveAmp: { value: 1.0 },
    uFoamAmt: { value: 0.85 },
    uWaveTex: { value: waveTex },
    uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
    uDayFactor: { value: 1.0 },
    uFogColor: { value: new THREE.Color(0x88b4dc) },
    uFogDensity: { value: 0.00055 }
  };
  anim.seaUniforms = seaUniforms;

  const seaMat = new THREE.ShaderMaterial({
    uniforms: seaUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    vertexShader: `
      attribute float aDepth;
      attribute float aCoastDist;
      uniform float uTime;
      uniform float uWaveAmp;
      varying float vDepth;
      varying float vCoastDist;
      varying vec3 vWorldPos;
      varying float vWaveSlope;
      void main() {
        vDepth = aDepth;
        vCoastDist = aCoastDist;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(wp.x * 0.045 + wp.z * 0.022 + uTime * 1.45) * 0.12;
        float w2 = sin(-wp.x * 0.031 + wp.z * 0.052 + uTime * 1.15) * 0.09;
        float w3 = sin(wp.x * 0.075 - wp.z * 0.068 + uTime * 1.95) * 0.045;
        float w4 = cos(wp.x * 0.024 + wp.z * 0.041 - uTime * 0.85) * 0.065;
        float shoreDamp = smoothstep(-0.3, 1.8, aDepth);
        float disp = (w1 + w2 + w3 + w4) * uWaveAmp * shoreDamp;
        wp.y += disp;
        vWaveSlope = (w1 - w2 + w3) * 1.6;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uFoamAmt;
      uniform sampler2D uWaveTex;
      uniform vec3 uSunDir;
      uniform float uDayFactor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying float vDepth;
      varying float vCoastDist;
      varying vec3 vWorldPos;
      varying float vWaveSlope;
      void main() {
        // Strictly hide ocean under inland terrain & viaduct canyons!
        if (vCoastDist < -22.0) discard;
        if (vDepth < -0.45) discard;

        vec2 uv1 = vWorldPos.xz * 0.018 + vec2(uTime * 0.03, uTime * 0.02);
        vec2 uv2 = vWorldPos.xz * 0.025 + vec2(-uTime * 0.02, uTime * 0.03);
        vec3 s1 = texture2D(uWaveTex, uv1).rgb;
        vec3 s2 = texture2D(uWaveTex, uv2).rgb;
        float ripple = (s1.r + s2.g) * 0.5;

        // Shallow turquoise #2fa8bd -> deep blue #072f4a
        float depthT = clamp(vDepth / 6.2, 0.0, 1.0);
        vec3 shallowCol = vec3(0.184, 0.659, 0.741);
        vec3 deepCol = vec3(0.027, 0.184, 0.290);
        vec3 baseCol = mix(shallowCol, deepCol, pow(depthT, 0.68));
        baseCol *= (0.42 + 0.58 * uDayFactor);
        baseCol += vec3(0.04, 0.09, 0.11) * (ripple - 0.5) * (0.4 + 0.6 * uDayFactor);

        // Animated shoreline foam where depth in 0.0..0.85
        float foamBand = (1.0 - smoothstep(0.0, 0.92, max(0.0, vDepth))) * smoothstep(-0.32, 0.06, vDepth);
        float foamPattern = smoothstep(0.38, 0.72, ripple + sin(uTime * 2.2 - vDepth * 6.0) * 0.18);
        float foam = foamBand * (0.42 + 0.58 * foamPattern) * uFoamAmt;
        vec3 foamCol = mix(vec3(0.55, 0.68, 0.78), vec3(0.92, 0.97, 1.0), uDayFactor);
        vec3 col = mix(baseCol, foamCol, clamp(foam, 0.0, 0.88));

        // Soft directional sun/moon reflection (Fresnel + specular)
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 norm = normalize(vec3((s1.r - s2.r) * 0.18 + vWaveSlope * 0.12, 1.0, (s1.g - s2.g) * 0.18));
        vec3 halfV = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(dot(norm, halfV), 0.0), 64.0) * (0.28 + 0.48 * uDayFactor);
        float fresnel = pow(1.0 - max(dot(norm, viewDir), 0.0), 3.2);
        col += mix(vec3(0.70, 0.84, 1.0), vec3(1.0, 0.92, 0.76), uDayFactor) * spec;
        col = mix(col, uFogColor * 0.92, fresnel * 0.26);

        // Exponential distance fog integration
        float camDist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(camDist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 0.96));

        float alpha = mix(0.72, 0.96, depthT);
        alpha = max(alpha, foam * 0.9);
        alpha *= smoothstep(-0.42, 0.05, vDepth);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });

  const ocean = new THREE.Mesh(seaGeo, seaMat);
  ocean.position.set(ISLAND_CENTER_X, SEA_LEVEL, ISLAND_CENTER_Z);
  ocean.renderOrder = 2;
  scene.add(ocean);
  anim.oceanMesh = ocean;

  // 2. Visible Outer Sea Boundary Buoys at coastR(theta) + 215 (#184)
  const buoyCount = 32;
  const buoyBaseGeo = new THREE.CylinderGeometry(0.95, 1.25, 1.1, 10);
  const buoyTopGeo = new THREE.ConeGeometry(0.75, 1.5, 10);
  const buoyRedMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.45 });
  const buoyWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const buoyBases = new THREE.InstancedMesh(buoyBaseGeo, buoyRedMat, buoyCount);
  const buoyTops = new THREE.InstancedMesh(buoyTopGeo, buoyWhiteMat, buoyCount);
  const bDummy = new THREE.Object3D();
  for (let i = 0; i < buoyCount; i++) {
    const theta = (i / buoyCount) * Math.PI * 2;
    const r = getIslandCoastRadius(theta) + 212;
    const bx = ISLAND_CENTER_X + Math.cos(theta) * r;
    const bz = ISLAND_CENTER_Z + Math.sin(theta) * r;
    bDummy.position.set(bx, SEA_LEVEL + 0.35, bz);
    bDummy.rotation.set(0, theta, 0);
    bDummy.scale.set(1, 1, 1);
    bDummy.updateMatrix();
    buoyBases.setMatrixAt(i, bDummy.matrix);
    bDummy.position.set(bx, SEA_LEVEL + 1.45, bz);
    bDummy.updateMatrix();
    buoyTops.setMatrixAt(i, bDummy.matrix);
    anim.buoys.push({ x: bx, z: bz });
  }
  buoyBases.instanceMatrix.needsUpdate = true;
  buoyTops.instanceMatrix.needsUpdate = true;
  buoyBases.frustumCulled = true;
  buoyTops.frustumCulled = true;
  buoyBases.computeBoundingSphere();
  buoyTops.computeBoundingSphere();
  scene.add(buoyBases, buoyTops);

  // 3. Coastal Marina Pier + 5 Moored Bobbing Boats on South-East Bay (x ~ 355, z ~ 636..714)
  const pierX = 355;
  const pierStartZ = 636;
  const pierLen = 78;
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8a6443, roughness: 0.86, metalness: 0.05 });
  const lightWoodMat = new THREE.MeshStandardMaterial({ color: 0xc8a97e, roughness: 0.84, metalness: 0.02 });
  const pilingMat = new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.92 });

  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.45, pierLen), woodMat);
  pierDeck.position.set(pierX, 0.45, pierStartZ + pierLen * 0.5);
  pierDeck.receiveShadow = true;
  scene.add(pierDeck);

  for (let pz = pierStartZ + 8; pz <= pierStartZ + pierLen; pz += 14) {
    for (const sx of [-3.8, 3.8]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 5.2, 8), pilingMat);
      piling.position.set(pierX + sx, -1.2, pz);
      scene.add(piling);
    }
  }
  for (const fz of [pierStartZ + 26, pierStartZ + 52]) {
    const finger = new THREE.Mesh(new THREE.BoxGeometry(22, 0.36, 3.2), woodMat);
    finger.position.set(pierX + 12, 0.38, fz);
    scene.add(finger);
  }
  registerBoxFn(pierX - 4.4, pierX + 4.4, pierStartZ + pierLen - 1.5, pierStartZ + pierLen + 0.8, 'guardrail');

  const boatColors = [0xf8fafc, 0x0284c7, 0xdc2626, 0xf59e0b, 0x10b981];
  const boatSpots = [
    { x: pierX - 9.5, z: pierStartZ + 28, rotY: 0.12 },
    { x: pierX - 10.2, z: pierStartZ + 54, rotY: -0.08 },
    { x: pierX + 11.5, z: pierStartZ + 38, rotY: Math.PI + 0.06 },
    { x: pierX + 16.5, z: pierStartZ + 64, rotY: Math.PI - 0.1 },
    { x: pierX + 4.5, z: pierStartZ + 84, rotY: Math.PI * 0.52 }
  ];
  const hullWhite = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.25, clearcoat: 0.7 });
  const cabinGlass = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.1, clearcoat: 0.9 });

  boatSpots.forEach((bs, idx) => {
    const bg = new THREE.Group();
    const accent = new THREE.MeshStandardMaterial({ color: boatColors[idx % boatColors.length], roughness: 0.35 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.25, 9.4), hullWhite);
    hull.position.y = 0.2;
    const bow = new THREE.Mesh(new THREE.ConeGeometry(2.1, 3.2, 4), hullWhite);
    bow.rotation.x = -Math.PI / 2;
    bow.rotation.z = Math.PI / 4;
    bow.scale.set(0.8, 1.0, 0.45);
    bow.position.set(0, 0.35, -6.0);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.28, 0.32, 9.2), accent);
    stripe.position.y = 0.62;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.15, 3.8), hullWhite);
    cabin.position.set(0, 1.25, -0.4);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.55, 0.15), cabinGlass);
    wind.position.set(0, 1.38, -2.35);
    bg.add(hull, bow, stripe, cabin, wind);
    if (idx % 2 === 0) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 8.2, 6), hullWhite);
      mast.position.set(0, 4.8, 0.6);
      bg.add(mast);
    }
    bg.position.set(bs.x, SEA_LEVEL + 0.22, bs.z);
    bg.rotation.y = bs.rotY;
    scene.add(bg);
    anim.boats.push({ mesh: bg, baseY: SEA_LEVEL + 0.22, phase: idx * 1.35, rotY: bs.rotY });
  });

  // 4. Relocated Coastal Lighthouse on South-East Rocky Headland (completely clear of runway axis z = 598!)
  const lhX = 635;
  const lhZ = 525;
  const lhGround = Math.max(0.2, getGroundHeightFn(lhX, lhZ));
  const lhGrp = new THREE.Group();
  const lhWhite = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72 });
  const lhRed = new THREE.MeshStandardMaterial({ color: 0xc82333, roughness: 0.65 });
  const lhBase = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.2, 6, 14), lhWhite);
  lhBase.position.y = 3;
  const lhMid1 = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.4, 7, 14), lhRed);
  lhMid1.position.y = 9.5;
  const lhMid2 = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.6, 7, 14), lhWhite);
  lhMid2.position.y = 16.5;
  const lhMid3 = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.9, 5, 14), lhRed);
  lhMid3.position.y = 22.5;
  const lhLantern = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 2.2, 3.2, 12),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 1.4, transparent: true, opacity: 0.85 })
  );
  lhLantern.position.y = 26.6;
  const lhCap = new THREE.Mesh(new THREE.ConeGeometry(2.7, 2.8, 12), lhRed);
  lhCap.position.y = 29.6;

  const beamGrp = new THREE.Group();
  beamGrp.position.y = 26.6;
  const beamGeo = new THREE.ConeGeometry(6.5, 52, 12, 1, true);
  beamGeo.rotateZ(-Math.PI / 2);
  beamGeo.translate(26, 0, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff3b0,
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  beamGrp.add(new THREE.Mesh(beamGeo, beamMat));
  anim.lighthouseBeam = beamGrp;

  lhGrp.add(lhBase, lhMid1, lhMid2, lhMid3, lhLantern, lhCap, beamGrp);
  lhGrp.position.set(lhX, lhGround - 0.5, lhZ);
  scene.add(lhGrp);
  registerCircleFn(lhX, lhZ, 5.2, 'building');

  // 5. LIDO VALVERDE — North Coastal Beach Club with Boardwalk (#138), Varied Umbrellas (#136), Lifeguard Tower (#137), Kiosk & Nautical Pier (#102)
  // Wooden plank boardwalk (width: 2.0) connecting Valverde plaza (0, -945) to the first umbrella row (-36, -992)
  const bwSteps = 16;
  const bwX0 = 0, bwZ0 = -944, bwX1 = -38, bwZ1 = -996;
  const bwAngle = Math.atan2(bwX1 - bwX0, bwZ1 - bwZ0);
  const bwSegGeo = new THREE.BoxGeometry(2.0, 0.12, 3.6);
  for (let i = 0; i < bwSteps; i++) {
    const t = (i + 0.5) / bwSteps;
    const bx = THREE.MathUtils.lerp(bwX0, bwX1, t);
    const bz = THREE.MathUtils.lerp(bwZ0, bwZ1, t);
    const by = getGroundHeightFn(bx, bz);
    const plank = new THREE.Mesh(bwSegGeo, lightWoodMat);
    plank.position.set(bx, Math.max(SEA_LEVEL + 0.25, by + 0.08), bz);
    plank.rotation.y = bwAngle;
    plank.receiveShadow = true;
    scene.add(plank);
  }

  // Beach umbrellas with random slight rotation (±0.22 rad) & alternating palettes (white/cyan & white/coral) (#136)
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.4, roughness: 0.5 });
  const umbCyan = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.72, side: THREE.DoubleSide });
  const umbCoral = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.72, side: THREE.DoubleSide });
  const umbWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78, side: THREE.DoubleSide });
  const bedMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.75 });

  let uSeed = 771;
  const uRand = () => { uSeed = (uSeed * 16807) % 2147483647; return (uSeed - 1) / 2147483646; };

  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 6; col++) {
      const ux = -90 + col * 14 + (row % 2) * 3;
      const uz = -996 - row * 11;
      const uy = getGroundHeightFn(ux, uz);
      if (uy < SEA_LEVEL + 0.1) continue;

      const uGrp = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 6), poleMat);
      pole.position.y = 1.25;
      const paletteMat = (row + col) % 2 === 0 ? umbCyan : umbCoral;
      const canopyA = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.65, 8, 1, true), paletteMat);
      canopyA.position.y = 2.42;
      const canopyTrim = new THREE.Mesh(new THREE.ConeGeometry(1.78, 0.28, 4, 1, true), umbWhite);
      canopyTrim.position.y = 2.55;
      canopyTrim.rotation.y = Math.PI / 4;
      uGrp.add(pole, canopyA, canopyTrim);

      // Pair of beach sunbeds next to each umbrella
      for (const sx of [-1.25, 1.25]) {
        const bed = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.24, 1.9), bedMat);
        bed.position.set(sx, 0.16, 0.3);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.45, 0.14), paletteMat);
        back.position.set(sx, 0.42, -0.55);
        back.rotation.x = -0.35;
        uGrp.add(bed, back);
      }

      uGrp.position.set(ux, uy, uz);
      uGrp.rotation.y = (uRand() - 0.5) * 0.44; // ±0.22 rad natural variation!
      uGrp.rotation.z = (uRand() - 0.5) * 0.08;
      scene.add(uGrp);
      registerCircleFn(ux, uz, 0.4, 'prop');
    }
  }

  // Lifeguard Tower with front ladder rungs & orange lifebuoy ring hung on parapet (#137)
  const lgX = -82, lgZ = -1004;
  const lgY = Math.max(SEA_LEVEL + 0.2, getGroundHeightFn(lgX, lgZ));
  const lgGrp = new THREE.Group();
  const lgPaint = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.75 });
  const lgRed = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.55 });
  const buoyOrange = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
  for (const [px, pz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.8, 0.18), woodMat);
    leg.position.set(px, 1.4, pz);
    lgGrp.add(leg);
  }
  const lgDeck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 3.4), lightWoodMat);
  lgDeck.position.y = 2.8;
  const lgCabin = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.2, 2.4), lgPaint);
  lgCabin.position.set(0, 3.9, 0.2);
  const lgRoof = new THREE.Mesh(new THREE.ConeGeometry(2.3, 0.9, 4), lgRed);
  lgRoof.rotation.y = Math.PI / 4;
  lgRoof.position.set(0, 5.45, 0.2);
  const lgRail = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.12, 0.12), lgPaint);
  lgRail.position.set(0, 3.7, -1.55);
  // Front ladder rails + 6 rungs
  for (const lx of [-0.42, 0.42]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.1, 0.08), woodMat);
    rail.position.set(lx, 1.45, -1.75);
    rail.rotation.x = 0.22;
    lgGrp.add(rail);
  }
  for (let r = 0; r < 6; r++) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.07, 0.07), woodMat);
    rung.position.set(0, 0.42 + r * 0.44, -1.95 + r * 0.09);
    lgGrp.add(rung);
  }
  // Orange Lifebuoy Ring hanging on the parapet
  const lifebuoy = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.11, 8, 16), buoyOrange);
  lifebuoy.position.set(1.1, 3.35, -1.62);
  lgGrp.add(lgDeck, lgCabin, lgRoof, lgRail, lifebuoy);
  lgGrp.position.set(lgX, lgY, lgZ);
  scene.add(lgGrp);
  registerBoxFn(lgX - 1.8, lgX + 1.8, lgZ - 1.8, lgZ + 1.8, 'prop');

  // Lido Valverde Beach Kiosk (Coffee & Energy)
  const kx = LIDO_KIOSK_POS.x, kz = LIDO_KIOSK_POS.z;
  const ky = Math.max(SEA_LEVEL + 0.3, getGroundHeightFn(kx, kz));
  const kioskGrp = new THREE.Group();
  const kBase = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.2, 3.2), lightWoodMat);
  kBase.position.y = 0.6;
  const kRoof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.28, 4.0), umbCyan);
  kRoof.position.y = 2.85;
  for (const [px, pz] of [[-2.1, -1.3], [2.1, -1.3], [-2.1, 1.3], [2.1, 1.3]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.8, 0.16), woodMat);
    post.position.set(px, 1.4, pz);
    kioskGrp.add(post);
  }
  kioskGrp.add(kBase, kRoof);
  kioskGrp.position.set(kx, ky, kz);
  scene.add(kioskGrp);
  registerBoxFn(kx - 2.6, kx + 2.6, kz - 1.8, kz + 1.8, 'prop');

  // Lido Valverde Nautical Pier extending into sea for assisted boat berthing (#102)
  const lidoPierDeck = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.38, 42), woodMat);
  lidoPierDeck.position.set(LIDO_DOCK_POS.x, SEA_LEVEL + 1.45, LIDO_DOCK_POS.z + 14);
  lidoPierDeck.receiveShadow = true;
  scene.add(lidoPierDeck);
  for (let pz = LIDO_DOCK_POS.z - 4; pz <= LIDO_DOCK_POS.z + 32; pz += 9) {
    for (const sx of [-2.0, 2.0]) {
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 4.8, 8), pilingMat);
      pil.position.set(LIDO_DOCK_POS.x + sx, SEA_LEVEL - 0.6, pz);
      scene.add(pil);
    }
  }
  // Yellow mooring cleat bollard at end of dock
  const bollard = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.26, 0.55, 8),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 })
  );
  bollard.position.set(LIDO_DOCK_POS.x, SEA_LEVEL + 1.85, LIDO_DOCK_POS.z - 5);
  scene.add(bollard);

  return anim;
}

// Build instanced Mediterranean flora with frustumCulled = true & bounding spheres (#213)
export function buildMediterraneanFloraAndParks(scene, getGroundHeightFn, getBridgeElevFn, registerCircleFn, parkBlocks) {
  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  let seed = 90210;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const isRoadOrProtected = (x, z, extraMargin = 0) => {
    if (getBridgeElevFn(x, z) !== null) return true;
    if (x >= -345 - extraMargin && x <= 255 + extraMargin && z >= 435 - extraMargin && z <= 638 + extraMargin) return true;
    if (Math.abs(x + 66) < 16 + extraMargin && z >= 325 && z <= 465) return true;
    if (Math.abs(z) < 22 + extraMargin && x >= 320 && x <= 855) return true;
    if (Math.abs(x) < 22 + extraMargin && z <= -320 && z >= -805) return true;
    if (Math.abs(x) <= 142 && Math.abs(z + 880) <= 142) return true;
    // Keep Lido Valverde beach clear of random trees
    if (x >= -120 && x <= 25 && z <= -940 && z >= -1065) return true;
    if (Math.abs(x - 940) <= 142 && Math.abs(z) <= 142) return true;
    if (Math.abs(x) <= 348 && Math.abs(z) <= 348) return true;
    return false;
  };

  const getSlope = (x, z) => {
    const e = 2.0;
    const dx = (getGroundHeightFn(x + e, z) - getGroundHeightFn(x - e, z)) / (2 * e);
    const dz = (getGroundHeightFn(x, z + e) - getGroundHeightFn(x, z - e)) / (2 * e);
    return Math.hypot(dx, dz);
  };

  const pines = [];
  const oaks = [];
  const cypresses = [];
  const bushes = [];
  const rocks = [];
  const palms = [];
  const reeds = [];

  const groveCenters = [
    [-465, -240, 88, 'pine'], [-490, 140, 84, 'oak'], [-380, -520, 92, 'cypress'],
    [-210, -540, 72, 'pine'], [210, -540, 74, 'oak'], [420, -420, 95, 'pine'],
    [470, 250, 92, 'oak'], [650, -320, 88, 'cypress'], [740, 310, 90, 'pine'],
    [-240, -820, 78, 'cypress'], [245, -830, 82, 'oak'], [580, -720, 96, 'pine'],
    [820, -280, 76, 'cypress'], [830, 270, 78, 'oak'], [1080, -210, 72, 'pine'],
    [-475, 420, 74, 'pine']
  ];

  for (const [gx, gz, rad, dom] of groveCenters) {
    const count = 20 + Math.floor(rand() * 12);
    for (let k = 0; k < count; k++) {
      const a = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * rad;
      const x = gx + Math.cos(a) * dist;
      const z = gz + Math.sin(a) * dist;
      if (getIslandSignedDistance(x, z) > -26) continue;
      if (isRoadOrProtected(x, z, 4)) continue;
      const y = getGroundHeightFn(x, z);
      if (y < 0.8 || y > 68) continue;

      const s = 0.8 + rand() * 0.55;
      const yaw = rand() * Math.PI * 2;
      const roll = rand();
      const species = roll < 0.65 ? dom : (roll < 0.82 ? 'pine' : roll < 0.92 ? 'oak' : 'cypress');
      const rec = { x, y: y - 0.42, z, s, yaw };
      if (species === 'pine') pines.push(rec);
      else if (species === 'oak') oaks.push(rec);
      else cypresses.push(rec);
      registerCircleFn(x, z, 0.72 * s, 'tree');

      if (rand() < 0.5) {
        const ba = rand() * Math.PI * 2;
        const bx = x + Math.cos(ba) * (2.2 + rand() * 3.0);
        const bz = z + Math.sin(ba) * (2.2 + rand() * 3.0);
        const by = getGroundHeightFn(bx, bz);
        if (by > 0.3 && !isRoadOrProtected(bx, bz, 2)) {
          bushes.push({ x: bx, y: by - 0.15, z: bz, s: 0.75 + rand() * 0.85, yaw: rand() * 6.28, tint: 0x3b6e32 });
        }
      }
    }
  }

  for (let i = 0; i < 96; i++) {
    const side = i % 4;
    let x = 0, z = 0;
    const offset = 14 + rand() * 34;
    const along = (rand() - 0.5) * 690;
    if (side === 0) { x = -345 - offset; z = along; }
    else if (side === 1) { x = 345 + offset; z = along; }
    else if (side === 2) { x = along; z = -345 - offset; }
    else { x = along; z = 345 + offset; }
    if (getIslandSignedDistance(x, z) > -24 || isRoadOrProtected(x, z, 3)) continue;
    const y = getGroundHeightFn(x, z);
    if (y < 0.1 || y > 35) continue;
    const s = 0.82 + rand() * 0.42;
    const rPick = rand();
    if (rPick < 0.45) {
      oaks.push({ x, y: y - 0.35, z, s, yaw: rand() * 6.28 });
      registerCircleFn(x, z, 0.68 * s, 'tree');
    } else if (rPick < 0.72) {
      cypresses.push({ x, y: y - 0.35, z, s, yaw: rand() * 6.28 });
      registerCircleFn(x, z, 0.58 * s, 'tree');
    } else {
      bushes.push({ x, y: y - 0.12, z, s: 0.85 + rand() * 0.75, yaw: rand() * 6.28, tint: 0x45783a });
    }
  }

  for (let i = 0; i < 260; i++) {
    const a = rand() * Math.PI * 2;
    const maxR = getIslandCoastRadius(a) - 18;
    const r = 360 + rand() * Math.max(80, maxR - 360);
    const x = ISLAND_CENTER_X + Math.cos(a) * r;
    const z = ISLAND_CENTER_Z + Math.sin(a) * r;
    if (isRoadOrProtected(x, z, 4)) continue;
    const y = getGroundHeightFn(x, z);
    if (y < 1.5) continue;
    const slope = getSlope(x, z);
    if (slope > 0.18 || y > 38) {
      const s = 0.8 + rand() * 1.9;
      rocks.push({ x, y: y - 0.38, z, s, yaw: rand() * 6.28 });
      registerCircleFn(x, z, 1.45 * s, 'rock');
    }
  }

  for (let i = 0; i < 140; i++) {
    const theta = (i / 140) * Math.PI * 2 + (rand() - 0.5) * 0.03;
    const coastR = getIslandCoastRadius(theta);
    const testX = ISLAND_CENTER_X + Math.cos(theta) * (coastR - 14);
    const testZ = ISLAND_CENTER_Z + Math.sin(theta) * (coastR - 14);
    if (Math.abs(testX - 355) < 26 && testZ > 600) continue;
    if (testX > -325 && testX < 235 && testZ > 450 && testZ < 642) {
      if (i % 2 === 0 && Math.abs(testX + 66) > 22) {
        palms.push({ x: testX, y: -0.35, z: 646, s: 0.92 + rand() * 0.3, yaw: rand() * 6.28, bend: 0.12 + rand() * 0.14 });
        registerCircleFn(testX, 646, 0.55, 'tree');
      }
      continue;
    }

    const palmR = coastR - (12 + rand() * 18);
    const px = ISLAND_CENTER_X + Math.cos(theta) * palmR;
    const pz = ISLAND_CENTER_Z + Math.sin(theta) * palmR;
    const py = getGroundHeightFn(px, pz);
    if (py >= -0.4 && py < 9.5 && !isRoadOrProtected(px, pz, 2)) {
      if (rand() < 0.62) {
        palms.push({ x: px, y: py - 0.25, z: pz, s: 0.85 + rand() * 0.42, yaw: rand() * 6.28, bend: 0.1 + rand() * 0.2 });
        registerCircleFn(px, pz, 0.55, 'tree');
      } else {
        bushes.push({ x: px, y: py - 0.1, z: pz, s: 1.05 + rand() * 0.75, yaw: rand() * 6.28, tint: 0x5c8549 });
      }
    }

    const reedR = coastR - (3 + rand() * 10);
    const rx = ISLAND_CENTER_X + Math.cos(theta) * reedR;
    const rz = ISLAND_CENTER_Z + Math.sin(theta) * reedR;
    const ry = getGroundHeightFn(rx, rz);
    if (ry >= -1.1 && ry < 3.2 && !isRoadOrProtected(rx, rz, 1)) {
      for (let t = 0; t < 2; t++) {
        reeds.push({
          x: rx + (rand() - 0.5) * 3.8,
          y: ry,
          z: rz + (rand() - 0.5) * 3.8,
          s: 0.8 + rand() * 0.65,
          yaw: rand() * Math.PI
        });
      }
    }
  }

  // Urban Parks, Plazas & Parking
  const parkGrassMat = new THREE.MeshStandardMaterial({ color: 0x457c3a, roughness: 0.92 });
  const pathStoneMat = new THREE.MeshStandardMaterial({ color: 0xc2bdb2, roughness: 0.84 });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x7c5434, roughness: 0.85 });
  const waterPoolMat = new THREE.MeshPhysicalMaterial({ color: 0x2299c7, roughness: 0.12, clearcoat: 0.85 });
  const parkingAsphaltMat = new THREE.MeshStandardMaterial({ color: 0x2b323d, roughness: 0.88 });
  const parkingLineMat = new THREE.MeshBasicMaterial({ color: 0xdbe2ea });

  for (const pb of parkBlocks) {
    const { bx, bz, kind } = pb;
    if (kind === 'park') {
      const lawn = new THREE.Mesh(new THREE.BoxGeometry(47.2, 0.12, 47.2), parkGrassMat);
      lawn.position.set(bx, 0.25, bz);
      lawn.receiveShadow = true;
      scene.add(lawn);

      const pathA = new THREE.Mesh(new THREE.PlaneGeometry(46, 3.6), pathStoneMat);
      pathA.rotation.x = -Math.PI / 2;
      pathA.position.set(bx, 0.33, bz);
      const pathB = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 46), pathStoneMat);
      pathB.rotation.x = -Math.PI / 2;
      pathB.position.set(bx, 0.33, bz);
      scene.add(pathA, pathB);

      const rim = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.7, 0.65, 16), pathStoneMat);
      rim.position.set(bx, 0.52, bz);
      const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 3.7, 0.16, 16), waterPoolMat);
      basin.position.set(bx, 0.78, bz);
      scene.add(rim, basin);
      registerCircleFn(bx, bz, 4.6, 'prop');

      for (const [ox, oz] of [[-14, -14], [14, -14], [-14, 14], [14, 14]]) {
        oaks.push({ x: bx + ox, y: 0.18, z: bz + oz, s: 0.92, yaw: rand() * 6.28 });
        registerCircleFn(bx + ox, bz + oz, 0.7, 'tree');
        bushes.push({ x: bx + ox * 0.72, y: 0.22, z: bz + oz * 0.72, s: 0.72, yaw: rand() * 6.28, tint: 0x3b7a38 });
      }
      for (const [ox, oz, ry] of [[0, 7.5, 0], [0, -7.5, 0], [7.5, 0, Math.PI / 2]]) {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.55, 0.7), benchMat);
        bench.position.set(bx + ox, 0.58, bz + oz);
        bench.rotation.y = ry;
        scene.add(bench);
      }
    } else if (kind === 'plaza') {
      const paving = new THREE.Mesh(new THREE.BoxGeometry(47.6, 0.14, 47.6), pathStoneMat);
      paving.position.set(bx, 0.26, bz);
      paving.receiveShadow = true;
      scene.add(paving);

      const pedestal = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.2, 6.2), new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.75 }));
      pedestal.position.set(bx, 0.85, bz);
      const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.1, 8.5, 4), pathStoneMat);
      obelisk.position.set(bx, 5.4, bz);
      obelisk.rotation.y = Math.PI / 4;
      scene.add(pedestal, obelisk);
      registerCircleFn(bx, bz, 3.8, 'prop');

      for (const [ox, oz] of [[-16, -16], [16, -16], [-16, 16], [16, 16]]) {
        cypresses.push({ x: bx + ox, y: 0.2, z: bz + oz, s: 0.95, yaw: rand() * 6.28 });
        registerCircleFn(bx + ox, bz + oz, 0.55, 'tree');
      }
    } else if (kind === 'parking') {
      const lot = new THREE.Mesh(new THREE.BoxGeometry(47.2, 0.08, 47.2), parkingAsphaltMat);
      lot.position.set(bx, 0.24, bz);
      lot.receiveShadow = true;
      scene.add(lot);
      for (let s = -16; s <= 16; s += 6.4) {
        const lA = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 6.5), parkingLineMat);
        lA.rotation.x = -Math.PI / 2;
        lA.position.set(bx + s, 0.30, bz - 13);
        const lB = lA.clone();
        lB.position.set(bx + s, 0.30, bz + 13);
        scene.add(lA, lB);
      }
      for (const [ox, oz] of [[-21, -21], [21, -21], [-21, 21], [21, 21]]) {
        oaks.push({ x: bx + ox, y: 0.18, z: bz + oz, s: 0.78, yaw: rand() * 6.28 });
        registerCircleFn(bx + ox, bz + oz, 0.58, 'tree');
      }
    }
  }

  const planterGeo = new THREE.BoxGeometry(2.0, 0.26, 2.0);
  const planterMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.88 });
  const planterPositions = [];
  for (let ave = -198; ave <= 198; ave += 66) {
    for (let bz = -264; bz <= 198; bz += 66) {
      for (const alongOff of [20, 46]) {
        const px = ave + 11.4;
        const pz = bz + alongOff;
        if (Math.abs(px) < 332 && Math.abs(pz) < 332) {
          planterPositions.push({ x: px, z: pz });
          oaks.push({ x: px, y: 0.22, z: pz, s: 0.62, yaw: rand() * 6.28 });
          registerCircleFn(px, pz, 0.45, 'tree');
        }
      }
    }
  }
  const planters = new THREE.InstancedMesh(planterGeo, planterMat, planterPositions.length);
  planterPositions.forEach((p, idx) => {
    dummy.position.set(p.x, 0.28, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    planters.setMatrixAt(idx, dummy.matrix);
  });
  planters.instanceMatrix.needsUpdate = true;
  planters.frustumCulled = true;
  planters.computeBoundingSphere();
  scene.add(planters);

  for (const [hx, hz] of [[-52, -16], [-14, -16], [-118, -16], [-80, -16], [-52, -50], [-118, -50]]) {
    bushes.push({ x: hx, y: 0.22, z: hz, s: 0.9, yaw: 0, tint: 0x2e6f34 });
  }

  const finalizeInst = (im) => {
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.frustumCulled = true;
    im.computeBoundingSphere();
    return im;
  };

  const barkMat = new THREE.MeshStandardMaterial({ color: 0x624532, roughness: 0.94 });
  const cypressBarkMat = new THREE.MeshStandardMaterial({ color: 0x523928, roughness: 0.95 });

  if (pines.length > 0) {
    const pTrunkGeo = new THREE.CylinderGeometry(0.24, 0.44, 6.4, 7);
    const pCrownGeo = new THREE.SphereGeometry(3.5, 9, 7);
    pCrownGeo.scale(1.25, 0.48, 1.25);
    const pCrownMat = new THREE.MeshStandardMaterial({ color: 0x2e6231, roughness: 0.84 });

    const pTrunks = new THREE.InstancedMesh(pTrunkGeo, barkMat, pines.length);
    const pCrowns = new THREE.InstancedMesh(pCrownGeo, pCrownMat, pines.length);
    pines.forEach((p, i) => {
      dummy.rotation.set(0.03, p.yaw, 0.02);
      dummy.scale.setScalar(p.s);
      dummy.position.set(p.x, p.y + 3.1 * p.s, p.z);
      dummy.updateMatrix();
      pTrunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, p.y + 6.5 * p.s, p.z);
      dummy.updateMatrix();
      pCrowns.setMatrixAt(i, dummy.matrix);

      colorTmp.setHex(i % 2 === 0 ? 0x2e6231 : 0x377237);
      pCrowns.setColorAt(i, colorTmp);
    });
    scene.add(finalizeInst(pTrunks), finalizeInst(pCrowns));
  }

  if (oaks.length > 0) {
    const oTrunkGeo = new THREE.CylinderGeometry(0.26, 0.42, 3.8, 7);
    const oCrown1Geo = new THREE.DodecahedronGeometry(2.7, 1);
    const oCrown2Geo = new THREE.DodecahedronGeometry(2.0, 0);
    const oCrownMat = new THREE.MeshStandardMaterial({ color: 0x3f7836, roughness: 0.85 });

    const oTrunks = new THREE.InstancedMesh(oTrunkGeo, barkMat, oaks.length);
    const oC1 = new THREE.InstancedMesh(oCrown1Geo, oCrownMat, oaks.length);
    const oC2 = new THREE.InstancedMesh(oCrown2Geo, oCrownMat, oaks.length);
    oaks.forEach((p, i) => {
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.setScalar(p.s);
      dummy.position.set(p.x, p.y + 1.85 * p.s, p.z);
      dummy.updateMatrix();
      oTrunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, p.y + 4.7 * p.s, p.z);
      dummy.scale.set(p.s * 1.15, p.s * 0.92, p.s * 1.05);
      dummy.updateMatrix();
      oC1.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x + Math.cos(p.yaw) * 1.1 * p.s, p.y + 5.7 * p.s, p.z + Math.sin(p.yaw) * 1.1 * p.s);
      dummy.scale.setScalar(p.s * 0.9);
      dummy.updateMatrix();
      oC2.setMatrixAt(i, dummy.matrix);

      colorTmp.setHex(i % 3 === 0 ? 0x3f7836 : i % 3 === 1 ? 0x4f843a : 0x35682f);
      oC1.setColorAt(i, colorTmp);
      oC2.setColorAt(i, colorTmp);
    });
    scene.add(finalizeInst(oTrunks), finalizeInst(oC1), finalizeInst(oC2));
  }

  if (cypresses.length > 0) {
    const cTrunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 2.4, 6);
    const cBodyGeo = new THREE.ConeGeometry(1.15, 8.8, 8);
    const cMat = new THREE.MeshStandardMaterial({ color: 0x244d2a, roughness: 0.86 });

    const cTrunks = new THREE.InstancedMesh(cTrunkGeo, cypressBarkMat, cypresses.length);
    const cBodies = new THREE.InstancedMesh(cBodyGeo, cMat, cypresses.length);
    cypresses.forEach((p, i) => {
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.setScalar(p.s);
      dummy.position.set(p.x, p.y + 1.1 * p.s, p.z);
      dummy.updateMatrix();
      cTrunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, p.y + 5.4 * p.s, p.z);
      dummy.scale.set(p.s * 0.92, p.s * 1.12, p.s * 0.92);
      dummy.updateMatrix();
      cBodies.setMatrixAt(i, dummy.matrix);
    });
    scene.add(finalizeInst(cTrunks), finalizeInst(cBodies));
  }

  if (bushes.length > 0) {
    const bGeo = new THREE.DodecahedronGeometry(1.15, 0);
    const bMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const bInst = new THREE.InstancedMesh(bGeo, bMat, bushes.length);
    bushes.forEach((p, i) => {
      dummy.position.set(p.x, p.y + 0.65 * p.s, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.s * 1.25, p.s * 0.72, p.s * 1.15);
      dummy.updateMatrix();
      bInst.setMatrixAt(i, dummy.matrix);
      colorTmp.setHex(p.tint || 0x3b6e32);
      bInst.setColorAt(i, colorTmp);
    });
    scene.add(finalizeInst(bInst));
  }

  if (rocks.length > 0) {
    const rGeo = new THREE.IcosahedronGeometry(1.65, 0);
    const rMat = new THREE.MeshStandardMaterial({ color: 0x737b84, roughness: 0.9 });
    const rInst = new THREE.InstancedMesh(rGeo, rMat, rocks.length);
    rocks.forEach((p, i) => {
      dummy.position.set(p.x, p.y + 0.45 * p.s, p.z);
      dummy.rotation.set(i * 0.7, p.yaw, i * 0.3);
      dummy.scale.set(p.s * 1.25, p.s * 0.74, p.s);
      dummy.updateMatrix();
      rInst.setMatrixAt(i, dummy.matrix);
    });
    scene.add(finalizeInst(rInst));
  }

  if (palms.length > 0) {
    const pSeg1Geo = new THREE.CylinderGeometry(0.24, 0.40, 4.4, 7);
    const pSeg2Geo = new THREE.CylinderGeometry(0.18, 0.25, 4.2, 7);
    const palmBarkMat = new THREE.MeshStandardMaterial({ color: 0x826040, roughness: 0.92 });
    const frondGeo = new THREE.ConeGeometry(3.4, 1.85, 7);
    const frondMat = new THREE.MeshStandardMaterial({ color: 0x338036, roughness: 0.78 });

    const seg1 = new THREE.InstancedMesh(pSeg1Geo, palmBarkMat, palms.length);
    const seg2 = new THREE.InstancedMesh(pSeg2Geo, palmBarkMat, palms.length);
    const crowns = new THREE.InstancedMesh(frondGeo, frondMat, palms.length);
    palms.forEach((p, i) => {
      const cosY = Math.cos(p.yaw);
      const sinY = Math.sin(p.yaw);
      const b = p.bend || 0.14;
      dummy.rotation.set(b * sinY, p.yaw, -b * cosY);
      dummy.scale.setScalar(p.s);
      dummy.position.set(p.x, p.y + 2.1 * p.s, p.z);
      dummy.updateMatrix();
      seg1.setMatrixAt(i, dummy.matrix);

      const midX = p.x + cosY * b * 3.8 * p.s;
      const midZ = p.z + sinY * b * 3.8 * p.s;
      dummy.rotation.set(b * 1.7 * sinY, p.yaw, -b * 1.7 * cosY);
      dummy.position.set(midX, p.y + 5.8 * p.s, midZ);
      dummy.updateMatrix();
      seg2.setMatrixAt(i, dummy.matrix);

      const topX = p.x + cosY * b * 8.6 * p.s;
      const topZ = p.z + sinY * b * 8.6 * p.s;
      dummy.rotation.set(0.06, p.yaw, 0.04);
      dummy.position.set(topX, p.y + 7.9 * p.s, topZ);
      dummy.scale.set(p.s * 1.25, p.s * 0.85, p.s * 1.25);
      dummy.updateMatrix();
      crowns.setMatrixAt(i, dummy.matrix);
    });
    scene.add(finalizeInst(seg1), finalizeInst(seg2), finalizeInst(crowns));
  }

  let reedUniforms = null;
  if (reeds.length > 0) {
    const reedTex = makeReedTexture();
    const reedGeo = new THREE.PlaneGeometry(1.7, 1.9);
    reedGeo.translate(0, 0.95, 0);
    reedUniforms = { uTime: { value: 0 } };
    const reedMat = new THREE.MeshStandardMaterial({
      map: reedTex,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.9
    });
    reedMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = reedUniforms.uTime;
      shader.vertexShader = `uniform float uTime;\n` + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float sway = sin(uTime * 2.1 + instanceMatrix[3][0] * 0.17 + instanceMatrix[3][2] * 0.13) * 0.18;
         transformed.x += sway * (position.y * 0.6);`
      );
    };
    const rInst = new THREE.InstancedMesh(reedGeo, reedMat, reeds.length * 2);
    let idx = 0;
    reeds.forEach((p) => {
      for (let c = 0; c < 2; c++) {
        dummy.position.set(p.x, p.y - 0.06, p.z);
        dummy.rotation.set(0, p.yaw + c * (Math.PI * 0.5), 0);
        dummy.scale.setScalar(p.s);
        dummy.updateMatrix();
        rInst.setMatrixAt(idx++, dummy.matrix);
      }
    });
    scene.add(finalizeInst(rInst));
  }

  return { reedUniforms };
}

export function updateSeaAndFloraAnimation(coastAnim, dt, timeSec, weather = null) {
  if (!coastAnim) return;
  const detail = coastAnim.seaDetail || 'waves';

  if (coastAnim.seaUniforms) {
    coastAnim.seaUniforms.uTime.value = timeSec;
    coastAnim.seaUniforms.uWaveAmp.value = detail === 'static' ? 0.0 : 1.0;
    coastAnim.seaUniforms.uFoamAmt.value = detail === 'static' ? 0.25 : (detail === 'foam' ? 1.0 : 0.72);
    if (weather) {
      if (weather.skyUniforms && weather.skyUniforms.sunDir) {
        coastAnim.seaUniforms.uSunDir.value.copy(weather.skyUniforms.sunDir.value);
      }
      coastAnim.seaUniforms.uDayFactor.value = weather.dayFactor ?? 1.0;
      if (weather.scene && weather.scene.fog) {
        coastAnim.seaUniforms.uFogColor.value.copy(weather.scene.fog.color);
        coastAnim.seaUniforms.uFogDensity.value = weather.scene.fog.density;
      }
    }
  }

  if (coastAnim.boats) {
    for (let i = 0; i < coastAnim.boats.length; i++) {
      const b = coastAnim.boats[i];
      if (detail === 'static') {
        b.mesh.position.y = b.baseY;
        b.mesh.rotation.set(0, b.rotY, 0);
      } else {
        b.mesh.position.y = b.baseY + Math.sin(timeSec * 1.6 + b.phase) * 0.14;
        b.mesh.rotation.x = Math.sin(timeSec * 1.2 + b.phase) * 0.035;
        b.mesh.rotation.z = Math.cos(timeSec * 1.45 + b.phase) * 0.045;
      }
    }
  }

  if (coastAnim.lighthouseBeam) {
    coastAnim.lighthouseBeam.rotation.y += dt * 0.72;
  }

  if (coastAnim.reedUniforms) {
    coastAnim.reedUniforms.uTime.value = timeSec;
  }
}
