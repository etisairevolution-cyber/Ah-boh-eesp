import * as THREE from 'three';
import { getTerrainHeight, getTerrainNormal } from './world.js';

// Vehicle specs: sculpted ExtrudeGeometry profiles + MeshPhysicalMaterial clearcoat
const VEHICLE_SPECS = {
  berlina: {
    label: 'Berlina Italiana',
    width: 1.95, length: 4.5, maxSpeed: 34, accel: 16, color: 0x1d4ed8,
    profile: [[-2.2, 0.35], [-2.1, 0.92], [-1.25, 1.02], [-0.75, 1.52], [0.75, 1.52], [1.35, 1.0], [2.2, 0.92], [2.25, 0.35]]
  },
  sportiva: {
    label: 'GT Sportiva V8',
    width: 2.08, length: 4.65, maxSpeed: 50, accel: 24, color: 0xdc2626,
    profile: [[-2.3, 0.28], [-2.25, 0.78], [-1.15, 0.9], [-0.45, 1.28], [0.75, 1.26], [1.45, 0.86], [2.3, 0.72], [2.32, 0.28]]
  },
  suv: {
    label: 'SUV Urbano',
    width: 2.12, length: 4.7, maxSpeed: 32, accel: 15, color: 0x0f172a,
    profile: [[-2.3, 0.45], [-2.25, 1.08], [-1.35, 1.16], [-0.85, 1.88], [1.55, 1.88], [2.15, 1.12], [2.3, 1.04], [2.32, 0.45]]
  },
  fuoristrada: {
    label: 'Fuoristrada 4x4',
    width: 2.15, length: 4.5, maxSpeed: 33, accel: 17, color: 0x3f6212,
    profile: [[-2.2, 0.56], [-2.15, 1.22], [-1.1, 1.26], [-0.75, 1.98], [1.65, 1.98], [2.15, 1.22], [2.22, 0.56]]
  },
  polizia: {
    label: 'Volante Polizia',
    width: 2.0, length: 4.6, maxSpeed: 46, accel: 22, color: 0x0284c7, emergency: 'police',
    profile: [[-2.25, 0.35], [-2.15, 0.95], [-1.25, 1.05], [-0.72, 1.56], [0.8, 1.56], [1.4, 1.02], [2.25, 0.94], [2.28, 0.35]]
  },
  ambulanza: {
    label: 'Ambulanza 118',
    width: 2.25, length: 5.4, maxSpeed: 36, accel: 15, color: 0xf8fafc, emergency: 'ambulance',
    profile: [[-2.65, 0.42], [-2.6, 1.12], [-1.7, 1.2], [-1.25, 2.25], [2.6, 2.25], [2.68, 0.42]]
  },
  camion_rifiuti: {
    label: 'Camion Rifiuti AMA',
    width: 2.45, length: 6.4, maxSpeed: 26, accel: 11, color: 0x65a30d, isGarbageTruck: true,
    profile: [[-3.1, 0.52], [-3.05, 1.85], [-1.75, 2.45], [-1.4, 2.45], [-1.35, 1.2], [3.05, 2.65], [3.15, 0.52]]
  }
};

// Shared wheel geometries/materials
const _tireGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 16);
_tireGeo.rotateZ(Math.PI / 2);
const _rimGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.34, 10);
_rimGeo.rotateZ(Math.PI / 2);
const _spokeGeo = new THREE.BoxGeometry(0.36, 0.42, 0.06);
const _tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
const _rimMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, metalness: 0.88, roughness: 0.18 });
const _glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, metalness: 0.2, roughness: 0.05, clearcoat: 1.0, transparent: true, opacity: 0.84 });
const _bumperMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.45, roughness: 0.5 });
const _headlightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3c4, emissiveIntensity: 2.8 });
const _taillightMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff1e1e, emissiveIntensity: 2.2 });
const _coneGeo = new THREE.ConeGeometry(1.9, 10, 12, 1, true);
_coneGeo.rotateX(-Math.PI / 2);
const _coneMat = new THREE.MeshBasicMaterial({ color: 0xfff4d2, transparent: true, opacity: 0.11, side: THREE.DoubleSide, depthWrite: false });

