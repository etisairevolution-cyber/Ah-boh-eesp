import * as THREE from 'three';
import { createHumanoidRig } from './vehicles.js';
import { getLambertMaterial, getBasicMaterial } from './materials.js';

// ============================================================================
// FARO (23 DICEMBRE 2016) — SEPARATE 3D WINTER CITY MAP FOR THE PROLOGUE
// Completely independent THREE.Scene loaded ONLY during the Prologue and fully
// disposed on transition to 2026 Metropoli (zero GPU/RAM overhead at 120 FPS).
// Includes:
//   - Blizzard snowfall (900 wind-sheared snow particles) & icy fog
//   - Underground Excavation Tunnel (rock, timber props, work lamps)
//   - Explorable 3D Banca di Faro (Vault + swinging circular door + 3 cash bags,
//     security corridor, marble atrium, DoubleSide anti-clipping walls)
//   - Snowy City of Faro with multi-turn icy getaway road circuit & snowbanks
//   - Towering Coastal Lighthouse of Faro with rotating beam in the storm
//   - Stormy Winter Ocean + Offshore Support Ship with illuminated helipad
// ============================================================================

export function buildFaroChaseSpline() {
  // Multi-street winter urban network starting outside Banca di Faro (0, 22):
  // Turns through 5 distinct city avenues (Via della Banca -> Corso di Natale ->
  // Viale dei Ponti -> Via del Porto -> Traversa del Vetro -> Lungomare di Faro)
  // with crisp urban intersections and realistic ice drifting!
  const ctrl = [
    new THREE.Vector3(0, 0, 22),
    new THREE.Vector3(0, 0, 86),      // Via della Banca
    new THREE.Vector3(24, 0, 112),    // 90° turn onto Corso di Natale
    new THREE.Vector3(122, 0, 112),   // Corso di Natale straight
    new THREE.Vector3(148, 0, 134),   // Hard left onto Viale dei Ponti
    new THREE.Vector3(148, 0, 214),   // Viale dei Ponti
    new THREE.Vector3(124, 0, 236),   // Sharp left onto Via del Porto
    new THREE.Vector3(-48, 0, 236),   // Via del Porto
    new THREE.Vector3(-84, 0, 214),   // Right onto Traversa del Vetro
    new THREE.Vector3(-88, 0, 108),   // Traversa del Vetro
    new THREE.Vector3(-118, 0, 82),   // Left onto Viale Nord
    new THREE.Vector3(-214, 0, 82),   // Viale Nord
    new THREE.Vector3(-238, 0, 118),  // Sweep south onto Lungomare di Faro
    new THREE.Vector3(-224, 0, 216),  // Coastal curve
    new THREE.Vector3(-156, 0, 274),  // Boulevard toward Lighthouse
    new THREE.Vector3(-24, 0, 286),
    new THREE.Vector3(110, 0, 286),
    new THREE.Vector3(212, 0, 284)    // Extraction roadblock straightaway
  ];
  return new THREE.CatmullRomCurve3(ctrl, false, 'catmullrom', 0.35);
}

function makeIcyRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2b3646';
  ctx.fillRect(0, 0, 256, 256);

  // Icy frost patches and snow edges
  ctx.fillStyle = 'rgba(215, 232, 248, 0.34)';
  ctx.fillRect(0, 0, 26, 256);
  ctx.fillRect(230, 0, 26, 256);
  for (let i = 0; i < 42; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(200, 224, 246, 0.22)' : 'rgba(160, 195, 230, 0.16)';
    ctx.fillRect(x, y, 22 + (i % 18), 12 + (i % 14));
  }
  // Dashed icy white center stripe
  ctx.fillStyle = 'rgba(236, 244, 255, 0.72)';
  for (let y = 12; y < 256; y += 44) {
    ctx.fillRect(125, y, 6, 24);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 36);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWinterFacadeTexture(baseHex, litHex) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  for (let r = 0; r < 5; r++) {
    for (let col = 0; col < 4; col++) {
      const lit = ((r * 7 + col * 11) % 3) !== 0;
      ctx.fillStyle = lit ? litHex : '#182234';
      ctx.fillRect(10 + col * 29, 10 + r * 23, 18, 13);
      // Frost sill
      ctx.fillStyle = '#e2eef8';
      ctx.fillRect(9 + col * 29, 23 + r * 23, 20, 2.5);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCompactCarMesh(bodyColor, isPolice = false) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.78, 4.5), getLambertMaterial(bodyColor));
  body.position.y = 0.68;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.62, 2.25), getLambertMaterial(isPolice ? '#f1f5f9' : bodyColor));
  cabin.position.set(0, 1.32, -0.15);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.44, 1.85), getBasicMaterial('#1e3a5f'));
  glass.position.set(0, 1.32, -0.12);

  // Headlights & Taillights
  const hlGeo = new THREE.BoxGeometry(0.36, 0.18, 0.08);
  const hlMat = getBasicMaterial('#fef9c3');
  const hlL = new THREE.Mesh(hlGeo, hlMat); hlL.position.set(-0.68, 0.72, 2.26);
  const hlR = new THREE.Mesh(hlGeo, hlMat); hlR.position.set(0.68, 0.72, 2.26);
  const tlMat = getBasicMaterial('#ef4444');
  const tlL = new THREE.Mesh(hlGeo, tlMat); tlL.position.set(-0.68, 0.72, -2.26);
  const tlR = new THREE.Mesh(hlGeo, tlMat); tlR.position.set(0.68, 0.72, -2.26);
  g.add(body, cabin, glass, hlL, hlR, tlL, tlR);

  // Wheels
  const wGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.28, 10);
  wGeo.rotateZ(Math.PI / 2);
  const wMat = getLambertMaterial('#111827');
  const wheels = [];
  for (const [wx, wz] of [[-1.02, 1.4], [1.02, 1.4], [-1.02, -1.4], [1.02, -1.4]]) {
    const w = new THREE.Mesh(wGeo, wMat);
    w.position.set(wx, 0.34, wz);
    g.add(w);
    wheels.push(w);
  }

  let lightL = null, lightR = null;
  if (isPolice) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.24), getLambertMaterial('#1e293b'));
    bar.position.set(0, 1.7, -0.1);
    lightL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.26), getBasicMaterial('#38bdf8'));
    lightL.position.set(-0.32, 1.72, -0.1);
    lightR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.26), getBasicMaterial('#ef4444'));
    lightR.position.set(0.32, 1.72, -0.1);
    g.add(bar, lightL, lightR);
  }
  return { root: g, wheels, lightL, lightR, isMoto: false };
}

