import * as THREE from 'three';

// Shared canvas textures for airport runway markings & signs
function makeRunwayTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1e242d';
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle asphalt grain
  for (let i = 0; i < 6500; i++) {
    const v = 24 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(Math.random() * 1024, Math.random() * 256, 2, 2);
  }

  // Side edge solid matte white stripes (zero daytime bloom #42)
  ctx.fillStyle = '#cfd4dc';
  ctx.fillRect(0, 10, 1024, 7);
  ctx.fillRect(0, 239, 1024, 7);

  // Piano-key threshold markings at both ends
  for (let y = 26; y <= 214; y += 22) {
    ctx.fillRect(14, y, 52, 11);
    ctx.fillRect(958, y, 52, 11);
  }

  // Runway numbers 09 / 27
  ctx.save();
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.translate(106, 128);
  ctx.rotate(Math.PI / 2);
  ctx.fillText('09', 0, 0);
  ctx.restore();

  ctx.save();
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.translate(918, 128);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('27', 0, 0);
  ctx.restore();

  // Centerline dashes
  for (let x = 150; x <= 840; x += 56) {
    ctx.fillRect(x, 123, 32, 10);
  }

  // Touchdown zone blocks
  ctx.fillRect(195, 68, 42, 16);
  ctx.fillRect(195, 172, 42, 16);
  ctx.fillRect(787, 68, 42, 16);
  ctx.fillRect(787, 172, 42, 16);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// High-Poly Commercial Airliner mesh (for animated coastal takeoffs/landings & parked gates)
export function buildHighPolyAirlinerMesh(liveryHex = 0x0284c7, scale = 1.0) {
  const root = new THREE.Group();
  const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, metalness: 0.25, roughness: 0.22, clearcoat: 0.9 });
  const accentMat = new THREE.MeshPhysicalMaterial({ color: liveryHex, metalness: 0.35, roughness: 0.25, clearcoat: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.2 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 });

  // Cylindrical fuselage + nose cone + tapered tail cone
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 26, 20), whiteMat);
  fuse.rotation.z = Math.PI / 2;
  fuse.position.y = 3.2;
  fuse.castShadow = true;
  root.add(fuse);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.9, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), whiteMat);
  nose.rotation.z = -Math.PI / 2;
  nose.scale.set(1, 2.2, 1);
  nose.position.set(13.0, 3.2, 0);
  root.add(nose);

  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.9, 7.5, 18), accentMat);
  tailCone.rotation.z = Math.PI / 2;
  tailCone.position.set(-16.7, 3.5, 0);
  root.add(tailCone);

  // Cockpit wrap windshield
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.85, 2.55), darkMat);
  cockpit.position.set(13.8, 3.85, 0);
  cockpit.rotation.z = -0.22;
  root.add(cockpit);

  // Blue livery belly stripe
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.94, 1.94, 24.5, 18, 1, true, 0.4, 2.3), accentMat);
  stripe.rotation.z = Math.PI / 2;
  stripe.position.y = 3.1;
  root.add(stripe);

  // Swept main wings (left + right)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.lineTo(4.2, 0);
  wingShape.lineTo(-2.4, 15.5);
  wingShape.lineTo(-4.6, 15.5);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.36, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2 });
  wingGeo.rotateX(Math.PI / 2);

  const wingL = new THREE.Mesh(wingGeo, metalMat);
  wingL.position.set(2.0, 2.65, 1.4);
  wingL.rotation.x = -0.05;
  wingL.castShadow = true;
  root.add(wingL);

  const wingR = wingL.clone();
  wingR.scale.z = -1;
  wingR.position.set(2.0, 2.65, -1.4);
  wingR.rotation.x = 0.05;
  root.add(wingR);

  // Twin underwing turbofan engines
  for (const sz of [-5.8, 5.8]) {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.84, 3.4, 16), accentMat);
    nacelle.rotation.z = Math.PI / 2;
    nacelle.position.set(2.2, 1.75, sz);
    const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.3, 14), darkMat);
    intake.rotation.z = Math.PI / 2;
    intake.position.set(3.82, 1.75, sz);
    root.add(nacelle, intake);
  }

  // Swept vertical tail fin & horizontal stabilizers
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(4.2, 0);
  finShape.lineTo(0.8, 6.2);
  finShape.lineTo(-1.4, 6.2);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.32, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2 });
  finGeo.center();
  const vFin = new THREE.Mesh(finGeo, accentMat);
  vFin.position.set(-15.5, 6.8, 0);
  root.add(vFin);

  const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.24, 10.5), metalMat);
  hStab.position.set(-16.2, 3.9, 0);
  root.add(hStab);

  // Wingtip strobe lights
  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  navL.position.set(-1.5, 3.1, -16.8);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  navR.position.set(-1.5, 3.1, 16.8);
  root.add(navL, navR);

  root.scale.setScalar(scale);
  return root;
}