function createSculptedWheel() {
  const wg = new THREE.Group();
  wg.add(new THREE.Mesh(_tireGeo, _tireMat));
  wg.add(new THREE.Mesh(_rimGeo, _rimMat));
  const s1 = new THREE.Mesh(_spokeGeo, _rimMat);
  const s2 = new THREE.Mesh(_spokeGeo, _rimMat);
  s2.rotation.x = Math.PI / 3;
  const s3 = new THREE.Mesh(_spokeGeo, _rimMat);
  s3.rotation.x = -Math.PI / 3;
  wg.add(s1, s2, s3);
  return wg;
}

export function buildSculptedVehicleMesh(type, overrideColor = null) {
  const spec = VEHICLE_SPECS[type] || VEHICLE_SPECS.berlina;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Sculpted chassis via ExtrudeGeometry along vehicle side profile
  const shape = new THREE.Shape();
  shape.moveTo(spec.profile[0][0], spec.profile[0][1]);
  for (let i = 1; i < spec.profile.length; i++) {
    shape.lineTo(spec.profile[i][0], spec.profile[i][1]);
  }
  shape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: spec.width - 0.16,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.1,
    bevelSegments: 2
  });
  extrudeGeo.center();
  // Rotate so length aligns with -Z (forward) and width with X
  extrudeGeo.rotateY(Math.PI / 2);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: overrideColor !== null ? overrideColor : spec.color,
    metalness: 0.6,
    roughness: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08
  });

  const chassis = new THREE.Mesh(extrudeGeo, bodyMat);
  chassis.position.y = spec.isGarbageTruck ? 1.55 : spec.emergency === 'ambulance' ? 1.35 : 0.96;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // Dark tinted cabin glass band
  const cabinH = spec.emergency === 'ambulance' ? 0.55 : 0.44;
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(spec.width * 0.88, cabinH, spec.length * 0.44),
    _glassMat
  );
  cabin.position.set(0, spec.emergency === 'ambulance' ? 1.62 : spec.isGarbageTruck ? 1.92 : 1.28, spec.isGarbageTruck ? -1.4 : 0.05);
  bodyGroup.add(cabin);

  // Front & rear bumpers + front radiator grille
  const frontZ = -spec.length / 2 - 0.04;
  const rearZ = spec.length / 2 + 0.04;
  const fBump = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.98, 0.28, 0.24), _bumperMat);
  fBump.position.set(0, 0.44, frontZ);
  const rBump = fBump.clone();
  rBump.position.set(0, 0.44, rearZ);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.56, 0.24, 0.1), _bumperMat);
  grille.position.set(0, 0.68, frontZ - 0.03);
  bodyGroup.add(fBump, rBump, grille);

  // Headlights + volumetric light cones + taillights
  const cones = [];
  for (const sx of [-spec.width * 0.34, spec.width * 0.34]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.12), _headlightMat);
    hl.position.set(sx, 0.72, frontZ - 0.02);
    bodyGroup.add(hl);

    const cone = new THREE.Mesh(_coneGeo, _coneMat);
    cone.position.set(sx, 0.62, frontZ - 5.1);
    bodyGroup.add(cone);
    cones.push(cone);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.12), _taillightMat);
    tl.position.set(sx, 0.74, rearZ + 0.02);
    bodyGroup.add(tl);
  }

  // Emergency roof strobes (Police / Ambulance)
  let strobes = null;
  if (spec.emergency) {
    const barY = spec.emergency === 'ambulance' ? 2.38 : 1.66;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.28), _bumperMat);
    bar.position.set(0, barY, -0.1);
    const matL = new THREE.MeshStandardMaterial({
      color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 3.5
    });
    const matR = new THREE.MeshStandardMaterial({
      color: spec.emergency === 'police' ? 0xef4444 : 0xffffff,
      emissive: spec.emergency === 'police' ? 0xff2222 : 0x38bdf8,
      emissiveIntensity: 3.5
    });
    const lightL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 0.24), matL);
    lightL.position.set(-0.34, barY + 0.08, -0.1);
    const lightR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 0.24), matR);
    lightR.position.set(0.34, barY + 0.08, -0.1);
    bodyGroup.add(bar, lightL, lightR);
    strobes = { matL, matR };
  }

  // 4 sculpted 3D wheels with steering pivots on front axle
  const wheelZ = spec.length * 0.31;
  const wheelX = spec.width * 0.47;
  const wheelY = 0.42;
  const wheels = [];
  const frontPivots = [];
  const positions = [
    [-wheelX, wheelY, -wheelZ, true],
    [wheelX, wheelY, -wheelZ, true],
    [-wheelX, wheelY, wheelZ, false],
    [wheelX, wheelY, wheelZ, false]
  ];
  for (const [wx, wy, wz, isFront] of positions) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);
    const wMesh = createSculptedWheel();
    pivot.add(wMesh);
    root.add(pivot);
    wheels.push(wMesh);
    if (isFront) frontPivots.push(pivot);
  }

  return { root, bodyGroup, wheels, frontPivots, cones, strobes, spec };
}

