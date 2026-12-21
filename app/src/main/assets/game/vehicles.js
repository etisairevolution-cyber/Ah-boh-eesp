import * as THREE from 'three';
import { getSurfaceHeight, getTerrainHeight, getSurfaceType } from './world.js';
import { SEA_LEVEL, waterHeight, LIDO_DOCK_POS, getIslandSignedDistance } from './world_flora.js';
import { buildAmbientHelicopterMesh } from './world_landmarks.js';

// High-Poly Vehicle, Boat, Helicopter & Aircraft specifications with realistic physical parameters
export const VEHICLE_SPECS = {
  berlina: {
    label: 'Berlina Italiana',
    width: 1.98, length: 4.55, maxSpeed: 37, accel: 15.8, brakePower: 29,
    mass: 1420, grip: 8.6, turnRate: 2.05, suspensionStiff: 18, camH: 2.45, camDist: 7.9,
    color: 0x1d4ed8,
    profile: [[-2.22, 0.34], [-2.12, 0.9], [-1.32, 1.02], [-0.72, 1.5], [0.76, 1.5], [1.38, 1.02], [2.2, 0.92], [2.26, 0.34]]
  },
  sportiva: {
    label: 'GT Sportiva V8',
    width: 2.1, length: 4.68, maxSpeed: 54, accel: 24.0, brakePower: 37,
    mass: 1280, grip: 10.4, turnRate: 2.25, suspensionStiff: 24, camH: 2.25, camDist: 7.7,
    color: 0xdc2626, hasSpoiler: true,
    profile: [[-2.32, 0.28], [-2.26, 0.76], [-1.18, 0.9], [-0.46, 1.28], [0.78, 1.26], [1.46, 0.86], [2.3, 0.72], [2.34, 0.28]]
  },
  suv: {
    label: 'SUV Urbano',
    width: 2.14, length: 4.75, maxSpeed: 35, accel: 14.5, brakePower: 26,
    mass: 2150, grip: 7.9, turnRate: 1.85, suspensionStiff: 14, camH: 3.05, camDist: 8.7,
    color: 0x0f172a, hasRoofRails: true,
    profile: [[-2.32, 0.44], [-2.26, 1.08], [-1.36, 1.18], [-0.84, 1.88], [1.58, 1.88], [2.16, 1.12], [2.32, 1.04], [2.34, 0.44]]
  },
  fuoristrada: {
    label: 'Fuoristrada 4x4',
    width: 2.16, length: 4.55, maxSpeed: 35, accel: 16.2, brakePower: 25,
    mass: 2350, grip: 9.2, turnRate: 1.9, suspensionStiff: 13, camH: 3.12, camDist: 8.7,
    color: 0x3f6212, hasRoofRails: true,
    profile: [[-2.22, 0.55], [-2.16, 1.22], [-1.12, 1.26], [-0.76, 1.98], [1.66, 1.98], [2.16, 1.22], [2.24, 0.55]]
  },
  polizia: {
    label: 'Volante Polizia',
    width: 2.02, length: 4.65, maxSpeed: 46, accel: 20.5, brakePower: 34,
    mass: 1680, grip: 9.6, turnRate: 2.05, suspensionStiff: 20, camH: 2.55, camDist: 8.1,
    color: 0x0284c7, emergency: 'police',
    profile: [[-2.28, 0.34], [-2.18, 0.94], [-1.28, 1.05], [-0.72, 1.56], [0.82, 1.56], [1.42, 1.02], [2.26, 0.94], [2.3, 0.34]]
  },
  ambulanza: {
    label: 'Ambulanza 118',
    width: 2.26, length: 5.45, maxSpeed: 36, accel: 14.0, brakePower: 23,
    mass: 2850, grip: 7.4, turnRate: 1.65, suspensionStiff: 13, camH: 3.35, camDist: 9.4,
    color: 0xf8fafc, emergency: 'ambulance',
    profile: [[-2.68, 0.42], [-2.62, 1.12], [-1.72, 1.2], [-1.26, 2.26], [2.62, 2.26], [2.7, 0.42]]
  },
  camion_rifiuti: {
    label: 'Camion Logistica',
    width: 2.46, length: 6.45, maxSpeed: 28, accel: 11.0, brakePower: 19,
    mass: 5600, grip: 6.7, turnRate: 1.4, suspensionStiff: 11, camH: 3.9, camDist: 10.8,
    color: 0x65a30d, isGarbageTruck: true,
    // Fixed rectangular closed cargo box profile (no diagonal gap!)
    profile: [[-3.12, 0.52], [-3.06, 1.86], [-1.76, 2.46], [-1.42, 2.46], [-1.36, 1.2], [-1.36, 2.66], [3.06, 2.66], [3.16, 0.52]]
  },
  scooter: {
    label: 'Scooter Isola 150',
    width: 0.92, length: 2.05, maxSpeed: 31, accel: 17.5, brakePower: 28,
    mass: 210, grip: 9.8, turnRate: 2.85, suspensionStiff: 22, camH: 2.0, camDist: 5.6,
    color: 0xf59e0b, isScooter: true,
    profile: [[-0.9, 0.3], [0.9, 0.3], [0.9, 1.0], [-0.9, 1.0]]
  },
  boat: {
    label: 'Motoscafo Costiero',
    width: 2.55, length: 6.8, maxSpeed: 25, accel: 12.5, brakePower: 14,
    mass: 1650, grip: 4.2, turnRate: 1.75, suspensionStiff: 10, camH: 3.2, camDist: 11.2,
    color: 0xf8fafc, isBoat: true,
    profile: [[-3.0, 0.3], [3.0, 0.3], [3.0, 1.2], [-3.0, 1.2]]
  },
  jet: {
    label: 'Jet Privato Coastal',
    width: 3.6, length: 11.5, maxSpeed: 80.5, accel: 26.0, brakePower: 28,
    mass: 4800, grip: 8.0, turnRate: 1.45, suspensionStiff: 20, camH: 4.4, camDist: 16.0,
    color: 0xf8fafc, isAircraft: true, liftMinKmh: 125, stallKmh: 115, engineSound: 'jet',
    profile: [[-2.0, 0.5], [2.0, 0.5], [2.0, 1.5], [-2.0, 1.5]]
  },
  seaplane: {
    label: 'Idrovolante Costiero',
    width: 3.4, length: 10.2, maxSpeed: 54, accel: 21.0, brakePower: 24,
    mass: 2800, grip: 7.5, turnRate: 1.65, suspensionStiff: 18, camH: 4.1, camDist: 14.8,
    color: 0xfacc15, isAircraft: true, isAmphibious: true, liftMinKmh: 95, stallKmh: 82, engineSound: 'prop',
    profile: [[-2.0, 0.5], [2.0, 0.5], [2.0, 1.5], [-2.0, 1.5]]
  },
  boeing: {
    label: 'Boeing di Linea 737',
    width: 5.2, length: 22.0, maxSpeed: 94.4, accel: 24.0, brakePower: 24,
    mass: 28000, grip: 7.0, turnRate: 1.05, suspensionStiff: 18, camH: 6.4, camDist: 25.0,
    color: 0xf8fafc, isAircraft: true, liftMinKmh: 145, stallKmh: 130, engineSound: 'boeing',
    profile: [[-4.0, 0.5], [4.0, 0.5], [4.0, 2.5], [-4.0, 2.5]]
  },
  touring_plane: {
    label: 'Aereo da Turismo',
    width: 3.0, length: 8.8, maxSpeed: 48, accel: 19.0, brakePower: 24,
    mass: 1450, grip: 8.2, turnRate: 1.85, suspensionStiff: 20, camH: 3.6, camDist: 13.0,
    color: 0xef4444, isAircraft: true, liftMinKmh: 78, stallKmh: 68, engineSound: 'prop',
    profile: [[-1.8, 0.4], [1.8, 0.4], [1.8, 1.4], [-1.8, 1.4]]
  },
  helicopter: {
    label: 'Elicottero Executive',
    width: 3.2, length: 9.2, maxSpeed: 44, accel: 18.0, brakePower: 20,
    mass: 2900, grip: 6.0, turnRate: 1.9, suspensionStiff: 18, camH: 4.5, camDist: 14.5,
    color: 0x0f172a, isAircraft: true, isHelicopter: true, engineSound: 'heli',
    profile: [[-1.8, 0.4], [1.8, 0.4], [1.8, 1.8], [-1.8, 1.8]]
  }
};

// High-Poly shared wheel geometries (20-segment smooth tires, 5-spoke alloys, red brake calipers!)
const _tireGeo = new THREE.CylinderGeometry(0.43, 0.43, 0.34, 20);
_tireGeo.rotateZ(Math.PI / 2);
const _rimGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.35, 16);
_rimGeo.rotateZ(Math.PI / 2);
const _hubGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.38, 10);
_hubGeo.rotateZ(Math.PI / 2);
const _spokeGeo = new THREE.BoxGeometry(0.36, 0.48, 0.055);
const _caliperGeo = new THREE.BoxGeometry(0.28, 0.16, 0.12);

const _tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
const _rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.16 });
const _caliperMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.4, roughness: 0.3 });
const _glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, metalness: 0.22, roughness: 0.06, clearcoat: 1.0, transparent: true, opacity: 0.58 });
const _bumperMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.48, roughness: 0.45 });
const _chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.14 });
const _headlightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3c4, emissiveIntensity: 0.05 });
// Cone tip at +Z (headlight lens), wide beam opening strictly forward toward -Z!
const _coneGeo = new THREE.ConeGeometry(1.55, 8.2, 14, 1, true);
_coneGeo.rotateX(Math.PI / 2);
const _coneMat = new THREE.MeshBasicMaterial({ color: 0xfff4d2, transparent: true, opacity: 0.055, side: THREE.DoubleSide, depthWrite: false });

// Soft radial ground contact shadow texture shared across all vehicles, player & NPCs
function createContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  g.addColorStop(0, 'rgba(0,0,0,0.88)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.52)');
  g.addColorStop(1, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}
const _contactShadowTex = createContactShadowTexture();
const _contactShadowMat = new THREE.MeshBasicMaterial({
  map: _contactShadowTex,
  transparent: true,
  opacity: 0.56,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1
});

export function attachContactShadow(parent, w = 1.0, l = 1.0, opacity = 0.52) {
  const mat = opacity === 0.56 ? _contactShadowMat : new THREE.MeshBasicMaterial({
    map: _contactShadowTex,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, l), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.04;
  if (parent) parent.add(mesh);
  return mesh;
}

// Soft radial tire drift smoke texture
function createSmokeTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(226,232,240,0.85)');
  g.addColorStop(0.5, 'rgba(203,213,225,0.45)');
  g.addColorStop(1, 'rgba(203,213,225,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const _smokeTex = createSmokeTexture();

function createHighPolyWheel() {
  const wg = new THREE.Group();
  wg.add(new THREE.Mesh(_tireGeo, _tireMat));
  wg.add(new THREE.Mesh(_rimGeo, _rimMat));
  wg.add(new THREE.Mesh(_hubGeo, _bumperMat));
  for (let i = 0; i < 5; i++) {
    const sp = new THREE.Mesh(_spokeGeo, _rimMat);
    sp.rotation.x = (i * Math.PI) / 5;
    wg.add(sp);
  }
  const cal = new THREE.Mesh(_caliperGeo, _caliperMat);
  cal.position.set(0, 0.12, 0.16);
  wg.add(cal);
  return wg;
}

// High-Poly seated driver silhouette visible inside vehicle cabin
function createSeatedDriverMesh(isPolice = false) {
  const g = new THREE.Group();
  const shirtMat = new THREE.MeshStandardMaterial({ color: isPolice ? 0x0369a1 : 0x334155, roughness: 0.55 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.62 });
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.48, 12), shirtMat);
  torso.position.set(0, 0.25, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), skinMat);
  head.position.set(0, 0.62, 0);
  g.add(torso, head);
  if (isPolice) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.09, 12), new THREE.MeshStandardMaterial({ color: 0x0c4a6e, roughness: 0.45 }));
    cap.position.set(0, 0.74, 0);
    g.add(cap);
  } else {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.8 }));
    hair.position.set(0, 0.64, 0);
    g.add(hair);
  }
  return g;
}

// High-Poly Flyable Private Coastal Jet Mesh
function buildHighPolyPrivateJetMesh() {
  const spec = VEHICLE_SPECS.jet;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, metalness: 0.3, roughness: 0.18, clearcoat: 1.0 });
  const stripeMat = new THREE.MeshPhysicalMaterial({ color: 0x0284c7, metalness: 0.45, roughness: 0.22, clearcoat: 1.0 });
  const canopyMat = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, metalness: 0.25, roughness: 0.06, clearcoat: 1.0, transparent: true, opacity: 0.75 });
  const glowMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 2.2 });

  // Sleek cylindrical fuselage along -Z forward
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 9.2, 22), whiteMat);
  fuse.rotation.x = Math.PI / 2;
  fuse.position.y = 1.45;
  fuse.castShadow = true;
  bodyGroup.add(fuse);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.88, 3.2, 22), whiteMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 1.45, -6.2);
  bodyGroup.add(nose);

  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.88, 3.0, 20), stripeMat);
  tailCone.rotation.x = Math.PI / 2;
  tailCone.position.set(0, 1.52, 6.1);
  bodyGroup.add(tailCone);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.84, 18, 14), canopyMat);
  canopy.scale.set(0.95, 0.72, 2.2);
  canopy.position.set(0, 1.9, -3.5);
  bodyGroup.add(canopy);

  // Swept delta wings + upturned winglets
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, -1.6);
  wingShape.lineTo(0, 2.2);
  wingShape.lineTo(6.4, 3.2);
  wingShape.lineTo(6.4, 1.6);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2 });
  wingGeo.rotateX(Math.PI / 2);

  const wingR = new THREE.Mesh(wingGeo, whiteMat);
  wingR.position.set(0.6, 1.22, 0);
  wingR.castShadow = true;
  bodyGroup.add(wingR);

  const wingL = wingR.clone();
  wingL.scale.x = -1;
  wingL.position.set(-0.6, 1.22, 0);
  bodyGroup.add(wingL);

  for (const sx of [-7.0, 7.0]) {
    const wl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 1.3), stripeMat);
    wl.position.set(sx, 1.65, 2.35);
    wl.rotation.z = sx > 0 ? -0.22 : 0.22;
    bodyGroup.add(wl);
  }

  // Twin rear fuselage-mounted turbofan engines
  for (const sx of [-1.35, 1.35]) {
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 2.5, 18), stripeMat);
    eng.rotation.x = Math.PI / 2;
    eng.position.set(sx, 1.85, 3.6);
    const burn = new THREE.Mesh(new THREE.CircleGeometry(0.3, 14), glowMat);
    burn.position.set(sx, 1.85, 4.86);
    bodyGroup.add(eng, burn);
  }

  // Swept T-tail vertical & horizontal stabilizers
  const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.8, 2.2), stripeMat);
  vFin.position.set(0, 3.0, 5.2);
  vFin.rotation.x = -0.3;
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 1.15), whiteMat);
  hStab.position.set(0, 4.25, 5.65);
  bodyGroup.add(vFin, hStab);

  // Retractable tricycle landing gear group
  const gearGroup = new THREE.Group();
  root.add(gearGroup);
  const wheels = [];
  const frontPivots = [];
  const gearPos = [[0, 0.42, -4.2, true], [-1.55, 0.42, 1.2, false], [1.55, 0.42, 1.2, false]];
  for (const [gx, gy, gz, isFront] of gearPos) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.9, 8), _chromeMat);
    strut.position.set(gx, 0.85, gz);
    gearGroup.add(strut);
    const piv = new THREE.Group();
    piv.position.set(gx, gy, gz);
    const wMesh = createHighPolyWheel();
    wMesh.scale.setScalar(0.75);
    piv.add(wMesh);
    gearGroup.add(piv);
    wheels.push(wMesh);
    if (isFront) frontPivots.push(piv);
  }

  const taillightMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff2222, emissiveIntensity: 0.4 });
  const driverMesh = createSeatedDriverMesh(false);
  driverMesh.position.set(0, 1.35, -3.3);
  bodyGroup.add(driverMesh);
  const contactShadow = attachContactShadow(root, 12.6, 13.5, 0.48);

  return { root, bodyGroup, gearGroup, wheels, frontPivots, cones: [], strobes: null, taillightMat, driverMesh, contactShadow, spec };
}

