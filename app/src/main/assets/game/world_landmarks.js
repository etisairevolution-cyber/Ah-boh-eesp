import * as THREE from 'three';
import { getLambertMaterial, getBasicMaterial, getSharedRoadMaterials, ROAD_Y } from './materials.js';
import { CITY_DEFS, VIADUCT_SPLINES, VIADUCT_SPEC, HIGHWAY_ZONES } from './road_network.js';

// Shared canvas texture for airport runway markings
function makeRunwayTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1e242d';
  ctx.fillRect(0, 0, 1024, 256);

  for (let i = 0; i < 4500; i++) {
    const v = 24 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(Math.random() * 1024, Math.random() * 256, 2, 2);
  }

  ctx.fillStyle = '#cfd4dc';
  ctx.fillRect(0, 10, 1024, 7);
  ctx.fillRect(0, 239, 1024, 7);

  for (let y = 26; y <= 214; y += 22) {
    ctx.fillRect(14, y, 52, 11);
    ctx.fillRect(958, y, 52, 11);
  }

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

  for (let x = 150; x <= 840; x += 56) ctx.fillRect(x, 123, 32, 10);
  ctx.fillRect(195, 68, 42, 16);
  ctx.fillRect(195, 172, 42, 16);
  ctx.fillRect(787, 68, 42, 16);
  ctx.fillRect(787, 172, 42, 16);

  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Commercial Airliner mesh (shared MeshLambertMaterial, castShadow = false)
export function buildHighPolyAirlinerMesh(liveryHex = 0x0284c7, scale = 1.0) {
  const root = new THREE.Group();
  const whiteMat = getLambertMaterial(0xf8fafc);
  const accentMat = getLambertMaterial(liveryHex);
  const darkMat = getLambertMaterial(0x0f172a);
  const metalMat = getLambertMaterial(0x94a3b8);

  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 26, 16), whiteMat);
  fuse.rotation.z = Math.PI / 2;
  fuse.position.y = 3.2;
  root.add(fuse);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.9, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), whiteMat);
  nose.rotation.z = -Math.PI / 2;
  nose.scale.set(1, 2.2, 1);
  nose.position.set(13.0, 3.2, 0);
  root.add(nose);

  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.9, 7.5, 14), accentMat);
  tailCone.rotation.z = Math.PI / 2;
  tailCone.position.set(-16.7, 3.5, 0);
  root.add(tailCone);

  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.85, 2.55), darkMat);
  cockpit.position.set(13.8, 3.85, 0);
  cockpit.rotation.z = -0.22;
  root.add(cockpit);

  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.94, 1.94, 24.5, 14, 1, true, 0.4, 2.3), accentMat);
  stripe.rotation.z = Math.PI / 2;
  stripe.position.y = 3.1;
  root.add(stripe);

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.lineTo(4.2, 0);
  wingShape.lineTo(-2.4, 15.5);
  wingShape.lineTo(-4.6, 15.5);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.36, bevelEnabled: false });
  wingGeo.rotateX(Math.PI / 2);

  const wingL = new THREE.Mesh(wingGeo, metalMat);
  wingL.position.set(2.0, 2.65, 1.4);
  wingL.rotation.x = -0.05;
  root.add(wingL);

  const wingR = wingL.clone();
  wingR.scale.z = -1;
  wingR.position.set(2.0, 2.65, -1.4);
  wingR.rotation.x = 0.05;
  root.add(wingR);

  for (const sz of [-5.8, 5.8]) {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.84, 3.4, 12), accentMat);
    nacelle.rotation.z = Math.PI / 2;
    nacelle.position.set(2.2, 1.75, sz);
    const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.3, 10), darkMat);
    intake.rotation.z = Math.PI / 2;
    intake.position.set(3.82, 1.75, sz);
    root.add(nacelle, intake);
  }

  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(4.2, 0);
  finShape.lineTo(0.8, 6.2);
  finShape.lineTo(-1.4, 6.2);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.32, bevelEnabled: false });
  finGeo.center();
  const vFin = new THREE.Mesh(finGeo, accentMat);
  vFin.position.set(-15.5, 6.8, 0);
  root.add(vFin);

  const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.24, 10.5), metalMat);
  hStab.position.set(-16.2, 3.9, 0);
  root.add(hStab);

  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 6), getBasicMaterial(0xef4444));
  navL.position.set(-1.5, 3.1, -16.8);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 6), getBasicMaterial(0x22c55e));
  navR.position.set(-1.5, 3.1, 16.8);
  root.add(navL, navR);

  root.scale.setScalar(scale);
  return root;
}

// AI / Playable Helicopter Mesh helper for Living Skies (shared MeshLambertMaterial)
export function buildAmbientHelicopterMesh(bodyHex = 0x0f172a, accentHex = 0x38bdf8) {
  const root = new THREE.Group();
  const bodyMat = getLambertMaterial(bodyHex);
  const accentMat = getLambertMaterial(accentHex);
  const glassMat = getLambertMaterial(0x0f172a, { transparent: true, opacity: 0.72 });
  const metalMat = getLambertMaterial(0x94a3b8);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.55, 4.4), bodyMat);
  cabin.position.set(0, 1.35, 0);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.05, 10, 8), glassMat);
  nose.scale.set(0.98, 0.72, 1.35);
  nose.position.set(0, 1.32, -2.2);
  const tailBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.36, 5.2, 8), bodyMat);
  tailBoom.rotation.x = Math.PI / 2;
  tailBoom.position.set(0, 1.48, 4.4);
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.5, 0.85), accentMat);
  tailFin.position.set(0, 1.95, 6.7);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.24, 3.8), accentMat);
  stripe.position.set(0, 1.15, 0.1);
  for (const sx of [-0.95, 0.95]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.8, 6), metalMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(sx, 0.18, -0.1);
    const s1 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 6), metalMat);
    s1.position.set(sx * 0.85, 0.52, -1.0);
    const s2 = s1.clone();
    s2.position.z = 0.9;
    root.add(skid, s1, s2);
  }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.65, 6), metalMat);
  mast.position.set(0, 2.38, -0.1);
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 2.68, -0.1);
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.06, 0.28), metalMat);
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 9.2), metalMat);
  mainRotor.add(b1, b2);
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.22, 1.85, 6.7);
  const tb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.35, 0.14), metalMat);
  tailRotor.add(tb);

  root.add(cabin, nose, tailBoom, tailFin, stripe, mast, mainRotor, tailRotor);
  return { root, mainRotor, tailRotor };
}