// Articulated hierarchical humanoid rig (pelvis, torso, head, 2-segment arms & legs, composite 3D weapon)
export function createHumanoidRig({ shirtColor = 0x1e293b, pantsColor = 0x0f172a, skinColor = 0xf1c27d, hatColor = null, role = 'civilian' } = {}) {
  const root = new THREE.Group();
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.94;
  root.add(pelvis);

  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.65 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.55 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.72 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 });

  // Torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.64, 10), shirtMat);
  torso.position.y = 0.34;
  torso.castShadow = true;
  pelvis.add(torso);

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.78;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  if (hatColor !== null) {
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.1, 10),
      new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.5 })
    );
    cap.position.y = 0.13;
    headGroup.add(cap);
  }
  pelvis.add(headGroup);

  // Two-segment legs (thigh + shin)
  const makeLeg = (sx) => {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.11, 0.0, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.45, 8), pantsMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.45;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.055, 0.44, 8), pantsMat);
    shin.position.y = -0.22;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.22), shoeMat);
    shoe.position.set(0, -0.44, -0.04);
    knee.add(shin, shoe);
    hip.add(knee);
    pelvis.add(hip);
    return { hip, knee };
  };

  // Two-segment arms (upper + forearm)
  const makeArm = (sx) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * 0.28, 0.60, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.34, 8), shirtMat);
    upper.position.y = -0.17;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.34;
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.045, 0.32, 8), skinMat);
    fore.position.y = -0.16;
    elbow.add(fore);
    shoulder.add(elbow);
    pelvis.add(shoulder);
    return { shoulder, elbow };
  };

  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // Composite 3D weapon mount in right hand
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0, -0.32, -0.08);
  armR.elbow.add(weaponMount);

  const gunMetal = new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.85, roughness: 0.25 });
  const gunWood = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });

  const makeWeapon = (kind) => {
    const wg = new THREE.Group();
    if (kind === 'pistol') {
      const slide = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.26), gunMetal);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.13, 0.07), gunWood);
      grip.position.set(0, -0.08, 0.08);
      wg.add(slide, grip);
    } else if (kind === 'shotgun') {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 8), gunMetal);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.z = -0.22;
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.32), gunWood);
      stock.position.set(0, -0.03, 0.18);
      wg.add(barrel, stock);
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.1, 0.44), gunMetal);
      body.position.z = -0.1;
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.06), gunMetal);
      mag.position.set(0, -0.14, -0.12);
      wg.add(body, mag);
    }
    wg.visible = false;
    return wg;
  };

  const weapons3D = {
    pistol: makeWeapon('pistol'),
    shotgun: makeWeapon('shotgun'),
    smg: makeWeapon('smg')
  };
  weaponMount.add(weapons3D.pistol, weapons3D.shotgun, weapons3D.smg);

  return {
    root, pelvis, torso, headGroup, legL, legR, armL, armR,
    shirtMat, weapons3D, role, animPhase: 0, recoil: 0, fallen: false,
    setWeapon(name) {
      Object.entries(weapons3D).forEach(([k, m]) => { m.visible = k === name; });
    },
    setShirtColor(hex) {
      shirtMat.color.set(hex);
    },
    animate(dt, speed, aiming = false, isFallen = false) {
      if (isFallen) {
        pelvis.rotation.x += (Math.PI / 2 - pelvis.rotation.x) * Math.min(1, dt * 8);
        pelvis.position.y += (0.25 - pelvis.position.y) * Math.min(1, dt * 8);
        return;
      }
      pelvis.rotation.x *= 0.85;
      if (speed > 0.25) {
        this.animPhase += dt * (speed * 1.45);
        const s = Math.sin(this.animPhase);
        const amp = Math.min(0.85, speed * 0.09);
        legL.hip.rotation.x = s * amp;
        legR.hip.rotation.x = -s * amp;
        legL.knee.rotation.x = Math.max(0, -s * amp * 0.9);
        legR.knee.rotation.x = Math.max(0, s * amp * 0.9);
        armL.shoulder.rotation.x = -s * amp * 0.85;
        if (!aiming) armR.shoulder.rotation.x = s * amp * 0.85;
        pelvis.position.y = 0.94 + Math.abs(Math.cos(this.animPhase)) * 0.05;
      } else {
        legL.hip.rotation.x *= 0.82;
        legR.hip.rotation.x *= 0.82;
        legL.knee.rotation.x *= 0.82;
        legR.knee.rotation.x *= 0.82;
        armL.shoulder.rotation.x *= 0.82;
        if (!aiming) armR.shoulder.rotation.x *= 0.82;
        pelvis.position.y = 0.94;
      }
      if (aiming) {
        armR.shoulder.rotation.x = Math.PI * 0.46 + this.recoil;
        armR.elbow.rotation.x = 0.1;
      } else {
        armR.elbow.rotation.x = 0.18;
      }
      this.recoil *= 0.78;
    }
  };
}

