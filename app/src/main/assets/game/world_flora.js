import * as THREE from 'three';

// Unified Mediterranean Island geometry constants shared by 3D terrain, foam, marina, lighthouse & 2D minimap
export const SEA_LEVEL = -1.6;
export const ISLAND_CENTER_X = 240;
export const ISLAND_CENTER_Z = -120;

// Organic elliptical island coastline with scenic bays & headlands enclosing:
// Metropoli (-340..340), Valverde (0, -880), Pietralta (940, 0), and Coastal Airport (-350..260, 440..635)
export function getIslandCoastRadius(theta) {
  // Elliptical base aligned with the 4 landmarks so South coast sits cleanly near z ~ 648..710
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  // Semi-axes: Rx = 990 (West to -750, East to +1230), Rz = 930 (North to -1050, South to +810)
  // Slightly trim South-West bay right below Airport seawall (z ~ 645) while keeping headlands dramatic
  const baseR = 1.0 / Math.hypot(cosT / 990, sinT / 915);
  const organic = 42 * Math.sin(3 * theta) + 24 * Math.cos(5 * theta + 0.8);
  // Gentle bay carve right south of the Coastal Airport (theta ~ 1.85 rad, x ~ -60, z ~ 648)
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

// Pre-sampled coastline polygon in world coords for the rotating 2D minimap (#63)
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

// Procedural 512x512 tiled Mediterranean grass & earth texture (#60)
export function makeNaturalGroundTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Neutral warm-green base so vertex colors modulate cleanly without darkening
  ctx.fillStyle = '#c8d2bc';
  ctx.fillRect(0, 0, 512, 512);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Soft organic soil & meadow patches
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

  // Fine grass blades & pebbled soil grain
  for (let i = 0; i < 9000; i++) {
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

// Procedural alpha-tested beach reed tuft texture for coastal wind-swaying reeds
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
    // Seed plume tip
    ctx.fillStyle = '#d6c89a';
    ctx.beginPath();
    ctx.ellipse(x1, y1, 3.5, 8, (x1 - x0) * 0.008, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Build surrounding 3D Mediterranean Ocean, Shoreline Foam Band, Marina Pier + Moored Boats, and Headland Lighthouse (#48, #62)
export function buildMediterraneanSeaAndCoastFeatures(scene, getGroundHeightFn, registerBoxFn, registerCircleFn) {
  const anim = {
    oceanMesh: null,
    foamMesh: null,
    boats: [],
    lighthouseBeam: null,
    reedUniforms: null,
    seaDetail: 'waves' // 'static' | 'waves' | 'foam'
  };

  // 1. Vast Mediterranean Sea surrounding the entire island (3800 x 3800)
  const seaGeo = new THREE.PlaneGeometry(3800, 3800, 56, 56);
  seaGeo.rotateX(-Math.PI / 2);
  const seaPos = seaGeo.attributes.position;
  const seaBaseY = new Float32Array(seaPos.count);
  for (let i = 0; i < seaPos.count; i++) {
    seaBaseY[i] = 0;
  }
  const seaMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b6fa4,
    roughness: 0.16,
    metalness: 0.24,
    clearcoat: 0.92,
    clearcoatRoughness: 0.14,
    transparent: true,
    opacity: 0.91
  });
  const ocean = new THREE.Mesh(seaGeo, seaMat);
  ocean.position.set(ISLAND_CENTER_X, SEA_LEVEL, ISLAND_CENTER_Z);
  ocean.receiveShadow = true;
  scene.add(ocean);
  anim.oceanMesh = ocean;
  anim._seaBaseY = seaBaseY;

  // 2. Animated Shoreline Foam Strip following exact island coastline (|terrainY - SEA_LEVEL| < 0.35)
  const foamSegs = 128;
  const foamVerts = [];
  const foamUvs = [];
  const foamIndices = [];
  for (let i = 0; i <= foamSegs; i++) {
    const theta = (i / foamSegs) * Math.PI * 2;
    const coastR = getIslandCoastRadius(theta);
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const innerR = coastR - 6;
    const outerR = coastR + 18;
    const ix = ISLAND_CENTER_X + cosT * innerR;
    const iz = ISLAND_CENTER_Z + sinT * innerR;
    const ox = ISLAND_CENTER_X + cosT * outerR;
    const oz = ISLAND_CENTER_Z + sinT * outerR;
    foamVerts.push(ix, SEA_LEVEL + 0.08, iz);
    foamVerts.push(ox, SEA_LEVEL + 0.06, oz);
    foamUvs.push(i / 6, 0, i / 6, 1);
    if (i < foamSegs) {
      const b = i * 2;
      foamIndices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const foamGeo = new THREE.BufferGeometry();
  foamGeo.setAttribute('position', new THREE.Float32BufferAttribute(foamVerts, 3));
  foamGeo.setAttribute('uv', new THREE.Float32BufferAttribute(foamUvs, 2));
  foamGeo.setIndex(foamIndices);

  const foamCanvas = document.createElement('canvas');
  foamCanvas.width = 128;
  foamCanvas.height = 128;
  const fctx = foamCanvas.getContext('2d');
  const fg = fctx.createLinearGradient(0, 0, 0, 128);
  fg.addColorStop(0, 'rgba(235, 248, 255, 0.0)');
  fg.addColorStop(0.28, 'rgba(240, 250, 255, 0.68)');
  fg.addColorStop(0.55, 'rgba(215, 240, 255, 0.38)');
  fg.addColorStop(1, 'rgba(180, 228, 250, 0.0)');
  fctx.fillStyle = fg;
  fctx.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 220; k++) {
    fctx.fillStyle = 'rgba(255,255,255,0.45)';
    fctx.beginPath();
    fctx.arc(Math.random() * 128, 22 + Math.random() * 58, 1.5 + Math.random() * 4, 0, Math.PI * 2);
    fctx.fill();
  }
  const foamTex = new THREE.CanvasTexture(foamCanvas);
  foamTex.wrapS = THREE.RepeatWrapping;
  foamTex.wrapT = THREE.ClampToEdgeWrapping;
  const foamMat = new THREE.MeshBasicMaterial({
    map: foamTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const foamMesh = new THREE.Mesh(foamGeo, foamMat);
  scene.add(foamMesh);
  anim.foamMesh = foamMesh;
  anim._foamTex = foamTex;

  // 3. Coastal Marina Pier + 5 Moored Bobbing Boats on the South-East Bay (x ~ 355, z ~ 640..720)
  const pierX = 355;
  const pierStartZ = 636;
  const pierLen = 78;
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8a6443, roughness: 0.86, metalness: 0.05 });
  const pilingMat = new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.92 });
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.45, pierLen), woodMat);
  pierDeck.position.set(pierX, 0.45, pierStartZ + pierLen * 0.5);
  pierDeck.receiveShadow = true;
  pierDeck.castShadow = true;
  scene.add(pierDeck);

  // Cross finger piers & wooden pilings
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

  // 5 Moored Mediterranean Yachts / Boats gently bobbing next to the marina pier
  const boatColors = [0xf8fafc, 0x0284c7, 0xdc2626, 0xf59e0b, 0x10b981];
  const boatSpots = [
    { x: pierX - 9.5, z: pierStartZ + 28, rotY: 0.12 },
    { x: pierX - 10.2, z: pierStartZ + 54, rotY: -0.08 },
    { x: pierX + 11.5, z: pierStartZ + 38, rotY: Math.PI + 0.06 },
    { x: pierX + 16.5, z: pierStartZ + 64, rotY: Math.PI - 0.1 },
    { x: pierX + 4.5, z: pierStartZ + 84, rotY: Math.PI * 0.52 }
  ];
  const hullWhite = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.25, clearcoat: 0.8 });
  const cabinGlass = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.1, clearcoat: 1.0 });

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

  // 4. Coastal Lighthouse on South-West Headland (x ~ -440, z ~ 615)
  const lhX = -440;
  const lhZ = 615;
  const lhGround = Math.max(0.2, getGroundHeightFn(lhX, lhZ));
  const lhGrp = new THREE.Group();
  const lhWhite = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72 });
  const lhRed = new THREE.MeshStandardMaterial({ color: 0xc82333, roughness: 0.65 });
  const lhBase = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.2, 6, 16), lhWhite);
  lhBase.position.y = 3;
  const lhMid1 = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.4, 7, 16), lhRed);
  lhMid1.position.y = 9.5;
  const lhMid2 = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.6, 7, 16), lhWhite);
  lhMid2.position.y = 16.5;
  const lhMid3 = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.9, 5, 16), lhRed);
  lhMid3.position.y = 22.5;
  const lhLantern = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 2.2, 3.2, 12),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 1.4, transparent: true, opacity: 0.85 })
  );
  lhLantern.position.y = 26.6;
  const lhCap = new THREE.Mesh(new THREE.ConeGeometry(2.7, 2.8, 12), lhRed);
  lhCap.position.y = 29.6;

  // Rotating subtle lighthouse light beam cone
  const beamGrp = new THREE.Group();
  beamGrp.position.y = 26.6;
  const beamGeo = new THREE.ConeGeometry(6.5, 52, 14, 1, true);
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

  return anim;
}