// Builds the Airport Seawall, Fenced Coastal International Airport, Open Hangar (44x12+ DoubleSide), Animated Gates & Living Skies
export function buildCoastAndAirport(world, scene, weather, addBuildingFn, registerBoxFn, registerCircleFn, registerBuildingAABBFn) {
  const animState = {
    oceanMesh: null,
    radarDish: null,
    airliners: [],
    highOrbitAirliners: [],
    aiHelicopters: [],
    airportGates: []
  };

  const seawallMat = getLambertMaterial(0x94a3b8);
  const seawall = new THREE.Mesh(new THREE.BoxGeometry(620, 2.2, 4.5), seawallMat);
  seawall.position.set(-45, 0.15, 636);
  scene.add(seawall);
  registerBoxFn(-355, 265, 633.5, 638.5, 'seawall');

  const tarmacMat = getLambertMaterial(0x262d38, { mapKey: 'tarmac' });
  weather.registerRoadMaterial(tarmacMat);

  const apron = new THREE.Mesh(new THREE.PlaneGeometry(548, 186), tarmacMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(-45, ROAD_Y.ASPHALT, 540);
  apron.renderOrder = 0;
  scene.add(apron);

  const runwayMat = new THREE.MeshLambertMaterial({ map: makeRunwayTexture() });
  weather.registerRoadMaterial(runwayMat);
  const runway = new THREE.Mesh(new THREE.PlaneGeometry(440, 38), runwayMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(-40, ROAD_Y.ASPHALT + 0.01, 598);
  runway.renderOrder = 0;
  scene.add(runway);

  const taxiLineMat = getBasicMaterial(0xfacc15, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const taxiMain = new THREE.Mesh(new THREE.PlaneGeometry(410, 0.7), taxiLineMat);
  taxiMain.rotation.x = -Math.PI / 2;
  taxiMain.position.set(-40, ROAD_Y.LINES, 548);
  taxiMain.renderOrder = 1;
  scene.add(taxiMain);
  for (const cx of [-215, -66, 135]) {
    const conn = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 50), taxiLineMat);
    conn.rotation.x = -Math.PI / 2;
    conn.position.set(cx, ROAD_Y.LINES, 573);
    conn.renderOrder = 1;
    scene.add(conn);
  }

  const rwBulbGeo = new THREE.SphereGeometry(0.30, 6, 5);
  const rwWhiteMat = new THREE.MeshLambertMaterial({ color: 0xfff8d6, emissive: 0xfde047, emissiveIntensity: 0.0 });
  const rwGreenMat = new THREE.MeshLambertMaterial({ color: 0x86efac, emissive: 0x22c55e, emissiveIntensity: 0.0 });
  const rwBlueMat = new THREE.MeshLambertMaterial({ color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 0.0 });
  weather.registerNightEmissive(rwWhiteMat, 1.25);
  weather.registerNightEmissive(rwGreenMat, 1.35);
  weather.registerNightEmissive(rwBlueMat, 1.25);
  const dummy = new THREE.Object3D();

  const makeBulbInst = (pts, mat, yVal) => {
    const im = new THREE.InstancedMesh(rwBulbGeo, mat, pts.length);
    pts.forEach((p, i) => {
      dummy.position.set(p.x, yVal, p.z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = im.receiveShadow = false;
    im.computeBoundingSphere();
    scene.add(im);
  };

  const edgePts = [];
  for (let x = -255; x <= 175; x += 24) {
    edgePts.push({ x, z: 578 });
    edgePts.push({ x, z: 618 });
  }
  makeBulbInst(edgePts, rwWhiteMat, 0.35);

  const threshPts = [];
  for (let z = 582; z <= 614; z += 5.5) {
    threshPts.push({ x: -260, z });
    threshPts.push({ x: 180, z });
  }
  makeBulbInst(threshPts, rwGreenMat, 0.38);

  const taxiPts = [];
  for (let x = -230; x <= 150; x += 26) taxiPts.push({ x, z: 540 });
  makeBulbInst(taxiPts, rwBlueMat, 0.32);

  // Airport Terminal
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

  const steelMat = getLambertMaterial(0xcbd5e1);
  const glassBridgeMat = getLambertMaterial(0x38bdf8, { transparent: true, opacity: 0.72 });
  for (let rx = -106; rx <= -26; rx += 16) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(19, 0.45, 7, 18, Math.PI), steelMat);
    rib.rotation.y = Math.PI / 2;
    rib.position.set(rx, 15.2, 468);
    rib.scale.set(1.0, 0.34, 1.0);
    scene.add(rib);
  }
  for (const jx of [-92, -40]) {
    const jetway = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.2, 22), glassBridgeMat);
    jetway.position.set(jx, 5.2, 496);
    const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 5.2, 8), steelMat);
    pier.position.set(jx, 2.6, 504);
    scene.add(jetway, pier);
    registerCircleFn(jx, 504, 0.9, 'airport_prop');
  }

  // Air Traffic Control Tower
  const towerX = 58, towerZ = 478;
  const towerGrp = new THREE.Group();
  const concMat = getLambertMaterial(0xdbeafe);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 5.2, 34, 12), concMat);
  shaft.position.y = 17;
  const deckRing = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 4.2, 3.2, 12), steelMat);
  deckRing.position.y = 35.4;
  const cabGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(7.8, 6.4, 4.8, 12),
    getLambertMaterial(0x0ea5e9, { transparent: true, opacity: 0.84 })
  );
  cabGlass.position.y = 39.2;
  const cabRoof = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 7.8, 1.2, 12), steelMat);
  cabRoof.position.y = 42.2;
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), getBasicMaterial(0xff2438));
  beacon.position.y = 47.6;

  const radarGrp = new THREE.Group();
  radarGrp.position.y = 44.2;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 3.2, 7), steelMat);
  const dish = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.35, 0.35), getLambertMaterial(0xf8fafc));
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

  // Open Walkable Main Hangar (48x13, DoubleSide walls, zero front blocker, 4 aircraft stalls)
  const hangarMat = getLambertMaterial(0x475569, { side: THREE.DoubleSide });
  const hangarTrim = getLambertMaterial(0xe2e8f0, { side: THREE.DoubleSide });
  const hangarFloorMat = getLambertMaterial(0x334155);
  const bayLightMat = getBasicMaterial(0xfef08a);
  const stallLineMat = getBasicMaterial(0xfacc15, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

  {
    const hx = -215, hz = 478;
    const hw = 48, hd = 34, hh = 13;
    const hg = new THREE.Group();
    const wallL = new THREE.Mesh(new THREE.BoxGeometry(1.2, hh, hd), hangarTrim);
    wallL.position.set(-hw * 0.5, hh * 0.5, 0);
    const wallR = new THREE.Mesh(new THREE.BoxGeometry(1.2, hh, hd), hangarTrim);
    wallR.position.set(hw * 0.5, hh * 0.5, 0);
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(hw + 1.2, hh + 3.5, 1.2), hangarTrim);
    backWall.position.set(0, (hh + 3.5) * 0.5, -hd * 0.5);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(hw - 0.8, hd + 6), hangarFloorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, ROAD_Y.ASPHALT + 0.005, 2.5);
    const archRoof = new THREE.Mesh(new THREE.CylinderGeometry(hw * 0.505, hw * 0.505, hd + 1.0, 16, 1, true, 0, Math.PI), hangarMat);
    archRoof.rotation.x = Math.PI / 2;
    archRoof.rotation.z = Math.PI / 2;
    archRoof.scale.set(0.38, 1, 1);
    archRoof.position.set(0, hh, 0);
    const header = new THREE.Mesh(new THREE.BoxGeometry(hw + 1.2, 1.2, 1.0), hangarMat);
    header.position.set(0, hh - 0.4, hd * 0.5);
    hg.add(wallL, wallR, backWall, floor, archRoof, header);
    for (const lx of [-15, 0, 15]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.18, 0.6), bayLightMat);
      strip.position.set(lx, hh - 0.8, -2);
      hg.add(strip);
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 26), stallLineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(lx, ROAD_Y.LINES, 2);
      hg.add(line);
    }
    hg.position.set(hx, 0, hz);
    scene.add(hg);
    registerBoxFn(hx - hw * 0.5 - 0.8, hx - hw * 0.5 + 0.8, hz - hd * 0.5 - 0.6, hz + hd * 0.5 + 0.4, 'building');
    registerBoxFn(hx + hw * 0.5 - 0.8, hx + hw * 0.5 + 0.8, hz - hd * 0.5 - 0.6, hz + hd * 0.5 + 0.4, 'building');
    registerBoxFn(hx - hw * 0.5 - 0.8, hx + hw * 0.5 + 0.8, hz - hd * 0.5 - 0.8, hz - hd * 0.5 + 0.8, 'building');
    if (registerBuildingAABBFn) {
      registerBuildingAABBFn({
        id: 'airport_hangar_west_roof',
        minX: hx - hw * 0.5, maxX: hx + hw * 0.5,
        minY: hh - 0.5, maxY: hh + 9.5,
        minZ: hz - hd * 0.5, maxZ: hz + hd * 0.5
      });
    }
  }

  // East Utility Hangar
  {
    const hx = 155, hz = 478;
    const hg = new THREE.Group();
    const baseWallL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 11, 34), hangarTrim);
    baseWallL.position.set(-19, 5.5, 0);
    const baseWallR = baseWallL.clone();
    baseWallR.position.set(19, 5.5, 0);
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(39, 13, 1.4), hangarTrim);
    backWall.position.set(0, 6.5, -17);
    const archRoof = new THREE.Mesh(new THREE.CylinderGeometry(19.6, 19.6, 35, 16, 1, false, 0, Math.PI), hangarMat);
    archRoof.rotation.x = Math.PI / 2;
    archRoof.rotation.z = Math.PI / 2;
    archRoof.scale.set(0.5, 1, 1);
    archRoof.position.set(0, 11, 0);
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

  // Airport Apron Helipad
  {
    const hPad = new THREE.Group();
    const padBase = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.5, 0.14, 20), getLambertMaterial(0x334155));
    const ring = new THREE.Mesh(new THREE.RingGeometry(5.6, 6.2, 24), getBasicMaterial(0xfacc15, { side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08;
    const hMat = getBasicMaterial(0xf8fafc);
    const hL = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 5.4), hMat);
    hL.rotation.x = -Math.PI / 2; hL.position.set(-1.6, 0.09, 0);
    const hR = hL.clone(); hR.position.x = 1.6;
    const hC = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.9), hMat);
    hC.rotation.x = -Math.PI / 2; hC.position.set(0, 0.09, 0);
    hPad.add(padBase, ring, hL, hR, hC);
    hPad.position.set(15, ROAD_Y.ASPHALT, 520);
    scene.add(hPad);
  }

  // Airport Perimeter Security Fence + 2 Lifting Gates
  const fencePostMat = getLambertMaterial(0x64748b);
  const fenceMeshMat = getLambertMaterial(0x94a3b8, { transparent: true, opacity: 0.55, side: THREE.DoubleSide });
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

    const postCount = Math.max(2, Math.floor(len / 14) + 1);
    for (let i = 0; i < postCount; i++) {
      const t = i / (postCount - 1) - 0.5;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 3.0, 5), fencePostMat);
      post.position.set(0, 1.5, t * len);
      grp.add(post);
    }
    grp.position.set(midX, 0, midZ);
    grp.rotation.y = ang;
    scene.add(grp);
    registerBoxFn(Math.min(x1, x2) - 0.45, Math.max(x1, x2) + 0.45, Math.min(z1, z2) - 0.45, Math.max(z1, z2) + 0.45, 'fence');
  };

  addFenceRun(-318, 446, -80, 446);
  addFenceRun(-52, 446, 108, 446);
  addFenceRun(132, 446, 228, 446);
  addFenceRun(-318, 446, -318, 634);
  addFenceRun(228, 446, 228, 634);

  const boothMat = getLambertMaterial(0xc8ced6);
  const barrierRedMat = getLambertMaterial(0xdc2626);
  const barrierWhiteMat = getLambertMaterial(0xf8fafc);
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
    for (let s = 0; s < 6; s++) {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(armLen / 6, 0.18, 0.14), s % 2 === 0 ? barrierRedMat : barrierWhiteMat);
      seg.position.x = (s + 0.5) * (armLen / 6);
      pivot.add(seg);
    }
    scene.add(pivot);
    animState.airportGates.push({ x: gateCfg.x, z: gateCfg.z, pivot, openAmt: 0 });
  }

  // Parked & Animated Commercial Airliner
  const parkedJet = buildHighPolyAirlinerMesh(0x0284c7, 0.95);
  parkedJet.position.set(-40, 0.06, 514);
  parkedJet.rotation.y = Math.PI / 2;
  scene.add(parkedJet);
  registerBoxFn(-52, -28, 502, 526, 'aircraft');

  const flyingJet = buildHighPolyAirlinerMesh(0xe11d48, 0.92);
  flyingJet.position.set(-245, 0.1, 598);
  scene.add(flyingJet);
  animState.airliners.push({
    mesh: flyingJet,
    state: 'hold_threshold',
    timer: 2.5,
    x: -245, y: 0.1, z: 598,
    speed: 0, circuitT: 0
  });

  // Living Skies: 2 High-Altitude Orbiting Airliners + 2 AI Helicopters
  const contrailMat = getBasicMaterial(0xf8fafc, { transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false });
  for (let i = 0; i < 2; i++) {
    const hiJet = buildHighPolyAirlinerMesh(i === 0 ? 0x0ea5e9 : 0xf59e0b, 0.85);
    for (const sz of [-5.2, 5.2]) {
      const trail = new THREE.Mesh(new THREE.PlaneGeometry(58, 1.4), contrailMat);
      trail.rotation.x = -Math.PI / 2;
      trail.position.set(-34, 1.9, sz);
      hiJet.add(trail);
    }
    scene.add(hiJet);
    animState.highOrbitAirliners.push({
      mesh: hiJet,
      angle: i * Math.PI + 0.4,
      rx: i === 0 ? 520 : 680,
      rz: i === 0 ? 460 : 580,
      cx: i === 0 ? 20 : -80,
      cz: i === 0 ? -40 : -140,
      alt: i === 0 ? 105 : 124,
      speed: i === 0 ? 0.045 : -0.036
    });
  }

  const helipads = [
    { x: 15, y: 0.2, z: 520, name: 'Aeroporto' },
    { x: -33, y: 29.2, z: -33, name: 'Ospedale Metropoli' },
    { x: 33, y: 126.4, z: 33, name: 'Horizon Corp' },
    { x: -860, y: 66.4, z: 264, name: 'Banca Centrale Lingotto' }
  ];
  for (let h = 0; h < 2; h++) {
    const hm = buildAmbientHelicopterMesh(h === 0 ? 0x0f172a : 0x0284c7, h === 0 ? 0xf59e0b : 0xf8fafc);
    const startPad = helipads[h];
    hm.root.position.set(startPad.x, startPad.y, startPad.z);
    scene.add(hm.root);
    animState.aiHelicopters.push({
      ...hm,
      pads: helipads,
      padIdx: h,
      nextPadIdx: (h + 2) % helipads.length,
      phase: 'idle',
      timer: 5 + h * 4,
      x: startPad.x, y: startPad.y, z: startPad.z,
      heading: 0,
      cruiseAlt: h === 0 ? 142 : 154
    });
  }

  return animState;
}