function buildPoliceMotoMesh() {
  const g = new THREE.Group();
  const frameMat = getLambertMaterial('#0f172a');
  const fairingMat = getLambertMaterial('#f1f5f9');
  const accentMat = getLambertMaterial('#0284c7');
  const wheelMat = getLambertMaterial('#111827');

  // Sleek police interceptor motorcycle chassis & fairing
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.46, 1.95), frameMat);
  chassis.position.set(0, 0.58, 0);
  const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.54, 0.78), fairingMat);
  fairing.position.set(0, 0.88, 0.55);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.14, 0.72), accentMat);
  stripe.position.set(0, 0.88, 0.55);
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.08), getBasicMaterial('#bae6fd', { transparent: true, opacity: 0.72 }));
  screen.position.set(0, 1.22, 0.78);
  screen.rotation.x = -0.45;
  const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.1), frameMat);
  handlebar.position.set(0, 1.08, 0.48);

  // Headlight + Flashing Blue/Red Rear Beacon
  const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.1), getBasicMaterial('#fef9c3'));
  hl.position.set(0, 0.88, 0.98);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 6), frameMat);
  pole.position.set(0, 1.12, -0.82);
  const lightL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.16), getBasicMaterial('#38bdf8'));
  lightL.position.set(-0.12, 1.52, -0.82);
  const lightR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.16), getBasicMaterial('#ef4444'));
  lightR.position.set(0.12, 1.52, -0.82);

  // Wheels
  const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.2, 10);
  wGeo.rotateZ(Math.PI / 2);
  const wFront = new THREE.Mesh(wGeo, wheelMat); wFront.position.set(0, 0.32, 0.78);
  const wRear = new THREE.Mesh(wGeo, wheelMat); wRear.position.set(0, 0.32, -0.78);

  // Police Rider leaning forward
  const riderTorso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.58, 0.32), getLambertMaterial('#0c4a6e'));
  riderTorso.position.set(0, 1.24, -0.06);
  riderTorso.rotation.x = 0.28;
  const riderHelmet = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), fairingMat);
  riderHelmet.position.set(0, 1.64, 0.06);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.16), getBasicMaterial('#0f172a'));
  visor.position.set(0, 1.63, 0.18);

  g.add(chassis, fairing, stripe, screen, handlebar, hl, pole, lightL, lightR, wFront, wRear, riderTorso, riderHelmet, visor);
  return { root: g, wheels: [wFront, wRear], lightL, lightR, isMoto: true };
}

export function buildFaroHelicopterMesh(isAllied = true) {
  const g = new THREE.Group();
  const hullCol = isAllied ? '#1e293b' : '#0f294a';
  const accentCol = isAllied ? '#f59e0b' : '#e2e8f0';

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.85, 5.2), getLambertMaterial(hullCol));
  cabin.position.set(0, 1.65, 0.2);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.25, 1.6), getBasicMaterial('#1d3557'));
  nose.position.set(0, 1.45, 3.1);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.28, 5.1), getBasicMaterial(accentCol));
  stripe.position.set(0, 1.25, 0.2);

  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 5.4), getLambertMaterial(hullCol));
  boom.position.set(0, 1.85, -4.6);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.75, 1.1), getLambertMaterial(accentCol));
  fin.position.set(0, 2.35, -7.1);

  // Landing skids (clearly visible for the AGGRAPPATI grab!)
  const skidMat = getLambertMaterial('#94a3b8');
  const skidGeo = new THREE.BoxGeometry(0.18, 0.18, 4.8);
  const skidL = new THREE.Mesh(skidGeo, skidMat); skidL.position.set(-1.35, 0.22, 0.4);
  const skidR = new THREE.Mesh(skidGeo, skidMat); skidR.position.set(1.35, 0.22, 0.4);
  const strutGeo = new THREE.BoxGeometry(0.14, 0.95, 0.14);
  for (const sx of [-1.25, 1.25]) {
    for (const sz of [-0.9, 1.6]) {
      const st = new THREE.Mesh(strutGeo, skidMat);
      st.position.set(sx, 0.65, sz);
      g.add(st);
    }
  }

  // Main Rotor
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 2.95, 0.2);
  const bladeMat = getLambertMaterial('#0f172a');
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.08, 0.36), bladeMat);
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 10.4), bladeMat);
  mainRotor.add(b1, b2);

  // Tail Rotor
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.35, 2.35, -7.2);
  const tb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.9, 0.2), bladeMat);
  tailRotor.add(tb);

  // Searchlight cone under nose
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(3.2, 22, 10, 1, true),
    getBasicMaterial(isAllied ? '#fef08a' : '#bae6fd', { transparent: true, opacity: 0.11, side: THREE.DoubleSide, depthWrite: false })
  );
  beam.position.set(0, -8.5, 4.8);
  beam.rotation.x = 0.32;

  // Smoke & fire emitters (hidden until damaged)
  const smokeBall = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 8, 6),
    getBasicMaterial('#334155', { transparent: true, opacity: 0.72 })
  );
  smokeBall.position.set(0, 2.5, -2.2);
  smokeBall.visible = false;

  const fireBall = new THREE.Mesh(
    new THREE.SphereGeometry(1.35, 8, 6),
    getBasicMaterial('#f97316', { transparent: true, opacity: 0.9 })
  );
  fireBall.position.set(0, 2.1, -1.2);
  fireBall.visible = false;

  g.add(cabin, nose, stripe, boom, fin, skidL, skidR, mainRotor, tailRotor, beam, smokeBall, fireBall);
  return { root: g, mainRotor, tailRotor, smokeBall, fireBall, beam };
}

