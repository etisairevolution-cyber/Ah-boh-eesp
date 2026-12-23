import * as THREE from 'three';
import { createHumanoidRig } from './vehicles.js';
import { getLambertMaterial, getBasicMaterial } from './materials.js';

// ============================================================================
// FARO EXTENDED 3D SETS:
//   1. Bank Lobby Guards, Marked Teller Banknotes, Basement Security Door &
//      116 Individual Physical Vault Cash Stacks (€100–€1,000 each)
//   2. Support Ship Deck Crew & Open Cash Duffels (2-minute loot-split scene)
//   3. Massive Night Naval & Air Armada (6 Warships, 8 Patrol Boats,
//      6 Police Helicopters, 7 Military Fighter Jets, 10 Pooled Bombs)
//   4. Spain Safe House — Villa di Kare (Hacker multi-monitor station & terrace)
//   5. 2025 Metropoli Apartment Bedroom (Wake-up-in-bed transition)
// ============================================================================

function buildWarshipMesh(trackGeo) {
  const root = new THREE.Group();
  const hullMat = getLambertMaterial('#334155');
  const deckMat = getLambertMaterial('#475569');
  const superMat = getLambertMaterial('#64748b');

  const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11, 5.2, 42)), hullMat);
  hull.position.y = 2.0;
  const bow = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(5.5, 11, 4)), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.position.set(0, 2.0, 26.5);

  const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.4, 0.4, 40)), deckMat);
  deck.position.y = 4.7;

  const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.6, 8.2, 12)), superMat);
  bridge.position.set(0, 8.8, -4);
  const bridgeGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.8, 1.8, 2.2)), getBasicMaterial('#38bdf8'));
  bridgeGlass.position.set(0, 10.6, 1.2);
  const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.35, 0.55, 9, 6)), superMat);
  mast.position.set(0, 16.5, -5);

  // Naval deck cannon
  const turret = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 2.0, 3.6)), hullMat);
  turret.position.set(0, 5.8, 12);
  const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.28, 6.2, 6)), getLambertMaterial('#1e293b'));
  barrel.rotation.x = Math.PI / 2 - 0.25;
  barrel.position.set(0, 6.5, 15.6);

  // Flashing blue/red naval strobes & upward searchlight cone
  const beaconBlue = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.65, 6, 6)), getBasicMaterial('#38bdf8'));
  beaconBlue.position.set(-3.2, 13.4, -3);
  const beaconRed = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.65, 6, 6)), getBasicMaterial('#ef4444'));
  beaconRed.position.set(3.2, 13.4, -3);

  const beamGeo = trackGeo(new THREE.ConeGeometry(12, 95, 10, 1, true));
  beamGeo.translate(0, 47.5, 0);
  const beamMat = getBasicMaterial('#e0f2fe', { transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false });
  const searchlight = new THREE.Mesh(beamGeo, beamMat);
  searchlight.position.set(0, 13.2, 0);
  searchlight.rotation.z = 0.28;

  // Damage fire & smoke spheres
  const fireBall = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(4.4, 8, 6)), getBasicMaterial('#f97316'));
  fireBall.position.set(0, 8.2, 2);
  fireBall.visible = false;
  const smokeBall = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(5.6, 8, 6)), getBasicMaterial('#1e293b', { transparent: true, opacity: 0.72 }));
  smokeBall.position.set(0, 13.5, 0);
  smokeBall.visible = false;

  root.add(hull, bow, deck, bridge, bridgeGlass, mast, turret, barrel, beaconBlue, beaconRed, searchlight, fireBall, smokeBall);
  return { root, searchlight, beaconBlue, beaconRed, fireBall, smokeBall };
}

function buildPatrolBoatMesh(trackGeo) {
  const root = new THREE.Group();
  const hull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 1.9, 12.5)), getLambertMaterial('#1e3a8a'));
  hull.position.y = 0.85;
  const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 2.0, 4.8)), getLambertMaterial('#f8fafc'));
  cabin.position.set(0, 2.6, -0.8);
  const glass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.3, 0.9, 1.4)), getBasicMaterial('#38bdf8'));
  glass.position.set(0, 2.9, 1.2);
  const strobe = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.42, 6, 6)), getBasicMaterial('#3b82f6'));
  strobe.position.set(0, 3.85, -0.8);
  const wake = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.8, 14)), getBasicMaterial('#cbd5e1', { transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
  wake.rotation.x = -Math.PI / 2;
  wake.position.set(0, 0.2, -12.5);
  const fireBall = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(2.4, 7, 6)), getBasicMaterial('#f97316'));
  fireBall.position.set(0, 2.6, 0);
  fireBall.visible = false;

  root.add(hull, cabin, glass, strobe, wake, fireBall);
  return { root, strobe, fireBall };
}