// Flyable Amphibious Coastal Seaplane (Idrovolante #210)
function buildSeaplaneMesh(overrideColor = null) {
  const spec = VEHICLE_SPECS.seaplane;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const mainMat = new THREE.MeshPhysicalMaterial({ color: overrideColor || spec.color, metalness: 0.25, roughness: 0.25, clearcoat: 0.85 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32 });

  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.56, 8.2, 16), mainMat);
  fuse.rotation.x = Math.PI / 2; fuse.position.y = 1.95;
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.78, 1.6, 16), accentMat);
  nose.rotation.x = Math.PI / 2; nose.position.set(0, 1.95, -4.9);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.72, 2.6), _glassMat);
  cabin.position.set(0, 2.38, -1.4);
  const highWing = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.24, 1.85), whiteMat);
  highWing.position.set(0, 2.86, -0.8);
  const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 1.45), accentMat);
  vFin.position.set(0, 3.05, 4.1);
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 0.9), whiteMat);
  hStab.position.set(0, 2.55, 4.3);
  bodyGroup.add(fuse, nose, cabin, highWing, vFin, hStab);

  // Twin amphibious floats (pontoons) + struts
  for (const sx of [-1.45, 1.45]) {
    const flt = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 6.2), whiteMat);
    flt.position.set(sx, 0.42, -0.4);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.3, 8), accentMat);
    bow.rotation.x = -Math.PI / 2; bow.position.set(sx, 0.46, -4.1);
    const st1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 6), _chromeMat);
    st1.position.set(sx * 0.75, 1.18, -1.6); st1.rotation.z = sx > 0 ? 0.25 : -0.25;
    const st2 = st1.clone(); st2.position.z = 1.1;
    bodyGroup.add(flt, bow, st1, st2);
  }
  // Spinning front propeller
  const propeller = new THREE.Group();
  propeller.position.set(0, 1.95, -5.78);
  const pb1 = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.16, 0.06), _bumperMat);
  const pb2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.3, 0.06), _bumperMat);
  propeller.add(pb1, pb2);
  bodyGroup.add(propeller);

  const gearGroup = new THREE.Group();
  root.add(gearGroup);
  const wheels = [];
  for (const [gx, gz] of [[-1.45, -1.8], [1.45, -1.8], [-1.45, 1.4], [1.45, 1.4]]) {
    const w = createHighPolyWheel();
    w.scale.setScalar(0.55);
    w.position.set(gx, 0.24, gz);
    gearGroup.add(w);
    wheels.push(w);
  }
  const taillightMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff2222, emissiveIntensity: 0.35 });
  const driverMesh = createSeatedDriverMesh(false);
  driverMesh.position.set(0, 1.75, -1.5);
  bodyGroup.add(driverMesh);
  const contactShadow = attachContactShadow(root, 10.5, 10.5, 0.42);
  return { root, bodyGroup, gearGroup, propeller, wheels, frontPivots: [], cones: [], strobes: null, taillightMat, driverMesh, contactShadow, spec };
}

// Flyable Boeing Commercial Airliner (#211)
function buildPlayableBoeingMesh(overrideColor = null) {
  const spec = VEHICLE_SPECS.boeing;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, metalness: 0.26, roughness: 0.2, clearcoat: 0.9 });
  const accentMat = new THREE.MeshPhysicalMaterial({ color: overrideColor || 0x0284c7, metalness: 0.35, roughness: 0.24, clearcoat: 0.85 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 });

  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.65, 17.5, 18), whiteMat);
  fuse.rotation.x = Math.PI / 2; fuse.position.y = 2.6;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.65, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), whiteMat);
  nose.rotation.x = -Math.PI / 2; nose.scale.set(1, 1.9, 1); nose.position.set(0, 2.6, -8.7);
  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.65, 5.4, 16), accentMat);
  tailCone.rotation.x = Math.PI / 2; tailCone.position.set(0, 2.8, 11.4);
  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.72, 2.0), _glassMat);
  cockpit.position.set(0, 3.25, -9.2);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(22.5, 0.32, 3.4), metalMat);
  wing.position.set(0, 2.15, -0.2);
  const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.8, 3.4), accentMat);
  vFin.position.set(0, 5.4, 10.6); vFin.rotation.x = -0.28;
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.22, 2.0), metalMat);
  hStab.position.set(0, 3.2, 11.0);
  bodyGroup.add(fuse, nose, tailCone, cockpit, wing, vFin, hStab);

  for (const sx of [-4.8, 4.8]) {
    const nac = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.7, 2.8, 14), accentMat);
    nac.rotation.x = Math.PI / 2; nac.position.set(sx, 1.38, -1.2);
    bodyGroup.add(nac);
  }
  const gearGroup = new THREE.Group();
  root.add(gearGroup);
  const wheels = [];
  for (const [gx, gz] of [[0, -7.8], [-2.8, 0.8], [2.8, 0.8]]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.4, 8), _chromeMat);
    st.position.set(gx, 1.0, gz);
    const w = createHighPolyWheel();
    w.position.set(gx, 0.43, gz);
    gearGroup.add(st, w);
    wheels.push(w);
  }
  const taillightMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff2222, emissiveIntensity: 0.4 });
  const driverMesh = createSeatedDriverMesh(false);
  driverMesh.position.set(0, 2.6, -8.8);
  bodyGroup.add(driverMesh);
  const contactShadow = attachContactShadow(root, 18.0, 20.0, 0.46);
  return { root, bodyGroup, gearGroup, wheels, frontPivots: [], cones: [], strobes: null, taillightMat, driverMesh, contactShadow, spec };
}

// Flyable Light Touring Propeller Plane (Aereo da Turismo #212)
function buildTouringPlaneMesh(overrideColor = null) {
  const spec = VEHICLE_SPECS.touring_plane;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, metalness: 0.2, roughness: 0.26, clearcoat: 0.8 });
  const accentMat = new THREE.MeshStandardMaterial({ color: overrideColor || spec.color, roughness: 0.35 });

  const fuse = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.32, 6.8), whiteMat);
  fuse.position.set(0, 1.32, 0);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.26, 6.4), accentMat);
  stripe.position.set(0, 1.24, 0.1);
  const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.68, 1.5, 14), accentMat);
  cowl.rotation.x = Math.PI / 2; cowl.position.set(0, 1.32, -4.1);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.62, 2.2), _glassMat);
  cabin.position.set(0, 1.72, -1.0);
  const highWing = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.18, 1.65), whiteMat);
  highWing.position.set(0, 2.15, -0.7);
  const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.85, 1.25), accentMat);
  vFin.position.set(0, 2.25, 3.2);
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.82), whiteMat);
  hStab.position.set(0, 1.68, 3.4);
  bodyGroup.add(fuse, stripe, cowl, cabin, highWing, vFin, hStab);

  const propeller = new THREE.Group();
  propeller.position.set(0, 1.32, -4.92);
  propeller.add(new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.05), _bumperMat));
  propeller.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.1, 0.05), _bumperMat));
  bodyGroup.add(propeller);

  const wheels = [];
  for (const [gx, gz] of [[0, -3.2], [-1.35, -0.3], [1.35, -0.3]]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.72, 6), _chromeMat);
    st.position.set(gx, 0.65, gz);
    const w = createHighPolyWheel();
    w.scale.setScalar(0.65); w.position.set(gx, 0.30, gz);
    bodyGroup.add(st); root.add(w); wheels.push(w);
  }
  const taillightMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff2222, emissiveIntensity: 0.35 });
  const driverMesh = createSeatedDriverMesh(false);
  driverMesh.position.set(0, 1.15, -1.0);
  bodyGroup.add(driverMesh);
  const contactShadow = attachContactShadow(root, 9.2, 8.8, 0.44);
  return { root, bodyGroup, propeller, wheels, frontPivots: [], cones: [], strobes: null, taillightMat, driverMesh, contactShadow, spec };
}

// Flyable Executive / Police Helicopter (#191)
function buildPlayableHelicopterMesh(overrideColor = null) {
  const spec = VEHICLE_SPECS.helicopter;
  const hm = buildAmbientHelicopterMesh(overrideColor || spec.color, 0xf59e0b);
  const bodyGroup = new THREE.Group();
  bodyGroup.add(hm.root);
  const root = new THREE.Group();
  root.add(bodyGroup);
  const taillightMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff2222, emissiveIntensity: 0.4 });
  const driverMesh = createSeatedDriverMesh(false);
  driverMesh.position.set(0, 1.1, -1.3);
  bodyGroup.add(driverMesh);
  const contactShadow = attachContactShadow(root, 6.2, 8.0, 0.45);
  return {
    root, bodyGroup, mainRotor: hm.mainRotor, tailRotor: hm.tailRotor,
    wheels: [], frontPivots: [], cones: [], strobes: null, taillightMat, driverMesh, contactShadow, spec
  };
}

// Coastal Speedboat (Motoscafo Costiero #100, #101, #102)
function buildBoatMesh(overrideColor = null) {
  const spec = VEHICLE_SPECS.boat;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const hullMat = new THREE.MeshPhysicalMaterial({ color: overrideColor || 0xf8fafc, metalness: 0.15, roughness: 0.22, clearcoat: 0.9 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xd6bfa2, roughness: 0.72 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.95, 5.2), hullMat);
  hull.position.set(0, 0.55, 0.4);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.68, 2.5, 4), hullMat);
  bow.rotation.x = -Math.PI / 2; bow.rotation.z = Math.PI / 4;
  bow.scale.set(1.0, 1.0, 0.52); bow.position.set(0, 0.58, -3.45);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.22, 5.1), stripeMat);
  stripe.position.set(0, 0.82, 0.4);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 4.4), deckMat);
  deck.position.set(0, 1.04, 0.45);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.62, 0.16), _glassMat);
  windshield.position.set(0, 1.38, -0.85); windshield.rotation.x = -0.35;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.48, 0.65), stripeMat);
  seat.position.set(0, 1.24, 1.5);
  bodyGroup.add(hull, bow, stripe, deck, windshield, seat);

  // Twin rear outboard engines
  for (const sx of [-0.52, 0.52]) {
    const ob = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.95, 0.52), _bumperMat);
    ob.position.set(sx, 0.92, 3.22);
    bodyGroup.add(ob);
  }
  const taillightMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff2222, emissiveIntensity: 0.3 });
  const driverMesh = createSeatedDriverMesh(false);
  driverMesh.position.set(-0.32, 1.15, 0.15);
  bodyGroup.add(driverMesh);
  return { root, bodyGroup, wheels: [], frontPivots: [], cones: [], strobes: null, taillightMat, driverMesh, contactShadow: null, spec };
}

// Island Scooter 150 (#192)
function buildScooterMesh(overrideColor = null) {
  const spec = VEHICLE_SPECS.scooter;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const paintMat = new THREE.MeshPhysicalMaterial({ color: overrideColor || spec.color, metalness: 0.35, roughness: 0.25, clearcoat: 0.85 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 });

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 1.35), paintMat);
  frame.position.set(0, 0.54, 0.1);
  const shield = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.82, 0.22), paintMat);
  shield.position.set(0, 0.82, -0.66); shield.rotation.x = -0.18;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.78), seatMat);
  seat.position.set(0, 0.88, 0.25);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.78, 8), _chromeMat);
  bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.24, -0.62);
  const hl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), _headlightMat);
  hl.position.set(0, 1.18, -0.76);
  const taillightMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0xff2438, emissiveIntensity: 0.4 });
  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.08), taillightMat);
  tl.position.set(0, 0.78, 0.82);
  bodyGroup.add(frame, shield, seat, bar, hl, tl);

  const wheels = [];
  const frontPivots = [];
  for (const [wz, isF] of [[-0.72, true], [0.68, false]]) {
    const piv = new THREE.Group();
    piv.position.set(0, 0.30, wz);
    const w = createHighPolyWheel();
    w.scale.set(0.55, 0.72, 0.72);
    piv.add(w);
    root.add(piv);
    wheels.push(w);
    if (isF) frontPivots.push(piv);
  }
  const driverMesh = createSeatedDriverMesh(false);
  driverMesh.position.set(0, 0.88, 0.1);
  bodyGroup.add(driverMesh);
  const contactShadow = attachContactShadow(root, 1.1, 2.2, 0.45);
  return { root, bodyGroup, wheels, frontPivots, cones: [], strobes: null, taillightMat, driverMesh, contactShadow, spec };
}

export function buildSculptedVehicleMesh(type, overrideColor = null) {
  if (type === 'jet') return buildHighPolyPrivateJetMesh();
  if (type === 'seaplane') return buildSeaplaneMesh(overrideColor);
  if (type === 'boeing') return buildPlayableBoeingMesh(overrideColor);
  if (type === 'touring_plane') return buildTouringPlaneMesh(overrideColor);
  if (type === 'helicopter') return buildPlayableHelicopterMesh(overrideColor);
  if (type === 'boat') return buildBoatMesh(overrideColor);
  if (type === 'scooter') return buildScooterMesh(overrideColor);

  const spec = VEHICLE_SPECS[type] || VEHICLE_SPECS.berlina;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const shape = new THREE.Shape();
  shape.moveTo(spec.profile[0][0], spec.profile[0][1]);
  for (let i = 1; i < spec.profile.length; i++) {
    shape.lineTo(spec.profile[i][0], spec.profile[i][1]);
  }
  shape.closePath();

  // High-Poly smooth bevelled extrusion (4 bevel segments!)
  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: spec.width - 0.18,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.11,
    bevelSegments: 4
  });
  extrudeGeo.center();
  extrudeGeo.rotateY(Math.PI / 2);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: overrideColor !== null ? overrideColor : spec.color,
    metalness: 0.52,
    roughness: 0.24,
    clearcoat: 0.75,
    clearcoatRoughness: 0.1
  });

  const chassis = new THREE.Mesh(extrudeGeo, bodyMat);
  chassis.position.y = spec.isGarbageTruck ? 1.55 : spec.emergency === 'ambulance' ? 1.35 : 0.96;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // Police white livery stripe along sides + hood badge
  if (spec.emergency === 'police') {
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.2 });
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, spec.length * 0.78), stripeMat);
    sideL.position.set(-spec.width * 0.505, 0.82, 0);
    const sideR = sideL.clone();
    sideR.position.x = spec.width * 0.505;
    bodyGroup.add(sideL, sideR);
  }

  // Semi-transparent cabin glass so seated real driver is visible inside!
  const cabinH = spec.emergency === 'ambulance' ? 0.56 : 0.46;
  const cabinY = spec.emergency === 'ambulance' ? 1.62 : spec.isGarbageTruck ? 1.92 : 1.3;
  const cabinZ = spec.isGarbageTruck ? -1.4 : 0.04;
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(spec.width * 0.88, cabinH, spec.length * 0.45),
    _glassMat
  );
  cabin.position.set(0, cabinY, cabinZ);
  bodyGroup.add(cabin);

  // Interior dashboard + real seated NPC driver (hidden when car is parked empty or police dismount!)
  const driverMesh = createSeatedDriverMesh(spec.emergency === 'police');
  driverMesh.position.set(-spec.width * 0.2, cabinY - 0.34, cabinZ - 0.08);
  bodyGroup.add(driverMesh);

  // Sculpted side mirrors on both front doors
  for (const sx of [-1, 1]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.16), bodyMat);
    mirror.position.set(sx * (spec.width * 0.56), cabinY - 0.12, cabinZ - spec.length * 0.16);
    bodyGroup.add(mirror);
  }

  // Sport rear spoiler / SUV roof rails / dual chrome exhaust pipes
  if (spec.hasSpoiler) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.92, 0.08, 0.34), _bumperMat);
    wing.position.set(0, 1.18, spec.length * 0.44);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.18), _bumperMat);
    legL.position.set(-spec.width * 0.32, 1.02, spec.length * 0.44);
    const legR = legL.clone();
    legR.position.x = spec.width * 0.32;
    bodyGroup.add(wing, legL, legR);
  }
  if (spec.hasRoofRails) {
    for (const sx of [-spec.width * 0.36, spec.width * 0.36]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, spec.length * 0.5), _chromeMat);
      rail.position.set(sx, 1.98, 0.25);
      bodyGroup.add(rail);
    }
  }

  // Front & rear bumpers, chrome radiator grille, dual exhausts
  const frontZ = -spec.length / 2 - 0.04;
  const rearZ = spec.length / 2 + 0.04;
  const fBump = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.98, 0.28, 0.24), _bumperMat);
  fBump.position.set(0, 0.44, frontZ);
  const rBump = fBump.clone();
  rBump.position.set(0, 0.44, rearZ);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.56, 0.24, 0.12), _chromeMat);
  grille.position.set(0, 0.68, frontZ - 0.03);
  bodyGroup.add(fBump, rBump, grille);

  for (const sx of [-spec.width * 0.28, spec.width * 0.28]) {
    const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 10), _chromeMat);
    exh.rotation.x = Math.PI / 2;
    exh.position.set(sx, 0.34, rearZ + 0.08);
    bodyGroup.add(exh);
  }

  // Per-vehicle brake taillight material (controlled emissive so bloom never washes out chassis)
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xff2438,
    emissiveIntensity: 0.4
  });

  const cones = [];
  for (const sx of [-spec.width * 0.34, spec.width * 0.34]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.12), _headlightMat);
    hl.position.set(sx, 0.68, frontZ - 0.02);
    bodyGroup.add(hl);

    const cone = new THREE.Mesh(_coneGeo, _coneMat);
    cone.position.set(sx, 0.56, frontZ - 4.15);
    cone.rotation.x = -0.04;
    cone.visible = false;
    bodyGroup.add(cone);
    cones.push(cone);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.17, 0.12), taillightMat);
    tl.position.set(sx, 0.74, rearZ + 0.02);
    bodyGroup.add(tl);
  }

  // Emergency roof lightbar (Police / Ambulance — crisp red #ff2438 & blue #1e78ff, capped emissive!)
  let strobes = null;
  if (spec.emergency) {
    const barY = spec.emergency === 'ambulance' ? 2.38 : 1.68;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.12, 0.3), _bumperMat);
    bar.position.set(0, barY, -0.1);
    const matL = new THREE.MeshStandardMaterial({ color: 0x1e78ff, emissive: 0x1e78ff, emissiveIntensity: 1.5 });
    const matR = new THREE.MeshStandardMaterial({
      color: spec.emergency === 'police' ? 0xff2438 : 0xffffff,
      emissive: spec.emergency === 'police' ? 0xff2438 : 0x1e78ff,
      emissiveIntensity: 1.5
    });
    const lightL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.19, 0.24), matL);
    lightL.position.set(-0.35, barY + 0.09, -0.1);
    const lightR = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.19, 0.24), matR);
    lightR.position.set(0.35, barY + 0.09, -0.1);
    bodyGroup.add(bar, lightL, lightR);
    strobes = { matL, matR };
  }

  // Ground contact shadow quad directly beneath vehicle base (anchors car visually to asphalt & grass)
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.width * 1.24, spec.length * 1.12),
    _contactShadowMat
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.045;
  root.add(contactShadow);

  // 4 High-Poly wheels positioned flush/visible outside sculpted arches with active steering pivots
  const wheelZ = spec.length * 0.31;
  const wheelX = spec.width * 0.51;
  const wheelY = 0.43;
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
    const wMesh = createHighPolyWheel();
    pivot.add(wMesh);
    root.add(pivot);
    wheels.push(wMesh);
    if (isFront) frontPivots.push(pivot);
  }

  return { root, bodyGroup, wheels, frontPivots, cones, strobes, taillightMat, driverMesh, spec };
}