// Builds the Airport Seawall, Fenced Coastal International Airport, Animated Access Gates & AI Airliners
export function buildCoastAndAirport(world, scene, weather, addBuildingFn, registerBoxFn, registerCircleFn, registerBuildingAABBFn) {
  const animState = {
    oceanMesh: null,
    radarDish: null,
    airliners: [],
    airportGates: []
  };

  // Concrete coastal seawall along airport waterfront promenade
  const seawallMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.78, metalness: 0.08 });
  const seawall = new THREE.Mesh(new THREE.BoxGeometry(620, 2.2, 4.5), seawallMat);
  seawall.position.set(-45, 0.15, 636);
  seawall.receiveShadow = true;
  scene.add(seawall);
  registerBoxFn(-355, 265, 633.5, 638.5, 'seawall');

  // 2. Airport Apron, Runway & Parallel Taxiway
  const tarmacMat = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.90, metalness: 0.04 });
  weather.registerRoadMaterial(tarmacMat);

  const apron = new THREE.Mesh(new THREE.PlaneGeometry(548, 186), tarmacMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(-45, 0.035, 540);
  apron.receiveShadow = true;
  scene.add(apron);

  // Long illuminated Coastal Runway (440m x 38m, matte paint roughness 0.92 #42)
  const runwayMat = new THREE.MeshStandardMaterial({
    map: makeRunwayTexture(),
    roughness: 0.92,
    metalness: 0.02,
    emissive: 0x000000,
    emissiveIntensity: 0
  });
  weather.registerRoadMaterial(runwayMat);
  const runway = new THREE.Mesh(new THREE.PlaneGeometry(440, 38), runwayMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(-40, 0.055, 598);
  runway.receiveShadow = true;
  scene.add(runway);

  // Yellow taxiway lines connecting apron to runway
  const taxiLineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const taxiMain = new THREE.Mesh(new THREE.PlaneGeometry(410, 0.7), taxiLineMat);
  taxiMain.rotation.x = -Math.PI / 2;
  taxiMain.position.set(-40, 0.06, 548);
  scene.add(taxiMain);
  for (const cx of [-215, -66, 135]) {
    const conn = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 50), taxiLineMat);
    conn.rotation.x = -Math.PI / 2;
    conn.position.set(cx, 0.06, 573);
    scene.add(conn);
  }

  // Runway edge & approach lights (night-modulated so they never bloom harshly in daylight!)
  const rwBulbGeo = new THREE.SphereGeometry(0.30, 8, 6);
  const rwWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfff8d6, emissive: 0xfde047, emissiveIntensity: 0.0 });
  const rwGreenMat = new THREE.MeshStandardMaterial({ color: 0x86efac, emissive: 0x22c55e, emissiveIntensity: 0.0 });
  const rwBlueMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 0.0 });
  weather.registerNightEmissive(rwWhiteMat, 1.35);
  weather.registerNightEmissive(rwGreenMat, 1.45);
  weather.registerNightEmissive(rwBlueMat, 1.35);
  const dummy = new THREE.Object3D();

  const edgePts = [];
  for (let x = -255; x <= 175; x += 24) {
    edgePts.push({ x, z: 578 });
    edgePts.push({ x, z: 618 });
  }
  const edgeInst = new THREE.InstancedMesh(rwBulbGeo, rwWhiteMat, edgePts.length);
  edgePts.forEach((p, i) => {
    dummy.position.set(p.x, 0.35, p.z);
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    edgeInst.setMatrixAt(i, dummy.matrix);
  });
  edgeInst.instanceMatrix.needsUpdate = true;
  scene.add(edgeInst);

  const threshPts = [];
  for (let z = 582; z <= 614; z += 5.5) {
    threshPts.push({ x: -260, z });
    threshPts.push({ x: 180, z });
  }
  const threshInst = new THREE.InstancedMesh(rwBulbGeo, rwGreenMat, threshPts.length);
  threshPts.forEach((p, i) => {
    dummy.position.set(p.x, 0.38, p.z);
    dummy.updateMatrix();
    threshInst.setMatrixAt(i, dummy.matrix);
  });
  threshInst.instanceMatrix.needsUpdate = true;
  scene.add(threshInst);

  const taxiPts = [];
  for (let x = -230; x <= 150; x += 26) taxiPts.push({ x, z: 540 });
  const taxiInst = new THREE.InstancedMesh(rwBulbGeo, rwBlueMat, taxiPts.length);
  taxiPts.forEach((p, i) => {
    dummy.position.set(p.x, 0.32, p.z);
    dummy.updateMatrix();
    taxiInst.setMatrixAt(i, dummy.matrix);
  });
  taxiInst.instanceMatrix.needsUpdate = true;
  scene.add(taxiInst);

  // 3. Modern Curved-Roof International Airport Terminal (Enterable!)
  addBuildingFn({
    id: 'coast_airport_terminal',
    name: 'Aeroporto Internazionale di Metropoli',
    type: 'mall',
    city: 'Costa Aeroporto',
    x: -66,
    z: 468,
    w: 92,
    d: 34,
    h: 17,
    style: 'glass_terminal',
    color: '#1e3a5f',
    signText: '✈ AEROPORTO INTERNAZIONALE',
    neonColor: '#38bdf8',
    doorSide: 'N',
    enterable: true
  });

  // Curved steel roof ribs + boarding jetways on the tarmac side of the Terminal
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.72, roughness: 0.28 });
  const glassBridgeMat = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, metalness: 0.25, roughness: 0.1, transparent: true, opacity: 0.72 });
  for (let rx = -106; rx <= -26; rx += 16) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(19, 0.45, 8, 22, Math.PI), steelMat);
    rib.rotation.y = Math.PI / 2;
    rib.position.set(rx, 15.2, 468);
    rib.scale.set(1.0, 0.34, 1.0);
    scene.add(rib);
  }
  for (const jx of [-92, -40]) {
    const jetway = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.2, 22), glassBridgeMat);
    jetway.position.set(jx, 5.2, 496);
    const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 5.2, 10), steelMat);
    pier.position.set(jx, 2.6, 504);
    scene.add(jetway, pier);
    registerCircleFn(jx, 504, 0.9, 'airport_prop');
  }

  // 4. Air Traffic Control Tower (High-Poly flared shaft + angled 360 glass cab + rotating radar!)
  const towerX = 58, towerZ = 478;
  const towerGrp = new THREE.Group();
  const concMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.65, metalness: 0.12 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 5.2, 34, 16), concMat);
  shaft.position.y = 17;
  shaft.castShadow = true;
  const deckRing = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 4.2, 3.2, 16), steelMat);
  deckRing.position.y = 35.4;
  const cabGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(7.8, 6.4, 4.8, 16),
    new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, metalness: 0.35, roughness: 0.08, clearcoat: 1.0, transparent: true, opacity: 0.84 })
  );
  cabGlass.position.y = 39.2;
  const cabRoof = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 7.8, 1.2, 16), steelMat);
  cabRoof.position.y = 42.2;
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff2438, emissiveIntensity: 1.6 });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), beaconMat);
  beacon.position.y = 47.6;

  // Rotating radar dish assembly
  const radarGrp = new THREE.Group();
  radarGrp.position.y = 44.2;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 3.2, 8), steelMat);
  const dish = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.35, 0.35), new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.5, roughness: 0.35 }));
  dish.position.y = 1.4;
  radarGrp.add(mast, dish);
  animState.radarDish = radarGrp;

  towerGrp.add(shaft, deckRing, cabGlass, cabRoof, beacon, radarGrp);
  towerGrp.position.set(towerX, 0, towerZ);
  scene.add(towerGrp);
  registerCircleFn(towerX, towerZ, 5.8, 'building');
  if (registerBuildingAABBFn) {
    registerBuildingAABBFn({
      id: 'airport_atc_tower',
      minX: towerX - 7.5, maxX: towerX + 7.5,
      minY: 0, maxY: 47,
      minZ: towerZ - 7.5, maxZ: towerZ + 7.5
    });
  }

  // 5. Twin Arched Airport Hangars (High-Poly curved roofs)
  const hangarMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.55, roughness: 0.42 });
  const hangarTrim = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.4, roughness: 0.5 });
  for (const hx of [-215, 155]) {
    const hz = 478;
    const hg = new THREE.Group();
    const baseWallL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 11, 34), hangarTrim);
    baseWallL.position.set(-19, 5.5, 0);
    const baseWallR = baseWallL.clone();
    baseWallR.position.set(19, 5.5, 0);
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(39, 13, 1.4), hangarTrim);
    backWall.position.set(0, 6.5, -17);
    const archRoof = new THREE.Mesh(new THREE.CylinderGeometry(19.6, 19.6, 35, 20, 1, false, 0, Math.PI), hangarMat);
    archRoof.rotation.x = Math.PI / 2;
    archRoof.rotation.z = Math.PI / 2;
    archRoof.scale.set(0.5, 1, 1);
    archRoof.position.set(0, 11, 0);
    archRoof.castShadow = true;
    hg.add(baseWallL, baseWallR, backWall, archRoof);
    hg.position.set(hx, 0, hz);
    scene.add(hg);
    registerBoxFn(hx - 20, hx + 20, hz - 17.8, hz + 17.5, 'building');
    if (registerBuildingAABBFn) {
      registerBuildingAABBFn({
        id: `airport_hangar_${hx}`,
        minX: hx - 20, maxX: hx + 20,
        minY: 0, maxY: 21,
        minZ: hz - 17.8, maxZ: hz + 17.5
      });
    }
  }

  // 6. Airport Perimeter Metallic Security Fence + 2 Animated Lifting Barrier Access Gates (#43)
  const fencePostMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.72, roughness: 0.35 });
  const fenceMeshMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.6,
    roughness: 0.45,
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide
  });
  const addFenceRun = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 1) return;
    const midX = (x1 + x2) * 0.5;
    const midZ = (z1 + z2) * 0.5;
    const ang = Math.atan2(x2 - x1, z2 - z1);
    const grp = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 2.8), fenceMeshMat);
    panel.scale.set(len * 10, 1, 1);
    panel.rotation.y = Math.PI / 2;
    panel.position.y = 1.45;
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, len), fencePostMat);
    topRail.position.y = 2.85;
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, len), fencePostMat);
    midRail.position.y = 1.45;
    grp.add(panel, topRail, midRail);

    const postCount = Math.max(2, Math.floor(len / 12) + 1);
    for (let i = 0; i < postCount; i++) {
      const t = i / (postCount - 1) - 0.5;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 3.0, 6), fencePostMat);
      post.position.set(0, 1.5, t * len);
      grp.add(post);
    }
    grp.position.set(midX, 0, midZ);
    grp.rotation.y = ang;
    scene.add(grp);

    const minX = Math.min(x1, x2) - 0.45;
    const maxX = Math.max(x1, x2) + 0.45;
    const minZ = Math.min(z1, z2) - 0.45;
    const maxZ = Math.max(z1, z2) + 0.45;
    registerBoxFn(minX, maxX, minZ, maxZ, 'fence');
  };

  // North perimeter with 2 wide access gates: Gate 1 (x = -66, width 26m -> -79..-53) & Gate 2 (x = 120, width 22m -> 109..131)
  addFenceRun(-318, 446, -80, 446);
  addFenceRun(-52, 446, 108, 446);
  addFenceRun(132, 446, 228, 446);
  // West & East perimeter sides down to seawall
  addFenceRun(-318, 446, -318, 634);
  addFenceRun(228, 446, 228, 634);

  // Build 2 visible Guardhouses + Lifting Red/White Barrier Gates
  const boothMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });
  const barrierRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
  const barrierWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  for (const gateCfg of [
    { x: -66, z: 446, halfGap: 13.5, label: 'VARCO TERMINAL' },
    { x: 120, z: 446, halfGap: 11.0, label: 'VARCO HANGAR EST' }
  ]) {
    const booth = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.0, 2.8), boothMat);
    booth.position.set(gateCfg.x - gateCfg.halfGap - 1.8, 1.5, gateCfg.z);
    scene.add(booth);
    registerBoxFn(gateCfg.x - gateCfg.halfGap - 3.5, gateCfg.x - gateCfg.halfGap - 0.1, gateCfg.z - 1.5, gateCfg.z + 1.5, 'building');

    const pivot = new THREE.Group();
    pivot.position.set(gateCfg.x - gateCfg.halfGap + 0.5, 1.25, gateCfg.z);
    const armLen = gateCfg.halfGap * 1.82;
    const armSegs = 6;
    for (let s = 0; s < armSegs; s++) {
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(armLen / armSegs, 0.18, 0.14),
        s % 2 === 0 ? barrierRedMat : barrierWhiteMat
      );
      seg.position.x = (s + 0.5) * (armLen / armSegs);
      pivot.add(seg);
    }
    scene.add(pivot);
    animState.airportGates.push({ x: gateCfg.x, z: gateCfg.z, pivot, openAmt: 0 });
  }

  // 7. Parked Gate Airliner + Animated Commercial Airliner with Full Runway Roll & High Coastal Circuit (#36, #49, #51)
  const parkedJet = buildHighPolyAirlinerMesh(0x0284c7, 0.95);
  parkedJet.position.set(-40, 0.05, 514);
  parkedJet.rotation.y = Math.PI / 2;
  scene.add(parkedJet);
  registerBoxFn(-52, -28, 502, 526, 'aircraft');

  const flyingJet = buildHighPolyAirlinerMesh(0xe11d48, 0.92);
  flyingJet.position.set(-245, 0.1, 598);
  scene.add(flyingJet);
  animState.airliners.push({
    mesh: flyingJet,
    state: 'hold_threshold', // hold_threshold | takeoff_roll | rotate_climb | coastal_circuit | final_approach | landing_roll
    timer: 2.5,
    x: -245,
    y: 0.1,
    z: 598,
    speed: 0,
    circuitT: 0
  });

  return animState;
}