function buildFighterJetMesh(trackGeo) {
  const root = new THREE.Group();
  const bodyMat = getLambertMaterial('#475569');
  const darkMat = getLambertMaterial('#1e293b');

  // Sleek fuselage (+Z forward)
  const fuselage = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.75, 1.15, 15.5, 8)), bodyMat);
  fuselage.rotation.x = Math.PI / 2;
  const nose = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.75, 4.4, 8)), darkMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 9.95;

  const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 0.85, 3.6)), getBasicMaterial('#38bdf8'));
  canopy.position.set(0, 0.85, 3.4);

  // Swept delta wings
  const wing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13.5, 0.25, 4.8)), bodyMat);
  wing.position.set(0, -0.1, -0.8);
  const wingTipL = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 6, 6)), getBasicMaterial('#ef4444'));
  wingTipL.position.set(-6.8, -0.1, -2.0);
  const wingTipR = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 6, 6)), getBasicMaterial('#22c55e'));
  wingTipR.position.set(6.8, -0.1, -2.0);

  // Twin angled tail fins
  const finL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 2.6, 2.4)), darkMat);
  finL.position.set(-1.3, 1.3, -6.2);
  finL.rotation.z = 0.22;
  const finR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 2.6, 2.4)), darkMat);
  finR.position.set(1.3, 1.3, -6.2);
  finR.rotation.z = -0.22;

  // Glowing twin afterburners
  const burnerMat = getBasicMaterial('#fb923c', { transparent: true, opacity: 0.92 });
  const burnerL = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.55, 4.2, 6)), burnerMat);
  burnerL.rotation.x = -Math.PI / 2;
  burnerL.position.set(-0.55, 0, -9.8);
  const burnerR = burnerL.clone();
  burnerR.position.x = 0.55;

  const fireBall = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(2.6, 7, 6)), getBasicMaterial('#f97316'));
  fireBall.visible = false;

  root.add(fuselage, nose, canopy, wing, wingTipL, wingTipR, finL, finR, burnerL, burnerR, fireBall);
  return { root, burnerL, burnerR, fireBall };
}