// High-Poly Articulated Humanoid Rig scaled to realistic ~1.75m relative to vehicle roofs
export function createHumanoidRig({ shirtColor = 0x1e293b, pantsColor = 0x0f172a, skinColor = 0xf1c27d, hatColor = null, role = 'civilian', hasBackpack = false } = {}) {
  const root = new THREE.Group();
  root.scale.setScalar(0.91);
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.94;
  root.add(pelvis);
  const contactShadow = attachContactShadow(root, 0.92, 0.92, 0.48);

  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.6 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.52 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.7 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.4, roughness: 0.4 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 });

  // Sculpted torso + waist belt + chest detail
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.64, 14), shirtMat);
  torso.position.y = 0.34;
  torso.castShadow = true;
  pelvis.add(torso);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.08, 14), beltMat);
  belt.position.y = 0.04;
  pelvis.add(belt);

  if (role === 'police') {
    const badge = new THREE.Mesh(new THREE.CircleGeometry(0.045, 10), goldMat);
    badge.position.set(0.09, 0.46, -0.21);
    badge.rotation.y = Math.PI;
    pelvis.add(badge);
  } else if (hasBackpack) {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.15), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 }));
    pack.position.set(0, 0.38, 0.24);
    pelvis.add(pack);
  }

  // Neck + High-Poly sculpted head + hair or police cap
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.12, 10), skinMat);
  neck.position.y = 0.69;
  pelvis.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.82;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.168, 16, 14), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  if (hatColor !== null) {
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.175, 0.175, 0.1, 14),
      new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.45 })
    );
    cap.position.y = 0.12;
    const brim = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.025, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 })
    );
    brim.position.set(0, 0.08, -0.15);
    headGroup.add(cap, brim);
  } else {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.174, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      new THREE.MeshStandardMaterial({ color: role === 'player' ? 0x1c1917 : 0x3f2e21, roughness: 0.85 })
    );
    hair.position.y = 0.02;
    headGroup.add(hair);
  }
  pelvis.add(headGroup);

  const makeLeg = (sx) => {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.11, 0.0, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.072, 0.45, 10), pantsMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.45;
    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), pantsMat);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.056, 0.43, 10), pantsMat);
    shin.position.y = -0.22;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.24), shoeMat);
    shoe.position.set(0, -0.44, -0.04);
    knee.add(kneeCap, shin, shoe);
    hip.add(knee);
    pelvis.add(hip);
    return { hip, knee };
  };

  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  const makeArm = (sx) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * 0.26, 0.6, 0);
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.074, 10, 8), shirtMat);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.056, 0.32, 10), shirtMat);
    upper.position.y = -0.16;
    shoulder.add(deltoid, upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.32;
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.046, 0.3, 10), skinMat);
    forearm.position.y = -0.15;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), skinMat);
    hand.position.y = -0.31;
    elbow.add(forearm, hand);
    shoulder.add(elbow);
    pelvis.add(shoulder);
    return { shoulder, elbow };
  };

  const armL = makeArm(-1);
  const armR = makeArm(1);

  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, -0.3, -0.14);
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.78, roughness: 0.28 });
  const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.34), gunMat);
  const gunGrip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, 0.07), gunMat);
  gunGrip.position.set(0, -0.09, 0.1);
  weaponGroup.add(gunBody, gunGrip);
  weaponGroup.visible = false;
  armR.elbow.add(weaponGroup);

  let phase = Math.random() * 10;
  let recoil = 0;

  return {
    root,
    pelvis,
    headGroup,
    shirtMat,
    weaponGroup,
    contactShadow,
    setWeapon(type) {
      weaponGroup.visible = Boolean(type);
      if (type === 'shotgun') gunBody.scale.set(1.1, 1.1, 2.0);
      else if (type === 'smg') gunBody.scale.set(1.2, 1.2, 1.45);
      else gunBody.scale.set(1, 1, 1);
    },
    setShirtColor(hex) {
      shirtMat.color.set(hex);
    },
    animate(dt, speed, aiming, fallen, talking = false, swimState = 'none') {
      if (fallen) {
        pelvis.rotation.x = THREE.MathUtils.lerp(pelvis.rotation.x, -Math.PI / 2, Math.min(1, dt * 8));
        pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, 0.22, Math.min(1, dt * 8));
        return;
      }
      if (swimState === 'underwater' || swimState === 'surface') {
        const isUnder = swimState === 'underwater';
        // Distinct underwater horizontal posture (pitch = 1.48 rad) & slower kick vs surface stroke (#117)
        const targetPitch = isUnder ? 1.48 : 0.78;
        pelvis.rotation.x = THREE.MathUtils.lerp(pelvis.rotation.x, targetPitch, Math.min(1, dt * 7));
        pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, isUnder ? 0.62 : 0.78, Math.min(1, dt * 7));
        phase += dt * (isUnder ? (2.6 + speed * 0.55) : (4.2 + speed * 0.85));
        const kick = isUnder ? 0.36 : 0.52;
        legL.hip.rotation.x = Math.sin(phase) * kick;
        legR.hip.rotation.x = -Math.sin(phase) * kick;
        legL.knee.rotation.x = 0.25;
        legR.knee.rotation.x = 0.25;
        armL.shoulder.rotation.x = (isUnder ? 1.15 : 0.85) + Math.sin(phase) * (isUnder ? 0.42 : 0.72);
        armR.shoulder.rotation.x = (isUnder ? 1.15 : 0.85) - Math.sin(phase) * (isUnder ? 0.42 : 0.72);
        armL.elbow.rotation.x = -0.35;
        armR.elbow.rotation.x = -0.35;
        return;
      }
      pelvis.rotation.x = THREE.MathUtils.lerp(pelvis.rotation.x, 0, Math.min(1, dt * 10));
      const moving = speed >= 0.15;
      phase += dt * (moving ? Math.min(14, 5 + speed * 1.15) : 1.9);
      const damp = Math.min(1, dt * 16);

      if (moving) {
        const swing = Math.min(0.85, speed * 0.115);
        pelvis.position.y = 0.94 + Math.abs(Math.sin(phase)) * 0.055;
        legL.hip.rotation.x = Math.sin(phase) * swing;
        legR.hip.rotation.x = -Math.sin(phase) * swing;
        legL.knee.rotation.x = Math.max(0, -Math.cos(phase) * swing * 0.95);
        legR.knee.rotation.x = Math.max(0, Math.cos(phase) * swing * 0.95);
        armL.shoulder.rotation.x = -Math.sin(phase) * swing * 0.8;
        armL.elbow.rotation.x = -Math.abs(Math.sin(phase)) * 0.35;
      } else {
        // Immediate clean return to idle stance — zero foot sliding when standing still!
        pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, 0.94 + Math.sin(phase) * 0.011, damp);
        legL.hip.rotation.x = THREE.MathUtils.lerp(legL.hip.rotation.x, 0, damp);
        legR.hip.rotation.x = THREE.MathUtils.lerp(legR.hip.rotation.x, 0, damp);
        legL.knee.rotation.x = THREE.MathUtils.lerp(legL.knee.rotation.x, 0, damp);
        legR.knee.rotation.x = THREE.MathUtils.lerp(legR.knee.rotation.x, 0, damp);
        armL.shoulder.rotation.x = THREE.MathUtils.lerp(armL.shoulder.rotation.x, 0, damp);
        armL.elbow.rotation.x = THREE.MathUtils.lerp(armL.elbow.rotation.x, -0.05, damp);
      }

      recoil = Math.max(0, recoil - dt * 6);
      if (aiming) {
        armR.shoulder.rotation.x = Math.PI * 0.48 + recoil * 0.35;
        armR.elbow.rotation.x = -0.15;
      } else if (talking) {
        armR.shoulder.rotation.x = 0.42 + Math.sin(phase * 2.2) * 0.18;
        armR.elbow.rotation.x = -0.65;
        headGroup.rotation.y = Math.sin(phase * 1.1) * 0.18;
      } else if (moving) {
        const swing = Math.min(0.85, speed * 0.115);
        armR.shoulder.rotation.x = Math.sin(phase) * swing * 0.8;
        armR.elbow.rotation.x = -Math.abs(Math.cos(phase)) * 0.35;
        headGroup.rotation.y = THREE.MathUtils.lerp(headGroup.rotation.y, 0, Math.min(1, dt * 6));
      } else {
        armR.shoulder.rotation.x = THREE.MathUtils.lerp(armR.shoulder.rotation.x, 0, damp);
        armR.elbow.rotation.x = THREE.MathUtils.lerp(armR.elbow.rotation.x, -0.05, damp);
        headGroup.rotation.y = THREE.MathUtils.lerp(headGroup.rotation.y, 0, Math.min(1, dt * 6));
      }
    },
    get recoil() { return recoil; },
    set recoil(v) { recoil = v; }
  };
}

export class VehicleManager {
  constructor(scene, world, sound, onPoliceDismount = null, onJetCrash = null, onTollSmash = null) {
    this.scene = scene;
    this.world = world;
    this.sound = sound;
    this.onPoliceDismount = onPoliceDismount;
    this.onJetCrash = onJetCrash;
    this.onTollSmash = onTollSmash;
    this.vehicles = [];
    this.skidMarks = [];
    this.skidIndex = 0;
    this.sparks = [];
    this.sparkIndex = 0;
    this.smokePuffs = [];
    this.smokeIndex = 0;
    this.bowSprays = []; // 12 recycled lateral bow spray particles for speedboat (#101)
    this.bowSprayIndex = 0;
    this.explosionParticles = [];
    this.explosionFlashLight = null;
    this.explosionFlashTimer = 0;
    this.lastImpactIntensity = 0;
    this.cameraShakeRequest = null;
    this.maxTraffic = 16;

    this._initSkidPool();
    this._initSparkPool();
    this._initSmokePool();
    this._initBowSprayPool();
    this._initExplosionPool();
    this._spawnInitialFleet();
  }

  setMaxTraffic(limit) {
    this.maxTraffic = Math.max(4, Math.min(40, Math.round(limit)));
  }

  _initSkidPool() {
    const geo = new THREE.PlaneGeometry(0.32, 0.95);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x0a0a0a,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    for (let i = 0; i < 160; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      this.scene.add(m);
      this.skidMarks.push(m);
    }
  }