// Vehicle Manager with realistic roll/pitch, drift skidmarks, hill alignment, AI traffic & Police chase
export class VehicleManager {
  constructor(scene, world, sound) {
    this.scene = scene;
    this.world = world;
    this.sound = sound;
    this.vehicles = [];
    this.skidMarks = [];
    this.skidIndex = 0;

    this._initSkidPool();
    this._spawnInitialFleet();
  }

  _initSkidPool() {
    const geo = new THREE.PlaneGeometry(0.32, 1.3);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0x05070a, transparent: true, opacity: 0.55, depthWrite: false });
    for (let i = 0; i < 160; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      this.scene.add(m);
      this.skidMarks.push(m);
    }
  }

  spawnVehicle(type, x, z, heading = 0, ai = false, overrideColor = null, route = null) {
    const built = buildSculptedVehicleMesh(type, overrideColor);
    const y = getTerrainHeight(x, z);
    built.root.position.set(x, y, z);
    built.root.rotation.y = heading;
    this.scene.add(built.root);

    const v = {
      id: `veh_${this.vehicles.length}`,
      type,
      ...built,
      x, y, z,
      heading,
      speed: 0,
      steer: 0,
      roll: 0,
      pitch: 0,
      sirenOn: false,
      ai,
      route,
      isPoliceChase: false,
      skidTimer: 0
    };
    this.vehicles.push(v);
    return v;
  }

  _spawnInitialFleet() {
    // Player starter parked vehicles around Metropoli Centro
    this.spawnVehicle('sportiva', 8, 8, 0, false, 0xdc2626);
    this.spawnVehicle('berlina', -8, 12, Math.PI, false, 0x1d4ed8);
    this.spawnVehicle('suv', 12, -16, Math.PI / 2, false, 0x1e293b);
    this.spawnVehicle('fuoristrada', -14, -22, 0, false, 0x4d7c0f);
    this.spawnVehicle('ambulanza', 24, -14, 0, false);
    this.spawnVehicle('polizia', -24, 18, Math.PI / 2, false);
    this.spawnVehicle('camion_rifiuti', 30, 82, 0, false);

    // Parked vehicles in Valverde & Pietralta
    this.spawnVehicle('fuoristrada', -10, -545, 0, false, 0x92400e);
    this.spawnVehicle('ambulanza', 24, -572, 0, false);
    this.spawnVehicle('berlina', 545, -10, Math.PI / 2, false, 0x0f766e);
    this.spawnVehicle('ambulanza', 572, -24, Math.PI / 2, false);

    // Fast AI Traffic on North & East Highways + Metropoli avenues
    const trafficDefs = [
      { type: 'berlina', x: 5, z: -260, h: 0, route: 'hw_n_up', col: 0x3b82f6 },
      { type: 'sportiva', x: -5, z: -420, h: Math.PI, route: 'hw_n_dn', col: 0xf59e0b },
      { type: 'suv', x: 5, z: -460, h: 0, route: 'hw_n_up', col: 0x475569 },
      { type: 'berlina', x: 260, z: 5, h: -Math.PI / 2, route: 'hw_e_out', col: 0x10b981 },
      { type: 'sportiva', x: 430, z: -5, h: Math.PI / 2, route: 'hw_e_in', col: 0xe11d48 },
      { type: 'suv', x: 340, z: 5, h: -Math.PI / 2, route: 'hw_e_out', col: 0x6366f1 },
      { type: 'berlina', x: 66, z: -120, h: Math.PI, route: 'metro_ns', col: 0x94a3b8 },
      { type: 'polizia', x: -66, z: 100, h: 0, route: 'metro_ns2', col: null },
      { type: 'polizia', x: 110, z: 66, h: Math.PI / 2, route: 'metro_ew', col: null }
    ];
    for (const t of trafficDefs) {
      this.spawnVehicle(t.type, t.x, t.z, t.h, true, t.col, t.route);
    }
  }

  findNearestVehicle(x, z, maxDist = 5.5) {
    let best = null, bestD = maxDist;
    for (const v of this.vehicles) {
      const d = Math.hypot(x - v.x, z - v.z);
      if (d < bestD) { bestD = d; best = v; }
    }
    return best;
  }

  _dropSkid(v) {
    const rearZ = v.spec.length * 0.31;
    const wheelX = v.spec.width * 0.45;
    for (const sx of [-wheelX, wheelX]) {
      const m = this.skidMarks[this.skidIndex];
      this.skidIndex = (this.skidIndex + 1) % this.skidMarks.length;
      const sinH = Math.sin(v.heading), cosH = Math.cos(v.heading);
      const wx = v.x + sx * cosH + rearZ * sinH;
      const wz = v.z - sx * sinH + rearZ * cosH;
      m.position.set(wx, getTerrainHeight(wx, wz) + 0.08, wz);
      m.rotation.y = v.heading;
      m.visible = true;
    }
  }

  update(dt, playerVehicle, input, playerPos, wantedLevel, isNight) {
    const time = performance.now() * 0.008;

    for (const v of this.vehicles) {
      // Headlight cones toggle at night
      for (const c of v.cones) c.visible = isNight || v === playerVehicle;

      // Emergency strobes animation
      if (v.strobes) {
        const active = v.sirenOn || (v.type === 'polizia' && wantedLevel > 0);
        const blink = Math.sin(time * 2.2) > 0;
        v.strobes.matL.emissiveIntensity = active ? (blink ? 5.2 : 0.4) : 0.2;
        v.strobes.matR.emissiveIntensity = active ? (!blink ? 5.2 : 0.4) : 0.2;
      }

      if (v === playerVehicle) {
        const gas = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
        const steerIn = (input.left ? 1 : 0) - (input.right ? 1 : 0);
        const handbrake = input.jump;

        if (gas > 0) v.speed = Math.min(v.spec.maxSpeed, v.speed + v.spec.accel * dt);
        else if (gas < 0) v.speed = Math.max(-v.spec.maxSpeed * 0.45, v.speed - v.spec.accel * 1.15 * dt);
        else v.speed *= Math.pow(0.24, dt);

        if (handbrake) {
          v.speed *= Math.pow(0.18, dt);
        }

        const targetSteer = steerIn * (handbrake ? 0.85 : 0.58);
        v.steer += (targetSteer - v.steer) * Math.min(1, dt * 10);

        const speedSign = v.speed >= 0 ? 1 : -1;
        const turnRate = (Math.abs(v.speed) / (v.spec.maxSpeed * 0.55 + 4)) * (handbrake ? 2.55 : 1.9);
        v.heading += v.steer * turnRate * speedSign * dt;

        const vx = -Math.sin(v.heading) * v.speed;
        const vz = -Math.cos(v.heading) * v.speed;
        const nextX = v.x + vx * dt;
        const nextZ = v.z + vz * dt;

        // Building wall-sliding
        const res = this.world.resolveWallCollision(nextX, nextZ, 1.55);
        if (res.hit) v.speed *= 0.68;
        v.x = res.x;
        v.z = res.z;

        // Body roll & pitch
        const targetRoll = -v.steer * Math.min(1, Math.abs(v.speed) / 22) * 0.14;
        const targetPitch = -gas * 0.045;
        v.roll += (targetRoll - v.roll) * Math.min(1, dt * 8);
        v.pitch += (targetPitch - v.pitch) * Math.min(1, dt * 8);

        // Drift skidmarks
        if (handbrake && Math.abs(v.speed) > 8) {
          v.skidTimer += dt;
          if (v.skidTimer > 0.05) {
            v.skidTimer = 0;
            this._dropSkid(v);
            this.sound?.playDriftScreech();
          }
        }
      } else if (v.ai) {
        // Police chase when Wanted > 0
        if (v.type === 'polizia' && wantedLevel > 0) {
          v.sirenOn = true;
          const dx = playerPos.x - v.x;
          const dz = playerPos.z - v.z;
          const dist = Math.hypot(dx, dz);
          const desiredH = Math.atan2(-dx, -dz);
          let diff = desiredH - v.heading;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          v.steer = THREE.MathUtils.clamp(diff, -0.55, 0.55);
          v.heading += v.steer * 2.2 * dt;
          v.speed = dist > 11 ? 22 + wantedLevel * 3.5 : 4;
          const nx = v.x - Math.sin(v.heading) * v.speed * dt;
          const nz = v.z - Math.cos(v.heading) * v.speed * dt;
          const res = this.world.resolveWallCollision(nx, nz, 1.5);
          v.x = res.x; v.z = res.z;
        } else {
          v.sirenOn = false;
          this._updateTrafficRoute(v, dt);
        }
      }

      // Terrain height & slope alignment
      v.y = getTerrainHeight(v.x, v.z);
      const normal = getTerrainNormal(v.x, v.z);
      const fwdX = -Math.sin(v.heading);
      const fwdZ = -Math.cos(v.heading);
      const rightX = Math.cos(v.heading);
      const rightZ = -Math.sin(v.heading);
      const slopePitch = Math.asin(THREE.MathUtils.clamp(-(normal.x * fwdX + normal.z * fwdZ), -0.45, 0.45));
      const slopeRoll = Math.asin(THREE.MathUtils.clamp(normal.x * rightX + normal.z * rightZ, -0.45, 0.45));

      v.root.position.set(v.x, v.y, v.z);
      v.root.rotation.order = 'YXZ';
      v.root.rotation.y = v.heading;
      v.root.rotation.x = slopePitch + v.pitch;
      v.root.rotation.z = slopeRoll + v.roll;

      // Rotate wheels & steer front axle
      for (const w of v.wheels) w.rotation.x -= v.speed * dt * 2.1;
      for (const p of v.frontPivots) p.rotation.y = v.steer * 0.7;
    }
  }

  _updateTrafficRoute(v, dt) {
    const isHighway = v.route && v.route.startsWith('hw_');
    v.speed = isHighway ? 28 : 13;
    const step = v.speed * dt;
    if (v.route === 'hw_n_up') {
      v.heading = 0; v.z -= step; if (v.z < -510) v.z = -210;
    } else if (v.route === 'hw_n_dn') {
      v.heading = Math.PI; v.z += step; if (v.z > -210) v.z = -510;
    } else if (v.route === 'hw_e_out') {
      v.heading = -Math.PI / 2; v.x += step; if (v.x > 510) v.x = 210;
    } else if (v.route === 'hw_e_in') {
      v.heading = Math.PI / 2; v.x -= step; if (v.x < 210) v.x = 510;
    } else if (v.route === 'metro_ns') {
      v.heading = Math.PI; v.z += step; if (v.z > 190) v.z = -190;
    } else if (v.route === 'metro_ns2') {
      v.heading = 0; v.z -= step; if (v.z < -190) v.z = 190;
    } else if (v.route === 'metro_ew') {
      v.heading = Math.PI / 2; v.x -= step; if (v.x < -190) v.x = 190;
    }
  }
}
