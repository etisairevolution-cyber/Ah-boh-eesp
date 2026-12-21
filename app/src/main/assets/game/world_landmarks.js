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

  // Side edge solid white stripes
  ctx.fillStyle = '#e2e8f0';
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

// Builds the 3D Ocean Coastline, Beach, Seawall Promenade, and Large Coastal International Airport
export function buildCoastAndAirport(world, scene, weather, addBuildingFn, registerBoxFn, registerCircleFn) {
  const animState = {
    oceanMesh: null,
    radarDish: null,
    airliners: []
  };

  // 1. 3D Mediterranean Ocean (South Coast, z: 650..1350)
  const oceanGeo = new THREE.PlaneGeometry(2600, 740, 48, 24);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b6fa4,
    roughness: 0.16,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12,
    transparent: true,
    opacity: 0.92
  });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.set(0, -1.65, 1010);
  ocean.receiveShadow = true;
  scene.add(ocean);
  animState.oceanMesh = ocean;

  // Sandy coastline beach & seawall promenade
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xd9c293, roughness: 0.94, metalness: 0.02 });
  const beach = new THREE.Mesh(new THREE.PlaneGeometry(2400, 76), sandMat);
  beach.rotation.x = -Math.PI / 2;
  beach.rotation.x += 0.032; // Gentle slope into the sea
  beach.position.set(0, -0.8, 668);
  beach.receiveShadow = true;
  scene.add(beach);

  // Concrete coastal seawall along airport & waterfront promenade
  const seawallMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72, metalness: 0.12 });
  const seawall = new THREE.Mesh(new THREE.BoxGeometry(920, 2.2, 4.5), seawallMat);
  seawall.position.set(-40, 0.2, 636);
  seawall.receiveShadow = true;
  scene.add(seawall);
  registerBoxFn(-500, 420, 633.5, 638.5, 'seawall');

  // 2. Airport Apron, Runway & Parallel Taxiway
  const tarmacMat = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.85, metalness: 0.06 });
  weather.registerRoadMaterial(tarmacMat);

  const apron = new THREE.Mesh(new THREE.PlaneGeometry(580, 195), tarmacMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(-30, 0.035, 535);
  apron.receiveShadow = true;
  scene.add(apron);

  // Long illuminated Coastal Runway (440m x 38m)
  const runwayMat = new THREE.MeshStandardMaterial({ map: makeRunwayTexture(), roughness: 0.82, metalness: 0.05 });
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

  // Runway edge & approach lights (InstancedMesh, glowing brightly at dusk/night)
  const rwBulbGeo = new THREE.SphereGeometry(0.32, 8, 6);
  const rwWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfde047, emissiveIntensity: 1.8 });
  const rwGreenMat = new THREE.MeshStandardMaterial({ color: 0x86efac, emissive: 0x22c55e, emissiveIntensity: 2.2 });
  const rwBlueMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 1.8 });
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
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff1e1e, emissiveIntensity: 3.2 });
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
  }

  // 6. Coastal Palm Trees along Beachfront Promenade
  const palmPts = [];
  for (let px = -390; px <= 330; px += 28) {
    if (Math.abs(px + 66) < 22) continue;
    palmPts.push({ x: px, z: 646 });
  }
  const palmTrunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 8.2, 8);
  const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5838, roughness: 0.92 });
  const palmLeafGeo = new THREE.ConeGeometry(3.2, 2.2, 7);
  const palmLeafMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.78 });
  const pTrunks = new THREE.InstancedMesh(palmTrunkGeo, palmTrunkMat, palmPts.length);
  const pCrowns = new THREE.InstancedMesh(palmLeafGeo, palmLeafMat, palmPts.length);
  palmPts.forEach((p, i) => {
    dummy.position.set(p.x, 3.8, p.z);
    dummy.rotation.set(0.06, i * 0.8, 0.04);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pTrunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p.x, 8.2, p.z);
    dummy.scale.set(1.25, 0.85, 1.25);
    dummy.updateMatrix();
    pCrowns.setMatrixAt(i, dummy.matrix);
    registerCircleFn(p.x, p.z, 0.55, 'tree');
  });
  pTrunks.instanceMatrix.needsUpdate = true;
  pCrowns.instanceMatrix.needsUpdate = true;
  scene.add(pTrunks, pCrowns);

  // 7. Parked Gate Airliner + Animated Takeoff/Landing Airliner over the Sea
  const parkedJet = buildHighPolyAirlinerMesh(0x0284c7, 0.95);
  parkedJet.position.set(-40, 0.05, 514);
  parkedJet.rotation.y = Math.PI / 2;
  scene.add(parkedJet);
  registerBoxFn(-52, -28, 502, 526, 'aircraft');

  const flyingJet = buildHighPolyAirlinerMesh(0xe11d48, 0.95);
  scene.add(flyingJet);
  animState.airliners.push({ mesh: flyingJet, phase: 0 });

  return animState;
}