export function buildFaroScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x111c2d);
  scene.fog = new THREE.FogExp2(0x1b293f, 0.0068);

  const disposableTextures = [];
  const disposableGeos = [];
  const trackGeo = (geo) => { disposableGeos.push(geo); return geo; };

  // Cold winter moonlight + ambient city bounce (zero shadow maps = 120 FPS!)
  const hemi = new THREE.HemisphereLight(0xa5c4e8, 0x1e293b, 0.95);
  const moon = new THREE.DirectionalLight(0xc8ddf7, 0.85);
  moon.position.set(-120, 180, 90);
  scene.add(hemi, moon);

  // 1. Snow-covered ground island of Faro + dark stormy surrounding ocean
  const snowGround = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(360, 385, 8, 36)),
    getLambertMaterial('#dce8f4')
  );
  snowGround.position.set(0, -4.05, 55);
  scene.add(snowGround);

  const winterSea = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(3600, 3600)),
    getLambertMaterial('#0a1b2e')
  );
  winterSea.rotation.x = -Math.PI / 2;
  winterSea.position.set(0, -2.6, 0);
  scene.add(winterSea);

  // 2. Icy Getaway Road Ribbon built from Catmull-Rom spline + Snowbanks
  const chaseSpline = buildFaroChaseSpline();
  const roadTex = makeIcyRoadTexture();
  disposableTextures.push(roadTex);
  const roadMat = new THREE.MeshLambertMaterial({ map: roadTex, side: THREE.DoubleSide });

  const roadSamples = 160;
  const roadHalfW = 7.4;
  const posArr = [];
  const uvArr = [];
  const idxArr = [];
  for (let i = 0; i <= roadSamples; i++) {
    const u = i / roadSamples;
    const p = chaseSpline.getPointAt(u);
    const t = chaseSpline.getTangentAt(u).normalize();
    const nx = -t.z;
    const nz = t.x;
    posArr.push(p.x - nx * roadHalfW, 0.06, p.z - nz * roadHalfW);
    posArr.push(p.x + nx * roadHalfW, 0.06, p.z + nz * roadHalfW);
    uvArr.push(0, u * 45, 1, u * 45);
    if (i < roadSamples) {
      const a = i * 2;
      idxArr.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const roadGeo = trackGeo(new THREE.BufferGeometry());
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  roadGeo.setIndex(idxArr);
  roadGeo.computeVertexNormals();
  scene.add(new THREE.Mesh(roadGeo, roadMat));

  // Intersecting cross-streets branching off the main getaway turns (so city visibly has multiple avenues!)
  const crossAvenues = [
    { x: 0, z: 158, len: 110, rotY: 0 },       // Continuation of Via della Banca past Corso di Natale
    { x: -64, z: 112, len: 120, rotY: Math.PI / 2 }, // West branch of Corso di Natale
    { x: 196, z: 112, len: 92, rotY: Math.PI / 2 },  // East branch of Corso di Natale
    { x: 148, z: 54, len: 112, rotY: 0 },      // South branch of Viale dei Ponti
    { x: 196, z: 236, len: 90, rotY: Math.PI / 2 },  // East branch of Via del Porto
    { x: -88, z: 32, len: 110, rotY: 0 }       // South branch of Traversa del Vetro
  ];
  for (const av of crossAvenues) {
    const m = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(13.2, av.len)), roadMat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = av.rotY;
    m.position.set(av.x, 0.045, av.z);
    scene.add(m);
  }

  // Snowbanks & winter streetlamps along the chase road (InstancedMesh, castShadow = false)
  const bankGeo = trackGeo(new THREE.BoxGeometry(2.6, 0.72, 9.5));
  const bankMat = getLambertMaterial('#eef6ff');
  const bankCount = 110;
  const bankInst = new THREE.InstancedMesh(bankGeo, bankMat, bankCount * 2);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < bankCount; i++) {
    const u = i / (bankCount - 1);
    const p = chaseSpline.getPointAt(u);
    const t = chaseSpline.getTangentAt(u).normalize();
    const nx = -t.z, nz = t.x;
    const yaw = Math.atan2(t.x, t.z);
    for (let side = 0; side < 2; side++) {
      const s = side === 0 ? -1 : 1;
      dummy.position.set(p.x + nx * s * (roadHalfW + 1.4), 0.34, p.z + nz * s * (roadHalfW + 1.4));
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      bankInst.setMatrixAt(i * 2 + side, dummy.matrix);
    }
  }
  bankInst.instanceMatrix.needsUpdate = true;
  scene.add(bankInst);

  // Warm Christmas streetlamps along road
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 6.4, 6));
  const poleMat = getLambertMaterial('#334155');
  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.32, 6, 6));
  const bulbMat = getBasicMaterial('#fde68a');
  const lampCount = 26;
  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);
  const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, lampCount);
  for (let i = 0; i < lampCount; i++) {
    const u = (i + 0.5) / lampCount;
    const p = chaseSpline.getPointAt(u);
    const t = chaseSpline.getTangentAt(u).normalize();
    const nx = -t.z, nz = t.x;
    const s = i % 2 === 0 ? 1 : -1;
    const lx = p.x + nx * s * (roadHalfW + 2.1);
    const lz = p.z + nz * s * (roadHalfW + 2.1);
    dummy.position.set(lx, 3.2, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(lx, 6.45, lz);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(i, dummy.matrix);
  }
  poleInst.instanceMatrix.needsUpdate = true;
  bulbInst.instanceMatrix.needsUpdate = true;
  scene.add(poleInst, bulbInst);

  // 3. Snowy European Buildings of Faro (strictly clear of chase road & bank footprint!)
  const facadeTexA = makeWinterFacadeTexture('#475569', '#fde68a');
  const facadeTexB = makeWinterFacadeTexture('#574b44', '#fed7aa');
  const facadeTexC = makeWinterFacadeTexture('#3b4c63', '#bae6fd');
  disposableTextures.push(facadeTexA, facadeTexB, facadeTexC);
  const bMats = [
    new THREE.MeshLambertMaterial({ map: facadeTexA }),
    new THREE.MeshLambertMaterial({ map: facadeTexB }),
    new THREE.MeshLambertMaterial({ map: facadeTexC })
  ];
  const snowRoofMat = getLambertMaterial('#f1f7fd');

  // Pre-sample road points for clearance check
  const roadCheckPts = [];
  for (let i = 0; i <= 90; i++) roadCheckPts.push(chaseSpline.getPointAt(i / 90));
  const isNearRoadOrBank = (bx, bz, rad) => {
    if (Math.abs(bx) < 28 && bz > -44 && bz < 26) return true; // Bank + Tunnel + Plaza
    for (let i = 0; i < roadCheckPts.length; i++) {
      const rp = roadCheckPts[i];
      if (Math.hypot(bx - rp.x, bz - rp.z) < rad + 15) return true;
    }
    return false;
  };

  let seed = 20161223;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 64; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 38 + rand() * 270;
    const bx = Math.cos(angle) * dist;
    const bz = 55 + Math.sin(angle) * dist;
    const w = 13 + rand() * 14;
    const d = 13 + rand() * 14;
    const h = 14 + rand() * 26;
    if (isNearRoadOrBank(bx, bz, Math.max(w, d) * 0.65)) continue;
    const mat = bMats[i % bMats.length];
    const bMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    bMesh.position.set(bx, h * 0.5, bz);
    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.7, 1.1, d + 0.7)), snowRoofMat);
    roof.position.set(bx, h + 0.55, bz);
    scene.add(bMesh, roof);
  }

  // Festive Christmas Tree in Faro Plaza across from the Bank
  const treeGrp = new THREE.Group();
  const trunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.45, 0.55, 2.2, 6)), getLambertMaterial('#4b3621'));
  trunk.position.y = 1.1;
  const pineMat = getLambertMaterial('#14532d');
  const cone1 = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(3.2, 4.5, 8)), pineMat); cone1.position.y = 3.8;
  const cone2 = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.4, 3.8, 8)), pineMat); cone2.position.y = 6.2;
  const cone3 = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.5, 3.0, 8)), pineMat); cone3.position.y = 8.2;
  const star = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.65)), getBasicMaterial('#facc15')); star.position.y = 9.9;
  treeGrp.add(trunk, cone1, cone2, cone3, star);
  treeGrp.position.set(-18, 0, 34);
  scene.add(treeGrp);

  // 4. EXPLORABLE 3D BANCA DI FARO + UNDERGROUND TUNNEL + VAULT (DoubleSide anti-clipping)
  const bankGroup = new THREE.Group();
  scene.add(bankGroup);

  const rockMat = getLambertMaterial('#5c554f', { side: THREE.DoubleSide });
  const timberMat = getLambertMaterial('#8a5a32');
  const vaultSteelMat = getLambertMaterial('#475569', { side: THREE.DoubleSide });
  const marbleFloorMat = getLambertMaterial('#cbd5e1', { side: THREE.DoubleSide });
  const bankWallMat = getLambertMaterial('#64748b', { side: THREE.DoubleSide });

  // 4A. Underground Excavation Tunnel (z: -33 .. -17, width 5.2, height 3.4)
  const tunFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 0.3, 17)), rockMat);
  tunFloor.position.set(0, -0.15, -25);
  const tunCeil = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 0.4, 17)), rockMat);
  tunCeil.position.set(0, 3.55, -25);
  const tunWallL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.5, 3.8, 17)), rockMat);
  tunWallL.position.set(-2.75, 1.7, -25);
  const tunWallR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.5, 3.8, 17)), rockMat);
  tunWallR.position.set(2.75, 1.7, -25);
  const tunBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 3.8, 0.5)), rockMat);
  tunBack.position.set(0, 1.7, -33.3);
  bankGroup.add(tunFloor, tunCeil, tunWallL, tunWallR, tunBack);

  // Timber shoring props (puntelli) + warm construction lamps inside tunnel
  const postGeo = trackGeo(new THREE.BoxGeometry(0.28, 3.4, 0.28));
  const beamGeo = trackGeo(new THREE.BoxGeometry(5.1, 0.28, 0.28));
  const workLampGeo = trackGeo(new THREE.SphereGeometry(0.22, 6, 6));
  const workLampMat = getBasicMaterial('#fbbf24');
  for (let tz = -31; tz <= -19; tz += 3.8) {
    const pL = new THREE.Mesh(postGeo, timberMat); pL.position.set(-2.25, 1.7, tz);
    const pR = new THREE.Mesh(postGeo, timberMat); pR.position.set(2.25, 1.7, tz);
    const topB = new THREE.Mesh(beamGeo, timberMat); topB.position.set(0, 3.25, tz);
    const lamp = new THREE.Mesh(workLampGeo, workLampMat); lamp.position.set(0, 3.0, tz);
    bankGroup.add(pL, pR, topB, lamp);
  }
  const tunnelPointLight = new THREE.PointLight(0xffc978, 3.4, 26);
  tunnelPointLight.position.set(0, 2.7, -23);
  const tunnelStartLight = new THREE.PointLight(0xffb85c, 2.8, 18);
  tunnelStartLight.position.set(0, 2.7, -30);
  bankGroup.add(tunnelPointLight, tunnelStartLight);

  // 4B. Bank Interior Shell: Vault Room (z: -17..-8) + Corridor & Marble Atrium (z: -8..+10)
  const bankFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16, 0.3, 28)), marbleFloorMat);
  bankFloor.position.set(0, -0.15, -3);
  const bankCeil = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16.4, 0.5, 28.4)), bankWallMat);
  bankCeil.position.set(0, 5.2, -3);
  const bankSnowRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(17.2, 1.1, 29.2)), snowRoofMat);
  bankSnowRoof.position.set(0, 6.0, -3);
  const bWallL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.6, 5.6, 28)), bankWallMat);
  bWallL.position.set(-8.0, 2.6, -3);
  const bWallR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.6, 5.6, 28)), bankWallMat);
  bWallR.position.set(8.0, 2.6, -3);
  // Rear wall with opening into tunnel (-2.5..+2.5)
  const bBackL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 5.6, 0.6)), vaultSteelMat);
  bBackL.position.set(-5.3, 2.6, -16.8);
  const bBackR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 5.6, 0.6)), vaultSteelMat);
  bBackR.position.set(5.3, 2.6, -16.8);
  // Front facade with openable/wide double entrance doorway (z = 11, gap x: -2.4..+2.4)
  const bFrontL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 5.6, 0.7)), bankWallMat);
  bFrontL.position.set(-5.3, 2.6, 10.8);
  const bFrontR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 5.6, 0.7)), bankWallMat);
  bFrontR.position.set(5.3, 2.6, 10.8);
  const bHeader = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16.8, 1.8, 1.1)), getLambertMaterial('#1e293b'));
  bHeader.position.set(0, 5.0, 11.1);
  // Gold sign plaque "BANCA DI FARO"
  const signPlaque = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.6, 0.9, 0.2)), getBasicMaterial('#f59e0b'));
  signPlaque.position.set(0, 5.0, 11.75);
  bankGroup.add(bankFloor, bankCeil, bankSnowRoof, bWallL, bWallR, bBackL, bBackR, bFrontL, bFrontR, bHeader, signPlaque);

  // Vault partition wall at z = -8 with doorway at x: -1.8..+1.8 blocked by the Heavy Circular Vault Door!
  const vPartL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.2, 5.2, 0.8)), vaultSteelMat);
  vPartL.position.set(-5.0, 2.6, -8);
  const vPartR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.2, 5.2, 0.8)), vaultSteelMat);
  vPartR.position.set(5.0, 2.6, -8);
  const vPartTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 1.8, 0.8)), vaultSteelMat);
  vPartTop.position.set(0, 4.3, -8);
  bankGroup.add(vPartL, vPartR, vPartTop);

  // Animated Heavy Circular 3D Vault Door (hinged at x = -1.9, z = -8)
  const vaultDoorPivot = new THREE.Group();
  vaultDoorPivot.position.set(-1.9, 1.75, -8.0);
  const doorSlab = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.75, 1.75, 0.55, 18)), getLambertMaterial('#64748b'));
  doorSlab.rotation.x = Math.PI / 2;
  doorSlab.position.set(1.9, 0, 0);
  const wheelRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.65, 0.09, 6, 14)), getBasicMaterial('#f59e0b'));
  wheelRing.position.set(1.9, 0, -0.32);
  const wheelRingOut = wheelRing.clone();
  wheelRingOut.position.set(1.9, 0, 0.32);
  vaultDoorPivot.add(doorSlab, wheelRing, wheelRingOut);
  bankGroup.add(vaultDoorPivot);

  // Explosive charge & spark flash on Vault Door
  const blastFlash = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(2.6, 10, 8)),
    getBasicMaterial('#fef08a', { transparent: true, opacity: 0.9 })
  );
  blastFlash.position.set(0, 1.7, -8.3);
  blastFlash.visible = false;
  bankGroup.add(blastFlash);

  // 3 Collectible Cash Duffel Bags inside the Vault Chamber (z: -14..-10)
  const cashBags = [];
  const bagGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.55, 0.55));
  const bagMat = getLambertMaterial('#15803d');
  const bagGlowMat = getBasicMaterial('#facc15');
  const bagCoords = [
    { x: -3.2, z: -12.5 },
    { x: 0.0, z: -13.6 },
    { x: 3.2, z: -12.5 }
  ];
  for (const bc of bagCoords) {
    const grp = new THREE.Group();
    const table = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 0.85, 1.1)), getLambertMaterial('#475569'));
    table.position.y = 0.42;
    const bag = new THREE.Mesh(bagGeo, bagMat);
    bag.position.y = 1.12;
    const strap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.58, 0.58)), bagGlowMat);
    strap.position.y = 1.12;
    grp.add(table, bag, strap);
    grp.position.set(bc.x, 0, bc.z);
    bankGroup.add(grp);
    cashBags.push({ x: bc.x, z: bc.z, bagMesh: bag, strapMesh: strap, collected: false });
  }

  // Bank Atrium Marble Counters + Silent Alarm Red Lights
  const counterL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.2, 1.15, 8.5)), getLambertMaterial('#94a3b8'));
  counterL.position.set(-4.6, 0.58, 2.0);
  const counterR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.2, 1.15, 8.5)), getLambertMaterial('#94a3b8'));
  counterR.position.set(4.6, 0.58, 2.0);
  const alarmBeacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.36, 8, 6)), getBasicMaterial('#ef4444'));
  alarmBeacon.position.set(0, 4.6, 4.0);
  alarmBeacon.visible = false;
  const bankInteriorLight = new THREE.PointLight(0xe2e8f0, 1.5, 32);
  bankInteriorLight.position.set(0, 4.2, -1);
  bankGroup.add(counterL, counterR, alarmBeacon, bankInteriorLight);

  // 5. THE GREAT COASTAL LIGHTHOUSE OF FARO (in the snowy background overlooking the storm)
  const lhGrp = new THREE.Group();
  const lhWhite = getLambertMaterial('#f8fafc');
  const lhRed = getLambertMaterial('#b91c1c');
  const lhS1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(5.4, 6.8, 12, 12)), lhWhite); lhS1.position.y = 6;
  const lhS2 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.4, 5.4, 12, 12)), lhRed); lhS2.position.y = 18;
  const lhS3 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.6, 4.4, 12, 12)), lhWhite); lhS3.position.y = 30;
  const lhLantern = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.2, 3.2, 4.5, 10)), getBasicMaterial('#fef08a'));
  lhLantern.position.y = 38.2;
  const lhCap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(3.8, 4.0, 10)), lhRed); lhCap.position.y = 42.4;

  const lighthouseBeam = new THREE.Group();
  lighthouseBeam.position.y = 38.2;
  const coneBeamGeo = trackGeo(new THREE.ConeGeometry(16, 165, 12, 1, true));
  coneBeamGeo.rotateZ(-Math.PI / 2);
  coneBeamGeo.translate(82, 0, 0);
  const coneBeamMat = getBasicMaterial('#fef08a', { transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false });
  lighthouseBeam.add(new THREE.Mesh(coneBeamGeo, coneBeamMat));
  lhGrp.add(lhS1, lhS2, lhS3, lhLantern, lhCap, lighthouseBeam);
  lhGrp.position.set(-140, 0, 320);
  scene.add(lhGrp);

  // 6. OFFSHORE SUPPORT SHIP (Nave di Supporto in mare aperto, z = 690)
  const shipPos = new THREE.Vector3(310, -1.8, 660);
  const shipGroup = new THREE.Group();
  const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(22, 6.5, 58)), getLambertMaterial('#1e293b'));
  hull.position.y = 2.6;
  const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(21, 0.5, 56)), getLambertMaterial('#334155'));
  deck.position.y = 6.0;
  const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(15, 11, 14)), getLambertMaterial('#cbd5e1'));
  bridge.position.set(0, 11.5, -18);
  const bridgeGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(15.2, 2.4, 4.2)), getBasicMaterial('#38bdf8'));
  bridgeGlass.position.set(0, 14.2, -12.6);
  const helipadRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(6.4, 7.6, 24)), getBasicMaterial('#facc15', { side: THREE.DoubleSide }));
  helipadRing.rotation.x = -Math.PI / 2;
  helipadRing.position.set(0, 6.32, 10);
  // Helipad corner strobe lights
  const deckLightGeo = trackGeo(new THREE.SphereGeometry(0.45, 6, 6));
  const deckLightMat = getBasicMaterial('#22c55e');
  for (const [lx, lz] of [[-7.5, 2.5], [7.5, 2.5], [-7.5, 17.5], [7.5, 17.5]]) {
    const dl = new THREE.Mesh(deckLightGeo, deckLightMat);
    dl.position.set(lx, 6.5, lz);
    shipGroup.add(dl);
  }
  shipGroup.add(hull, deck, bridge, bridgeGlass, helipadRing);
  shipGroup.position.copy(shipPos);
  scene.add(shipGroup);

  // 7. ROADBLOCK BARRICADE AT EXTRACTION END OF CHASE ROAD
  const endPt = chaseSpline.getPointAt(0.99);
  const roadblockGroup = new THREE.Group();
  for (const ox of [-5.5, 0, 5.5]) {
    const rbCar = buildCompactCarMesh('#0f172a', true);
    rbCar.root.position.set(endPt.x + 14, 0, endPt.z + ox);
    rbCar.root.rotation.y = Math.PI * 0.5;
    roadblockGroup.add(rbCar.root);
  }
  scene.add(roadblockGroup);

  // 8. INTENSE BLIZZARD SNOW PARTICLES (900 wind-blown snow flakes)
  const snowCount = 900;
  const snowPos = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 90;
    snowPos[i * 3 + 1] = Math.random() * 44;
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  const snowGeo = trackGeo(new THREE.BufferGeometry());
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({ color: 0xf1f5f9, size: 0.42, transparent: true, opacity: 0.88, depthWrite: false });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  scene.add(snowPoints);

  // 9. CAST ACTORS & VEHICLES
  const playerRig = createHumanoidRig({ shirtColor: 0x0f172a, pantsColor: 0x111827, hatColor: 0x1e293b, role: 'civilian' });
  playerRig.setWeapon('smg');
  playerRig.root.position.set(0, 0, -29);
  scene.add(playerRig.root);

  const danteRig = createHumanoidRig({ shirtColor: 0x7c2d12, pantsColor: 0x0f172a, hatColor: 0x1e293b, role: 'civilian' });
  danteRig.setWeapon('pistol');
  danteRig.root.position.set(-1.3, 0, -26.5);
  scene.add(danteRig.root);

  const viktorRig = createHumanoidRig({ shirtColor: 0x334155, pantsColor: 0x0f172a, hatColor: 0x111827, role: 'civilian' });
  viktorRig.setWeapon('smg');
  viktorRig.root.position.set(1.3, 0, -26.5);
  scene.add(viktorRig.root);

  // Getaway Car waiting outside Bank of Faro
  const getawayCar = buildCompactCarMesh('#111827', false);
  getawayCar.root.position.set(0, 0, 21);
  scene.add(getawayCar.root);

  // 6 SWAT Police Officers outside the Bank of Faro
  const streetCops = [];
  const copSpots = [
    [-11, 28], [-6, 33], [7, 32], [12, 27], [-14, 22], [14, 22]
  ];
  for (let i = 0; i < copSpots.length; i++) {
    const [cx, cz] = copSpots[i];
    const rig = createHumanoidRig({ shirtColor: 0x0c4a6e, pantsColor: 0x0f172a, hatColor: 0x082f49, role: 'police' });
    rig.setWeapon('smg');
    rig.root.position.set(cx, 0, cz);
    rig.root.lookAt(0, 0, 12);
    rig.root.visible = false;
    scene.add(rig.root);
    streetCops.push({ rig, x: cx, z: cz, hp: 55, alive: true, fireCd: 1.0 + i * 0.35 });
  }

  // 2 Stationary police blockade cars flanking the bank entrance
  const bankPoliceL = buildCompactCarMesh('#0f172a', true);
  bankPoliceL.root.position.set(-13, 0, 31); bankPoliceL.root.rotation.y = 0.65;
  bankPoliceL.root.visible = false;
  const bankPoliceR = buildCompactCarMesh('#0f172a', true);
  bankPoliceR.root.position.set(13, 0, 30); bankPoliceR.root.rotation.y = -0.65;
  bankPoliceR.root.visible = false;
  scene.add(bankPoliceL.root, bankPoliceR.root);

  // 6 Pursuers: 3 Police Cruisers + 3 Fast Agile Police Motorcycles (close in if not shot!)
  const chasePolice = [];
  const pursuerSpecs = [
    { isMoto: true,  hp: 44, uOffset: -0.022, laneOffset: -3.6, closeSpeed: 0.0085, fireRate: 1.45, ramDps: 9.0 },
    { isMoto: false, hp: 78, uOffset: -0.032, laneOffset:  3.2, closeSpeed: 0.0068, fireRate: 1.75, ramDps: 10.5 },
    { isMoto: true,  hp: 44, uOffset: -0.044, laneOffset:  3.8, closeSpeed: 0.0092, fireRate: 1.4,  ramDps: 9.0 },
    { isMoto: false, hp: 78, uOffset: -0.056, laneOffset: -3.2, closeSpeed: 0.0072, fireRate: 1.7,  ramDps: 10.5 },
    { isMoto: true,  hp: 44, uOffset: -0.068, laneOffset: -2.2, closeSpeed: 0.0096, fireRate: 1.35, ramDps: 9.5 },
    { isMoto: false, hp: 78, uOffset: -0.080, laneOffset:  2.4, closeSpeed: 0.0075, fireRate: 1.65, ramDps: 11.0 }
  ];
  for (let i = 0; i < pursuerSpecs.length; i++) {
    const spec = pursuerSpecs[i];
    const veh = spec.isMoto ? buildPoliceMotoMesh() : buildCompactCarMesh('#0f172a', true);
    veh.root.visible = false;
    const smoke = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(spec.isMoto ? 0.65 : 0.95, 6, 6)),
      getBasicMaterial('#334155', { transparent: true, opacity: 0.72 })
    );
    smoke.position.set(0, 1.25, spec.isMoto ? 0.4 : 1.5);
    smoke.visible = false;
    const fire = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(spec.isMoto ? 0.85 : 1.15, 6, 6)),
      getBasicMaterial('#f97316', { transparent: true, opacity: 0.88 })
    );
    fire.position.set(0, 1.3, spec.isMoto ? 0.2 : 1.2);
    fire.visible = false;
    veh.root.add(smoke, fire);
    scene.add(veh.root);
    chasePolice.push({
      car: veh,
      isMoto: spec.isMoto,
      smoke,
      fire,
      active: false,
      destroyed: false,
      hp: spec.hp,
      maxHp: spec.hp,
      initUOffset: spec.uOffset,
      uOffset: spec.uOffset,
      laneOffset: spec.laneOffset,
      closeSpeed: spec.closeSpeed,
      fireRate: spec.fireRate,
      ramDps: spec.ramDps,
      spinVel: 0,
      vx: 0,
      vz: 0,
      fireCd: 1.1 + i * 0.35
    });
  }

  // 9B. DYNAMIC ALL-GLASS BUILDING ("PALAZZO DI VETRO") + GAS CYLINDER + SHARDS + POLICE INVESTIGATION SET
  // Positioned right in the skid path whenever the getaway car's HP hits 0!
  const glassCrashGroup = new THREE.Group();
  glassCrashGroup.visible = false;
  scene.add(glassCrashGroup);

  const glassPaneMat = getBasicMaterial('#7dd3fc', { transparent: true, opacity: 0.52, side: THREE.DoubleSide });
  const glassDarkMat = getBasicMaterial('#0284c7', { transparent: true, opacity: 0.62, side: THREE.DoubleSide });
  const frameSteelMat = getLambertMaterial('#cbd5e1');

  // Gleaming all-glass modern tower shell (open front bay for car smash!)
  const glassFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16, 0.25, 14)), getLambertMaterial('#e2e8f0'));
  glassFloor.position.set(0, 0.12, 0);
  const glassBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16, 22, 0.35)), glassDarkMat);
  glassBack.position.set(0, 11, -6.8);
  const glassSideL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.35, 22, 14)), glassPaneMat);
  glassSideL.position.set(-7.9, 11, 0);
  const glassSideR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.35, 22, 14)), glassPaneMat);
  glassSideR.position.set(7.9, 11, 0);
  const glassUpperFront = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16, 16.5, 0.35)), glassPaneMat);
  glassUpperFront.position.set(0, 13.75, 6.8);
  const glassRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16.6, 0.6, 14.6)), snowRoofMat);
  glassRoof.position.set(0, 22.1, 0);
  glassCrashGroup.add(glassFloor, glassBack, glassSideL, glassSideR, glassUpperFront, glassRoof);

  // Architectural steel mullions across glass facade
  for (let mx = -7.8; mx <= 7.8; mx += 2.6) {
    const col = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 22, 0.22)), frameSteelMat);
    col.position.set(mx, 11, 6.95);
    glassCrashGroup.add(col);
  }
  for (let my = 5.5; my <= 20; my += 4.8) {
    const bar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16.2, 0.24, 0.24)), frameSteelMat);
    bar.position.set(0, my, 6.95);
    glassCrashGroup.add(bar);
  }

  // Breakable Ground-Floor Glass Front Wall (shatters when car slams through!)
  const intactGlassWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(15.6, 5.4, 0.26)), glassPaneMat);
  intactGlassWall.position.set(0, 2.7, 6.8);
  glassCrashGroup.add(intactGlassWall);

  // Industrial Pressurized Gas Cylinder ("Bombola di Gas") standing right inside the glass lobby!
  const gasCylinder = new THREE.Group();
  const cylBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.75, 0.75, 2.6, 12)), getLambertMaterial('#dc2626'));
  cylBody.position.y = 1.3;
  const cylDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.75, 10, 8)), getLambertMaterial('#dc2626'));
  cylDome.position.y = 2.6;
  const cylStripe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.78, 0.78, 0.45, 12)), getBasicMaterial('#facc15'));
  cylStripe.position.y = 1.65;
  const cylValve = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 0.42, 8)), getLambertMaterial('#94a3b8'));
  cylValve.position.y = 3.45;
  gasCylinder.add(cylBody, cylDome, cylStripe, cylValve);
  gasCylinder.position.set(0, 0.2, 2.4);
  glassCrashGroup.add(gasCylinder);

  // 26 Flying 3D Glass Shards (scatter explosively on glass wall impact!)
  const glassShards = [];
  const shardGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.65, 0.08));
  const shardMat = getBasicMaterial('#bae6fd', { transparent: true, opacity: 0.78, side: THREE.DoubleSide });
  for (let i = 0; i < 26; i++) {
    const sh = new THREE.Mesh(shardGeo, shardMat);
    sh.visible = false;
    glassCrashGroup.add(sh);
    glassShards.push({ mesh: sh, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0 });
  }

  // Burning Wreck Fire & Smoke Plume inside shattered lobby
  const wreckFire = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(2.4, 10, 8)),
    getBasicMaterial('#f97316', { transparent: true, opacity: 0.86 })
  );
  wreckFire.position.set(0, 1.5, 2.2);
  wreckFire.visible = false;
  const wreckSmoke = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(3.2, 10, 8)),
    getBasicMaterial('#1e293b', { transparent: true, opacity: 0.74 })
  );
  wreckSmoke.position.set(0, 4.4, 2.0);
  wreckSmoke.visible = false;
  glassCrashGroup.add(wreckFire, wreckSmoke);

  // Police Investigation Perimeter: 2 Patrol Cars + 4 Investigating Officers with Flashlight Cones
  const investCars = [];
  for (const [ix, iz, irot] of [[-7.2, 13.5, 0.55], [7.4, 13.0, -0.58]]) {
    const pc = buildCompactCarMesh('#0f172a', true);
    pc.root.position.set(ix, 0, iz);
    pc.root.rotation.y = irot;
    pc.root.visible = false;
    glassCrashGroup.add(pc.root);
    investCars.push(pc);
  }
  const investigators = [];
  const invSpots = [
    [-3.6, 8.8, 0.45],
    [3.8, 8.4, -0.52],
    [-1.8, 10.6, 0.18],
    [2.2, 10.2, -0.22]
  ];
  const flashConeGeo = trackGeo(new THREE.ConeGeometry(0.85, 5.2, 8, 1, true));
  const flashConeMat = getBasicMaterial('#fef08a', { transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false });
  for (const [ox, oz, oyaw] of invSpots) {
    const rig = createHumanoidRig({ shirtColor: 0x0c4a6e, pantsColor: 0x0f172a, hatColor: 0x082f49, role: 'police' });
    rig.root.position.set(ox, 0, oz);
    rig.root.rotation.y = Math.PI + oyaw;
    const cone = new THREE.Mesh(flashConeGeo, flashConeMat);
    cone.position.set(0.25, 1.1, 2.6);
    cone.rotation.x = Math.PI / 2 + 0.18;
    rig.root.add(cone);
    rig.root.visible = false;
    glassCrashGroup.add(rig.root);
    investigators.push({ rig, baseX: ox, baseZ: oz, baseYaw: Math.PI + oyaw, phase: ox * 1.3 });
  }
  const glassCrashSite = {
    group: glassCrashGroup,
    intactGlassWall,
    gasCylinder,
    glassShards,
    wreckFire,
    wreckSmoke,
    investCars,
    investigators
  };

  // Allied Extraction Helicopter (piloted by Sonia "Falco" Greco)
  const alliedHeli = buildFaroHelicopterMesh(true);
  alliedHeli.root.visible = false;
  scene.add(alliedHeli.root);

  // 4 Enemy Police Pursuit Helicopters for the aerial chase
  const enemyHelis = [];
  for (let i = 0; i < 4; i++) {
    const heli = buildFaroHelicopterMesh(false);
    heli.root.visible = false;
    scene.add(heli.root);
    enemyHelis.push({
      heli,
      active: false,
      state: 'idle', // 'idle' | 'pursuit' | 'smoking' | 'crashing' | 'exploded'
      hp: 100,
      maxHp: 100,
      orbitAngle: i * 1.4,
      sideSign: i % 2 === 0 ? 1 : -1,
      dist: 34 + i * 9,
      altOffset: 4 + (i % 3) * 4,
      vy: 0,
      spinRate: 0,
      swervePhase: i * 2.1,
      fireCd: 1.5 + i * 0.45,
      crashTimer: 0
    });
  }

  // Reusable Explosion Fireball Pool (4 fireballs for mid-air chopper / cruiser explosions)
  const explosions = [];
  for (let i = 0; i < 4; i++) {
    const grp = new THREE.Group();
    const core = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(2.2, 10, 8)),
      getBasicMaterial('#fef08a', { transparent: true, opacity: 0.92 })
    );
    const outer = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(3.5, 10, 8)),
      getBasicMaterial('#f97316', { transparent: true, opacity: 0.72 })
    );
    grp.add(core, outer);
    grp.visible = false;
    scene.add(grp);
    explosions.push({ grp, core, outer, ttl: 0, maxTtl: 1.1 });
  }

  // Reusable Bullet Tracer Pool (14 glowing tracer lines)
  const tracers = [];
  for (let i = 0; i < 14; i++) {
    const geo = trackGeo(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]));
    const mat = new THREE.LineBasicMaterial({ color: 0xfef08a });
    const line = new THREE.Line(geo, mat);
    line.visible = false;
    scene.add(line);
    tracers.push({ line, ttl: 0 });
  }

  // Beacon column for on-foot objectives inside Faro
  const objectiveBeacon = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.95, 0.95, 10, 10, 1, true)),
    getBasicMaterial('#facc15', { transparent: true, opacity: 0.28, side: THREE.DoubleSide })
  );
  objectiveBeacon.visible = false;
  scene.add(objectiveBeacon);

  function updateSnow(dt, centerPos) {
    const pos = snowGeo.attributes.position;
    const arr = pos.array;
    for (let i = 0; i < snowCount; i++) {
      let x = arr[i * 3];
      let y = arr[i * 3 + 1];
      let z = arr[i * 3 + 2];
      // Blizzard wind shear + fast snow fall
      x += (8.5 + (i % 5) * 0.7) * dt;
      y -= (9.0 + (i % 4) * 1.4) * dt;
      z += (3.8 - (i % 3) * 0.8) * dt;
      if (y < centerPos.y - 8) y = centerPos.y + 34;
      if (x > centerPos.x + 45) x -= 90;
      if (x < centerPos.x - 45) x += 90;
      if (z > centerPos.z + 45) z -= 90;
      if (z < centerPos.z - 45) z += 90;
      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = z;
    }
    pos.needsUpdate = true;
  }

  function dispose() {
    for (const g of disposableGeos) {
      try { g.dispose(); } catch (_) {}
    }
    for (const t of disposableTextures) {
      try { t.dispose(); } catch (_) {}
    }
    try { roadMat.dispose(); } catch (_) {}
    for (const bm of bMats) {
      try { bm.dispose(); } catch (_) {}
    }
    try { snowMat.dispose(); } catch (_) {}
  }

  return {
    scene,
    chaseSpline,
    shipPos,
    shipGroup,
    lighthouseBeam,
    vaultDoorPivot,
    blastFlash,
    alarmBeacon,
    cashBags,
    playerRig,
    danteRig,
    viktorRig,
    getawayCar,
    streetCops,
    bankPoliceL,
    bankPoliceR,
    chasePolice,
    glassCrashSite,
    alliedHeli,
    enemyHelis,
    explosions,
    tracers,
    objectiveBeacon,
    updateSnow,
    dispose
  };
}