// Builds 4 Architectural City Toll / Dogana Gates (Metropoli, Valverde, Pietralta, Lingotto):
// - Light gray pillars (#c8ced6), slate-blue canopy (#2b4c6f)
// - Guaranteed non-undefined city title (booth.city || booth.cityName || booth.name || 'Metropoli')
// - Red-white barrier arm HINGED ON THE RIGHT PILLAR rotating cleanly from rotation.z = 0 (closed) to Math.PI * 0.48 (open)
export function buildCityTollGates(scene, registerBoxFn) {
  const tollGates = [];
  const pillarMat = getLambertMaterial(0xc8ced6);
  const canopyMat = getLambertMaterial(0x2b4c6f);
  const stripeMat = getLambertMaterial(0xf59e0b);
  const redMat = getLambertMaterial(0xdc2626);
  const whiteMat = getLambertMaterial(0xf8fafc);
  const postCapMat = getLambertMaterial(0x334155);

  const makeTollSign = (cityName) => {
    const resolved = cityName || 'Metropoli';
    const c = document.createElement('canvas');
    c.width = 512; c.height = 96;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1d3c5e';
    ctx.fillRect(0, 0, 512, 96);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, 502, 86);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`DOGANA ${resolved.toUpperCase()} • PASS €15`, 256, 48);
    const tex = new THREE.CanvasTexture(c);
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // Orient Lingotto gate smoothly along Viadotto A4 Sud entry tangent
  const a4s = VIADUCT_SPLINES.find(v => v.id === 'viaduct_a4_sud');
  const a4sEnd = a4s ? a4s.pts[a4s.pts.length - 2] : { x: -720, z: 264, tx: -1, tz: 0 };
  const lingottoRotY = Math.atan2(a4sEnd.tx, a4sEnd.tz);

  const configs = [
    { id: 'dogana_metropoli_a4', city: 'Metropoli', cityName: 'Metropoli', name: 'Metropoli', x: 338, z: 0, rotY: Math.PI / 2 },
    { id: 'dogana_valverde_a1', city: 'Valverde', cityName: 'Valverde', name: 'Valverde', x: 0, z: -746, rotY: 0 },
    { id: 'dogana_pietralta_a4', city: 'Pietralta', cityName: 'Pietralta', name: 'Pietralta', x: 804, z: 0, rotY: Math.PI / 2 },
    { id: 'dogana_lingotto_a4s', city: 'Lingotto', cityName: 'Lingotto', name: 'Lingotto', x: -724, z: 264, rotY: lingottoRotY }
  ];

  for (const cfg of configs) {
    const cityTitle = cfg.city || cfg.cityName || cfg.name || 'Metropoli';
    const labelText = `Dogana ${cityTitle}`;
    const g = new THREE.Group();

    const canopy = new THREE.Mesh(new THREE.BoxGeometry(24.8, 1.35, 5.8), canopyMat);
    canopy.position.set(0, 6.4, 0);
    const accent = new THREE.Mesh(new THREE.BoxGeometry(25.0, 0.28, 6.0), stripeMat);
    accent.position.set(0, 5.72, 0);
    g.add(canopy, accent);

    // Three light gray pillars (#c8ced6) leaving two 9.2m clear carriageways
    for (const bx of [-11.4, 0, 11.4]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.75, 5.8, 3.8), pillarMat);
      col.position.set(bx, 2.9, 0);
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.55, 4.2), postCapMat);
      base.position.set(bx, 0.28, 0);
      g.add(col, base);
    }

    const signTex = makeTollSign(cityTitle);
    const signMat = new THREE.MeshLambertMaterial({ map: signTex });
    for (const fz of [-3.02, 3.02]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(17.8, 1.95, 0.16), signMat);
      s.position.set(0, 7.65, fz);
      if (fz < 0) s.rotation.y = Math.PI;
      g.add(s);
    }

    // Two red-white lifting barrier arms: EACH hinged on the RIGHT-HAND pillar (+X) of its lane,
    // extending left (-X) across the lane so rotating rotation.z = +0..+Math.PI*0.48 lifts cleanly upward!
    const arms = [];
    const laneConfigs = [
      { hingeX: 10.4, armLen: 8.9 },  // Right carriageway: hinged on right outer pillar (+11.4), extends left toward center
      { hingeX: -0.95, armLen: 8.9 }  // Left carriageway: hinged on center-right pillar (0), extends left toward -11.4
    ];
    for (const lc of laneConfigs) {
      const pivot = new THREE.Group();
      pivot.position.set(lc.hingeX, 1.28, 0);
      pivot.rotation.y = Math.PI;
      const boxMount = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 0.42), postCapMat);
      pivot.add(boxMount);
      for (let s = 0; s < 6; s++) {
        const segLen = lc.armLen / 6;
        const seg = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.16, 0.14), s % 2 === 0 ? redMat : whiteMat);
        seg.position.x = (s + 0.5) * segLen;
        pivot.add(seg);
      }
      g.add(pivot);
      arms.push({ pivot, hingeSide: 'right' });
    }

    g.position.set(cfg.x, ROAD_Y.ASPHALT, cfg.z);
    g.rotation.y = cfg.rotY;
    scene.add(g);

    // Solid colliders only on the 3 pillars
    const cosR = Math.cos(cfg.rotY), sinR = Math.sin(cfg.rotY);
    for (const bx of [-11.4, 0, 11.4]) {
      const wx = cfg.x + bx * cosR;
      const wz = cfg.z - bx * sinR;
      registerBoxFn(wx - 1.1, wx + 1.1, wz - 1.7, wz + 1.7, 'toll_booth');
    }

    tollGates.push({
      id: cfg.id,
      city: cityTitle,
      cityName: cityTitle,
      name: cityTitle,
      label: labelText,
      x: cfg.x,
      z: cfg.z,
      rotY: cfg.rotY,
      arms,
      openAmt: 0,
      paidUntil: 0,
      smashedTimer: 0,
      promptCooldown: 0
    });
  }
  return tollGates;
}