// Builds the High Cable-Stayed East Mountain Bridge (28m above datum / 42m above canyon!)
// AND the Elevated North Arch Viaduct (22m above datum / 32m above valley!)
export function buildHighMountainViaducts(scene, weather, getBridgeElevFn, getGroundFn, registerBoxFn) {
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.68, metalness: 0.14 });
  const darkConcMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78, metalness: 0.16 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.82, roughness: 0.25 });
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x242a33, roughness: 0.86, metalness: 0.06 });
  weather.registerRoadMaterial(roadMat);
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const edgeLineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.72, roughness: 0.3 });

  // Helper: build segmented elevated deck matching exact getBridgeElevFn slope
  const buildElevatedDeck = (isEast, startCoord, endCoord, segments) => {
    const step = (endCoord - startCoord) / segments;
    for (let i = 0; i < segments; i++) {
      const a = startCoord + i * step;
      const b = a + step;
      const mid = (a + b) * 0.5;
      const yA = isEast ? (getBridgeElevFn(a, 0) ?? 0) : (getBridgeElevFn(0, a) ?? 0);
      const yB = isEast ? (getBridgeElevFn(b, 0) ?? 0) : (getBridgeElevFn(0, b) ?? 0);
      const yMid = (yA + yB) * 0.5;
      const dy = yB - yA;
      const len = Math.hypot(step, dy) + 0.35;
      const pitch = Math.atan2(dy, step);

      const segGroup = new THREE.Group();
      // Box girder underside + asphalt deck
      const girder = new THREE.Mesh(new THREE.BoxGeometry(isEast ? len : 24.4, 2.2, isEast ? 24.4 : len), concreteMat);
      girder.position.y = -1.14;
      girder.receiveShadow = true;
      girder.castShadow = true;
      segGroup.add(girder);

      const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(isEast ? len : 23.2, isEast ? 23.2 : len), roadMat);
      asphalt.rotation.x = -Math.PI / 2;
      asphalt.position.y = 0.04;
      asphalt.receiveShadow = true;
      segGroup.add(asphalt);

      const centerLine = new THREE.Mesh(new THREE.PlaneGeometry(isEast ? len : 0.36, isEast ? 0.36 : len), stripeMat);
      centerLine.rotation.x = -Math.PI / 2;
      centerLine.position.y = 0.06;
      segGroup.add(centerLine);

      for (const side of [-10.5, 10.5]) {
        const el = new THREE.Mesh(new THREE.PlaneGeometry(isEast ? len : 0.32, isEast ? 0.32 : len), edgeLineMat);
        el.rotation.x = -Math.PI / 2;
        el.position.set(isEast ? 0 : side, 0.06, isEast ? side : 0);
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
  buildElevatedDeck(true, 345, 825, 30);

  // Solid continuous side guardrail colliders along East bridge
  registerBoxFn(345, 825, -13.2, -11.6, 'guardrail');
  registerBoxFn(345, 825, 11.6, 13.2, 'guardrail');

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
    const avMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff2222, emissiveIntensity: 3.0 });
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
  buildElevatedDeck(false, -345, -775, 26);

  registerBoxFn(-13.2, -11.6, -775, -345, 'guardrail');
  registerBoxFn(11.6, 13.2, -775, -345, 'guardrail');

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
    this.cycleDuration = 32; // 13s green + 3s yellow each direction
    this.intersections = [];

    // Shared emissive materials switched every frame based on live cycle phase
    this.nsRedMat = new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 0.1 });
    this.nsYelMat = new THREE.MeshStandardMaterial({ color: 0x422006, emissive: 0xfacc15, emissiveIntensity: 0.1 });
    this.nsGrnMat = new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 2.8 });

    this.ewRedMat = new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 2.8 });
    this.ewYelMat = new THREE.MeshStandardMaterial({ color: 0x422006, emissive: 0xfacc15, emissiveIntensity: 0.1 });
    this.ewGrnMat = new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 0.1 });

    this._buildIntersections(scene, registerCircleFn);
  }

  _buildIntersections(scene, registerCircleFn) {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.34 });
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.35 });

    // Place signalized intersections across inner & mid Metropoli (5x5 = 25 intersections)
    const coords = [-198, -132, -66, 0, 66, 132, 198];
    const poleGeo = new THREE.CylinderGeometry(0.14, 0.2, 6.2, 8);
    const armGeo = new THREE.BoxGeometry(4.4, 0.18, 0.18);
    const boxGeo = new THREE.BoxGeometry(0.56, 1.55, 0.44);
    const lensGeo = new THREE.CircleGeometry(0.16, 10);

    const poleTransforms = [];
    const armTransforms = [];
    const boxTransforms = [];
    const nsRedT = [], nsYelT = [], nsGrnT = [];
    const ewRedT = [], ewYelT = [], ewGrnT = [];

    for (const gx of coords) {
      for (const gz of coords) {
        // Skip outermost corners to keep instancing sleek, signalize all core + arterial junctions
        if (Math.abs(gx) === 198 && Math.abs(gz) === 198) continue;
        this.intersections.push({ x: gx, z: gz });

        // 2 diagonal mast-arm poles per intersection (NE & SW corners) facing both axes cleanly
        const corners = [
          { px: gx + 8.6, pz: gz - 8.6, rotY: 0, isNS: true },
          { px: gx - 8.6, pz: gz + 8.6, rotY: Math.PI, isNS: true },
          { px: gx + 8.6, pz: gz + 8.6, rotY: -Math.PI / 2, isNS: false },
          { px: gx - 8.6, pz: gz - 8.6, rotY: Math.PI / 2, isNS: false }
        ];

        for (const c of corners) {
          poleTransforms.push({ x: c.px, y: 3.1, z: c.pz, rotY: c.rotY });
          registerCircleFn(c.px, c.pz, 0.32, 'traffic_light');

          // Overhanging arm extending toward road lane
          const cosR = Math.cos(c.rotY), sinR = Math.sin(c.rotY);
          const armCx = c.px - cosR * 2.0;
          const armCz = c.pz + sinR * 2.0;
          armTransforms.push({ x: armCx, y: 5.95, z: armCz, rotY: c.rotY });

          const headX = c.px - cosR * 3.5;
          const headZ = c.pz + sinR * 3.5;
          boxTransforms.push({ x: headX, y: 5.35, z: headZ, rotY: c.rotY });

          // Double-sided lenses facing oncoming traffic
          for (const face of [-1, 1]) {
            const lx = headX + sinR * (0.24 * face);
            const lz = headZ + cosR * (0.24 * face);
            const lRot = face > 0 ? c.rotY : c.rotY + Math.PI;
            const targetR = c.isNS ? nsRedT : ewRedT;
            const targetY = c.isNS ? nsYelT : ewYelT;
            const targetG = c.isNS ? nsGrnT : ewGrnT;
            targetR.push({ x: lx, y: 5.8, z: lz, rotY: lRot });
            targetY.push({ x: lx, y: 5.35, z: lz, rotY: lRot });
            targetG.push({ x: lx, y: 4.9, z: lz, rotY: lRot });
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
    if (t < 13) return { ns: 'green', ew: 'red' };
    if (t < 16) return { ns: 'yellow', ew: 'red' };
    if (t < 29) return { ns: 'red', ew: 'green' };
    return { ns: 'red', ew: 'yellow' };
  }

  update(dt) {
    this.timer = (this.timer + dt) % this.cycleDuration;
    const p = this.getPhase();
    this.nsRedMat.emissiveIntensity = p.ns === 'red' ? 3.2 : 0.08;
    this.nsYelMat.emissiveIntensity = p.ns === 'yellow' ? 3.2 : 0.08;
    this.nsGrnMat.emissiveIntensity = p.ns === 'green' ? 3.2 : 0.08;

    this.ewRedMat.emissiveIntensity = p.ew === 'red' ? 3.2 : 0.08;
    this.ewYelMat.emissiveIntensity = p.ew === 'yellow' ? 3.2 : 0.08;
    this.ewGrnMat.emissiveIntensity = p.ew === 'green' ? 3.2 : 0.08;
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

    // Nearest 66m grid intersection
    const nearX = Math.round(x / 66) * 66;
    const nearZ = Math.round(z / 66) * 66;
    if (Math.abs(nearX) > 198 || Math.abs(nearZ) > 198) return false;
    if (Math.abs(nearX) === 198 && Math.abs(nearZ) === 198) return false;

    const dx = nearX - x;
    const dz = nearZ - z;
    const fwdDist = dx * fx + dz * fz;
    const latDist = Math.abs(dx * (-fz) + dz * fx);

    // Stop cleanly right behind the crosswalk stop-line (10.5m..22m ahead of intersection center)
    return latDist < 9.0 && fwdDist > 10.2 && fwdDist < 22.0;
  }

  // Returns true if pedestrian walking direction crosses a currently red-for-cars road (safe!)
  isCrosswalkSafeForPedestrian(x, z, moveAxis) {
    const p = this.getPhase();
    // Crossing an E-W road means moving along N-S -> safe when N-S is green (E-W cars stopped)
    if (moveAxis === 'ns') return p.ns === 'green';
    return p.ew === 'green';
  }
}