// Build instanced Mediterranean flora: 3 tree species in natural groves, bushes, rocks, coastal palms, tamarisks & beach reeds (#61, #72, #73, #74, #75 + Coastal Flora)
export function buildMediterraneanFloraAndParks(scene, getGroundHeightFn, getBridgeElevFn, registerCircleFn, parkBlocks) {
  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  // Deterministic PRNG so flora layout is consistently rich and never spawns in roads
  let seed = 90210;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const isRoadOrProtected = (x, z, extraMargin = 0) => {
    if (getBridgeElevFn(x, z) !== null) return true;
    // Airport footprint
    if (x >= -345 - extraMargin && x <= 255 + extraMargin && z >= 435 - extraMargin && z <= 638 + extraMargin) return true;
    // Coastal highway to airport
    if (Math.abs(x + 66) < 16 + extraMargin && z >= 325 && z <= 465) return true;
    // Viaduct approaches
    if (Math.abs(z) < 20 + extraMargin && x >= 320 && x <= 855) return true;
    if (Math.abs(x) < 20 + extraMargin && z <= -320 && z >= -805) return true;
    // Valverde & Pietralta centers
    if (Math.abs(x) <= 136 && Math.abs(z + 880) <= 136) return true;
    if (Math.abs(x - 940) <= 136 && Math.abs(z) <= 136) return true;
    // Metropoli road grid (only allow inside dedicated parks, handled separately)
    if (Math.abs(x) <= 346 && Math.abs(z) <= 346) return true;
    return false;
  };

  const getSlope = (x, z) => {
    const e = 2.0;
    const dx = (getGroundHeightFn(x + e, z) - getGroundHeightFn(x - e, z)) / (2 * e);
    const dz = (getGroundHeightFn(x, z + e) - getGroundHeightFn(x, z - e)) / (2 * e);
    return Math.hypot(dx, dz);
  };

  const pines = [];     // Pino marittimo a ombrello
  const oaks = [];      // Leccio / latifoglia a chioma arrotondata
  const cypresses = []; // Cipresso slanciato
  const bushes = [];    // Sottobosco + siepi + tamerici
  const rocks = [];     // Massi rocciosi su pendii
  const palms = [];     // Palme costiere a tronco curvo
  const reeds = [];     // Canne / erbe di spiaggia

  // --- A. 16 Natural Mediterranean Groves + Suburban Edge Transition (#61, #72, #75) ---
  const groveCenters = [
    [-465, -240, 88, 'pine'], [-490, 140, 84, 'oak'], [-380, -520, 92, 'cypress'],
    [-210, -540, 72, 'pine'], [210, -540, 74, 'oak'], [420, -420, 95, 'pine'],
    [470, 250, 92, 'oak'], [650, -320, 88, 'cypress'], [740, 310, 90, 'pine'],
    [-240, -820, 78, 'cypress'], [245, -830, 82, 'oak'], [580, -720, 96, 'pine'],
    [820, -280, 76, 'cypress'], [830, 270, 78, 'oak'], [1080, -210, 72, 'pine'],
    [-475, 420, 74, 'pine']
  ];

  for (const [gx, gz, rad, dom] of groveCenters) {
    const count = 24 + Math.floor(rand() * 14);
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

      // Underbrush bushes around tree base
      if (rand() < 0.55) {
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

  // Suburban edge transition buffer (10–45m outside Metropoli perimeter #75)
  for (let i = 0; i < 110; i++) {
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

  // Rocky outcrops on hill slopes > 0.18 (#72)
  for (let i = 0; i < 320; i++) {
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

  // --- B. Coastal Mediterranean Flora: Curved Palms, Tamarisks & Wind-Swaying Beach Reeds ---
  for (let i = 0; i < 150; i++) {
    const theta = (i / 150) * Math.PI * 2 + (rand() - 0.5) * 0.03;
    const coastR = getIslandCoastRadius(theta);
    // Keep Marina pier & Airport runway corridor clean
    const testX = ISLAND_CENTER_X + Math.cos(theta) * (coastR - 14);
    const testZ = ISLAND_CENTER_Z + Math.sin(theta) * (coastR - 14);
    if (Math.abs(testX - 355) < 26 && testZ > 600) continue;
    if (testX > -325 && testX < 235 && testZ > 450 && testZ < 642) {
      // Along airport beachfront seawall promenade (south of seawall, z ~ 646)
      if (i % 2 === 0 && Math.abs(testX + 66) > 22) {
        palms.push({ x: testX, y: -0.35, z: 646, s: 0.92 + rand() * 0.3, yaw: rand() * 6.28, bend: 0.12 + rand() * 0.14 });
        registerCircleFn(testX, 646, 0.55, 'tree');
      }
      continue;
    }

    // Coastal curved palm on sandy margin (10..26m inland)
    const palmR = coastR - (12 + rand() * 18);
    const px = ISLAND_CENTER_X + Math.cos(theta) * palmR;
    const pz = ISLAND_CENTER_Z + Math.sin(theta) * palmR;
    const py = getGroundHeightFn(px, pz);
    if (py >= -0.4 && py < 9.5 && !isRoadOrProtected(px, pz, 2)) {
      if (rand() < 0.62) {
        palms.push({ x: px, y: py - 0.25, z: pz, s: 0.85 + rand() * 0.42, yaw: rand() * 6.28, bend: 0.1 + rand() * 0.2 });
        registerCircleFn(px, pz, 0.55, 'tree');
      } else {
        // Tamarisk / Mediterranean coastal scrub
        bushes.push({ x: px, y: py - 0.1, z: pz, s: 1.05 + rand() * 0.75, yaw: rand() * 6.28, tint: 0x5c8549 });
      }
    }

    // Beach reeds right near sandy shoreline (3..12m inland)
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

  // --- C. Urban Parks, Plazas, Planter Trees & Hospital/School Hedges (#73, #74) ---
  const parkGrassMat = new THREE.MeshStandardMaterial({ color: 0x457c3a, roughness: 0.92 });
  const pathStoneMat = new THREE.MeshStandardMaterial({ color: 0xc2bdb2, roughness: 0.84 });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x7c5434, roughness: 0.85 });
  const waterPoolMat = new THREE.MeshPhysicalMaterial({ color: 0x2299c7, roughness: 0.12, clearcoat: 1.0 });
  const parkingAsphaltMat = new THREE.MeshStandardMaterial({ color: 0x2b323d, roughness: 0.88 });
  const parkingLineMat = new THREE.MeshBasicMaterial({ color: 0xdbe2ea });

  for (const pb of parkBlocks) {
    const { bx, bz, kind } = pb;
    if (kind === 'park') {
      // Lush urban park lawn with diagonal stone paths, fountain/pond & shade trees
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

      // Central circular stone fountain
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.7, 0.65, 18), pathStoneMat);
      rim.position.set(bx, 0.52, bz);
      const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 3.7, 0.16, 18), waterPoolMat);
      basin.position.set(bx, 0.78, bz);
      scene.add(rim, basin);
      registerCircleFn(bx, bz, 4.6, 'prop');

      // 4 park shade trees & benches in corners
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
      // Italian Piazza with travertine paving, monument obelisk & cypress planters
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
      // Open urban public parking lot with painted stall lines & perimeter hedges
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

  // Sidewalk tree planters every ~18–22m along Metropoli central avenues (strictly outside road lanes >= 11.2m from center!)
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
  scene.add(planters);

  // Ornamental hedges bordering Ospedale Metropoli (-33, -33) and Scuola Metropoli (-99, -33) (#73)
  for (const [hx, hz] of [[-52, -16], [-14, -16], [-118, -16], [-80, -16], [-52, -50], [-118, -50]]) {
    bushes.push({ x: hx, y: 0.22, z: hz, s: 0.9, yaw: 0, tint: 0x2e6f34 });
  }

  // --- D. Build High-Performance InstancedMeshes for Every Flora Species ---
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x624532, roughness: 0.94 });
  const cypressBarkMat = new THREE.MeshStandardMaterial({ color: 0x523928, roughness: 0.95 });

  // 1. Umbrella Maritime Pines (tall curving trunk + wide flattened Mediterranean canopy)
  if (pines.length > 0) {
    const pTrunkGeo = new THREE.CylinderGeometry(0.24, 0.44, 6.4, 8);
    const pCrownGeo = new THREE.SphereGeometry(3.5, 10, 8);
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
    pTrunks.instanceMatrix.needsUpdate = true;
    pCrowns.instanceMatrix.needsUpdate = true;
    if (pCrowns.instanceColor) pCrowns.instanceColor.needsUpdate = true;
    scene.add(pTrunks, pCrowns);
  }

  // 2. Holm Oaks / Broadleaf Trees (branched trunk + organic multi-lobe rounded canopy)
  if (oaks.length > 0) {
    const oTrunkGeo = new THREE.CylinderGeometry(0.26, 0.42, 3.8, 8);
    const oCrown1Geo = new THREE.DodecahedronGeometry(2.7, 1);
    const oCrown2Geo = new THREE.DodecahedronGeometry(2.0, 1);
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
    oTrunks.instanceMatrix.needsUpdate = true;
    oC1.instanceMatrix.needsUpdate = true;
    oC2.instanceMatrix.needsUpdate = true;
    if (oC1.instanceColor) oC1.instanceColor.needsUpdate = true;
    if (oC2.instanceColor) oC2.instanceColor.needsUpdate = true;
    scene.add(oTrunks, oC1, oC2);
  }

  // 3. Italian Cypresses (slender flame silhouette)
  if (cypresses.length > 0) {
    const cTrunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 2.4, 6);
    const cBodyGeo = new THREE.ConeGeometry(1.15, 8.8, 9);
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
    cTrunks.instanceMatrix.needsUpdate = true;
    cBodies.instanceMatrix.needsUpdate = true;
    scene.add(cTrunks, cBodies);
  }

  // 4. Mediterranean Bushes, Underbrush, Hedges & Tamarisks
  if (bushes.length > 0) {
    const bGeo = new THREE.DodecahedronGeometry(1.15, 1);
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
    bInst.instanceMatrix.needsUpdate = true;
    if (bInst.instanceColor) bInst.instanceColor.needsUpdate = true;
    scene.add(bInst);
  }

  // 5. Sculpted Slope Rocks
  if (rocks.length > 0) {
    const rGeo = new THREE.IcosahedronGeometry(1.65, 1);
    const rMat = new THREE.MeshStandardMaterial({ color: 0x737b84, roughness: 0.9 });
    const rInst = new THREE.InstancedMesh(rGeo, rMat, rocks.length);
    rocks.forEach((p, i) => {
      dummy.position.set(p.x, p.y + 0.45 * p.s, p.z);
      dummy.rotation.set(i * 0.7, p.yaw, i * 0.3);
      dummy.scale.set(p.s * 1.25, p.s * 0.74, p.s);
      dummy.updateMatrix();
      rInst.setMatrixAt(i, dummy.matrix);
    });
    rInst.instanceMatrix.needsUpdate = true;
    scene.add(rInst);
  }

  // 6. Coastal Palms with gracefully curved segmented trunks + arched frond rosette
  if (palms.length > 0) {
    const pSeg1Geo = new THREE.CylinderGeometry(0.24, 0.40, 4.4, 8);
    const pSeg2Geo = new THREE.CylinderGeometry(0.18, 0.25, 4.2, 8);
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
    seg1.instanceMatrix.needsUpdate = true;
    seg2.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    scene.add(seg1, seg2, crowns);
  }

  // 7. Wind-Swaying Alpha-Tested Coastal Beach Reeds (crossed billboard planes, alphaTest: 0.5)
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
    rInst.instanceMatrix.needsUpdate = true;
    scene.add(rInst);
  }

  return { reedUniforms };
}

// Per-frame animation for Mediterranean waves, shoreline foam, moored boats, lighthouse beam & coastal reeds
export function updateSeaAndFloraAnimation(coastAnim, dt, timeSec) {
  if (!coastAnim) return;
  const detail = coastAnim.seaDetail || 'waves';

  if (coastAnim.oceanMesh) {
    if (detail === 'static') {
      coastAnim.oceanMesh.position.y = SEA_LEVEL;
    } else {
      coastAnim.oceanMesh.position.y = SEA_LEVEL + Math.sin(timeSec * 1.35) * 0.11;
    }
  }

  if (coastAnim.foamMesh) {
    coastAnim.foamMesh.visible = detail !== 'static';
    if (coastAnim._foamTex && detail === 'foam') {
      coastAnim._foamTex.offset.y = Math.sin(timeSec * 1.1) * 0.12;
      coastAnim._foamTex.offset.x = (timeSec * 0.04) % 1;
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