// =========================================================================
// REPLACES LEGACY buildHighMountainViaducts:
// Builds all 4 Fluid Catmull-Rom 2+2 Spline Viaducts (A4, A1, A4 Sud -> Lingotto, SC)
// with gentle banking, 2 lanes x 3.6 per direction (±3.0, ±6.6), central concrete divider
// (2.4 x 0.95) + amber reflectors, outer 2.0 emergency shoulders, New Jersey outer barriers,
// 1.2 girder deck, cable-stayed pylons / arches / piers, and overhead green portals (+4.5m+)!
// =========================================================================
export function buildSplineViaducts(scene, weather, getGroundFn, registerBoxFn) {
  const rm = getSharedRoadMaterials();
  weather.registerRoadMaterial(rm.viaductAsphalt);
  const concreteMat = rm.concrete;
  const darkConcMat = rm.darkConcrete;
  const cableMat = getLambertMaterial(0xe2e8f0);
  const railMat = getLambertMaterial(0x94a3b8);
  const reflectorMat = getBasicMaterial(0xfbbf24);
  const portalSteelMat = getLambertMaterial(0x94a3b8);

  const makePortalSignMat = (text) => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 96;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#046a38';
    ctx.fillRect(0, 0, 512, 96);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, 502, 86);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 48);
    const tex = new THREE.CanvasTexture(c);
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshLambertMaterial({ map: tex });
  };

  // Continuous ribbon builder for any spline offset [latA..latB] at relative height yOff
  const buildRibbonMesh = (pts, latA, latB, yOffA, yOffB, mat, renderOrder = 0) => {
    const n = pts.length;
    const positions = new Float32Array(n * 2 * 3);
    const uvs = new Float32Array(n * 2 * 2);
    const indices = [];
    let arcLen = 0;

    for (let i = 0; i < n; i++) {
      const p = pts[i];
      if (i > 0) arcLen += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      const bankSin = Math.sin(p.bank || 0);
      const ax = p.x + p.nx * latA;
      const az = p.z + p.nz * latA;
      const ay = p.y + yOffA + latA * bankSin;

      const bx = p.x + p.nx * latB;
      const bz = p.z + p.nz * latB;
      const by = p.y + yOffB + latB * bankSin;

      const vi = i * 6;
      positions[vi] = ax; positions[vi + 1] = ay; positions[vi + 2] = az;
      positions[vi + 3] = bx; positions[vi + 4] = by; positions[vi + 5] = bz;

      const ui = i * 4;
      uvs[ui] = 0; uvs[ui + 1] = arcLen * 0.08;
      uvs[ui + 2] = 1; uvs[ui + 3] = arcLen * 0.08;

      if (i < n - 1) {
        const a0 = i * 2, b0 = a0 + 1, a1 = a0 + 2, b1 = a0 + 3;
        indices.push(a0, a1, b0, b0, a1, b1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = renderOrder;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    scene.add(mesh);
    return mesh;
  };

  // Continuous extruded box strip along spline (for girder, central divider, New Jersey barriers)
  const buildBoxStripAlongSpline = (pts, latCenter, halfW, yBottom, yTop, mat) => {
    const n = pts.length;
    // 4 cross-section vertices per ring: bottomLeft, bottomRight, topRight, topLeft -> top + 2 sides + bottom
    const positions = [];
    const indices = [];
    const l0 = latCenter - halfW;
    const l1 = latCenter + halfW;

    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const bSin = Math.sin(p.bank || 0);
      const x0 = p.x + p.nx * l0, z0 = p.z + p.nz * l0;
      const x1 = p.x + p.nx * l1, z1 = p.z + p.nz * l1;
      const yb0 = p.y + yBottom + l0 * bSin, yt0 = p.y + yTop + l0 * bSin;
      const yb1 = p.y + yBottom + l1 * bSin, yt1 = p.y + yTop + l1 * bSin;
      positions.push(x0, yb0, z0, x1, yb1, z1, x1, yt1, z1, x0, yt0, z0);

      if (i < n - 1) {
        const a = i * 4, b = (i + 1) * 4;
        // Top (3->2)
        indices.push(a + 3, b + 3, a + 2, a + 2, b + 3, b + 2);
        // Left side (0->3)
        indices.push(a + 0, b + 0, a + 3, a + 3, b + 0, b + 3);
        // Right side (2->1)
        indices.push(a + 2, b + 2, a + 1, a + 1, b + 2, b + 1);
        // Bottom (1->0)
        indices.push(a + 1, b + 1, a + 0, a + 0, b + 1, b + 0);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    scene.add(mesh);
    return mesh;
  };

  // Overhead Green Highway Portal lifted at least +5.2m above local deck (> +4.5m clearance)
  const addOverheadPortal = (pt, signText) => {
    const yaw = Math.atan2(pt.tx, pt.tz);
    const g = new THREE.Group();
    const span = VIADUCT_SPEC.deckHalfW * 2 + 1.2;
    for (const sx of [-span * 0.5, span * 0.5]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 7.6, 8), portalSteelMat);
      post.position.set(sx, 3.8, 0);
      g.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 0.6, 0.45, 0.45), portalSteelMat);
    beam.position.set(0, 7.35, 0);
    const signMat = makePortalSignMat(signText);
    const boardF = new THREE.Mesh(new THREE.BoxGeometry(11.5, 1.85, 0.18), signMat);
    boardF.position.set(0, 6.25, 0.25); // bottom edge at y = 5.32m (> +4.5m above deck!)
    const boardB = boardF.clone();
    boardB.position.z = -0.25;
    boardB.rotation.y = Math.PI;
    g.add(beam, boardF, boardB);
    g.position.set(pt.x, pt.y + ROAD_Y.ASPHALT, pt.z);
    g.rotation.y = yaw;
    scene.add(g);
  };

  const spec = VIADUCT_SPEC;
  const dummy = new THREE.Object3D();
  const reflectorPositions = [];
  const dashTransforms = [];

  for (const v of VIADUCT_SPLINES) {
    const pts = v.pts;
    const isGroundOnly = v.peakY <= 0.1;

    // 1. Continuous 2+2 Asphalt Carriageway at roadY + 0.06 (renderOrder = 0)
    buildRibbonMesh(pts, -spec.carriagewayHalfW, spec.carriagewayHalfW, ROAD_Y.ASPHALT, ROAD_Y.ASPHALT, rm.viaductAsphalt, 0);

    // 2. Deck Box Girder (1.2 units thick below deck) for elevated viaducts
    if (!isGroundOnly) {
      buildBoxStripAlongSpline(pts, 0, spec.deckHalfW, -spec.girderThickness, ROAD_Y.ASPHALT - 0.02, concreteMat);
    }

    // 3. Central Concrete Divider (width 2.4 -> ±1.2, height 0.95) on elevated viaducts
    if (!isGroundOnly) {
      buildBoxStripAlongSpline(pts, 0, spec.dividerHalfW, ROAD_Y.ASPHALT, ROAD_Y.ASPHALT + spec.dividerHeight, concreteMat);
      // Amber reflectors on central divider every ~22u
      for (let i = 2; i < pts.length - 2; i += 3) {
        const p = pts[i];
        reflectorPositions.push({ x: p.x, y: p.y + ROAD_Y.ASPHALT + spec.dividerHeight + 0.08, z: p.z, yaw: Math.atan2(p.tx, p.tz) });
      }
    } else {
      // Double yellow centerline for ground highway SC
      buildRibbonMesh(pts, -0.35, -0.1, ROAD_Y.LINES, ROAD_Y.LINES, rm.yellowLine, 1);
      buildRibbonMesh(pts, 0.1, 0.35, ROAD_Y.LINES, ROAD_Y.LINES, rm.yellowLine, 1);
    }

    // 4. Solid White Emergency Shoulder Lines at ±8.4 (separating outer 2.0 emergency shoulders) at roadY + 0.09
    buildRibbonMesh(pts, -8.55, -8.25, ROAD_Y.LINES, ROAD_Y.LINES, rm.whiteLine, 1);
    buildRibbonMesh(pts, 8.25, 8.55, ROAD_Y.LINES, ROAD_Y.LINES, rm.whiteLine, 1);

    // 5. Dashed White Lane Dividers at ±4.8 (between inner ±3.0 and outer ±6.6 lanes!) at roadY + 0.09
    for (let i = 1; i < pts.length - 1; i += 2) {
      const p = pts[i];
      const yaw = Math.atan2(p.tx, p.tz);
      for (const lx of [-4.8, 4.8]) {
        const bankY = lx * Math.sin(p.bank || 0);
        dashTransforms.push({
          x: p.x + p.nx * lx,
          y: p.y + ROAD_Y.LINES + bankY,
          z: p.z + p.nz * lx,
          yaw
        });
      }
    }

    // 6. Outer New Jersey Barriers (±10.9) on elevated viaducts
    if (!isGroundOnly) {
      buildBoxStripAlongSpline(pts, -spec.barrierOffset, 0.48, ROAD_Y.ASPHALT, ROAD_Y.ASPHALT + 1.18, concreteMat);
      buildBoxStripAlongSpline(pts, spec.barrierOffset, 0.48, ROAD_Y.ASPHALT, ROAD_Y.ASPHALT + 1.18, concreteMat);
      buildBoxStripAlongSpline(pts, -spec.barrierOffset, 0.14, ROAD_Y.ASPHALT + 1.32, ROAD_Y.ASPHALT + 1.50, railMat);
      buildBoxStripAlongSpline(pts, spec.barrierOffset, 0.14, ROAD_Y.ASPHALT + 1.32, ROAD_Y.ASPHALT + 1.50, railMat);

      // Supporting concrete piers descending to terrain along viaduct
      for (let i = 6; i < pts.length - 5; i += 6) {
        const p = pts[i];
        const gY = getGroundFn(p.x, p.z);
        const h = p.y - spec.girderThickness - gY;
        if (h < 1.8) continue;
        for (const sx of [-7.2, 7.2]) {
          const px = p.x + p.nx * sx;
          const pz = p.z + p.nz * sx;
          const pier = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.75, h + 1.0, 8), darkConcMat);
          pier.position.set(px, gY + h * 0.5 - 0.3, pz);
          scene.add(pier);
        }
      }
    }

    // 7. Signature architectural accents & Overhead Green Portals (+5.3m clearance)
    if (v.id === 'viaduct_a4') {
      addOverheadPortal(pts[Math.floor(pts.length * 0.14)], HIGHWAY_ZONES.A4.eastText);
      addOverheadPortal(pts[Math.floor(pts.length * 0.86)], HIGHWAY_ZONES.A4.westText);

      // Deep canyon river far below Viaduct A4
      const river = new THREE.Mesh(new THREE.PlaneGeometry(78, 340), getLambertMaterial(0x0e7490));
      river.rotation.x = -Math.PI / 2;
      river.position.set(585, -10.5, -10);
      scene.add(river);

      // Twin Cable-Stayed H-Pylons at 38% and 66% of A4 spline
      for (const frac of [0.38, 0.66]) {
        const idx = Math.floor(pts.length * frac);
        const p = pts[idx];
        const yaw = Math.atan2(p.tx, p.tz);
        const gY = getGroundFn(p.x, p.z);
        const topY = 74;
        const totalH = topY - gY;
        const pyGrp = new THREE.Group();
        for (const sx of [-11.8, 11.8]) {
          const col = new THREE.Mesh(new THREE.BoxGeometry(3.0, totalH, 3.0), concreteMat);
          col.position.set(sx, gY + totalH * 0.5, 0);
          pyGrp.add(col);
          const av = new THREE.Mesh(new THREE.SphereGeometry(0.6, 7, 6), getBasicMaterial(0xff2438));
          av.position.set(sx, topY + 0.6, 0);
          pyGrp.add(av);
        }
        const beamTop = new THREE.Mesh(new THREE.BoxGeometry(26.2, 3.0, 2.8), concreteMat);
        beamTop.position.set(0, topY - 3, 0);
        const beamMid = new THREE.Mesh(new THREE.BoxGeometry(26.2, 2.6, 2.8), concreteMat);
        beamMid.position.set(0, p.y + 18, 0);
        pyGrp.add(beamTop, beamMid);
        pyGrp.position.set(p.x, 0, p.z);
        pyGrp.rotation.y = yaw;
        scene.add(pyGrp);

        // Stay-cables fanned fore and aft
        for (let k = 1; k <= 6; k++) {
          const anchorY = topY - 3 - k * 3.4;
          for (const dir of [-1, 1]) {
            const targetIdx = THREE.MathUtils.clamp(idx + dir * k * 2, 1, pts.length - 2);
            const tp = pts[targetIdx];
            for (const sx of [-10.8, 10.8]) {
              const ax = p.x + p.nx * sx, az = p.z + p.nz * sx;
              const bx = tp.x + tp.nx * sx, bz = tp.z + tp.nz * sx;
              const by = tp.y + 0.8;
              const dx = bx - ax, dy = by - anchorY, dz = bz - az;
              const len = Math.hypot(dx, dy, dz);
              const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, len, 5), cableMat);
              cable.position.set((ax + bx) * 0.5, (anchorY + by) * 0.5, (az + bz) * 0.5);
              cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len));
              scene.add(cable);
            }
          }
        }
      }
    } else if (v.id === 'viaduct_a1') {
      addOverheadPortal(pts[Math.floor(pts.length * 0.15)], HIGHWAY_ZONES.A1.northText);
      addOverheadPortal(pts[Math.floor(pts.length * 0.85)], HIGHWAY_ZONES.A1.southText);

      const midPt = pts[Math.floor(pts.length * 0.5)];
      const yaw = Math.atan2(midPt.tx, midPt.tz);
      for (const sx of [-8.8, 8.8]) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(82, 1.9, 8, 24, Math.PI), concreteMat);
        arch.position.set(midPt.x + midPt.nx * sx, -15, midPt.z + midPt.nz * sx);
        arch.rotation.y = yaw + Math.PI / 2;
        arch.scale.set(1.0, 0.44, 1.0);
        scene.add(arch);
      }
    } else if (v.id === 'viaduct_a4_sud') {
      addOverheadPortal(pts[Math.floor(pts.length * 0.15)], HIGHWAY_ZONES.A4S.westText);
      addOverheadPortal(pts[Math.floor(pts.length * 0.85)], HIGHWAY_ZONES.A4S.eastText);

      // Iconic Lingotto twin steel-gold gateway arches over Viaduct A4 Sud
      const goldMat = getLambertMaterial(0xd4a017);
      const midPt = pts[Math.floor(pts.length * 0.5)];
      const yaw = Math.atan2(midPt.tx, midPt.tz);
      for (const sx of [-9.4, 9.4]) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(62, 1.5, 8, 22, Math.PI), goldMat);
        arch.position.set(midPt.x + midPt.nx * sx, midPt.y - 2, midPt.z + midPt.nz * sx);
        arch.rotation.y = yaw + Math.PI / 2;
        arch.scale.set(1.0, 0.42, 1.0);
        scene.add(arch);
      }
    } else if (v.id === 'viaduct_sc') {
      addOverheadPortal(pts[Math.floor(pts.length * 0.55)], HIGHWAY_ZONES.SC.southText);
    }
  }

  // Instanced amber divider reflectors
  if (reflectorPositions.length > 0) {
    const rGeo = new THREE.BoxGeometry(0.32, 0.18, 0.55);
    const rInst = new THREE.InstancedMesh(rGeo, reflectorMat, reflectorPositions.length);
    reflectorPositions.forEach((r, i) => {
      dummy.position.set(r.x, r.y, r.z);
      dummy.rotation.set(0, r.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      rInst.setMatrixAt(i, dummy.matrix);
    });
    rInst.instanceMatrix.needsUpdate = true;
    rInst.castShadow = rInst.receiveShadow = false;
    rInst.computeBoundingSphere();
    scene.add(rInst);
  }

  // Instanced dashed white lane dividers on all 4 viaducts
  if (dashTransforms.length > 0) {
    const dGeo = new THREE.PlaneGeometry(0.24, 4.4);
    dGeo.rotateX(-Math.PI / 2);
    const dInst = new THREE.InstancedMesh(dGeo, rm.whiteLine, dashTransforms.length);
    dashTransforms.forEach((d, i) => {
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(0, d.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      dInst.setMatrixAt(i, dummy.matrix);
    });
    dInst.instanceMatrix.needsUpdate = true;
    dInst.renderOrder = 1;
    dInst.castShadow = dInst.receiveShadow = false;
    dInst.computeBoundingSphere();
    scene.add(dInst);
  }
}

// Synchronized 3D Traffic Light Controller covering intersections across ALL 4 CITIES (Metropoli, Valverde, Pietralta, Lingotto)
export class TrafficLightSystem {
  constructor(scene, registerCircleFn) {
    this.timer = 0;
    this.cycleDuration = 25;
    this.intersections = [];

    this.nsRedMat = new THREE.MeshLambertMaterial({ color: 0x450a0a, emissive: 0xff2438, emissiveIntensity: 0.08 });
    this.nsYelMat = new THREE.MeshLambertMaterial({ color: 0x422006, emissive: 0xfacc15, emissiveIntensity: 0.08 });
    this.nsGrnMat = new THREE.MeshLambertMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 2.0 });

    this.ewRedMat = new THREE.MeshLambertMaterial({ color: 0x450a0a, emissive: 0xff2438, emissiveIntensity: 2.0 });
    this.ewYelMat = new THREE.MeshLambertMaterial({ color: 0x422006, emissive: 0xfacc15, emissiveIntensity: 0.08 });
    this.ewGrnMat = new THREE.MeshLambertMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 0.08 });

    this._buildIntersections(scene, registerCircleFn);
  }

  _buildIntersections(scene, registerCircleFn) {
    const poleMat = getLambertMaterial(0x334155);
    const housingMat = getLambertMaterial(0x0f172a);

    const poleGeo = new THREE.CylinderGeometry(0.14, 0.2, 6.4, 7);
    const armGeo = new THREE.BoxGeometry(4.2, 0.18, 0.18);
    const boxGeo = new THREE.BoxGeometry(0.74, 1.98, 0.52);
    const lensGeo = new THREE.CircleGeometry(0.24, 10);

    const poleTransforms = [];
    const armTransforms = [];
    const boxTransforms = [];
    const nsRedT = [], nsYelT = [], nsGrnT = [];
    const ewRedT = [], ewYelT = [], ewGrnT = [];

    const addIntersectionAt = (gx, gz) => {
      this.intersections.push({ x: gx, z: gz });
      const off = 8.9;
      const corners = [
        { px: gx + off, pz: gz - off, rotY: 0, isNS: true },
        { px: gx - off, pz: gz + off, rotY: Math.PI, isNS: true },
        { px: gx + off, pz: gz + off, rotY: -Math.PI / 2, isNS: false },
        { px: gx - off, pz: gz - off, rotY: Math.PI / 2, isNS: false }
      ];
      for (const c of corners) {
        poleTransforms.push({ x: c.px, y: 3.2, z: c.pz, rotY: c.rotY });
        registerCircleFn(c.px, c.pz, 0.32, 'traffic_light');

        const cosR = Math.cos(c.rotY), sinR = Math.sin(c.rotY);
        armTransforms.push({ x: c.px - cosR * 1.9, y: 6.15, z: c.pz + sinR * 1.9, rotY: c.rotY });

        const headX = c.px - cosR * 3.3;
        const headZ = c.pz + sinR * 3.3;
        boxTransforms.push({ x: headX, y: 5.45, z: headZ, rotY: c.rotY });

        for (const face of [-1, 1]) {
          const lx = headX + sinR * (0.28 * face);
          const lz = headZ + cosR * (0.28 * face);
          const lRot = face > 0 ? c.rotY : c.rotY + Math.PI;
          (c.isNS ? nsRedT : ewRedT).push({ x: lx, y: 6.02, z: lz, rotY: lRot });
          (c.isNS ? nsYelT : ewYelT).push({ x: lx, y: 5.45, z: lz, rotY: lRot });
          (c.isNS ? nsGrnT : ewGrnT).push({ x: lx, y: 4.88, z: lz, rotY: lRot });
        }
      }
    };

    // Metropoli core intersections
    for (const gx of [-198, -132, -66, 0, 66, 132, 198]) {
      for (const gz of [-198, -132, -66, 0, 66, 132, 198]) {
        if (Math.abs(gx) === 198 && Math.abs(gz) === 198) continue;
        addIntersectionAt(gx, gz);
      }
    }
    // Valverde, Pietralta & Lingotto central intersections
    for (const key of ['Valverde', 'Pietralta', 'Lingotto']) {
      const c = CITY_DEFS[key];
      for (const ix of [-1, 0, 1]) {
        for (const iz of [-1, 0, 1]) {
          if (Math.abs(ix) === 1 && Math.abs(iz) === 1) continue;
          addIntersectionAt(c.centerX + ix * c.spacing, c.centerZ + iz * c.spacing);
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
      im.castShadow = im.receiveShadow = false;
      im.frustumCulled = true;
      im.computeBoundingSphere();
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
    this.nsRedMat.emissiveIntensity = p.ns === 'red' ? 2.0 : 0.06;
    this.nsYelMat.emissiveIntensity = p.ns === 'yellow' ? 2.0 : 0.06;
    this.nsGrnMat.emissiveIntensity = p.ns === 'green' ? 2.0 : 0.06;

    this.ewRedMat.emissiveIntensity = p.ew === 'red' ? 2.0 : 0.06;
    this.ewYelMat.emissiveIntensity = p.ew === 'yellow' ? 2.0 : 0.06;
    this.ewGrnMat.emissiveIntensity = p.ew === 'green' ? 2.0 : 0.06;
  }

  shouldVehicleStop(x, z, heading) {
    const fx = -Math.sin(heading);
    const fz = -Math.cos(heading);
    const movingNS = Math.abs(fz) > Math.abs(fx);
    const p = this.getPhase();
    const signal = movingNS ? p.ns : p.ew;
    if (signal === 'green') return false;

    for (let i = 0; i < this.intersections.length; i++) {
      const inter = this.intersections[i];
      const dx = inter.x - x;
      const dz = inter.z - z;
      if (Math.abs(dx) > 22 || Math.abs(dz) > 22) continue;
      const fwdDist = dx * fx + dz * fz;
      const latDist = Math.abs(dx * (-fz) + dz * fx);
      if (latDist < 8.6 && fwdDist > 9.2 && fwdDist < 19.5) return true;
    }
    return false;
  }

  isCrosswalkSafeForPedestrian(x, z, moveAxis) {
    const p = this.getPhase();
    if (moveAxis === 'ns') return p.ns === 'green';
    return p.ew === 'green';
  }
}