  _initSparkPool() {
    const geo = new THREE.BoxGeometry(0.14, 0.14, 0.34);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffb703 });
    for (let i = 0; i < 72; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      this.scene.add(m);
      this.sparks.push({ mesh: m, vx: 0, vy: 0, vz: 0, ttl: 0 });
    }
  }

  _initSmokePool() {
    for (let i = 0; i < 56; i++) {
      const mat = new THREE.SpriteMaterial({
        map: _smokeTex,
        color: 0xdbe3ed,
        transparent: true,
        opacity: 0.0,
        depthWrite: false
      });
      const spr = new THREE.Sprite(mat);
      spr.visible = false;
      this.scene.add(spr);
      this.smokePuffs.push({ spr, mat, vx: 0, vy: 0, vz: 0, ttl: 0, maxTtl: 0.55, size: 0.55 });
    }
  }

  _initBowSprayPool() {
    // 12 recycled lightweight lateral bow spray particles for planing speedboat (#101)
    const geo = new THREE.SphereGeometry(0.24, 6, 5);
    const mat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.72, depthWrite: false });
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.bowSprays.push({ mesh, vx: 0, vy: 0, vz: 0, ttl: 0, maxTtl: 0.45 });
    }
  }

  _emitBowSpray(v) {
    const fx = -Math.sin(v.heading), fz = -Math.cos(v.heading);
    const rx = Math.cos(v.heading), rz = -Math.sin(v.heading);
    for (const side of [-1, 1]) {
      const p = this.bowSprays[this.bowSprayIndex];
      this.bowSprayIndex = (this.bowSprayIndex + 1) % this.bowSprays.length;
      p.mesh.position.set(v.x + fx * 2.1 + rx * side * 1.15, v.y + 0.35, v.z + fz * 2.1 + rz * side * 1.15);
      p.vx = rx * side * (2.8 + Math.random() * 1.8) - fx * 1.5;
      p.vy = 1.6 + Math.random() * 1.2;
      p.vz = rz * side * (2.8 + Math.random() * 1.8) - fz * 1.5;
      p.maxTtl = 0.38 + Math.random() * 0.16;
      p.ttl = p.maxTtl;
      p.mesh.scale.setScalar(0.8);
      p.mesh.visible = true;
    }
  }

  _initExplosionPool() {
    const fireColors = [0xff6a1a, 0xffd166];
    const fireGeo = new THREE.SphereGeometry(0.65, 8, 6);
    const smokeGeo = new THREE.SphereGeometry(0.95, 8, 6);
    for (let i = 0; i < 38; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: fireColors[i % 2],
        transparent: true,
        opacity: 0.95,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(fireGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.explosionParticles.push({ kind: 'fire', mesh, mat, vx: 0, vy: 0, vz: 0, ttl: 0, maxTtl: 0.7, baseScale: 1 });
    }
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x2b2d30,
        transparent: true,
        opacity: 0.82,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(smokeGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.explosionParticles.push({ kind: 'smoke', mesh, mat, vx: 0, vy: 0, vz: 0, ttl: 0, maxTtl: 1.25, baseScale: 1.2 });
    }
    this.explosionFlashLight = new THREE.PointLight(0xff8c2b, 0, 55, 1.5);
    this.scene.add(this.explosionFlashLight);
  }

  _emitTireSmoke(v) {
    const rearZ = v.spec.length * 0.33;
    const wheelX = v.spec.width * 0.48;
    const sinH = Math.sin(v.heading), cosH = Math.cos(v.heading);
    for (const sx of [-wheelX, wheelX]) {
      const p = this.smokePuffs[this.smokeIndex];
      this.smokeIndex = (this.smokeIndex + 1) % this.smokePuffs.length;
      const wx = v.x + sx * cosH + rearZ * sinH;
      const wz = v.z - sx * sinH + rearZ * cosH;
      p.spr.position.set(wx, v.y + 0.26, wz);
      p.vx = (Math.random() - 0.5) * 1.4 - v.vx * 0.08;
      p.vy = 0.85 + Math.random() * 0.65;
      p.vz = (Math.random() - 0.5) * 1.4 - v.vz * 0.08;
      p.maxTtl = 0.42 + Math.random() * 0.26;
      p.ttl = p.maxTtl;
      p.size = 0.52 + Math.random() * 0.28;
      p.mat.color.setHex(0xdbe3ed);
      p.spr.scale.set(p.size, p.size, 1);
      p.mat.opacity = 0.34;
      p.spr.visible = true;
    }
  }

  _emitSmokeBurst(x, y, z, count = 6, colorHex = 0x9ca3af) {
    for (let i = 0; i < count; i++) {
      const p = this.smokePuffs[this.smokeIndex];
      this.smokeIndex = (this.smokeIndex + 1) % this.smokePuffs.length;
      p.spr.position.set(x + (Math.random() - 0.5) * 0.9, y + (Math.random() - 0.5) * 0.5, z + (Math.random() - 0.5) * 0.9);
      p.vx = (Math.random() - 0.5) * 4.5;
      p.vy = 1.6 + Math.random() * 2.4;
      p.vz = (Math.random() - 0.5) * 4.5;
      p.maxTtl = 0.75 + Math.random() * 0.35;
      p.ttl = p.maxTtl;
      p.size = 1.1 + Math.random() * 0.7;
      p.mat.color.setHex(colorHex);
      p.spr.scale.set(p.size, p.size, 1);
      p.mat.opacity = 0.55;
      p.spr.visible = true;
    }
  }

  _emitSparks(x, y, z, count = 8, fixedTtl = null) {
    for (let i = 0; i < count; i++) {
      const sp = this.sparks[this.sparkIndex];
      this.sparkIndex = (this.sparkIndex + 1) % this.sparks.length;
      sp.mesh.position.set(x, y + (fixedTtl ? 0 : 0.65), z);
      sp.vx = (Math.random() - 0.5) * 14;
      sp.vy = 2.8 + Math.random() * 6.5;
      sp.vz = (Math.random() - 0.5) * 14;
      sp.ttl = fixedTtl !== null ? fixedTtl : (0.24 + Math.random() * 0.24);
      sp.mesh.visible = true;
    }
  }

  _emitJetExplosion(pos) {
    let fireLeft = 35;
    let smokeLeft = 20;
    for (const ep of this.explosionParticles) {
      if (ep.kind === 'fire' && fireLeft > 0) {
        fireLeft--;
        ep.mesh.position.set(pos.x + (Math.random() - 0.5) * 1.4, pos.y + (Math.random() - 0.5) * 1.4, pos.z + (Math.random() - 0.5) * 1.4);
        const theta = Math.random() * Math.PI * 2;
        const elev = (Math.random() - 0.3) * Math.PI;
        const spd = 6 + Math.random() * 14;
        ep.vx = Math.cos(theta) * Math.cos(elev) * spd;
        ep.vy = Math.sin(elev) * spd + 3.5;
        ep.vz = Math.sin(theta) * Math.cos(elev) * spd;
        ep.maxTtl = 0.55 + Math.random() * 0.35;
        ep.ttl = ep.maxTtl;
        ep.baseScale = 0.75 + Math.random() * 0.9;
        ep.mesh.scale.setScalar(ep.baseScale);
        ep.mat.opacity = 0.95;
        ep.mesh.visible = true;
      } else if (ep.kind === 'smoke' && smokeLeft > 0) {
        smokeLeft--;
        ep.mesh.position.set(pos.x + (Math.random() - 0.5) * 2.0, pos.y + (Math.random() - 0.5) * 1.6, pos.z + (Math.random() - 0.5) * 2.0);
        const theta = Math.random() * Math.PI * 2;
        const spd = 3 + Math.random() * 7;
        ep.vx = Math.cos(theta) * spd;
        ep.vy = 2.8 + Math.random() * 5.2;
        ep.vz = Math.sin(theta) * spd;
        ep.maxTtl = 1.0 + Math.random() * 0.6;
        ep.ttl = ep.maxTtl;
        ep.baseScale = 1.15 + Math.random() * 1.1;
        ep.mesh.scale.setScalar(ep.baseScale);
        ep.mat.opacity = 0.82;
        ep.mesh.visible = true;
      }
    }
    if (this.explosionFlashLight) {
      this.explosionFlashLight.position.copy(pos);
      this.explosionFlashLight.intensity = 18.0;
      this.explosionFlashTimer = 0.18;
    }
  }

  spawnVehicle(type, x, z, heading = 0, ai = false, overrideColor = null, route = null) {
    const built = buildSculptedVehicleMesh(type, overrideColor);
    const y = built.spec.isBoat ? SEA_LEVEL : getSurfaceHeight(x, z);
    built.root.position.set(x, y, z);
    built.root.rotation.y = heading;
    this.scene.add(built.root);

    // Hide cabin driver when parked empty; show when AI/Police is driving
    if (built.driverMesh) built.driverMesh.visible = Boolean(ai);

    const v = {
      id: `veh_${this.vehicles.length}_${Date.now()}`,
      type,
      ...built,
      x, y, z,
      vx: 0, vy: 0, vz: 0,
      heading,
      speed: 0,
      steer: 0,
      roll: 0,
      pitch: 0,
      surfacePitch: 0,
      surfaceRoll: 0,
      suspOffset: 0,
      suspVel: 0,
      gear: 1,
      rpm: 0.2,
      braking: false,
      slipAngle: 0,
      isDrifting: false,
      reverseWait: 0,
      hornCd: 0,
      sirenOn: false,
      ai,
      route,
      knockedTimer: 0,
      skidTimer: 0,
      smokeTimer: 0,
      sprayTimer: 0,
      nearDock: false,
      surfaceMode: built.spec.isBoat ? 'ACQUA' : 'PISTA',
      lodActive: true,
      policeState: type === 'polizia' ? 'patrol' : 'none',
      stuckTimer: 0,
      backupTimer: 0,
      dismountedOfficers: [],
      airborne: false,
      altitude: 0,
      flightPitch: 0,
      flightRoll: 0,
      rollVel: 0,
      hp: 100,
      maxHp: 100,
      state: 'active',
      respawnTimer: 0,
      hitCooldownMap: new Map(),
      homePos: { x, z, heading }
    };
    this.vehicles.push(v);
    return v;
  }

  _spawnInitialFleet() {
    // 1. Player-ready parked showcase fleet around Metropoli, Airport, Lido & Towns
    this.spawnVehicle('berlina', 8, 8, Math.PI, false, 0x2563eb);
    this.spawnVehicle('sportiva', -10, 12, 0, false, 0xdc2626);
    this.spawnVehicle('suv', 56, 8, Math.PI / 2, false, 0x1e293b);
    this.spawnVehicle('fuoristrada', -56, -8, -Math.PI / 2, false, 0x4d7c0f);
    this.spawnVehicle('ambulanza', 48, -16, Math.PI, false);
    this.spawnVehicle('camion_rifiuti', 50, 74, 0, false);

    // Island Scooters (#192) across Metropoli, Periferia Starter Home, Valverde, Lido & Pietralta
    this.spawnVehicle('scooter', -216, 86, 0, false, 0xf59e0b);
    this.spawnVehicle('scooter', 14, -14, -Math.PI / 2, false, 0x0ea5e9);
    this.spawnVehicle('scooter', -18, -960, Math.PI, false, 0xe11d48);
    this.spawnVehicle('scooter', 918, -82, 0, false, 0x10b981);

    // Coastal Speedboats (#100, #101, #102) at Lido Valverde Dock & Porto Marina
    this.spawnVehicle('boat', LIDO_DOCK_POS.x - 10, LIDO_DOCK_POS.z - 6, 0, false, 0xf8fafc);
    this.spawnVehicle('boat', 368, 678, Math.PI, false, 0x38bdf8);

    // 4 FLYABLE AIRCRAFT in & in front of the OPEN MAIN HANGAR (-215, 478) with >= 14m spacing (#209–#212)
    this.spawnVehicle('touring_plane', -230, 480, Math.PI, false, 0xef4444);
    this.spawnVehicle('seaplane', -215, 480, Math.PI, false, 0xfacc15);
    this.spawnVehicle('jet', -199, 480, Math.PI, false);
    this.spawnVehicle('boeing', -145, 560, -Math.PI / 2, false, 0x0284c7);

    // Flyable Executive Helicopter on Airport Apron Helipad (#191)
    this.spawnVehicle('helicopter', 15, 520, 0, false, 0x0f172a);
    // Parked airport shuttle SUV near Terminal
    this.spawnVehicle('suv', -74, 442, Math.PI, false, 0xf8fafc);

    // Country town parked vehicles (Valverde & Pietralta)
    this.spawnVehicle('fuoristrada', -14, -860, 0, false, 0x9a3412);
    this.spawnVehicle('berlina', 922, 16, Math.PI / 2, false, 0x0f766e);

    // 2. Tactical Police Patrol Fleet (strict Italian RIGHT-HAND lane rule!)
    this.spawnVehicle('polizia', -3.5, -90, Math.PI, true, null, { axis: 'z', dir: 1, ave: 0, lane: -3.5, min: -260, max: 260 });
    this.spawnVehicle('polizia', -62.5, 110, 0, true, null, { axis: 'z', dir: -1, ave: -66, lane: -62.5, min: -260, max: 260 });
    this.spawnVehicle('polizia', 120, 62.5, Math.PI / 2, true, null, { axis: 'x', dir: -1, ave: 66, lane: 62.5, min: -260, max: 260 });
    this.spawnVehicle('polizia', -140, -62.5, -Math.PI / 2, true, null, { axis: 'x', dir: 1, ave: -66, lane: -62.5, min: -260, max: 260 });

    // Decorative 118 Ambulance that patrols when wantedStars >= 2 (#116)
    this.wantedAmbulance = this.spawnVehicle('ambulanza', 62.5, -140, Math.PI, true, null, {
      axis: 'z', dir: 1, ave: 66, lane: 62.5, min: -250, max: 250, isWantedAmbulance: true
    });

    // 3. HIGHWAY & VIADUCT TRAFFIC (2+2 lane right-hand lanes ±5.2m)
    const hwyColors = [0x1d4ed8, 0xdc2626, 0xf8fafc, 0x0f172a, 0xd97706, 0x059669, 0x64748b, 0x7c3aed];
    const hwyTypes = ['berlina', 'suv', 'sportiva', 'fuoristrada', 'camion_rifiuti', 'berlina'];

    for (let i = 0; i < 4; i++) {
      this.spawnVehicle(hwyTypes[i % hwyTypes.length], 370 + i * 118, 6.2, -Math.PI / 2, true, hwyColors[i], {
        axis: 'x', dir: 1, ave: 0, lane: 6.2, min: 300, max: 885, isHighway: true
      });
      this.spawnVehicle(hwyTypes[(i + 2) % hwyTypes.length], 820 - i * 118, -6.2, Math.PI / 2, true, hwyColors[(i + 4) % hwyColors.length], {
        axis: 'x', dir: -1, ave: 0, lane: -6.2, min: 300, max: 885, isHighway: true
      });
    }
    for (let i = 0; i < 4; i++) {
      this.spawnVehicle(hwyTypes[(i + 1) % hwyTypes.length], 6.2, -370 - i * 108, 0, true, hwyColors[(i + 2) % hwyColors.length], {
        axis: 'z', dir: -1, ave: 0, lane: 6.2, min: -835, max: -300, isHighway: true
      });
      this.spawnVehicle(hwyTypes[(i + 3) % hwyTypes.length], -6.2, -770 + i * 108, Math.PI, true, hwyColors[(i + 5) % hwyColors.length], {
        axis: 'z', dir: 1, ave: 0, lane: -6.2, min: -835, max: -300, isHighway: true
      });
    }
    this.spawnVehicle('berlina', -69.5, 340, Math.PI, true, 0xf59e0b, { axis: 'z', dir: 1, ave: -66, lane: -69.5, min: 205, max: 438, isHighway: true });
    this.spawnVehicle('suv', -62.5, 410, 0, true, 0x0ea5e9, { axis: 'z', dir: -1, ave: -66, lane: -62.5, min: 205, max: 438, isHighway: true });

    // 4. DEDICATED VALVERDE & PIETRALTA LOCAL TRAFFIC (>= 8 active vehicles per town #218)
    const valvRoutes = [
      { type: 'berlina', x: -3.5, z: -840, h: Math.PI, axis: 'z', dir: 1, ave: 0, lane: -3.5, min: -960, max: -800, col: 0x0ea5e9 },
      { type: 'suv', x: 3.5, z: -930, h: 0, axis: 'z', dir: -1, ave: 0, lane: 3.5, min: -960, max: -800, col: 0xf59e0b },
      { type: 'berlina', x: -69.5, z: -860, h: Math.PI, axis: 'z', dir: 1, ave: -66, lane: -69.5, min: -950, max: -810, col: 0x10b981 },
      { type: 'fuoristrada', x: 69.5, z: -910, h: 0, axis: 'z', dir: -1, ave: 66, lane: 69.5, min: -950, max: -810, col: 0x9a3412 },
      { type: 'berlina', x: -50, z: -876.5, h: -Math.PI / 2, axis: 'x', dir: 1, ave: -880, lane: -876.5, min: -95, max: 95, col: 0xe11d48 },
      { type: 'suv', x: 55, z: -883.5, h: Math.PI / 2, axis: 'x', dir: -1, ave: -880, lane: -883.5, min: -95, max: 95, col: 0x3b82f6 },
      { type: 'scooter', x: -40, z: -942.5, h: -Math.PI / 2, axis: 'x', dir: 1, ave: -946, lane: -942.5, min: -95, max: 95, col: 0xfacc15 },
      { type: 'berlina', x: 45, z: -817.5, h: Math.PI / 2, axis: 'x', dir: -1, ave: -814, lane: -817.5, min: -95, max: 95, col: 0x64748b }
    ];
    for (const r of valvRoutes) {
      this.spawnVehicle(r.type, r.x, r.z, r.h, true, r.col, { ...r, isTown: 'Valverde', isHighway: false });
    }
    const pietRoutes = [
      { type: 'berlina', x: 936.5, z: -55, h: Math.PI, axis: 'z', dir: 1, ave: 940, lane: 936.5, min: -95, max: 95, col: 0xd97706 },
      { type: 'suv', x: 943.5, z: 55, h: 0, axis: 'z', dir: -1, ave: 940, lane: 943.5, min: -95, max: 95, col: 0x0f766e },
      { type: 'fuoristrada', x: 870.5, z: -45, h: Math.PI, axis: 'z', dir: 1, ave: 874, lane: 870.5, min: -95, max: 95, col: 0x3f6212 },
      { type: 'berlina', x: 1009.5, z: 45, h: 0, axis: 'z', dir: -1, ave: 1006, lane: 1009.5, min: -95, max: 95, col: 0x2563eb },
      { type: 'berlina', x: 885, z: 3.5, h: -Math.PI / 2, axis: 'x', dir: 1, ave: 0, lane: 3.5, min: 850, max: 1030, col: 0xf43f5e },
      { type: 'suv', x: 990, z: -3.5, h: Math.PI / 2, axis: 'x', dir: -1, ave: 0, lane: -3.5, min: 850, max: 1030, col: 0x475569 },
      { type: 'scooter', x: 895, z: 69.5, h: -Math.PI / 2, axis: 'x', dir: 1, ave: 66, lane: 69.5, min: 850, max: 1030, col: 0x22c55e },
      { type: 'berlina', x: 985, z: -69.5, h: Math.PI / 2, axis: 'x', dir: -1, ave: -66, lane: -69.5, min: 850, max: 1030, col: 0x7c3aed }
    ];
    for (const r of pietRoutes) {
      this.spawnVehicle(r.type, r.x, r.z, r.h, true, r.col, { ...r, isTown: 'Pietralta', isHighway: false });
    }

    // 5. URBAN METROPOLI TRAFFIC (100% Right-Hand Lane Rule + Circular Recycling)
    const urbanRoutes = [
      { type: 'berlina', x: -3.5, z: -180, h: Math.PI, axis: 'z', dir: 1, ave: 0, lane: -3.5, col: 0x0ea5e9 },
      { type: 'suv', x: 3.5, z: 165, h: 0, axis: 'z', dir: -1, ave: 0, lane: 3.5, col: 0x475569 },
      { type: 'sportiva', x: 62.5, z: -220, h: Math.PI, axis: 'z', dir: 1, ave: 66, lane: 62.5, col: 0xe11d48 },
      { type: 'berlina', x: 69.5, z: 200, h: 0, axis: 'z', dir: -1, ave: 66, lane: 69.5, col: 0xf59e0b },
      { type: 'fuoristrada', x: -69.5, z: -150, h: Math.PI, axis: 'z', dir: 1, ave: -66, lane: -69.5, col: 0x16a34a },
      { type: 'berlina', x: -128.5, z: 180, h: 0, axis: 'z', dir: -1, ave: -132, lane: -128.5, col: 0x9333ea },
      { type: 'suv', x: 128.5, z: -90, h: Math.PI, axis: 'z', dir: 1, ave: 132, lane: 128.5, col: 0xf8fafc },
      { type: 'berlina', x: 190, z: -3.5, h: Math.PI / 2, axis: 'x', dir: -1, ave: 0, lane: -3.5, col: 0x2563eb },
      { type: 'sportiva', x: -190, z: 3.5, h: -Math.PI / 2, axis: 'x', dir: 1, ave: 0, lane: 3.5, col: 0xd97706 },
      { type: 'suv', x: 220, z: -69.5, h: Math.PI / 2, axis: 'x', dir: -1, ave: -66, lane: -69.5, col: 0x0f172a },
      { type: 'berlina', x: -210, z: 69.5, h: -Math.PI / 2, axis: 'x', dir: 1, ave: 66, lane: 69.5, col: 0x10b981 },
      { type: 'camion_rifiuti', x: 150, z: 128.5, h: Math.PI / 2, axis: 'x', dir: -1, ave: 132, lane: 128.5, col: 0x65a30d },
      { type: 'berlina', x: -160, z: -128.5, h: -Math.PI / 2, axis: 'x', dir: 1, ave: -132, lane: -128.5, col: 0xf43f5e },
      { type: 'suv', x: 100, z: 194.5, h: Math.PI / 2, axis: 'x', dir: -1, ave: 198, lane: 194.5, col: 0x3b82f6 }
    ];
    for (const r of urbanRoutes) {
      this.spawnVehicle(r.type, r.x, r.z, r.h, true, r.col, {
        axis: r.axis, dir: r.dir, ave: r.ave, lane: r.lane, min: -264, max: 264, isHighway: false
      });
    }
  }

  findNearestVehicle(x, z, maxDist = 6.2) {
    let best = null, bestD = maxDist;
    for (const v of this.vehicles) {
      if (v.state === 'crashing') continue;
      const lim = v.spec.isAircraft ? Math.max(maxDist, 10.5) : (v.spec.isBoat ? Math.max(maxDist, 8.2) : maxDist);
      const d = Math.hypot(v.x - x, v.z - z);
      if (d < lim && d < bestD + (v.spec.isAircraft || v.spec.isBoat ? 4.5 : 0)) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  _getVehicleSpheres(v) {
    const r = v.spec.width * 0.54;
    const off = Math.max(0.45, v.spec.length * 0.27);
    const fx = -Math.sin(v.heading);
    const fz = -Math.cos(v.heading);
    return [
      { x: v.x + fx * off, z: v.z + fz * off, r },
      { x: v.x - fx * off, z: v.z - fz * off, r }
    ];
  }

  resolveEntityAgainstVehicles(x, z, radius = 0.55) {
    let rx = x, rz = z;
    let hitVehicle = null;
    let impactSpeed = 0;

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.airborne && v.y > getTerrainHeight(x, z) + 3.5) continue;
      const spheres = this._getVehicleSpheres(v);
      for (let s = 0; s < 2; s++) {
        const sp = spheres[s];
        const dx = rx - sp.x;
        const dz = rz - sp.z;
        const minDist = radius + sp.r;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDist * minDist) {
          const dist = Math.sqrt(dSq) || 0.001;
          const push = minDist - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
          hitVehicle = v;
          impactSpeed = Math.max(impactSpeed, Math.hypot(v.vx, v.vz));
        }
      }
    }
    return { x: rx, z: rz, hitVehicle, impactSpeed };
  }

  getNearestActiveSirenInfo(px, pz, playerVehicle, wantedLevel) {
    if (playerVehicle && playerVehicle.sirenOn) {
      return { volume: 1.0, type: playerVehicle.type === 'ambulanza' ? 'ambulance' : 'police' };
    }
    let minD = Infinity;
    let type = 'police';
    for (const v of this.vehicles) {
      if (!v.lodActive || v.state === 'crashing') continue;
      const active = v.sirenOn || (v.type === 'polizia' && wantedLevel > 0);
      if (!active) continue;
      const d = Math.hypot(v.x - px, v.z - pz);
      if (d < minD) {
        minD = d;
        type = v.type === 'ambulanza' ? 'ambulance' : 'police';
      }
    }
    if (minD > 90) return { volume: 0, type };
    const vol = Math.pow(Math.max(0, 1 - minD / 90), 1.5);
    return { volume: vol, type };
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

  // 5-gear progressive shifting with 4.5 km/h upshift/downshift hysteresis
  _updateGearbox(v) {
    const kmh = Math.abs(v.speed) * 3.6;
    if (v.spec.isAircraft) {
      v.gear = v.airborne ? 'FLY' : 'TAX';
      v.rpm = THREE.MathUtils.clamp(0.25 + kmh / 240, 0.2, 1.0);
      return;
    }
    if (v.speed < -0.5) {
      v.gear = 'R';
      v.rpm = Math.min(1, 0.25 + kmh / 45);
      return;
    }
    const scale = Math.max(0.7, (v.spec.maxSpeed * 3.6) / 166);
    const upCuts = [32 * scale, 64 * scale, 102 * scale, 138 * scale];
    const hyst = 4.5;
    let g = typeof v.gear === 'number' ? v.gear : 1;
    while (g < 5 && kmh > upCuts[g - 1] + hyst * 0.5) g++;
    while (g > 1 && kmh < upCuts[g - 2] - hyst * 0.5) g--;
    v.gear = g;

    const bandMin = g === 1 ? 0 : upCuts[g - 2] - 8;
    const bandMax = g === 5 ? Math.max(166 * scale, upCuts[3] + 28) : upCuts[g - 1] + 4;
    const ratio = (kmh - bandMin) / Math.max(8, bandMax - bandMin);
    v.rpm = THREE.MathUtils.clamp(0.22 + ratio * 0.74, 0.16, 1.0);
  }

  _resolveVehicleWorldSolid(v) {
    const spheres = this._getVehicleSpheres(v);
    let anyHit = false;
    let totalPushX = 0, totalPushZ = 0;
    let hitNx = 0, hitNz = 0;
    let hitTag = '';

    for (let s = 0; s < 2; s++) {
      const sp = spheres[s];
      const res = this.world.resolveWallCollision(sp.x, sp.z, sp.r);
      if (res.hit) {
        totalPushX += (res.x - sp.x);
        totalPushZ += (res.z - sp.z);
        hitNx = res.nx;
        hitNz = res.nz;
        hitTag = res.hitTag || hitTag;
        anyHit = true;
      }
    }

    if (anyHit) {
      v.x += totalPushX;
      v.z += totalPushZ;
      const vn = v.vx * hitNx + v.vz * hitNz;
      if (vn < 0) {
        const impact = Math.abs(vn);
        // Elastic smooth sliding on viaduct & perimeter guardrails (never snaps speed to 0 or flips!)
        if (hitTag === 'guardrail') {
          v.vx -= hitNx * vn * 1.18;
          v.vz -= hitNz * vn * 1.18;
          v.vx *= 0.94;
          v.vz *= 0.94;
        } else if (hitTag === 'lamp' || hitTag === 'pole') {
          // Soft glance off streetlamp / signpost (speed *= 0.75 instead of dead stop!)
          v.vx -= hitNx * vn * 1.15;
          v.vz -= hitNz * vn * 1.15;
          v.vx *= 0.75;
          v.vz *= 0.75;
        } else {
          v.vx -= hitNx * vn * 1.25;
          v.vz -= hitNz * vn * 1.25;
          v.vx *= 0.74;
          v.vz *= 0.74;
        }
        const fx = -Math.sin(v.heading), fz = -Math.cos(v.heading);
        v.speed = v.vx * fx + v.vz * fz;
        if (impact > 4.2) {
          this._emitSparks(v.x - hitNx * v.spec.width * 0.5, v.y, v.z - hitNz * v.spec.width * 0.5, 6);
          return impact;
        }
      }
    }
    return 0;
  }

  _resolveVehicleToVehicleCollisions(playerVehicle) {
    const n = this.vehicles.length;
    for (let i = 0; i < n; i++) {
      const a = this.vehicles[i];
      if (a.airborne) continue;
      const spA = this._getVehicleSpheres(a);
      for (let j = i + 1; j < n; j++) {
        const b = this.vehicles[j];
        if (b.airborne) continue;
        if (Math.abs(a.x - b.x) > 9.5 || Math.abs(a.z - b.z) > 9.5) continue;
        if (Math.abs(a.y - b.y) > 3.2) continue;
        const spB = this._getVehicleSpheres(b);

        let maxOverlap = 0, bestNx = 0, bestNz = 0, hitX = 0, hitZ = 0;
        for (let ia = 0; ia < 2; ia++) {
          for (let ib = 0; ib < 2; ib++) {
            const dx = spB[ib].x - spA[ia].x;
            const dz = spB[ib].z - spA[ia].z;
            const minD = spA[ia].r + spB[ib].r;
            const dSq = dx * dx + dz * dz;
            if (dSq < minD * minD) {
              const dist = Math.sqrt(dSq) || 0.001;
              const ov = minD - dist;
              if (ov > maxOverlap) {
                maxOverlap = ov;
                bestNx = dx / dist;
                bestNz = dz / dist;
                hitX = (spA[ia].x + spB[ib].x) * 0.5;
                hitZ = (spA[ia].z + spB[ib].z) * 0.5;
              }
            }
          }
        }

        if (maxOverlap > 0) {
          const invMassA = 1 / a.spec.mass;
          const invMassB = 1 / b.spec.mass;
          const invSum = invMassA + invMassB;

          a.x -= bestNx * maxOverlap * (invMassA / invSum);
          a.z -= bestNz * maxOverlap * (invMassA / invSum);
          b.x += bestNx * maxOverlap * (invMassB / invSum);
          b.z += bestNz * maxOverlap * (invMassB / invSum);

          const rvx = b.vx - a.vx;
          const rvz = b.vz - a.vz;
          const velAlongNormal = rvx * bestNx + rvz * bestNz;

          if (velAlongNormal < 0) {
            const restitution = 0.34;
            const jImp = -(1 + restitution) * velAlongNormal / invSum;
            a.vx -= bestNx * jImp * invMassA;
            a.vz -= bestNz * jImp * invMassA;
            b.vx += bestNx * jImp * invMassB;
            b.vz += bestNz * jImp * invMassB;

            // Realistic impact deceleration (35%–55% depending on head-on angle) & push on traffic!
            const faX = -Math.sin(a.heading), faZ = -Math.cos(a.heading);
            const fbX = -Math.sin(b.heading), fbZ = -Math.cos(b.heading);
            const impactMag = Math.abs(velAlongNormal);
            if (impactMag > 4.0) {
              const alignA = Math.abs(faX * bestNx + faZ * bestNz);
              const alignB = Math.abs(fbX * bestNx + fbZ * bestNz);
              const dampA = 1.0 - THREE.MathUtils.lerp(0.35, 0.55, alignA) * Math.min(1, impactMag / 16);
              const dampB = 1.0 - THREE.MathUtils.lerp(0.35, 0.55, alignB) * Math.min(1, impactMag / 16);
              a.vx *= dampA; a.vz *= dampA;
              b.vx *= dampB; b.vz *= dampB;

              // Knock hit AI traffic cars dynamically out of rigid lane tracking!
              if (a.ai && b === playerVehicle) {
                a.knockedTimer = 1.65;
                a.heading += (Math.random() - 0.5) * 0.45;
              }
              if (b.ai && a === playerVehicle) {
                b.knockedTimer = 1.65;
                b.heading += (Math.random() - 0.5) * 0.45;
              }
            }

            a.speed = a.vx * faX + a.vz * faZ;
            b.speed = b.vx * fbX + b.vz * fbZ;

            if (impactMag > 3.0) {
              a.suspVel -= Math.min(2.4, impactMag * 0.09);
              b.suspVel -= Math.min(2.4, impactMag * 0.09);
              this._emitSparks(hitX, Math.max(a.y, b.y), hitZ, 8);
              if (a === playerVehicle || b === playerVehicle) {
                const norm = Math.min(1, impactMag / 20);
                this.lastImpactIntensity = Math.max(this.lastImpactIntensity, norm);
                this.sound?.playCrash(norm);
              }
            }
          }
        }
      }
    }
  }

  _hasTrafficObstacleAhead(v, playerPos, npcs) {
    const fx = -Math.sin(v.heading);
    const fz = -Math.cos(v.heading);
    const rx = Math.cos(v.heading);
    const rz = -Math.sin(v.heading);
    const checkDist = Math.max(8.5, Math.abs(v.speed) * 0.85 + 5.5);

    // 1. Oriented frontal box against ALL vehicles & parked/landed aircraft (full footprint including wingspan!)
    for (const other of this.vehicles) {
      if (other === v || !other.lodActive || other.state === 'crashing') continue;
      if (other.airborne && other.y > v.y + 4.5) continue;
      if (Math.abs(other.y - v.y) > 4.2) continue;
      const dx = other.x - v.x;
      const dz = other.z - v.z;
      const fwd = dx * fx + dz * fz;
      const otherHalfLen = other.spec.isAircraft ? 7.2 : other.spec.length * 0.55;
      const otherHalfWid = other.spec.isAircraft ? 7.4 : other.spec.width * 0.62;
      if (fwd > 1.2 && fwd < checkDist + otherHalfLen) {
        const lat = Math.abs(dx * rx + dz * rz);
        if (lat < v.spec.width * 0.58 + otherHalfWid) return true;
      }
    }
    // 2. Player on foot directly in front
    if (playerPos) {
      const dx = playerPos.x - v.x;
      const dz = playerPos.z - v.z;
      const fwd = dx * fx + dz * fz;
      if (fwd > 1.5 && fwd < 10.5) {
        const lat = Math.abs(dx * rx + dz * rz);
        if (lat < v.spec.width * 0.82) return true;
      }
    }
    // 3. Yield for crossing pedestrians on crosswalks
    if (npcs) {
      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i];
        if (n.fallen || (n.rig && !n.rig.root.visible)) continue;
        const dx = n.x - v.x;
        const dz = n.z - v.z;
        if (Math.abs(dx) > 12 || Math.abs(dz) > 12) continue;
        const fwd = dx * fx + dz * fz;
        if (fwd > 1.6 && fwd < 9.5) {
          const lat = Math.abs(dx * rx + dz * rz);
          if (lat < v.spec.width * 0.78) return true;
        }
      }
    }
    return false;
  }

  _triggerJetCrash(v, impactPoint) {
    if (v.state === 'crashing') return;
    v.state = 'crashing';
    v.hp = 0;
    v.speed = 0;
    v.vx = 0;
    v.vy = 0;
    v.vz = 0;
    v.airborne = false;
    v.flightPitch = 0;
    v.flightRoll = 0;
    v.rollVel = 0;
    v.root.visible = false;
    v.respawnTimer = 15.0;

    this._emitJetExplosion(impactPoint);
    this.cameraShakeRequest = { amp: 0.65, dur: 0.6 };
    this.lastImpactIntensity = 1.0;
    this.sound?.playExplosion();
    if (this.onJetCrash) this.onJetCrash(v, impactPoint);
  }

  // Exact 3-Zone Building AABB Collision for Jet Privato Coastal (#40)
  _resolveJetBuildingCollision(v, dt) {
    if (!this.world || !this.world.buildingAABBs || v.state === 'crashing') return;

    // Tick down per-building 0.6s cooldown map
    for (const [bid, t] of v.hitCooldownMap.entries()) {
      const nt = t - dt;
      if (nt <= 0) v.hitCooldownMap.delete(bid);
      else v.hitCooldownMap.set(bid, nt);
    }

    const margin = 0.6;
    const jetRadius = 3.2;
    const jetCenter = new THREE.Vector3(v.x, v.y + 1.45, v.z);
    const euler = new THREE.Euler(v.flightPitch, v.heading, v.flightRoll, 'YXZ');
    const jetQuat = new THREE.Quaternion().setFromEuler(euler);
    const invQuat = jetQuat.clone().invert();
    const worldForward = new THREE.Vector3(0, 0, -1).applyQuaternion(jetQuat).normalize();
    const vel = new THREE.Vector3(v.vx, v.vy, v.vz);

    for (let i = 0; i < this.world.buildingAABBs.length; i++) {
      const b = this.world.buildingAABBs[i];
      const minX = b.minX - margin, maxX = b.maxX + margin;
      const minY = b.minY - margin, maxY = b.maxY + margin;
      const minZ = b.minZ - margin, maxZ = b.maxZ + margin;

      const cx = THREE.MathUtils.clamp(jetCenter.x, minX, maxX);
      const cy = THREE.MathUtils.clamp(jetCenter.y, minY, maxY);
      const cz = THREE.MathUtils.clamp(jetCenter.z, minZ, maxZ);
      const closestPoint = new THREE.Vector3(cx, cy, cz);

      const delta = jetCenter.clone().sub(closestPoint);
      const dist = delta.length();
      if (dist >= jetRadius) continue;

      let normal;
      if (dist < 0.001) {
        // Inside AABB: use minimum penetration axis
        const dMinX = Math.abs(jetCenter.x - minX);
        const dMaxX = Math.abs(maxX - jetCenter.x);
        const dMinY = Math.abs(jetCenter.y - minY);
        const dMaxY = Math.abs(maxY - jetCenter.y);
        const dMinZ = Math.abs(jetCenter.z - minZ);
        const dMaxZ = Math.abs(maxZ - jetCenter.z);
        const m = Math.min(dMinX, dMaxX, dMinY, dMaxY, dMinZ, dMaxZ);
        if (m === dMinX) normal = new THREE.Vector3(-1, 0, 0);
        else if (m === dMaxX) normal = new THREE.Vector3(1, 0, 0);
        else if (m === dMinY) normal = new THREE.Vector3(0, -1, 0);
        else if (m === dMaxY) normal = new THREE.Vector3(0, 1, 0);
        else if (m === dMinZ) normal = new THREE.Vector3(0, 0, -1);
        else normal = new THREE.Vector3(0, 0, 1);
      } else {
        normal = delta.clone().divideScalar(dist);
      }

      const penetration = Math.max(0, jetRadius - dist);
      const offset = closestPoint.clone().sub(jetCenter);
      const localHit = offset.clone().applyQuaternion(invQuat);
      const impactAlign = Math.max(0, -worldForward.dot(normal));
      const speedMs = vel.length();
      const speedKmh = speedMs * 3.6;

      // Per-building 0.6s cooldown: still separate geometry without repeating damage/SFX
      if (v.hitCooldownMap.has(b.id)) {
        v.x += normal.x * (penetration + 0.4);
        v.y += normal.y * (penetration + 0.4);
        v.z += normal.z * (penetration + 0.4);
        continue;
      }
      v.hitCooldownMap.set(b.id, 0.6);

      // ZONE 1: Wing or side scrape (|localHit.x| > 2.2 OR impactAlign < 0.50)
      if (Math.abs(localHit.x) > 2.2 || impactAlign < 0.50) {
        v.x += normal.x * (penetration + 1.2);
        v.y += normal.y * (penetration + 1.2);
        v.z += normal.z * (penetration + 1.2);

        const vn = vel.dot(normal);
        if (vn < 0) vel.addScaledVector(normal, -vn * 1.25);
        vel.multiplyScalar(0.82);

        v.vx = vel.x; v.vy = vel.y; v.vz = vel.z;
        v.speed = Math.max(0, vel.dot(worldForward));
        v.rollVel += Math.sign(localHit.x || 1) * 1.4;
        v.flightRoll = THREE.MathUtils.clamp(v.flightRoll, -0.75, 0.75);

        this._emitSparks(closestPoint.x, closestPoint.y, closestPoint.z, 18, 0.45);
        this.sound?.playMetalScrape();
        v.hp = Math.max(0, v.hp - 12);
        if (v.hp <= 0) {
          this._triggerJetCrash(v, closestPoint);
          return;
        }
        break;
      }

      // ZONE 2: Slow frontal impact (impactAlign >= 0.50 && |localHit.x| <= 2.2 && speedKmh < 90)
      if (speedKmh < 90) {
        v.x += normal.x * (penetration + 1.5);
        v.y += normal.y * (penetration + 1.5);
        v.z += normal.z * (penetration + 1.5);

        const vn = vel.dot(normal);
        if (vn < 0) vel.addScaledVector(normal, -(1 + 0.35) * vn);
        if (vel.length() > 12) vel.setLength(12);

        v.vx = vel.x; v.vy = vel.y; v.vz = vel.z;
        v.speed = Math.max(0, vel.dot(worldForward));

        this._emitSparks(closestPoint.x, closestPoint.y, closestPoint.z, 24, 0.45);
        this._emitSmokeBurst(closestPoint.x, closestPoint.y, closestPoint.z, 7, 0x9ca3af);
        this.cameraShakeRequest = { amp: 0.25, dur: 0.25 };
        this.sound?.playDullImpact();
        v.hp = Math.max(0, v.hp - 30);
        if (v.hp <= 0) {
          this._triggerJetCrash(v, closestPoint);
          return;
        }
        break;
      }

      // ZONE 3: High-speed frontal crash (impactAlign >= 0.50 && |localHit.x| <= 2.2 && speedKmh >= 90)
      this._triggerJetCrash(v, closestPoint);
      return;
    }
  }

  _updateHelicopterFlight(v, dt, input) {
    if (v.state === 'crashing') return;
    const gasIn = input.forward ? 1 : 0;
    const brakeIn = input.backward ? 1 : 0;
    const steerIn = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const climbIn = (input.climb || input.jump) ? 1 : 0;
    const descendIn = input.descend ? 1 : 0;

    if (v.mainRotor) v.mainRotor.rotation.y += dt * (v.airborne ? 24.0 : 12.0);
    if (v.tailRotor) v.tailRotor.rotation.x += dt * 30.0;

    const groundY = getSurfaceHeight(v.x, v.z);
    if (climbIn > 0) {
      v.airborne = true;
      v.vy = THREE.MathUtils.lerp(v.vy, 11.5, Math.min(1, dt * 4.5));
    } else if (descendIn > 0) {
      v.vy = THREE.MathUtils.lerp(v.vy, -9.5, Math.min(1, dt * 4.5));
    } else {
      v.vy *= Math.exp(-5.0 * dt);
    }

    v.heading += steerIn * v.spec.turnRate * dt;
    const targetSpd = gasIn > 0 ? v.spec.maxSpeed : (brakeIn > 0 ? -12 : 0);
    v.speed += (targetSpd - v.speed) * Math.min(1, dt * (v.airborne ? 2.4 : 4.5));
    if (!v.airborne) v.speed *= 0.25;

    const fx = -Math.sin(v.heading), fz = -Math.cos(v.heading);
    v.vx = fx * v.speed;
    v.vz = fz * v.speed;
    v.x = THREE.MathUtils.clamp(v.x + v.vx * dt, -1380, 1380);
    v.z = THREE.MathUtils.clamp(v.z + v.vz * dt, -1320, 1320);
    v.y = THREE.MathUtils.clamp(v.y + v.vy * dt, Math.max(SEA_LEVEL + 0.4, groundY), 230);

    if (v.y <= groundY + 0.14 && descendIn > 0) {
      v.y = groundY;
      v.vy = 0;
      v.airborne = false;
    }
    v.flightPitch = THREE.MathUtils.lerp(v.flightPitch, -v.speed * 0.0055, Math.min(1, dt * 5));
    v.flightRoll = THREE.MathUtils.lerp(v.flightRoll, -steerIn * 0.28, Math.min(1, dt * 5));
    this._resolveJetBuildingCollision(v, dt);
    v.altitude = Math.max(0, Math.round(v.y - Math.max(0, groundY)));
    v.surfaceMode = v.airborne ? 'VOLO' : 'ELIPORTO';
    v.gear = v.airborne ? 'HEL' : 'GND';
    v.rpm = v.airborne ? 0.82 : 0.35;
  }

  _updateBoatPhysics(v, dt, input, timeSec) {
    const gasIn = input.forward ? 1 : 0;
    const brakeIn = input.backward ? 1 : 0;
    const steerIn = (input.left ? 1 : 0) - (input.right ? 1 : 0);

    if (gasIn > 0) {
      v.speed = Math.min(v.spec.maxSpeed, v.speed + v.spec.accel * dt);
    } else if (brakeIn > 0) {
      v.speed = Math.max(-7.5, v.speed - v.spec.brakePower * dt);
    } else {
      v.speed *= Math.pow(0.45, dt);
    }

    // Speed-dependent rudder torque (never spins in place like a tank #100)
    const rudderScale = THREE.MathUtils.clamp(Math.abs(v.speed) / 4.0, 0.25, 1.0);
    const speedSign = v.speed >= -0.2 ? 1 : -1;
    v.steer += (steerIn * 0.72 - v.steer) * Math.min(1, dt * 6);
    v.heading += v.steer * v.spec.turnRate * rudderScale * speedSign * dt;

    const fx = -Math.sin(v.heading), fz = -Math.cos(v.heading);
    v.vx = fx * v.speed;
    v.vz = fz * v.speed;
    const nextX = v.x + v.vx * dt;
    const nextZ = v.z + v.vz * dt;

    // Keep boat strictly in navigable water (cannot climb inland hills) & inside outer buoys
    const nextGroundY = getSurfaceHeight(nextX, nextZ);
    const nextCoast = getIslandSignedDistance(nextX, nextZ);
    if (nextGroundY < SEA_LEVEL - 0.18 && nextCoast < 210) {
      v.x = nextX;
      v.z = nextZ;
    } else {
      v.speed *= 0.4;
      v.vx *= 0.4;
      v.vz *= 0.4;
    }

    // Assisted berthing at Lido Valverde Pier (#102)
    const speedKmh = Math.abs(v.speed) * 3.6;
    const distToDock = Math.hypot(v.x - LIDO_DOCK_POS.x, v.z - LIDO_DOCK_POS.z);
    v.nearDock = distToDock < 8.5;
    if (distToDock < 6.5 && speedKmh < 12) {
      v.vx *= 0.85;
      v.vz *= 0.85;
      v.speed *= 0.85;
    }

    // Lateral bow spray emitter when planing > 24 km/h (#101)
    if (speedKmh > 24) {
      v.sprayTimer += dt;
      if (v.sprayTimer > 0.085) {
        v.sprayTimer = 0;
        this._emitBowSpray(v);
      }
    }

    const wY = waterHeight(v.x, v.z, timeSec);
    const wF = waterHeight(v.x + fx * 2.5, v.z + fz * 2.5, timeSec);
    const wB = waterHeight(v.x - fx * 2.5, v.z - fz * 2.5, timeSec);
    v.y = THREE.MathUtils.lerp(v.y, wY - 0.14, Math.min(1, dt * 8));
    v.surfacePitch = THREE.MathUtils.clamp(Math.atan2(wF - wB, 5.0) - Math.min(0.14, Math.max(0, v.speed) * 0.0055), -0.25, 0.25);
    v.surfaceRoll = THREE.MathUtils.lerp(v.surfaceRoll, -v.steer * Math.min(1, Math.abs(v.speed) / 14) * 0.24, Math.min(1, dt * 6));
    v.gear = v.speed < -0.5 ? 'R' : 'SEA';
    v.rpm = THREE.MathUtils.clamp(0.2 + speedKmh / 90, 0.2, 1.0);
    v.surfaceMode = 'ACQUA';
  }

  _updateJetFlight(v, dt, input, timeSec = 0) {
    if (v.state === 'crashing') return;
    if (v.spec.isHelicopter) {
      this._updateHelicopterFlight(v, dt, input);
      return;
    }

    const gasIn = input.forward ? 1 : 0;
    const brakeIn = input.backward ? 1 : 0;
    const steerIn = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const invert = Boolean(input.invertPitch);
    const rawClimb = (input.climb || input.jump) ? 1 : 0;
    const rawDesc = input.descend ? 1 : 0;
    const climbIn = invert ? rawDesc : rawClimb;
    const descendIn = invert ? rawClimb : rawDesc;

    if (gasIn > 0) {
      v.speed = Math.min(v.spec.maxSpeed, v.speed + v.spec.accel * dt);
    } else if (brakeIn > 0) {
      v.speed = Math.max(v.airborne ? 18 : -8, v.speed - v.spec.brakePower * dt);
    } else if (!v.airborne) {
      v.speed *= Math.pow(0.55, dt);
    } else {
      v.speed = Math.max(16, v.speed - 2.6 * dt);
    }

    const speedKmh = Math.abs(v.speed) * 3.6;
    if (v.propeller) {
      v.propeller.rotation.z += dt * (8.0 + speedKmh * 0.35);
    }

    const surfType = getSurfaceType(v.x, v.z);
    const rawGroundY = getSurfaceHeight(v.x, v.z);
    const onWater = Boolean(v.spec.isAmphibious && (surfType === 'water' || rawGroundY < SEA_LEVEL - 0.1));
    const baseSurfaceY = onWater ? waterHeight(v.x, v.z, timeSec) : rawGroundY;
    const alt = Math.max(0, v.y - baseSurfaceY);

    // Realistic takeoff lift ONLY above class-specific liftMinKmh (Jet: 125 km/h #99, Seaplane: 95, Boeing: 145, Touring: 78)
    const liftMinKmh = v.spec.liftMinKmh || 125;
    const stallKmh = v.spec.stallKmh || 115;
    const liftFactor = THREE.MathUtils.clamp((speedKmh - liftMinKmh) / 60, 0, 1);

    if (!v.airborne && liftFactor > 0.02 && (climbIn > 0 || liftFactor > 0.45)) {
      v.airborne = true;
      v.vy = 4.2 + liftFactor * 5.5;
      v.flightPitch = 0.12 + liftFactor * 0.12;
    }

    const turnScale = v.airborne ? 1.0 : Math.min(1, Math.abs(v.speed) / 7);
    v.steer += (steerIn * 0.72 - v.steer) * Math.min(1, dt * 6);

    if (v.airborne) {
      const stalling = alt > 2.5 && speedKmh < stallKmh;
      let targetPitch = 0.0;
      if (stalling) {
        // Stall physics (#98): progressive descent (vy -= 6.5 * dt) & nose-down attitude!
        targetPitch = -0.34;
      } else if (climbIn > 0) {
        targetPitch = 0.34 * Math.max(0.35, liftFactor);
      } else if (descendIn > 0) {
        targetPitch = -0.30;
      } else if (brakeIn > 0 && speedKmh < stallKmh + 15) {
        targetPitch = -0.18;
      }

      v.flightPitch += (targetPitch - v.flightPitch) * Math.min(1, dt * 4.2);

      const targetRoll = -steerIn * 0.65;
      v.flightRoll += (targetRoll - v.flightRoll) * Math.min(1, dt * 4.6) + v.rollVel * dt;
      v.rollVel *= Math.exp(-5.5 * dt);
      v.flightRoll = THREE.MathUtils.clamp(v.flightRoll, -0.75, 0.75);

      const yawRate = (-Math.sin(v.flightRoll) * 0.88 + v.steer * 0.65) * v.spec.turnRate;
      v.heading += yawRate * dt;

      if (stalling) {
        v.vy = Math.max(-22, v.vy - 6.5 * dt);
      } else {
        v.vy = Math.sin(v.flightPitch) * v.speed;
      }
      const ceiling = 240;
      v.y = THREE.MathUtils.clamp(v.y + v.vy * dt, baseSurfaceY, ceiling);

      if (v.y <= baseSurfaceY + 0.14 && v.flightPitch <= 0.08) {
        v.airborne = false;
        v.y = baseSurfaceY;
        v.vy = 0;
        v.flightPitch = 0;
        v.flightRoll = 0;
        v.rollVel = 0;
      }
    } else {
      v.heading += v.steer * v.spec.turnRate * turnScale * dt;
      v.flightPitch *= Math.exp(-6 * dt);
      v.flightRoll *= Math.exp(-6 * dt);
      v.rollVel = 0;
      v.y = onWater ? THREE.MathUtils.lerp(v.y, baseSurfaceY, Math.min(1, dt * 8)) : baseSurfaceY;
    }

    // Retract landing gear cleanly above 4.0m altitude (or when floating on water for Seaplane)
    if (v.gearGroup) {
      v.gearGroup.visible = !(alt > 4.0 || (onWater && !v.airborne));
    }

    const fx = -Math.sin(v.heading), fz = -Math.cos(v.heading);
    const cosP = v.airborne ? Math.cos(v.flightPitch) : 1;
    v.vx = fx * v.speed * cosP;
    v.vz = fz * v.speed * cosP;
    v.x = THREE.MathUtils.clamp(v.x + v.vx * dt, -1380, 1380);
    v.z = THREE.MathUtils.clamp(v.z + v.vz * dt, -1320, 1320);

    // Check 3-zone AABB collisions against ALL city skyscrapers & airport buildings!
    this._resolveJetBuildingCollision(v, dt);
    if (v.state === 'crashing') return;

    if (!v.airborne && !onWater) {
      this._resolveVehicleWorldSolid(v);
    }
    v.altitude = Math.max(0, Math.round(v.y - Math.max(0, baseSurfaceY)));
    v.surfaceMode = v.airborne ? 'VOLO' : (onWater ? 'ACQUA' : 'PISTA');
    this._updateGearbox(v);
  }

  _updatePoliceAI(v, dt, playerPos, playerVehicle, wantedLevel, npcs) {
    if (wantedLevel <= 0) {
      v.sirenOn = false;
      if (v.policeState === 'dismounted') {
        v.policeState = 'patrol';
        if (v.driverMesh) v.driverMesh.visible = true;
      }
      v.policeState = 'patrol';
      this._updateTrafficVehicle(v, dt, playerVehicle ? null : playerPos, npcs);
      return;
    }

    v.sirenOn = true;
    const dx = playerPos.x - v.x;
    const dz = playerPos.z - v.z;
    const dist = Math.hypot(dx, dz);
    const playerSpeed = playerVehicle ? Math.abs(playerVehicle.speed) : 0;

    // 1. DISMOUNTED STATE: patrol car stays parked with strobes flashing while officers pursue on foot!
    if (v.policeState === 'dismounted') {
      v.braking = true;
      v.speed *= Math.exp(-8 * dt);
      v.vx *= Math.exp(-8 * dt);
      v.vz *= Math.exp(-8 * dt);
      if (v.driverMesh) v.driverMesh.visible = false;

      // Re-board patrol car if player drove far away (> 76m) so chase keeps up!
      if (dist > 76) {
        v.policeState = 'chase';
        v.stuckTimer = 0;
        if (v.driverMesh) v.driverMesh.visible = true;
      }
      return;
    }

    // 2. STOPPING STATE: clean realistic deceleration to a complete stop, then officers dismount!
    if (v.policeState === 'stopping') {
      v.braking = true;
      v.speed = Math.max(0, v.speed - 28 * dt);
      const fx = -Math.sin(v.heading), fz = -Math.cos(v.heading);
      v.vx = fx * v.speed;
      v.vz = fz * v.speed;
      v.x += v.vx * dt;
      v.z += v.vz * dt;
      this._resolveVehicleWorldSolid(v);

      if (Math.abs(v.speed) < 1.1) {
        v.speed = 0;
        v.vx = 0;
        v.vz = 0;
        v.policeState = 'dismounted';
        if (v.driverMesh) v.driverMesh.visible = false;
        if (this.onPoliceDismount) this.onPoliceDismount(v);
      }
      return;
    }

    // 3. CHASE STATE: respects real steering & braking limits — NEVER orbits/circles around a stopped player!
    v.policeState = 'chase';
    if (v.driverMesh) v.driverMesh.visible = true;

    // Decide to brake & dismount when closing in on a stopped/slow target or foot player, or when blocked!
    const playerStopped = !playerVehicle || playerSpeed < 4.2;
    if ((playerStopped && dist < 19.5) || (!playerVehicle && dist < 22) || (dist < 13.5 && playerSpeed < 9)) {
      v.policeState = 'stopping';
      return;
    }
    if (v.stuckTimer > 2.2 && dist < 56) {
      v.policeState = 'stopping';
      return;
    }

    // Brief reverse maneuver if nose hit a building far from player
    if (v.backupTimer > 0) {
      v.backupTimer -= dt;
      v.speed = -7.5;
      v.heading -= v.steer * 1.4 * dt;
      v.vx = -Math.sin(v.heading) * v.speed;
      v.vz = -Math.cos(v.heading) * v.speed;
      v.x += v.vx * dt;
      v.z += v.vz * dt;
      this._resolveVehicleWorldSolid(v);
      return;
    }

    const desiredH = Math.atan2(-dx, -dz);
    let diff = desiredH - v.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    // Realistic speed-dependent turning limits (slows down for tight turns instead of circling!)
    const absDiff = Math.abs(diff);
    const maxSteer = THREE.MathUtils.lerp(0.62, 0.3, Math.min(1, Math.abs(v.speed) / 30));
    v.steer += (THREE.MathUtils.clamp(diff, -maxSteer, maxSteer) - v.steer) * Math.min(1, dt * 6.5);

    const turnRate = v.steer * v.spec.turnRate * Math.min(1, Math.abs(v.speed) / 3.2);
    v.heading += turnRate * dt;

    // Speed limit drops naturally as distance shrinks OR turn angle sharpens
    const chaseTop = Math.min(v.spec.maxSpeed * 0.85, 22 + wantedLevel * 3.6);
    const cornerLimit = absDiff > 0.85 ? 8.5 : (absDiff > 0.4 ? 16 : chaseTop);
    const distLimit = dist < 32 ? Math.max(8, dist * 0.72) : chaseTop;
    const targetSpd = Math.min(chaseTop, cornerLimit, distLimit);

    if (v.speed > targetSpd + 1.5) {
      v.braking = true;
      v.speed = Math.max(targetSpd, v.speed - 24 * dt);
    } else {
      v.speed += (targetSpd - v.speed) * Math.min(1, dt * 3.2);
    }

    v.vx = -Math.sin(v.heading) * v.speed;
    v.vz = -Math.cos(v.heading) * v.speed;
    v.x += v.vx * dt;
    v.z += v.vz * dt;

    const wallHit = this._resolveVehicleWorldSolid(v);
    if (wallHit > 3.5 || Math.abs(v.speed) < 1.6) {
      v.stuckTimer += dt;
      if (wallHit > 5.0 && dist > 30) {
        v.backupTimer = 1.1;
      }
    } else {
      v.stuckTimer = Math.max(0, v.stuckTimer - dt * 1.5);
    }
  }

  _isSpawnPointClear(x, z, ignoreVehicle, playerPos) {
    if (playerPos && Math.hypot(x - playerPos.x, z - playerPos.z) < 28) return false;
    for (const other of this.vehicles) {
      if (other === ignoreVehicle || !other.lodActive) continue;
      if (Math.hypot(x - other.x, z - other.z) < 18) return false;
    }
    return true;
  }

  _updateTrafficVehicle(v, dt, footPlayerPos, npcs, playerPosRef = null) {
    v.sirenOn = false;
    if (v.driverMesh) v.driverMesh.visible = true;

    // If freshly struck by player, skid naturally with momentum before smoothly recovering into lane!
    if (v.knockedTimer > 0) {
      v.knockedTimer -= dt;
      v.braking = true;
      v.vx *= Math.exp(-2.8 * dt);
      v.vz *= Math.exp(-2.8 * dt);
      v.x += v.vx * dt;
      v.z += v.vz * dt;
      v.speed = v.vx * (-Math.sin(v.heading)) + v.vz * (-Math.cos(v.heading));
      this._resolveVehicleWorldSolid(v);
      return;
    }

    const r = v.route;
    const isHighway = Boolean(r && r.isHighway);

    // Check 3D Traffic Lights (in city) + cars, parked jet & crosswalk pedestrians ahead!
    const redLight = !isHighway && this.world.trafficLights && this.world.trafficLights.shouldVehicleStop(v.x, v.z, v.heading);
    const obstacle = this._hasTrafficObstacleAhead(v, footPlayerPos, npcs);

    if (redLight || obstacle) {
      v.braking = true;
      v.speed = Math.max(0, v.speed - 24 * dt);
      if (obstacle && !redLight && v.hornCd <= 0 && footPlayerPos && Math.hypot(v.x - footPlayerPos.x, v.z - footPlayerPos.z) < 22) {
        v.hornCd = 5.0 + Math.random() * 4;
        this.sound?.playHorn();
      }
    } else if (r) {
      const targetSpd = isHighway ? 26.5 : 13.0;
      v.speed += (targetSpd - v.speed) * Math.min(1, dt * 2.6);
      const step = v.speed * dt;
      const laneOff = isHighway ? 5.2 : 3.5;

      if (r.axis === 'x') {
        const targetH = r.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
        let dh = targetH - v.heading;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        v.heading += dh * Math.min(1, dt * 4.5);
        v.x += r.dir * step;
        v.z += (r.lane - v.z) * Math.min(1, dt * 3.0);

        // Continuous non-disappearing road transitions at end of avenue/viaduct!
        if ((r.dir > 0 && v.x > r.max) || (r.dir < 0 && v.x < r.min)) {
          const pDist = playerPosRef ? Math.hypot(v.x - playerPosRef.x, v.z - playerPosRef.z) : 999;
          if (!isHighway) {
            // Smooth 90° turn onto perpendicular urban avenue or clean return U-turn into right-hand lane
            const edgeAve = r.dir > 0 ? 198 : -198;
            const turnDir = v.z > 0 ? -1 : 1; // turn toward city center
            r.axis = 'z';
            r.dir = turnDir;
            r.ave = edgeAve;
            r.lane = edgeAve + (turnDir > 0 ? -3.5 : 3.5);
          } else {
            // Highway terminal: recycle out of sight (>220m & clear) OR smoothly loop onto opposite return lane!
            const respawnX = r.dir > 0 ? r.min : r.max;
            if (pDist > 220 && this._isSpawnPointClear(respawnX, r.lane, v, playerPosRef)) {
              v.x = respawnX;
            } else {
              r.dir = -r.dir;
              r.lane = (r.ave || 0) + (r.dir > 0 ? laneOff : -laneOff);
              v.speed *= 0.45;
            }
          }
        }
      } else {
        const targetH = r.dir > 0 ? Math.PI : 0;
        let dh = targetH - v.heading;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        v.heading += dh * Math.min(1, dt * 4.5);
        v.z += r.dir * step;
        v.x += (r.lane - v.x) * Math.min(1, dt * 3.0);

        if ((r.dir > 0 && v.z > r.max) || (r.dir < 0 && v.z < r.min)) {
          const pDist = playerPosRef ? Math.hypot(v.x - playerPosRef.x, v.z - playerPosRef.z) : 999;
          if (!isHighway) {
            const edgeAve = r.dir > 0 ? 198 : -198;
            const turnDir = v.x > 0 ? -1 : 1;
            r.axis = 'x';
            r.dir = turnDir;
            r.ave = edgeAve;
            r.lane = edgeAve + (turnDir > 0 ? 3.5 : -3.5);
          } else {
            const respawnZ = r.dir > 0 ? r.min : r.max;
            if (pDist > 220 && this._isSpawnPointClear(r.lane, respawnZ, v, playerPosRef)) {
              v.z = respawnZ;
            } else {
              r.dir = -r.dir;
              r.lane = (r.ave || 0) + (r.dir > 0 ? -laneOff : laneOff);
              v.speed *= 0.45;
            }
          }
        }
      }
    }

    v.vx = -Math.sin(v.heading) * v.speed;
    v.vz = -Math.cos(v.heading) * v.speed;
    if (!redLight && !obstacle) {
      this._resolveVehicleWorldSolid(v);
    }
  }

  update(dt, playerVehicle, input, playerPos, wantedLevel, isNight, weatherState = 'SERENO', wetness = 0, npcs = null) {
    const time = performance.now() * 0.008;
    this.lastImpactIntensity = 0;

    // Headlight lenses & beams ONLY at night, fog, or thunderstorm — crystal-clear daytime visibility!
    const needHeadlights = isNight || weatherState === 'NEBBIA' || weatherState === 'TEMPORALE';
    _headlightMat.emissiveIntensity = needHeadlights ? 1.35 : 0.05;

    const timeSec = performance.now() * 0.001;
    // Dynamic Traffic Density LOD + Circular Spawner Guarantee for Valverde & Pietralta (#183, #218)
    const aiCivilian = [];
    const nearValverde = playerPos && Math.hypot(playerPos.x, playerPos.z + 880) < 185;
    const nearPietralta = playerPos && Math.hypot(playerPos.x - 940, playerPos.z) < 185;

    for (const v of this.vehicles) {
      if (v.route && v.route.isWantedAmbulance) {
        const showAmb = wantedLevel >= 2;
        v.lodActive = showAmb;
        v.root.visible = showAmb;
        v.sirenOn = showAmb;
        continue;
      }
      if (v.ai && v.type !== 'polizia' && v !== playerVehicle) {
        const dSq = playerPos ? ((v.x - playerPos.x) ** 2 + (v.z - playerPos.z) ** 2) : 0;
        // Prioritize Valverde & Pietralta local town cars whenever player approaches those towns (#218)
        let score = dSq;
        if (nearValverde && v.route?.isTown === 'Valverde') score *= 0.05;
        if (nearPietralta && v.route?.isTown === 'Pietralta') score *= 0.05;
        aiCivilian.push({ v, dSq: score });
      } else {
        v.lodActive = v.state !== 'crashing';
        if (v.state !== 'crashing') v.root.visible = true;
      }
    }
    aiCivilian.sort((a, b) => a.dSq - b.dSq);
    const activeBudget = Math.max(this.maxTraffic, (nearValverde || nearPietralta) ? 12 : this.maxTraffic);
    for (let i = 0; i < aiCivilian.length; i++) {
      const active = i < activeBudget;
      aiCivilian[i].v.lodActive = active;
      aiCivilian[i].v.root.visible = active;
    }

    for (const v of this.vehicles) {
      // Handle crashed Jet 15s respawn back on Airport apron!
      if (v.state === 'crashing') {
        v.respawnTimer -= dt;
        if (v.respawnTimer <= 0) {
          v.state = 'active';
          v.hp = v.maxHp || 100;
          v.x = v.homePos.x;
          v.z = v.homePos.z;
          v.y = getSurfaceHeight(v.homePos.x, v.homePos.z);
          v.heading = v.homePos.heading;
          v.speed = 0; v.vx = 0; v.vy = 0; v.vz = 0;
          v.airborne = false; v.flightPitch = 0; v.flightRoll = 0; v.rollVel = 0;
          v.hitCooldownMap.clear();
          v.lodActive = true;
          v.root.visible = true;
          v.root.position.set(v.x, v.y, v.z);
          v.root.rotation.set(0, v.heading, 0);
        }
        continue;
      }
      if (!v.lodActive) continue;

      v.hornCd = Math.max(0, v.hornCd - dt);
      v.braking = false;
      v.isDrifting = false;
      v.slipAngle = 0;

      // Anchor headlight cones forward & suppress in daylight / airborne / steep uphill ramps!
      const showCones = needHeadlights && !v.airborne && (v.surfacePitch < 0.14);
      const coneLenScale = v.surfacePitch > 0.05 ? THREE.MathUtils.clamp(1.0 - (v.surfacePitch - 0.05) * 6.5, 0.35, 1.0) : 1.0;
      for (const c of v.cones) {
        c.visible = showCones;
        c.scale.set(1, 1, coneLenScale);
      }

      // Crisp, controlled red/blue emergency strobe intensity (<= 1.6 so Bloom NEVER whites out car!)
      if (v.strobes) {
        const active = v.sirenOn || (v.type === 'polizia' && wantedLevel > 0);
        const blink = Math.sin(time * 2.2) > 0;
        v.strobes.matL.emissiveIntensity = active ? (blink ? 1.55 : 0.14) : 0.1;
        v.strobes.matR.emissiveIntensity = active ? (!blink ? 1.55 : 0.14) : 0.1;
      }

      const fx = -Math.sin(v.heading);
      const fz = -Math.cos(v.heading);
      const rx = Math.cos(v.heading);
      const rz = -Math.sin(v.heading);

      if (v === playerVehicle) {
        if (v.driverMesh) v.driverMesh.visible = true;
        if (v.spec.isAircraft) {
          this._updateJetFlight(v, dt, input, timeSec);
        } else if (v.spec.isBoat) {
          this._updateBoatPhysics(v, dt, input, timeSec);
        } else {
          const gasIn = input.forward ? 1 : 0;
          const brakeIn = input.backward ? 1 : 0;
          const steerIn = (input.left ? 1 : 0) - (input.right ? 1 : 0);
          const handbrake = input.jump;

          let vFwd = v.vx * fx + v.vz * fz;
          let vLat = v.vx * rx + v.vz * rz;

          let accelCmd = 0;
          if (gasIn > 0) {
            v.reverseWait = 0;
            if (vFwd < -0.5) {
              v.braking = true;
              vFwd = Math.min(0, vFwd + v.spec.brakePower * dt);
            } else {
              // Progressive 5-gear torque curve (M1:7.8 -> M2:6.2 -> M3:4.8 -> M4:3.4 -> M5:2.1 m/s²)
              const kmh = Math.max(0, vFwd * 3.6);
              const torqueScale = v.spec.accel / 20.5;
              let gearAccel = 7.8;
              if (kmh >= 138) gearAccel = 2.1;
              else if (kmh >= 102) gearAccel = 3.4;
              else if (kmh >= 64) gearAccel = 4.8;
              else if (kmh >= 32) gearAccel = 6.2;
              const effAccel = gearAccel * torqueScale * (1.0 - wetness * 0.12);
              vFwd = Math.min(v.spec.maxSpeed, vFwd + effAccel * dt);
              accelCmd = 1;
            }
          } else if (brakeIn > 0) {
            if (vFwd > 0.65) {
              v.braking = true;
              const wetBrakeMult = 1.0 - wetness * 0.25;
              vFwd = Math.max(0, vFwd - v.spec.brakePower * wetBrakeMult * dt);
              v.reverseWait = 0.25;
              accelCmd = -1;
            } else {
              if (v.reverseWait > 0) {
                v.reverseWait -= dt;
                vFwd *= Math.pow(0.05, dt);
                v.braking = true;
              } else {
                vFwd = Math.max(-v.spec.maxSpeed * 0.36, vFwd - 7.2 * dt);
                accelCmd = -0.6;
              }
            }
          } else {
            v.reverseWait = 0;
            vFwd *= Math.pow(0.68, dt);
            if (Math.abs(vFwd) < 0.08) vFwd = 0;
          }

          // Quadratic aerodynamic drag for natural high-speed build-up
          vFwd -= 0.00058 * vFwd * Math.abs(vFwd) * dt;

          if (handbrake) {
            v.braking = true;
            vFwd *= Math.pow(0.32, dt);
          }

          const absSpd = Math.abs(vFwd);
          const speedNorm = Math.min(1, absSpd / 34);
          const maxSteerAngle = THREE.MathUtils.lerp(0.66, 0.25, speedNorm) * (handbrake ? 1.22 : 1.0);
          const steerSmooth = steerIn !== 0 ? 7.5 : 10.5;
          v.steer += (steerIn * maxSteerAngle - v.steer) * Math.min(1, dt * steerSmooth);

          const speedSign = vFwd >= -0.1 ? 1 : -1;
          const turnFactor = Math.min(1, absSpd / 4.0);
          const yawRate = v.steer * v.spec.turnRate * turnFactor * (handbrake ? 1.36 : 1.0) * speedSign;
          v.heading += yawRate * dt;

          const wetGrip = v.spec.grip * (1.0 - wetness * 0.42) * (handbrake ? 0.30 : 1.0);
          vLat += vFwd * yawRate * 0.15 * dt;
          vLat *= Math.exp(-wetGrip * dt);

          const nfx = -Math.sin(v.heading), nfz = -Math.cos(v.heading);
          const nrx = Math.cos(v.heading), nrz = -Math.sin(v.heading);
          v.vx = nfx * vFwd + nrx * vLat;
          v.vz = nfz * vFwd + nrz * vLat;
          v.speed = vFwd;
          v.slipAngle = absSpd > 3.5 ? Math.atan2(Math.abs(vLat), absSpd) : 0;

          v.x += v.vx * dt;
          v.z += v.vz * dt;

          const wallImpact = this._resolveVehicleWorldSolid(v);
          if (wallImpact > 3.5) {
            const norm = Math.min(1, wallImpact / 20);
            this.lastImpactIntensity = Math.max(this.lastImpactIntensity, norm);
            this.sound?.playCrash(norm);
          }

          // Surface grip/drag feedback (water drag 0.35 if driven into sea + gentle shore pushback)
          const surf = getSurfaceType(v.x, v.z);
          if (surf === 'water') {
            v.vx *= Math.pow(0.35, dt);
            v.vz *= Math.pow(0.35, dt);
            v.speed *= Math.pow(0.35, dt);
          } else if (surf === 'sand' && v.type !== 'fuoristrada') {
            v.vx *= Math.pow(0.84, dt);
            v.vz *= Math.pow(0.84, dt);
          }

          // Check City Toll / Dogana closed barrier smash-through (#222)
          if (this.world.tollGates) {
            for (const tg of this.world.tollGates) {
              const isOpen = tg.smashedTimer > 0 || tg.paidUntil > timeSec;
              if (isOpen) continue;
              const d = Math.hypot(v.x - tg.x, v.z - tg.z);
              if (d < 4.5 && Math.abs(v.speed) > 4.2) {
                tg.smashedTimer = 14.0;
                v.vx *= 0.72; v.vz *= 0.72; v.speed *= 0.72;
                this._emitSparks(v.x, v.y + 1.0, v.z, 10);
                this.sound?.playCrash(0.65);
                if (this.onTollSmash) this.onTollSmash(tg);
              }
            }
          }

          const leanMult = v.spec.isScooter ? 2.4 : 1.0;
          const targetRoll = THREE.MathUtils.clamp(-v.steer * Math.min(1, absSpd / 18) * (1800 / v.spec.mass) * 0.16 * leanMult, v.spec.isScooter ? -0.42 : -0.18, v.spec.isScooter ? 0.42 : 0.18);
          const wheelieBoost = (v.spec.isScooter && accelCmd > 0 && absSpd < 10) ? -0.16 : 0;
          const targetPitch = THREE.MathUtils.clamp(-accelCmd * 0.048 + wheelieBoost + (v.braking ? 0.062 : 0), -0.18, 0.085);
          v.roll += (targetRoll - v.roll) * Math.min(1, dt * 8.5);
          v.pitch += (targetPitch - v.pitch) * Math.min(1, dt * 8.5);

          const hardBrake = v.braking && absSpd > 9.7; // > 35 km/h
          v.isDrifting = (handbrake && absSpd > 6.5) || v.slipAngle > 0.18 || hardBrake;
          if (v.isDrifting) {
            v.skidTimer += dt;
            if (v.skidTimer > 0.055) {
              v.skidTimer = 0;
              this._dropSkid(v);
            }
            v.smokeTimer += dt;
            if (v.smokeTimer > 0.065) {
              v.smokeTimer = 0;
              this._emitTireSmoke(v);
            }
          }
          this._updateGearbox(v);
        }
      } else if (v.ai) {
        if (v.type === 'polizia') {
          this._updatePoliceAI(v, dt, playerPos, playerVehicle, wantedLevel, npcs);
        } else {
          this._updateTrafficVehicle(v, dt, playerVehicle ? null : playerPos, npcs, playerPos);
        }
      } else {
        if (v.driverMesh) v.driverMesh.visible = false;
        v.vx *= Math.exp(-3.6 * dt);
        v.vz *= Math.exp(-3.6 * dt);
        if (Math.hypot(v.vx, v.vz) > 0.06) {
          v.x += v.vx * dt;
          v.z += v.vz * dt;
          v.speed = v.vx * fx + v.vz * fz;
          this._resolveVehicleWorldSolid(v);
        } else {
          v.vx = 0; v.vz = 0; v.speed = 0;
        }
      }

      // Crisp brake-light intensification ONLY when actively braking while moving (#39)
      const activeBrakeLight = v.braking && Math.abs(v.speed) > 1.0;
      v.taillightMat.emissiveIntensity = activeBrakeLight ? 1.45 : (needHeadlights ? 0.45 : 0.06);
    }

    this._resolveVehicleToVehicleCollisions(playerVehicle);

    // 4-Wheel Surface Height, Pitch & Roll Alignment + Smooth Ramp Stability
    for (const v of this.vehicles) {
      if (!v.lodActive || v.state === 'crashing') continue;

      if (v.spec.isBoat) {
        if (v !== playerVehicle) {
          v.y = THREE.MathUtils.lerp(v.y, waterHeight(v.x, v.z, timeSec) - 0.14, Math.min(1, dt * 5));
        }
        v.root.position.set(v.x, v.y, v.z);
        v.root.rotation.order = 'YXZ';
        v.root.rotation.y = v.heading;
        v.root.rotation.x = v.surfacePitch;
        v.root.rotation.z = v.surfaceRoll;
        continue;
      }

      if (v.spec.isAircraft && v.airborne) {
        v.root.position.set(v.x, v.y, v.z);
        v.root.rotation.order = 'YXZ';
        v.root.rotation.y = v.heading;
        v.root.rotation.x = v.flightPitch;
        v.root.rotation.z = v.flightRoll;
        v.bodyGroup.position.y = 0;
        v.bodyGroup.rotation.set(0, 0, 0);
        if (v.contactShadow) v.contactShadow.visible = false;
        continue;
      }
      if (v.contactShadow) v.contactShadow.visible = true;

      const fwdX = -Math.sin(v.heading);
      const fwdZ = -Math.cos(v.heading);
      const rightX = Math.cos(v.heading);
      const rightZ = -Math.sin(v.heading);

      const halfW = v.spec.width * 0.44;
      const halfL = v.spec.length * 0.34;
      const yFL = getSurfaceHeight(v.x + fwdX * halfL - rightX * halfW, v.z + fwdZ * halfL - rightZ * halfW);
      const yFR = getSurfaceHeight(v.x + fwdX * halfL + rightX * halfW, v.z + fwdZ * halfL + rightZ * halfW);
      const yRL = getSurfaceHeight(v.x - fwdX * halfL - rightX * halfW, v.z - fwdZ * halfL - rightZ * halfW);
      const yRR = getSurfaceHeight(v.x - fwdX * halfL + rightX * halfW, v.z - fwdZ * halfL + rightZ * halfW);
      const yCenter = getSurfaceHeight(v.x, v.z);

      const avgY = (yFL + yFR + yRL + yRR) * 0.25;
      const maxCornerY = Math.max(yFL, yFR, yRL, yRR);
      // Clamp sudden shoulder height spikes so angled ramp entries NEVER tip sideways!
      const clampedMax = Math.min(maxCornerY, yCenter + 0.32);
      const groundY = Math.max(avgY, yCenter, clampedMax - 0.14);

      if (v.y > groundY + 0.16 || v.vy > 0.2) {
        v.vy -= 19.5 * dt;
        v.y += v.vy * dt;
        if (v.y <= groundY) {
          const landSpeed = Math.abs(v.vy);
          v.y = groundY;
          v.vy = 0;
          v.suspVel -= Math.min(2.2, landSpeed * 0.24);
          if (v === playerVehicle && landSpeed > 6.0) {
            this.sound?.playCrash(Math.min(0.6, landSpeed * 0.055));
          }
        }
      } else {
        v.y = groundY > v.y
          ? THREE.MathUtils.lerp(v.y, groundY, Math.min(1, 1 - Math.exp(-30 * dt)))
          : THREE.MathUtils.lerp(v.y, groundY, Math.min(1, 1 - Math.exp(-20 * dt)));
        v.vy = 0;
      }

      const frontAvg = (yFL + yFR) * 0.5;
      const rearAvg = (yRL + yRR) * 0.5;
      const leftAvg = (yFL + yRL) * 0.5;
      const rightAvg = (yFR + yRR) * 0.5;
      const targetSlopePitch = THREE.MathUtils.clamp(Math.atan2(frontAvg - rearAvg, 2 * halfL), -0.38, 0.38);
      const targetSlopeRoll = THREE.MathUtils.clamp(Math.atan2(rightAvg - leftAvg, 2 * halfW), -0.26, 0.26);
      const orientAlpha = Math.min(1, 1 - Math.exp(-10 * dt));
      v.surfacePitch += (targetSlopePitch - v.surfacePitch) * orientAlpha;
      v.surfaceRoll += (targetSlopeRoll - v.surfaceRoll) * orientAlpha;

      const springForce = -v.suspOffset * v.spec.suspensionStiff - v.suspVel * 7.2;
      v.suspVel += springForce * dt;
      v.suspOffset = THREE.MathUtils.clamp(v.suspOffset + v.suspVel * dt, -0.18, 0.18);

      v.root.position.set(v.x, v.y, v.z);
      v.root.rotation.order = 'YXZ';
      v.root.rotation.y = v.heading;
      v.root.rotation.x = v.surfacePitch;
      v.root.rotation.z = v.surfaceRoll;

      v.bodyGroup.position.y = v.suspOffset;
      v.bodyGroup.rotation.x = v.pitch;
      v.bodyGroup.rotation.z = v.roll;

      const wheelSpinDelta = (v.speed * dt) / 0.43;
      for (const w of v.wheels) w.rotation.x -= wheelSpinDelta;
      for (const p of v.frontPivots) p.rotation.y = v.steer * 0.92;
    }

    // 3D Collision Sparks
    for (const sp of this.sparks) {
      if (sp.ttl > 0) {
        sp.ttl -= dt;
        sp.vy -= 16 * dt;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        if (sp.ttl <= 0) sp.mesh.visible = false;
      }
    }

    // Rear Tire Drift / Brake / Impact Smoke Particles
    for (const p of this.smokePuffs) {
      if (p.ttl > 0) {
        p.ttl -= dt;
        if (p.ttl <= 0) {
          p.spr.visible = false;
        } else {
          p.spr.position.x += p.vx * dt;
          p.spr.position.y += p.vy * dt;
          p.spr.position.z += p.vz * dt;
          const life = p.ttl / p.maxTtl;
          const curSize = p.size * (1.0 + (1.0 - life) * 1.45);
          p.spr.scale.set(curSize, curSize, 1);
          p.mat.opacity = 0.36 * life;
        }
      }
    }

    // Jet Crash Explosion Fire & Dark Smoke Particles + 0.18s PointLight Flash
    for (const ep of this.explosionParticles) {
      if (ep.ttl > 0) {
        ep.ttl -= dt;
        if (ep.ttl <= 0) {
          ep.mesh.visible = false;
        } else {
          ep.mesh.position.x += ep.vx * dt;
          ep.mesh.position.y += ep.vy * dt;
          ep.mesh.position.z += ep.vz * dt;
          ep.vx *= Math.exp(-1.8 * dt);
          ep.vz *= Math.exp(-1.8 * dt);
          if (ep.kind === 'fire') ep.vy -= 4.5 * dt;
          const life = ep.ttl / ep.maxTtl;
          const s = ep.baseScale * (ep.kind === 'fire' ? (0.4 + life * 1.2) : (1.0 + (1.0 - life) * 1.9));
          ep.mesh.scale.setScalar(s);
          ep.mat.opacity = (ep.kind === 'fire' ? 0.95 : 0.78) * life;
        }
      }
    }
    if (this.explosionFlashTimer > 0 && this.explosionFlashLight) {
      this.explosionFlashTimer -= dt;
      this.explosionFlashLight.intensity = Math.max(0, (this.explosionFlashTimer / 0.18) * 18.0);
    }

    // Update lateral boat bow spray particles (#101)
    for (const p of this.bowSprays) {
      if (p.ttl > 0) {
        p.ttl -= dt;
        if (p.ttl <= 0) {
          p.mesh.visible = false;
        } else {
          p.vy -= 8.5 * dt;
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y += p.vy * dt;
          p.mesh.position.z += p.vz * dt;
          const life = p.ttl / p.maxTtl;
          p.mesh.scale.setScalar(0.5 + (1 - life) * 0.9);
        }
      }
    }
  }
}