// Builds the High Cable-Stayed East Mountain Bridge (28m above datum / 42m above canyon!)
// AND the Elevated North Arch Viaduct (22m above datum / 32m above valley!)
export function buildHighMountainViaducts(scene, weather, getBridgeElevFn, getGroundFn, registerBoxFn) {
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.68, metalness: 0.14 });
  const darkConcMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78, metalness: 0.16 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.82, roughness: 0.25 });
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: 0.88, metalness: 0.04 });
  weather.registerRoadMaterial(roadMat);
  const stripeMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  const edgeLineMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.36 });

  // Helper: build segmented elevated deck matching exact getBridgeElevFn slope (always ascending step > 0 so deck never flips!)
  const buildElevatedDeck = (isEast, startCoord, endCoord, segments) => {
    const minC = Math.min(startCoord, endCoord);
    const maxC = Math.max(startCoord, endCoord);
    const step = (maxC - minC) / segments;
    for (let i = 0; i < segments; i++) {
      const a = minC + i * step;
      const b = a + step;
      const mid = (a + b) * 0.5;
      const yA = isEast ? (getBridgeElevFn(a, 0) ?? 0) : (getBridgeElevFn(0, a) ?? 0);
      const yB = isEast ? (getBridgeElevFn(b, 0) ?? 0) : (getBridgeElevFn(0, b) ?? 0);
      const yMid = (yA + yB) * 0.5;
      const dy = yB - yA;
      const len = Math.hypot(step, dy) + 0.38;
      const pitch = Math.atan2(dy, step);

      const segGroup = new THREE.Group();
      // Box girder underside strictly below asphalt surface
      const girder = new THREE.Mesh(new THREE.BoxGeometry(isEast ? len : 24.4, 2.2, isEast ? 24.4 : len), concreteMat);
      girder.position.y = -1.16;
      girder.receiveShadow = true;
      girder.castShadow = true;
      segGroup.add(girder);

      const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(isEast ? len : 23.2, isEast ? 23.2 : len), roadMat);
      asphalt.rotation.x = -Math.PI / 2;
      asphalt.position.y = 0.03;
      asphalt.receiveShadow = true;
      segGroup.add(asphalt);

      const centerLine = new THREE.Mesh(new THREE.PlaneGeometry(isEast ? len : 0.38, isEast ? 0.38 : len), stripeMat);
      centerLine.rotation.x = -Math.PI / 2;
      centerLine.position.y = 0.055;
      segGroup.add(centerLine);

      for (const side of [-10.5, 10.5]) {
        const el = new THREE.Mesh(new THREE.PlaneGeometry(isEast ? len : 0.34, isEast ? 0.34 : len), edgeLineMat);
        el.rotation.x = -Math.PI / 2;
        el.position.set(isEast ? 0 : side, 0.055, isEast ? side : 0);
        segGroup.add(el);
      }

      // Solid concrete parapets + metallic top rail along both edges
      for (const side of [-12.0, 12.0]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(isEast ? len : 0.7, 1.35, isEast ? 0.7 : len), concreteMat);
        wall.position.set(isEast ? 0 : side, 0.65, isEast ? side : 0);
        const topBar = new THREE.Mesh(new THREE.BoxGeometry(isEast ? len : 0.25, 0.25, isEast ? 0.25 : len), railMat);
        topBar.position.set(isEast ? 0 : side, 1.55, isEast ? side : 0);
        segGroup.add(wall, topBar);
      }

      if (isEast) {
        segGroup.position.set(mid, yMid, 0);
        segGroup.rotation.z = pitch;
      } else {
        segGroup.position.set(0, yMid, mid);
        segGroup.rotation.x = -pitch;
      }
      scene.add(segGroup);
    }
  };

  // --- 1. EAST CABLE-STAYED MOUNTAIN VIADUCT (x: 345..825, peak y = 28m across twin-mountain canyon!) ---
  buildElevatedDeck(true, 345, 825, 34);

  // Smooth canalized approach plaza & flared entry walls at East A4 junction (x = 330..354, #25, #50)
  const plazaA4 = new THREE.Mesh(new THREE.PlaneGeometry(24, 28), roadMat);
  plazaA4.rotation.x = -Math.PI / 2;
  plazaA4.position.set(341, 0.045, 0);
  plazaA4.receiveShadow = true;
  scene.add(plazaA4);
  for (let s = -9; s <= 9; s += 3) {
    const chev = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.9), edgeLineMat);
    chev.rotation.x = -Math.PI / 2;
    chev.position.set(338, 0.068, s);
    scene.add(chev);
  }
  for (const side of [-1, 1]) {
    const flare = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.05, 0.7), concreteMat);
    flare.position.set(342, 0.52, side * 13.0);
    flare.rotation.y = side * 0.16;
    scene.add(flare);
  }

  // Smooth guardrail colliders inset past flared entry so angled ramp approaches glide smoothly (#25)
  registerBoxFn(354, 818, -13.6, -12.0, 'guardrail');
  registerBoxFn(354, 818, 12.0, 13.6, 'guardrail');

  // Deep canyon river sparkling far below the East bridge (y = -11m)
  const river = new THREE.Mesh(
    new THREE.PlaneGeometry(78, 340),
    new THREE.MeshPhysicalMaterial({ color: 0x0e7490, roughness: 0.14, metalness: 0.28, clearcoat: 1.0 })
  );
  river.rotation.x = -Math.PI / 2;
  river.position.set(585, -10.5, 0);
  scene.add(river);

  // Monumental Twin Cable-Stayed H-Pylons at x = 510 and x = 660 (rising to y = 76m!)
  for (const px of [510, 660]) {
    const deckY = getBridgeElevFn(px, 0) ?? 28;
    const groundY = getGroundFn(px, 0);
    const totalH = 76 - groundY;
    for (const pz of [-13.2, 13.2]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(3.6, totalH, 3.2), concreteMat);
      col.position.set(px, groundY + totalH / 2, pz);
      col.castShadow = true;
      scene.add(col);
    }
    // Upper & lower crossbeams of H-pylon
    const beamTop = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.4, 28.5), concreteMat);
    beamTop.position.set(px, 72, 0);
    const beamMid = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 28.5), concreteMat);
    beamMid.position.set(px, deckY + 18, 0);
    const beamSub = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.2, 28.5), darkConcMat);
    beamSub.position.set(px, deckY - 3.6, 0);
    scene.add(beamTop, beamMid, beamSub);

    // Red aviation warning beacons on pylon tops
    const avMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff2438, emissiveIntensity: 1.6 });
    for (const pz of [-13.2, 13.2]) {
      const av = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), avMat);
      av.position.set(px, 76.6, pz);
      scene.add(av);
    }

    // Fanned steel stay-cables (7 pairs on each side of each pylon)
    for (let k = 1; k <= 7; k++) {
      const anchorY = 72 - k * 3.2;
      const deckOff = k * 11.2;
      for (const dir of [-1, 1]) {
        const dx = px + dir * deckOff;
        const dyDeck = getBridgeElevFn(dx, 0) ?? deckY;
        const spanX = dx - px;
        const spanY = dyDeck - anchorY;
        const cLen = Math.hypot(spanX, spanY);
        const angle = Math.atan2(spanY, spanX);
        for (const pz of [-12.4, 12.4]) {
          const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, cLen, 6), cableMat);
          cable.position.set(px + spanX * 0.5, anchorY + spanY * 0.5, pz);
          cable.rotation.z = angle - Math.PI / 2;
          scene.add(cable);
        }
      }
    }
  }

  // Supporting concrete piers descending to canyon ground along approach spans
  for (const px of [410, 460, 585, 710, 760]) {
    const deckY = getBridgeElevFn(px, 0) ?? 12;
    const gY = getGroundFn(px, 0);
    const h = Math.max(2, deckY - gY - 1.5);
    for (const pz of [-8.5, 8.5]) {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 2.1, h, 10), darkConcMat);
      pier.position.set(px, gY + h / 2, pz);
      scene.add(pier);
    }
  }

  // --- 2. NORTH SCENIC ARCH VIADUCT (z: -345..-775, peak y = 22m across northern mountain pass!) ---
  buildElevatedDeck(false, -345, -775, 30);

  // Smooth canalized approach plaza & flared entry walls at North A1 junction (z = -330..-354, #25, #50)
  const plazaA1 = new THREE.Mesh(new THREE.PlaneGeometry(28, 24), roadMat);
  plazaA1.rotation.x = -Math.PI / 2;
  plazaA1.position.set(0, 0.045, -341);
  plazaA1.receiveShadow = true;
  scene.add(plazaA1);
  for (let s = -9; s <= 9; s += 3) {
    const chev = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.8), edgeLineMat);
    chev.rotation.x = -Math.PI / 2;
    chev.position.set(s, 0.068, -338);
    scene.add(chev);
  }
  for (const side of [-1, 1]) {
    const flare = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.05, 10.5), concreteMat);
    flare.position.set(side * 13.0, 0.52, -342);
    flare.rotation.y = -side * 0.16;
    scene.add(flare);
  }

  registerBoxFn(-13.6, -12.0, -768, -354, 'guardrail');
  registerBoxFn(12.0, 13.6, -768, -354, 'guardrail');

  // Monumental twin parabolic concrete arches + vertical spandrel columns
  for (const ax of [-9.5, 9.5]) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(82, 2.1, 10, 28, Math.PI), concreteMat);
    arch.rotation.y = Math.PI / 2;
    arch.position.set(ax, -16, -560);
    arch.scale.set(1.0, 0.45, 1.0);
    scene.add(arch);
  }
  for (let pz = -420; pz >= -700; pz -= 46) {
    const deckY = getBridgeElevFn(0, pz) ?? 16;
    const gY = getGroundFn(0, pz);
    const h = Math.max(2, deckY - gY - 1.5);
    for (const px of [-8.5, 8.5]) {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.9, h, 10), darkConcMat);
      pier.position.set(px, gY + h / 2, pz);
      scene.add(pier);
    }
  }
}