function makeDigitalClockTexture(text) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 244, 116);
  ctx.fillStyle = '#4ade80';
  ctx.font = 'bold 54px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildFaroExtendedSets({
  scene,
  bankGroup,
  shipGroup,
  shipPos,
  trackGeo,
  disposableTextures,
  buildFaroHelicopterMesh
}) {
  // ==========================================================================
  // 1. BANK LOBBY GUARDS, MARKED TELLER BANKNOTES, SECURITY DOOR & 116 VAULT STACKS
  // ==========================================================================

  // 1A. Two Bank Police Guards inside the Marble Atrium (z: 1..6)
  const bankGuards = [
    { x: -2.6, z: 4.4, yaw: 0.22 },
    { x: 2.6, z: 2.4, yaw: -0.25 }
  ].map((g) => {
    const rig = createHumanoidRig('#1e3a8a', '#0f172a', '#e8be9e', { isPolice: true, hasWeapon: true });
    rig.root.position.set(g.x, 0, g.z);
    rig.root.rotation.y = g.yaw;
    bankGroup.add(rig.root);
    return {
      rig,
      x: g.x,
      z: g.z,
      baseYaw: g.yaw,
      intimidated: false,
      kneelProgress: 0
    };
  });

  // 1B. Six Marked Banknote Stacks on the Left & Right Teller Counters
  const markedGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.16, 0.24));
  const markedMat = getLambertMaterial('#10b981');
  const markedBandGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.175, 0.255));
  const markedBandMat = getBasicMaterial('#38bdf8'); // Cyan glow identifies marked bills!

  const markedNotes = [];
  const markedCoords = [
    { x: -4.25, z: 4.4 }, { x: -4.25, z: 2.2 }, { x: -4.25, z: 0.0 },
    { x: 4.25, z: 4.4 }, { x: 4.25, z: 2.2 }, { x: 4.25, z: 0.0 }
  ];
  for (let i = 0; i < markedCoords.length; i++) {
    const mc = markedCoords[i];
    const grp = new THREE.Group();
    const bill = new THREE.Mesh(markedGeo, markedMat);
    const band = new THREE.Mesh(markedBandGeo, markedBandMat);
    grp.add(bill, band);
    grp.position.set(mc.x, 1.24, mc.z);
    bankGroup.add(grp);
    const val = 300 + ((i * 150) % 550); // €300..€750 per teller bundle
    markedNotes.push({
      grp,
      x: mc.x,
      z: mc.z,
      value: val,
      collected: false
    });
  }

  // 1C. Security Access Door between Marble Atrium and Underground Vault Stairs (z = -3.4)
  const accessPartL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.3, 5.2, 0.55)), getLambertMaterial('#475569', { side: THREE.DoubleSide }));
  accessPartL.position.set(-4.9, 2.6, -3.4);
  const accessPartR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.3, 5.2, 0.55)), getLambertMaterial('#475569', { side: THREE.DoubleSide }));
  accessPartR.position.set(4.9, 2.6, -3.4);
  const accessPartTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 2.0, 0.55)), getLambertMaterial('#475569', { side: THREE.DoubleSide }));
  accessPartTop.position.set(0, 4.2, -3.4);

  const accessDoorPivot = new THREE.Group();
  accessDoorPivot.position.set(-1.6, 0, -3.4);
  const accessDoorMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 3.2, 0.26)), getLambertMaterial('#334155'));
  accessDoorMesh.position.set(1.6, 1.6, 0);
  const accessLed = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.14, 6, 6)), getBasicMaterial('#ef4444'));
  accessLed.position.set(2.85, 1.85, 0.18);
  accessDoorPivot.add(accessDoorMesh, accessLed);
  bankGroup.add(accessPartL, accessPartR, accessPartTop, accessDoorPivot);

  const vaultAccessDoor = {
    pivot: accessDoorPivot,
    led: accessLed,
    open: false,
    angle: 0,
    z: -3.4
  };

  // 1D. 116 Individual Physical 3D Cash Stacks inside the Vault Chamber (z: -15.6 .. -9.6)
  // Organized cleanly across 6 armored vault tables so the player grabs 1 stack at a time
  // via USA (no timer!), each stack worth €100..€1,000, totaling ~€97,000+ when 100+ are taken!
  const vaultTables = [
    { x: -5.4, z: -10.8 },
    { x: -5.4, z: -14.2 },
    { x: -2.0, z: -14.6 },
    { x: 2.0, z: -14.6 },
    { x: 5.4, z: -10.8 },
    { x: 5.4, z: -14.2 }
  ];
  const vTableGeo = trackGeo(new THREE.BoxGeometry(2.35, 0.88, 2.2));
  const vTableMat = getLambertMaterial('#334155');
  const stackGeo = trackGeo(new THREE.BoxGeometry(0.30, 0.12, 0.18));
  const stackMat = getLambertMaterial('#16a34a');
  const stackBandGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.132, 0.192));
  const stackBandMat = getBasicMaterial('#facc15');

  const vaultStacks = [];
  let vSeed = 97000;
  const vRand = () => { vSeed = (vSeed * 16807) % 2147483647; return (vSeed - 1) / 2147483646; };

  // Build 116 crisp physical stacks (20 per side table x 4 + 18 per back table x 2 = 116!)
  vaultTables.forEach((vt, tIdx) => {
    const tbl = new THREE.Mesh(vTableGeo, vTableMat);
    tbl.position.set(vt.x, 0.44, vt.z);
    bankGroup.add(tbl);

    const cols = 4;
    const rows = tIdx === 2 || tIdx === 3 ? 3 : 5;
    const layers = tIdx === 2 || tIdx === 3 ? 2 : 1; // 4*3*2 = 24 on back tables or 4*5 = 20
    let countOnTable = 0;
    const maxForTable = (tIdx === 2 || tIdx === 3) ? 18 : 20;

    for (let ly = 0; ly < layers; ly++) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (countOnTable >= maxForTable) continue;
          countOnTable++;
          const sx = vt.x - 0.78 + c * 0.52;
          const sz = vt.z - 0.78 + r * (rows > 3 ? 0.39 : 0.65);
          const sy = 0.95 + ly * 0.15;

          const grp = new THREE.Group();
          const m1 = new THREE.Mesh(stackGeo, stackMat);
          const m2 = new THREE.Mesh(stackBandGeo, stackBandMat);
          grp.add(m1, m2);
          grp.position.set(sx, sy, sz);
          grp.rotation.y = (vRand() - 0.5) * 0.32;
          bankGroup.add(grp);

          // Strict €100–€1,000 per stack! Biased slightly toward upper bills so 100+ stacks ~ €97,000
          const roll = Math.pow(vRand(), 0.42); // skew towards €600–€1,000 while still spanning €100–€1,000
          const value = Math.max(100, Math.min(1000, Math.round((100 + roll * 900) / 50) * 50));

          vaultStacks.push({
            grp,
            x: sx,
            y: sy,
            z: sz,
            value,
            collected: false
          });
        }
      }
    }
  });

  // ==========================================================================
  // 2. SUPPORT SHIP DECK CREW & OPEN LOOT DUFFELS (2-MINUTE LOOT-SPLIT CUTSCENE)
  // ==========================================================================
  const deckCrewGroup = new THREE.Group();
  deckCrewGroup.visible = false;
  shipGroup.add(deckCrewGroup);

  const deckPlayer = createHumanoidRig('#111827', '#1f2937', '#e8be9e', { hasWeapon: false });
  deckPlayer.root.position.set(-2.4, 6.25, 1.5);
  deckPlayer.root.rotation.y = 0.45;

  const deckSonia = createHumanoidRig('#0284c7', '#0f172a', '#f1c2a0', { hasWeapon: false });
  deckSonia.root.position.set(2.4, 6.25, 1.5);
  deckSonia.root.rotation.y = -0.45;

  const deckVictor = createHumanoidRig('#991b1b', '#1e293b', '#e5b899', { hasWeapon: false });
  deckVictor.root.position.set(-2.2, 6.25, 5.4);
  deckVictor.root.rotation.y = 2.55;

  const deckDante = createHumanoidRig('#b45309', '#1e293b', '#e5b899', { hasWeapon: false });
  deckDante.root.position.set(2.2, 6.25, 5.4);
  deckDante.root.rotation.y = -2.55;

  // Open loot crates & green cash mounds in the center of the circle on deck
  const deckCrate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.72, 1.4)), getLambertMaterial('#3f3f46'));
  deckCrate.position.set(0, 6.61, 3.45);
  const deckGoldPile = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.85, 0.36, 1.05)), getLambertMaterial('#15803d'));
  deckGoldPile.position.set(0, 7.12, 3.45);
  const deckBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 0.39, 1.08)), getBasicMaterial('#facc15'));
  deckBand.position.set(0, 7.12, 3.45);
  const deckWarmLight = new THREE.PointLight(0xffd28a, 2.2, 22);
  deckWarmLight.position.set(0, 9.5, 3.5);

  deckCrewGroup.add(
    deckPlayer.root, deckSonia.root, deckVictor.root, deckDante.root,
    deckCrate, deckGoldPile, deckBand, deckWarmLight
  );

  const deckCrew = {
    group: deckCrewGroup,
    player: deckPlayer,
    sonia: deckSonia,
    victor: deckVictor,
    dante: deckDante
  };

  // ==========================================================================
  // 3. MASSIVE NIGHT NAVAL & AIR ARMADA (WARSHIPS, BOATS, HELIS, FIGHTER JETS, BOMBS)
  // ==========================================================================
  const armadaGroup = new THREE.Group();
  armadaGroup.visible = false;
  scene.add(armadaGroup);

  const warships = [];
  for (let i = 0; i < 6; i++) {
    const ws = buildWarshipMesh(trackGeo);
    armadaGroup.add(ws.root);
    warships.push({
      mesh: ws,
      hp: 100,
      maxHp: 100,
      sunk: false,
      sinkT: 0,
      side: i % 2 === 0 ? -1 : 1,
      lateralDist: 56 + (i % 3) * 34,
      zAhead: 90 + i * 115,
      fireCd: 1.5 + i * 0.45
    });
  }

  const patrolBoats = [];
  for (let i = 0; i < 8; i++) {
    const pb = buildPatrolBoatMesh(trackGeo);
    armadaGroup.add(pb.root);
    patrolBoats.push({
      mesh: pb,
      hp: 40,
      maxHp: 40,
      sunk: false,
      sinkT: 0,
      side: i % 2 === 0 ? 1 : -1,
      lateralDist: 28 + (i % 4) * 24,
      zAhead: 45 + i * 75,
      weavePhase: i * 1.3,
      fireCd: 1.2 + i * 0.3
    });
  }

  const nightHelis = [];
  for (let i = 0; i < 6; i++) {
    const nh = buildFaroHelicopterMesh(false);
    armadaGroup.add(nh.root);
    nightHelis.push({
      heli: nh,
      active: true,
      state: 'pursuit',
      hp: 75,
      maxHp: 75,
      orbitAngle: i * 1.05,
      dist: 42 + (i % 3) * 14,
      altOffset: 4 + (i % 3) * 6,
      swervePhase: i * 1.4,
      vy: 0,
      spinRate: 0,
      crashTimer: 0,
      fireCd: 1.4 + i * 0.35
    });
  }

  const fighterJets = [];
  for (let i = 0; i < 7; i++) {
    const fj = buildFighterJetMesh(trackGeo);
    armadaGroup.add(fj.root);
    fighterJets.push({
      jet: fj,
      active: true,
      state: 'swoop', // 'swoop' | 'crashing' | 'exploded'
      hp: 55,
      maxHp: 55,
      passT: i * 1.9,
      side: i % 2 === 0 ? -1 : 1,
      altOffset: 10 + (i % 4) * 8,
      lateralOffset: 24 + (i % 3) * 22,
      vy: 0,
      crashTimer: 0,
      fireCd: 1.8 + i * 0.4
    });
  }

  // 10 Pooled High-Explosive Bombs dropped by Victor
  const bombGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.42, 1.45, 7));
  const bombMat = getLambertMaterial('#1e293b');
  const bombTipGeo = trackGeo(new THREE.SphereGeometry(0.36, 6, 6));
  const bombTipMat = getBasicMaterial('#ef4444');
  const bombs = [];
  for (let i = 0; i < 10; i++) {
    const grp = new THREE.Group();
    const bBody = new THREE.Mesh(bombGeo, bombMat);
    const bTip = new THREE.Mesh(bombTipGeo, bombTipMat);
    bTip.position.y = -0.72;
    grp.add(bBody, bTip);
    grp.visible = false;
    armadaGroup.add(grp);
    bombs.push({
      grp,
      active: false,
      vel: new THREE.Vector3(),
      ttl: 0
    });
  }

  // Glowing tactical sea bomb-sight ring (visible when controlling Victor)
  const bombSightRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(4.5, 6.2, 24)),
    getBasicMaterial('#f59e0b', { side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  bombSightRing.rotation.x = -Math.PI / 2;
  bombSightRing.visible = false;
  armadaGroup.add(bombSightRing);

  const nightArmada = {
    group: armadaGroup,
    warships,
    patrolBoats,
    nightHelis,
    fighterJets,
    bombs,
    bombSightRing
  };

  // ==========================================================================
  // 4. SPAIN SAFE HOUSE — VILLA DI KARE (HACKER DESK + TERRACE + HELIPAD)
  // ==========================================================================
  const spainOrigin = new THREE.Vector3(1200, 0, 1200);
  const spainGroup = new THREE.Group();
  spainGroup.position.copy(spainOrigin);
  spainGroup.visible = false;
  scene.add(spainGroup);

  const spainFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(56, 0.8, 56)), getLambertMaterial('#d6b892'));
  spainFloor.position.y = -0.4;
  const villaWallBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(24, 9, 0.8)), getLambertMaterial('#e7cfb4', { side: THREE.DoubleSide }));
  villaWallBack.position.set(0, 4.5, -10);
  const villaWallL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.8, 9, 18)), getLambertMaterial('#e7cfb4', { side: THREE.DoubleSide }));
  villaWallL.position.set(-12, 4.5, -1);
  const villaWallR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.8, 9, 18)), getLambertMaterial('#e7cfb4', { side: THREE.DoubleSide }));
  villaWallR.position.set(12, 4.5, -1);
  const villaRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(26, 1.0, 20)), getLambertMaterial('#b45309'));
  villaRoof.position.set(0, 9.4, -1);

  // Mediterranean palm trees outside terrace
  for (const [px, pz] of [[-16, 10], [16, 10], [-18, -8], [18, -8]]) {
    const trunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.45, 7.5, 6)), getLambertMaterial('#78350f'));
    trunk.position.set(px, 3.75, pz);
    const crown = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(3.2, 2.8, 7)), getLambertMaterial('#15803d'));
    crown.position.set(px, 8.2, pz);
    spainGroup.add(trunk, crown);
  }

  // Helipad outside villa
  const spainPad = new THREE.Mesh(trackGeo(new THREE.RingGeometry(5.5, 6.6, 24)), getBasicMaterial('#f59e0b', { side: THREE.DoubleSide }));
  spainPad.rotation.x = -Math.PI / 2;
  spainPad.position.set(0, 0.08, 17);

  // Kare's Multi-Monitor Hacking Desk & Server Racks inside villa
  const desk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.4, 1.0, 1.8)), getLambertMaterial('#1e293b'));
  desk.position.set(0, 0.5, -5.8);
  const screenColors = ['#22d3ee', '#4ade80', '#38bdf8', '#22d3ee', '#f59e0b'];
  for (let i = 0; i < 5; i++) {
    const mon = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.05, 0.72, 0.1)), getBasicMaterial(screenColors[i]));
    mon.position.set(-2.2 + i * 1.1, 1.48, -6.1 + Math.abs(i - 2) * 0.14);
    mon.rotation.y = (2 - i) * 0.18;
    spainGroup.add(mon);
  }
  const serverRack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 4.2, 1.4)), getLambertMaterial('#0f172a'));
  serverRack.position.set(-8.5, 2.1, -8.2);
  const serverLed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 0.18, 0.12)), getBasicMaterial('#22c55e'));
  serverLed.position.set(-8.5, 3.2, -7.45);

  const spainLight = new THREE.PointLight(0xffcf8b, 2.6, 36);
  spainLight.position.set(0, 6.5, -1);
  const screenLight = new THREE.PointLight(0x38bdf8, 1.8, 16);
  screenLight.position.set(0, 2.4, -4.5);

  // Kare the Hacker + the 4 crew members around his desk
  const kareRig = createHumanoidRig('#0f766e', '#0f172a', '#e2b898', { hasWeapon: false });
  kareRig.root.position.set(0, 0, -4.3);
  kareRig.root.rotation.y = 0;

  const spainPlayer = createHumanoidRig('#111827', '#1f2937', '#e8be9e', { hasWeapon: false });
  spainPlayer.root.position.set(-2.6, 0, -1.4);
  spainPlayer.root.rotation.y = Math.PI - 0.35;

  const spainSonia = createHumanoidRig('#0284c7', '#0f172a', '#f1c2a0', { hasWeapon: false });
  spainSonia.root.position.set(2.6, 0, -1.4);
  spainSonia.root.rotation.y = Math.PI + 0.35;

  const spainVictor = createHumanoidRig('#991b1b', '#1e293b', '#e5b899', { hasWeapon: false });
  spainVictor.root.position.set(-4.3, 0, -2.8);
  spainVictor.root.rotation.y = Math.PI - 0.72;

  const spainDante = createHumanoidRig('#b45309', '#1e293b', '#e5b899', { hasWeapon: false });
  spainDante.root.position.set(4.3, 0, -2.8);
  spainDante.root.rotation.y = Math.PI + 0.72;

  spainGroup.add(
    spainFloor, villaWallBack, villaWallL, villaWallR, villaRoof, spainPad,
    desk, serverRack, serverLed, spainLight, screenLight,
    kareRig.root, spainPlayer.root, spainSonia.root, spainVictor.root, spainDante.root
  );

  const spainSet = {
    origin: spainOrigin,
    group: spainGroup,
    kareRig,
    playerRig: spainPlayer,
    soniaRig: spainSonia,
    victorRig: spainVictor,
    danteRig: spainDante
  };

  // ==========================================================================
  // 5. 2025 METROPOLI BEDROOM (WAKE-UP-IN-BED TRANSITION SCENE)
  // ==========================================================================
  const bedOrigin = new THREE.Vector3(-1200, 0, -1200);
  const bedGroup = new THREE.Group();
  bedGroup.position.copy(bedOrigin);
  bedGroup.visible = false;
  scene.add(bedGroup);

  const woodMat = getLambertMaterial('#7c4a27');
  const wallRoomMat = getLambertMaterial('#e2e8f0', { side: THREE.DoubleSide });
  const floorRoomMat = getLambertMaterial('#946b47', { side: THREE.DoubleSide });

  const rFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.5, 0.25, 9.5)), floorRoomMat);
  rFloor.position.y = -0.12;
  const rCeil = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.5, 0.25, 9.5)), wallRoomMat);
  rCeil.position.y = 3.6;
  const rWallN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.5, 3.8, 0.3)), wallRoomMat);
  rWallN.position.set(0, 1.8, -4.6);
  const rWallS = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.5, 3.8, 0.3)), wallRoomMat);
  rWallS.position.set(0, 1.8, 4.6);
  const rWallW = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 3.8, 9.5)), wallRoomMat);
  rWallW.position.set(-4.6, 1.8, 0);
  // East wall with bright morning window overlooking Metropoli
  const rWallE1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 3.8, 3.2)), wallRoomMat);
  rWallE1.position.set(4.6, 1.8, -3.1);
  const rWallE2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 3.8, 3.2)), wallRoomMat);
  rWallE2.position.set(4.6, 1.8, 3.1);
  const winGlow = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.2, 2.2)), getBasicMaterial('#bae6fd', { side: THREE.DoubleSide }));
  winGlow.rotation.y = -Math.PI / 2;
  winGlow.position.set(4.5, 2.0, 0);

  // Bed (head against North wall z = -3.6, extending toward +Z)
  const bedFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.3, 0.45, 3.0)), woodMat);
  bedFrame.position.set(-1.4, 0.25, -2.2);
  const mattress = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.15, 0.32, 2.8)), getLambertMaterial('#f8fafc'));
  mattress.position.set(-1.4, 0.62, -2.2);
  const duvet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.22, 0.24, 2.15)), getLambertMaterial('#1d4ed8'));
  duvet.position.set(-1.4, 0.78, -1.85);
  const pillow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.22, 0.65)), getLambertMaterial('#ffffff'));
  pillow.position.set(-1.4, 0.85, -3.2);
  const headboard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 1.2, 0.2)), woodMat);
  headboard.position.set(-1.4, 0.95, -3.72);

  // Nightstand + Digital Alarm Clock displaying "2025"
  const nightstand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.72, 0.85)), woodMat);
  nightstand.position.set(0.35, 0.36, -3.25);
  const clockTex = makeDigitalClockTexture('2025');
  disposableTextures.push(clockTex);
  const clockFaceMat = new THREE.MeshBasicMaterial({ map: clockTex });
  const clockBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.24, 0.22)), getLambertMaterial('#0f172a'));
  clockBody.position.set(0.35, 0.84, -3.25);
  const clockFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.42, 0.19)), clockFaceMat);
  clockFace.position.set(0.35, 0.84, -3.13);

  // Rug & Wardrobe
  const rug = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.4, 0.04, 2.6)), getLambertMaterial('#334155'));
  rug.position.set(1.2, 0.02, 0.4);
  const wardrobe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 2.8, 2.4)), woodMat);
  wardrobe.position.set(-3.9, 1.4, 1.8);

  const morningLight = new THREE.PointLight(0xfff1d6, 2.5, 22);
  morningLight.position.set(1.5, 2.9, 0);

  bedGroup.add(
    rFloor, rCeil, rWallN, rWallS, rWallW, rWallE1, rWallE2, winGlow,
    bedFrame, mattress, duvet, pillow, headboard,
    nightstand, clockBody, clockFace, rug, wardrobe, morningLight
  );

  const bedroom2025Set = {
    origin: bedOrigin,
    group: bedGroup,
    clockFaceMat
  };

  return {
    bankGuards,
    markedNotes,
    vaultAccessDoor,
    vaultStacks,
    deckCrew,
    nightArmada,
    spainSet,
    bedroom2025Set
  };
}