// Synchronized 3D Traffic Light Controller + High-Poly Mast-Arm Signals at Metropoli intersections
export class TrafficLightSystem {
  constructor(scene, registerCircleFn) {
    this.timer = 0;
    this.cycleDuration = 25; // Clear 10s GREEN -> 2.5s YELLOW -> 10s RED -> 2.5s YELLOW
    this.intersections = [];

    // Shared emissive materials switched every frame based on live cycle phase
    this.nsRedMat = new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xff2438, emissiveIntensity: 0.08 });
    this.nsYelMat = new THREE.MeshStandardMaterial({ color: 0x422006, emissive: 0xfacc15, emissiveIntensity: 0.08 });
    this.nsGrnMat = new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 2.2 });

    this.ewRedMat = new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xff2438, emissiveIntensity: 2.2 });
    this.ewYelMat = new THREE.MeshStandardMaterial({ color: 0x422006, emissive: 0xfacc15, emissiveIntensity: 0.08 });
    this.ewGrnMat = new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 0.08 });

    this._buildIntersections(scene, registerCircleFn);
  }

  _buildIntersections(scene, registerCircleFn) {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.34 });
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.35 });

    const coords = [-198, -132, -66, 0, 66, 132, 198];
    const poleGeo = new THREE.CylinderGeometry(0.14, 0.2, 6.4, 8);
    const armGeo = new THREE.BoxGeometry(4.4, 0.18, 0.18);
    const boxGeo = new THREE.BoxGeometry(0.74, 1.98, 0.52);
    const lensGeo = new THREE.CircleGeometry(0.24, 12);

    const poleTransforms = [];
    const armTransforms = [];
    const boxTransforms = [];
    const nsRedT = [], nsYelT = [], nsGrnT = [];
    const ewRedT = [], ewYelT = [], ewGrnT = [];

    for (const gx of coords) {
      for (const gz of coords) {
        if (Math.abs(gx) === 198 && Math.abs(gz) === 198) continue;
        this.intersections.push({ x: gx, z: gz });

        const corners = [
          { px: gx + 9.1, pz: gz - 9.1, rotY: 0, isNS: true },
          { px: gx - 9.1, pz: gz + 9.1, rotY: Math.PI, isNS: true },
          { px: gx + 9.1, pz: gz + 9.1, rotY: -Math.PI / 2, isNS: false },
          { px: gx - 9.1, pz: gz - 9.1, rotY: Math.PI / 2, isNS: false }
        ];

        for (const c of corners) {
          poleTransforms.push({ x: c.px, y: 3.2, z: c.pz, rotY: c.rotY });
          registerCircleFn(c.px, c.pz, 0.32, 'traffic_light');

          const cosR = Math.cos(c.rotY), sinR = Math.sin(c.rotY);
          const armCx = c.px - cosR * 2.0;
          const armCz = c.pz + sinR * 2.0;
          armTransforms.push({ x: armCx, y: 6.15, z: armCz, rotY: c.rotY });

          const headX = c.px - cosR * 3.5;
          const headZ = c.pz + sinR * 3.5;
          boxTransforms.push({ x: headX, y: 5.45, z: headZ, rotY: c.rotY });

          for (const face of [-1, 1]) {
            const lx = headX + sinR * (0.28 * face);
            const lz = headZ + cosR * (0.28 * face);
            const lRot = face > 0 ? c.rotY : c.rotY + Math.PI;
            const targetR = c.isNS ? nsRedT : ewRedT;
            const targetY = c.isNS ? nsYelT : ewYelT;
            const targetG = c.isNS ? nsGrnT : ewGrnT;
            targetR.push({ x: lx, y: 6.02, z: lz, rotY: lRot });
            targetY.push({ x: lx, y: 5.45, z: lz, rotY: lRot });
            targetG.push({ x: lx, y: 4.88, z: lz, rotY: lRot });
          }
        }
      }
    }

    const dummy = new THREE.Object3D();
    const makeInst = (geo, mat, list) => {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      scene.add(im);
      return im;
    };

    makeInst(poleGeo, poleMat, poleTransforms);
    makeInst(armGeo, poleMat, armTransforms);
    makeInst(boxGeo, housingMat, boxTransforms);
    makeInst(lensGeo, this.nsRedMat, nsRedT);
    makeInst(lensGeo, this.nsYelMat, nsYelT);
    makeInst(lensGeo, this.nsGrnMat, nsGrnT);
    makeInst(lensGeo, this.ewRedMat, ewRedT);
    makeInst(lensGeo, this.ewYelMat, ewYelT);
    makeInst(lensGeo, this.ewGrnMat, ewGrnT);
  }

  getPhase() {
    const t = this.timer % this.cycleDuration;
    if (t < 10.0) return { ns: 'green', ew: 'red' };
    if (t < 12.5) return { ns: 'yellow', ew: 'red' };
    if (t < 22.5) return { ns: 'red', ew: 'green' };
    return { ns: 'red', ew: 'yellow' };
  }

  update(dt) {
    this.timer = (this.timer + dt) % this.cycleDuration;
    const p = this.getPhase();
    this.nsRedMat.emissiveIntensity = p.ns === 'red' ? 2.2 : 0.06;
    this.nsYelMat.emissiveIntensity = p.ns === 'yellow' ? 2.2 : 0.06;
    this.nsGrnMat.emissiveIntensity = p.ns === 'green' ? 2.2 : 0.06;

    this.ewRedMat.emissiveIntensity = p.ew === 'red' ? 2.2 : 0.06;
    this.ewYelMat.emissiveIntensity = p.ew === 'yellow' ? 2.2 : 0.06;
    this.ewGrnMat.emissiveIntensity = p.ew === 'green' ? 2.2 : 0.06;
  }

  // Returns true if a vehicle moving along heading must stop for a red/yellow light ahead
  shouldVehicleStop(x, z, heading) {
    if (Math.abs(x) > 225 || Math.abs(z) > 225) return false;
    const fx = -Math.sin(heading);
    const fz = -Math.cos(heading);
    const movingNS = Math.abs(fz) > Math.abs(fx);
    const p = this.getPhase();
    const signal = movingNS ? p.ns : p.ew;
    if (signal === 'green') return false;

    const nearX = Math.round(x / 66) * 66;
    const nearZ = Math.round(z / 66) * 66;
    if (Math.abs(nearX) > 198 || Math.abs(nearZ) > 198) return false;
    if (Math.abs(nearX) === 198 && Math.abs(nearZ) === 198) return false;

    const dx = nearX - x;
    const dz = nearZ - z;
    const fwdDist = dx * fx + dz * fz;
    const latDist = Math.abs(dx * (-fz) + dz * fx);

    // Stop cleanly right behind the crosswalk stop-line (0..10m before stop-line at 10m from center)
    return latDist < 9.0 && fwdDist > 9.5 && fwdDist < 20.5;
  }

  // Returns true if pedestrian walking direction crosses a currently red-for-cars road (safe!)
  isCrosswalkSafeForPedestrian(x, z, moveAxis) {
    const p = this.getPhase();
    // Crossing an E-W road means moving along N-S -> safe when N-S is green (E-W cars stopped)
    if (moveAxis === 'ns') return p.ns === 'green';
    return p.ew === 'green';
  }
}
