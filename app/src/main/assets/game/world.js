import * as THREE from 'three';
import {
  buildCoastAndAirport,
  buildHighMountainViaducts,
  TrafficLightSystem
} from './world_landmarks.js';

// Smooth cosine ramp helper [0..1]
function cosineRamp(t) {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return 0.5 - 0.5 * Math.cos(c * Math.PI);
}

// Elevated Bridge deck height (East Twin-Mountain Cable-Stayed Viaduct & North Arch Viaduct)
export function getBridgeElevation(x, z) {
  // 1. East High Cable-Stayed Bridge (A4 Est -> Pietralta, peak y = 28m above datum / 42m above canyon!)
  if (x >= 345 && x <= 825 && Math.abs(z) <= 13.2) {
    if (x < 465) return 28 * cosineRamp((x - 345) / 120);
    if (x <= 705) return 28;
    return 28 * cosineRamp((825 - x) / 120);
  }
  // 2. North Elevated Arch Viaduct (A1 Nord -> Valverde, peak y = 22m above datum / 32m above valley!)
  if (z <= -345 && z >= -775 && Math.abs(x) <= 13.2) {
    if (z > -465) return 22 * cosineRamp((-345 - z) / 120);
    if (z >= -655) return 22;
    return 22 * cosineRamp((z + 775) / 120);
  }
  return null;
}

// Pure ground elevation (cities flat at y=0, coastal airport flat at y=0, twin mountains, deep canyons, beach -> sea)
export function getGroundHeight(x, z) {
  // South Ocean & sloping sandy beach (z > 635)
  if (z > 635) {
    const seaT = THREE.MathUtils.clamp((z - 635) / 48, 0, 1);
    return THREE.MathUtils.lerp(0, -3.2, seaT);
  }

  let flatFactor = 1.0;

  // 1. Metropoli 10x10 expanded footprint (-352..352) with clean margin so hills NEVER touch roads
  const dMetro = Math.max(Math.abs(x) - 352, Math.abs(z) - 352);
  if (dMetro < 65) {
    flatFactor = Math.min(flatFactor, THREE.MathUtils.smoothstep(dMetro, 0, 65));
  }

  // 2. Coastal Airport & Waterfront Promenade plateau (x: -410..360, z: 345..635)
  const dAir = Math.max(Math.abs(x + 25) - 385, Math.abs(z - 490) - 148);
  if (dAir < 55) {
    flatFactor = Math.min(flatFactor, THREE.MathUtils.smoothstep(dAir, 0, 55));
  }

  // 3. Valverde expanded North countryside town around (0, -880)
  const dValv = Math.max(Math.abs(x) - 148, Math.abs(z + 880) - 148);
  if (dValv < 58) {
    flatFactor = Math.min(flatFactor, THREE.MathUtils.smoothstep(dValv, 0, 58));
  }

  // 4. Pietralta expanded East countryside town around (940, 0)
  const dPiet = Math.max(Math.abs(x - 940) - 148, Math.abs(z) - 148);
  if (dPiet < 58) {
    flatFactor = Math.min(flatFactor, THREE.MathUtils.smoothstep(dPiet, 0, 58));
  }

  // 5. Southern Coastal Highway corridor (x = -66, z = 320..470)
  if (z >= 315 && z <= 475) {
    const dSC = Math.abs(x + 66) - 24;
    if (dSC < 36) flatFactor = Math.min(flatFactor, THREE.MathUtils.smoothstep(dSC, 0, 36));
  }

  // Base rolling Italian countryside hills
  const h1 = Math.sin(x * 0.0068) * Math.cos(z * 0.0068) * 24;
  const h2 = Math.sin(x * 0.015 + 1.2) * Math.sin(z * 0.013 - 0.6) * 10;
  const h3 = Math.cos((x + z) * 0.0042) * 13 + 10;
  let y = Math.max(0, (h1 + h2 + h3) * flatFactor);

  // TWIN DRAMATIC MOUNTAINS flanking the East Cable-Stayed Viaduct (x ~ 585, z ~ ±138)
  const dMtEN = Math.hypot((x - 585) / 135, (z + 142) / 96);
  if (dMtEN < 1.25) y += Math.pow(Math.max(0, 1 - dMtEN / 1.25), 1.65) * 92;

  const dMtES = Math.hypot((x - 585) / 135, (z - 142) / 96);
  if (dMtES < 1.25) y += Math.pow(Math.max(0, 1 - dMtES / 1.25), 1.65) * 86;

  // Deep scenic River Canyon carved right under the East High Bridge (x: 420..750, |z| < 74)
  if (x > 410 && x < 760 && Math.abs(z) < 82) {
    const cx = 1 - Math.abs(x - 585) / 175;
    const cz = 1 - Math.abs(z) / 82;
    if (cx > 0 && cz > 0) {
      const canyonMask = cosineRamp(cx * 1.45) * cosineRamp(cz * 1.35);
      y = THREE.MathUtils.lerp(y, -13.5, canyonMask);
    }
  }

  // TWIN NORTHERN HILLS flanking the North Arch Viaduct (x ~ ±140, z ~ -560)
  const dMtNW = Math.hypot((x + 145) / 100, (z + 560) / 130);
  if (dMtNW < 1.25) y += Math.pow(Math.max(0, 1 - dMtNW / 1.25), 1.65) * 68;

  const dMtNE = Math.hypot((x - 145) / 100, (z + 560) / 130);
  if (dMtNE < 1.25) y += Math.pow(Math.max(0, 1 - dMtNE / 1.25), 1.65) * 64;

  // Deep valley carved under the North Arch Viaduct (z: -410..-710, |x| < 74)
  if (z < -405 && z > -715 && Math.abs(x) < 76) {
    const cz = 1 - Math.abs(z + 560) / 155;
    const cx = 1 - Math.abs(x) / 76;
    if (cx > 0 && cz > 0) {
      const valMask = cosineRamp(cz * 1.45) * cosineRamp(cx * 1.35);
      y = THREE.MathUtils.lerp(y, -10.0, valMask);
    }
  }

  // Smoothly taper everything to sea level near the south coast (z: 590..635)
  if (z > 580) {
    const coastFlatten = THREE.MathUtils.smoothstep(z, 580, 635);
    y *= (1 - coastFlatten);
  }

  return y;
}

// Single authoritative surface height (prioritizes bridge/ramp deck over terrain underneath)
export function getSurfaceHeight(x, z) {
  const gY = getGroundHeight(x, z);
  const bY = getBridgeElevation(x, z);
  if (bY !== null) return Math.max(gY, bY);
  return gY;
}

export function getTerrainHeight(x, z) {
  return getSurfaceHeight(x, z);
}

const _nTmp = new THREE.Vector3();
export function getTerrainNormal(x, z, out = _nTmp) {
  const e = 1.4;
  const hL = getTerrainHeight(x - e, z);
  const hR = getTerrainHeight(x + e, z);
  const hD = getTerrainHeight(x, z - e);
  const hU = getTerrainHeight(x, z + e);
  return out.set(hL - hR, 2 * e, hD - hU).normalize();
}

// Short crisp zone names (max 14 chars, zero "..." truncation under minimap!)
export function getZoneName(x, z) {
  if (z > 640) return 'Costa Sud';
  if (z >= 420 && z <= 640 && x >= -370 && x <= 320) return 'Aeroporto';
  if (Math.abs(x) <= 345 && Math.abs(z) <= 345) {
    const r = Math.hypot(x, z);
    if (r <= 125) return 'Metropoli';
    if (r <= 250) return 'Centro Nord';
    return 'Periferia';
  }
  if (Math.abs(x) <= 165 && Math.abs(z + 880) <= 165) return 'Valverde';
  if (Math.abs(x - 940) <= 165 && Math.abs(z) <= 165) return 'Pietralta';
  if (x >= 345 && x <= 825 && Math.abs(z) <= 28) return 'Viadotto A4';
  if (z <= -345 && z >= -775 && Math.abs(x) <= 28) return 'Viadotto A1';
  if (Math.abs(x + 66) <= 28 && z > 335 && z < 450) return 'Costiera';
  return 'Colline';
}

// --- PROCEDURAL HIGH-DETAIL TEXTURES ---

function makeAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#232831';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) {
    const v = 24 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(42, 42);
  return tex;
}

function makeSidewalkTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9aa3b2';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  for (let i = 0; i < 1500; i++) {
    const v = 132 + Math.floor(Math.random() * 36);
    ctx.fillStyle = `rgba(${v},${v + 3},${v + 6},0.28)`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Tempered-glass corporate skyscraper facade texture
function makeTemperedGlassTexture(tintA = '#0f3d5e', tintB = '#1d6f96') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 256, 512);
  grad.addColorStop(0, tintA);
  grad.addColorStop(0.5, tintB);
  grad.addColorStop(1, '#0b253a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Diagonal sky-reflection sheen bands
  ctx.fillStyle = 'rgba(186, 230, 253, 0.16)';
  ctx.beginPath();
  ctx.moveTo(0, 90); ctx.lineTo(256, 0); ctx.lineTo(256, 75); ctx.lineTo(0, 165);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, 340); ctx.lineTo(256, 220); ctx.lineTo(256, 290); ctx.lineTo(0, 410);
  ctx.fill();

  // Horizontal steel floor spandrels + lit executive offices
  for (let y = 0; y < 512; y += 32) {
    ctx.fillStyle = '#0b1322';
    ctx.fillRect(0, y, 256, 5);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.fillRect(0, y + 5, 256, 2);
    for (let x = 0; x < 256; x += 32) {
      if (Math.random() > 0.62) {
        ctx.fillStyle = 'rgba(224, 242, 254, 0.28)';
        ctx.fillRect(x + 3, y + 8, 26, 21);
      }
      ctx.fillStyle = 'rgba(15, 23, 42, 0.62)';
      ctx.fillRect(x, y, 3, 32);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Deterministic hash helper for varied building windows
function facadeHash(seed, r, c) {
  const n = Math.sin(seed * 127.1 + r * 311.7 + c * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

// Architectural concrete facade texture with 55% dark, warm/cool lit windows & distinct ground-floor storefronts
function makeConcreteFacadeTexture(baseHex = '#9ca3af', rows = 6, cols = 4, seed = 1) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1800; i++) {
    const shade = (i % 2 === 0) ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
    ctx.fillStyle = shade;
    ctx.fillRect(facadeHash(seed, i, 1) * 256, facadeHash(seed, i, 2) * 256, 3, 3);
  }

  const padX = 14, padY = 12;
  const w = (256 - padX * (cols + 1)) / cols;
  const h = (256 - padY * (rows + 1)) / rows;
  for (let r = 0; r < rows; r++) {
    const ry = padY + r * (h + padY);
    const isGroundFloor = (r === rows - 1);
    ctx.fillStyle = 'rgba(15,23,42,0.22)';
    ctx.fillRect(0, ry - 5, 256, 3);

    if (isGroundFloor) {
      // Distinct architectural ground-floor plinth / shopfront band
      ctx.fillStyle = 'rgba(30, 41, 59, 0.32)';
      ctx.fillRect(0, ry - 4, 256, 256 - ry + 4);
    }

    for (let col = 0; col < cols; col++) {
      const rx = padX + col * (w + padX);
      const roll = facadeHash(seed, r, col);
      let winCol = '#1b2434'; // ~55% dark unlit windows
      if (isGroundFloor) {
        winCol = roll > 0.35 ? '#ffd28a' : '#263348';
      } else if (roll > 0.72) {
        winCol = '#ffd28a'; // warm lit interior
      } else if (roll > 0.56) {
        winCol = '#cfe6ff'; // cool lit office/apartment
      }

      ctx.fillStyle = '#334155';
      ctx.fillRect(rx - 2, ry - 2, w + 4, h + 4);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(rx - 3, ry + h + 1, w + 6, 3);
      ctx.fillStyle = winCol;
      ctx.fillRect(rx, ry, w, h);
      ctx.fillStyle = 'rgba(15,23,42,0.45)';
      ctx.fillRect(rx + w * 0.48, ry, 2, h);
      ctx.fillRect(rx, ry + h * 0.52, w, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Auto-scaling sign texture with guaranteed 10% horizontal padding so text NEVER crops!
function makeSignTexture(text, bgHex = '#0f172a', fgHex = '#f59e0b', borderHex = '#38bdf8') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 7;
  ctx.strokeRect(7, 7, 498, 114);
  ctx.fillStyle = fgHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Auto-scale font size to fit strictly inside 80% width (10% padding each side)
  const maxWidth = 512 * 0.80;
  let fontSize = 38;
  ctx.font = `bold ${fontSize}px sans-serif`;
  while (ctx.measureText(text).width > maxWidth && fontSize > 16) {
    fontSize -= 2;
    ctx.font = `bold ${fontSize}px sans-serif`;
  }
  ctx.fillText(text, 256, 65);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class OpenWorld {
  constructor(scene, weather) {
    this.scene = scene;
    this.weather = weather;
    this.colliders = [];
    this.spatialCellSize = 26;
    this.staticCircleGrid = new Map();
    this.staticBoxGrid = new Map();
    this.buildings = [];
    this.slidingDoors = [];
    this.trashPoints = [];
    this.gpsTarget = null;

    // Shared facade texture caches so High-Poly city renders smoothly on mobile GPUs
    this._glassTexA = makeTemperedGlassTexture('#0d3b66', '#1e78a8');
    this._glassTexB = makeTemperedGlassTexture('#13293d', '#2a6f97');
    this._concTextures = [
      makeConcreteFacadeTexture('#9ca3af', 6, 4, 1),
      makeConcreteFacadeTexture('#b4a99a', 6, 4, 2),
      makeConcreteFacadeTexture('#8d99ae', 5, 4, 3),
      makeConcreteFacadeTexture('#a89f91', 5, 3, 4),
      makeConcreteFacadeTexture('#cbd5e1', 6, 4, 5),
      makeConcreteFacadeTexture('#94a3b8', 3, 3, 6)
    ];

    this._buildTerrain();
    this._buildRoadsAndSidewalks();
    this._buildCitiesAndBuildings();

    // Build High Mountain Cable-Stayed & Arch Viaducts
    buildHighMountainViaducts(
      this.scene,
      this.weather,
      getBridgeElevation,
      getGroundHeight,
      (a, b, c, d, tag) => this._registerStaticBox(a, b, c, d, tag)
    );

    // Build 3D Mediterranean Coastline & Large Coastal International Airport
    this.coastAnim = buildCoastAndAirport(
      this,
      this.scene,
      this.weather,
      (cfg) => this._addBuilding(cfg),
      (a, b, c, d, tag) => this._registerStaticBox(a, b, c, d, tag),
      (x, z, r, tag) => this._registerStaticCircle(x, z, r, tag)
    );

    // Synchronized 3D Traffic Lights at Metropoli intersections
    this.trafficLights = new TrafficLightSystem(
      this.scene,
      (x, z, r, tag) => this._registerStaticCircle(x, z, r, tag)
    );

    this._buildInstancedEnvironment();
    this._buildGpsBeacon();
  }

  _cellKey(cx, cz) {
    return `${cx},${cz}`;
  }

  _registerStaticBox(minX, maxX, minZ, maxZ, tag = 'wall') {
    const box = { minX, maxX, minZ, maxZ, tag };
    this.colliders.push(box);
    const cs = this.spatialCellSize;
    const x0 = Math.floor(minX / cs), x1 = Math.floor(maxX / cs);
    const z0 = Math.floor(minZ / cs), z1 = Math.floor(maxZ / cs);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const k = this._cellKey(cx, cz);
        let arr = this.staticBoxGrid.get(k);
        if (!arr) { arr = []; this.staticBoxGrid.set(k, arr); }
        arr.push(box);
      }
    }
  }

  _registerStaticCircle(x, z, r, tag = 'prop') {
    const obj = { x, z, r, tag };
    const cs = this.spatialCellSize;
    const x0 = Math.floor((x - r) / cs), x1 = Math.floor((x + r) / cs);
    const z0 = Math.floor((z - r) / cs), z1 = Math.floor((z + r) / cs);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const k = this._cellKey(cx, cz);
        let arr = this.staticCircleGrid.get(k);
        if (!arr) { arr = []; this.staticCircleGrid.set(k, arr); }
        arr.push(obj);
      }
    }
  }

  _buildTerrain() {
    const size = 2600;
    const segs = 180; // Higher resolution mesh for crisp canyon/mountain/city transitions
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const col = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getGroundHeight(x, z);
      pos.setY(i, y);

      if (z > 625) {
        col.setHex(0xd6be8f); // warm coastal sand
      } else if (y < -4) {
        col.setHex(0x475569); // rocky canyon gorge walls
      } else if (y <= 0.15) {
        col.setHex(0x364438); // flat urban park/turf
      } else if (y < 22) {
        col.setHex(0x3f6e3a); // lush green hills
      } else if (y < 52) {
        col.setHex(0x5b6b4c); // mountain slopes
      } else {
        col.setHex(0x787e85); // rocky high mountain peaks
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.04
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  _buildRoadsAndSidewalks() {
    const asphaltTex = makeAsphaltTexture();
    const roadMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      color: 0xd8dde6,
      roughness: 0.88,
      metalness: 0.04
    });
    this.weather.registerRoadMaterial(roadMat);

    const lineMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const yellowLineMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const sidewalkTex = makeSidewalkTexture();
    const sidewalkMat = new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.82, metalness: 0.04 });
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.74, metalness: 0.1 });

    const addRoad = (x, z, w, l, horizontal) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, l), roadMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.03, z);
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      const dash = new THREE.Mesh(
        new THREE.PlaneGeometry(horizontal ? w : 0.34, horizontal ? 0.34 : l),
        yellowLineMat
      );
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, 0.06, z);
      this.scene.add(dash);
    };

    // 1. EXPANDED METROPOLI 10x10 BLOCKS (11 roads N-S + 11 roads E-W from -330 to +330)
    for (let i = -5; i <= 5; i++) {
      const p = i * 66;
      addRoad(p, 0, 14, 676, false);
      addRoad(0, p, 676, 14, true);
    }

    // Continuous Raised Sidewalks (+22cm) with crisp beveled stone curb rims on ALL 100 blocks!
    const metroBlocks = [-297, -231, -165, -99, -33, 33, 99, 165, 231, 297];
    const padGeo = new THREE.BoxGeometry(51.4, 0.24, 51.4);
    const curbGeo = new THREE.BoxGeometry(52.1, 0.18, 52.1);
    const padInst = new THREE.InstancedMesh(padGeo, sidewalkMat, metroBlocks.length * metroBlocks.length);
    const curbInst = new THREE.InstancedMesh(curbGeo, curbMat, metroBlocks.length * metroBlocks.length);
    padInst.receiveShadow = true;
    curbInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (const bx of metroBlocks) {
      for (const bz of metroBlocks) {
        dummy.position.set(bx, 0.11, bz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        padInst.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(bx, 0.09, bz);
        dummy.updateMatrix();
        curbInst.setMatrixAt(idx, dummy.matrix);
        idx++;
      }
    }
    padInst.instanceMatrix.needsUpdate = true;
    curbInst.instanceMatrix.needsUpdate = true;
    this.scene.add(curbInst, padInst);

    // Outer Metropoli Perimeter Raised Sidewalk & Concrete Retaining Embankment (stops hills/grass blending into road!)
    const addPerimeterStrip = (x, z, w, d) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, d), curbMat);
      strip.position.set(x, 0.21, z);
      strip.receiveShadow = true;
      this.scene.add(strip);
    };
    addPerimeterStrip(-340.5, 0, 6.5, 686); // West embankment
    addPerimeterStrip(340.5, -178, 6.5, 326); // East N of A4
    addPerimeterStrip(340.5, 178, 6.5, 326);  // East S of A4
    addPerimeterStrip(-178, -340.5, 326, 6.5); // North W of A1
    addPerimeterStrip(178, -340.5, 326, 6.5);  // North E of A1
    addPerimeterStrip(-212, 340.5, 258, 6.5);  // South W of Airport Hwy
    addPerimeterStrip(146, 340.5, 390, 6.5);   // South E of Airport Hwy

    // Zebra Crosswalks at Metropoli intersections
    const stripeGeo = new THREE.PlaneGeometry(0.95, 3.2);
    stripeGeo.rotateX(-Math.PI / 2);
    const stripeMatrices = [];
    for (let gx = -264; gx <= 264; gx += 66) {
      for (let gz = -264; gz <= 264; gz += 66) {
        for (let s = -4.5; s <= 4.5; s += 2.25) {
          stripeMatrices.push({ x: gx + s, z: gz + 8.6, rot: 0 });
          stripeMatrices.push({ x: gx + s, z: gz - 8.6, rot: 0 });
          stripeMatrices.push({ x: gx + 8.6, z: gz + s, rot: Math.PI / 2 });
          stripeMatrices.push({ x: gx - 8.6, z: gz + s, rot: Math.PI / 2 });
        }
      }
    }
    const crosswalks = new THREE.InstancedMesh(stripeGeo, lineMat, stripeMatrices.length);
    stripeMatrices.forEach((m, i) => {
      dummy.position.set(m.x, 0.075, m.z);
      dummy.rotation.set(0, m.rot, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      crosswalks.setMatrixAt(i, dummy.matrix);
    });
    crosswalks.instanceMatrix.needsUpdate = true;
    this.scene.add(crosswalks);

    // 2. Southern Coastal Highway connecting Metropoli South (x=-66, z=330) to Coastal Airport (z=465)
    addRoad(-66, 398, 22, 148, false);
    for (const sx of [-75.5, -56.5]) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 140), lineMat);
      s.rotation.x = -Math.PI / 2;
      s.position.set(sx, 0.06, 398);
      this.scene.add(s);
    }

    // 3. Expanded VALVERDE (North Countryside Town centered at 0, -880 — 3x3 blocks + raised sidewalks!)
    for (let i = -1; i <= 1; i++) {
      addRoad(i * 66, -880, 14, 210, false);
      addRoad(0, -880 + i * 66, 210, 14, true);
    }
    addRoad(0, -782, 24, 24, false); // smooth connector from North Viaduct
    for (const bx of [-33, 33, -99, 99]) {
      for (const bz of [-913, -847]) {
        if (Math.abs(bx) === 99 && bz === -847) continue;
        const pad = new THREE.Mesh(new THREE.BoxGeometry(50, 0.24, 50), sidewalkMat);
        pad.position.set(bx, 0.11, bz);
        pad.receiveShadow = true;
        this.scene.add(pad);
      }
    }

    // 4. Expanded PIETRALTA (East Countryside Town centered at 940, 0 — 3x3 blocks + raised sidewalks!)
    for (let i = -1; i <= 1; i++) {
      addRoad(940 + i * 66, 0, 14, 210, false);
      addRoad(940, i * 66, 210, 14, true);
    }
    addRoad(832, 0, 24, 24, true); // smooth connector from East Mountain Bridge
    for (const bx of [907, 973]) {
      for (const bz of [-99, -33, 33, 99]) {
        const pad = new THREE.Mesh(new THREE.BoxGeometry(50, 0.24, 50), sidewalkMat);
        pad.position.set(bx, 0.11, bz);
        pad.receiveShadow = true;
        this.scene.add(pad);
      }
    }

    // Italian green highway overhead signs (cleanly perpendicular to road, auto-scaled text, clear of ramp slopes)
    this._addHighwaySign(0, -342, 0, 'A1 NORD  ↑  VALVERDE');
    this._addHighwaySign(0, -778, Math.PI, 'A1 SUD  ↑  METROPOLI');
    this._addHighwaySign(342, 0, -Math.PI / 2, 'A4 EST  ↑  PIETRALTA');
    this._addHighwaySign(828, 0, Math.PI / 2, 'A4 OVEST  ↑  METROPOLI');
    this._addHighwaySign(-66, 355, Math.PI, '✈ AEROPORTO  ↑  1 KM');
  }

  _addHighwaySign(x, z, rotY, text) {
    const g = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.72, roughness: 0.34 });
    const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 9.8, 10), poleMat);
    pL.position.set(-14.2, 4.9, 0);
    const pR = pL.clone();
    pR.position.set(14.2, 4.9, 0);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(29.0, 0.48, 0.48), poleMat);
    bar.position.set(0, 9.4, 0);

    const signTex = makeSignTexture(text, '#046a38', '#ffffff', '#ffffff');
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(16.2, 3.0, 0.28),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45, emissive: 0x043d20, emissiveIntensity: 0.35 })
    );
    board.position.set(0, 8.7, 0.22);

    g.add(pL, pR, bar, board);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    this.scene.add(g);

    for (const side of [-14.2, 14.2]) {
      const px = x + side * Math.cos(rotY);
      const pz = z - side * Math.sin(rotY);
      this._registerStaticCircle(px, pz, 0.65, 'pole');
    }
  }

  // High-Poly Architectural Building Generator supporting:
  // 'glass_skyscraper' | 'concrete_midrise' | 'concrete_house' | 'glass_terminal' | 'modern'
  _addBuilding({
    id, name, type, city, x, z, w, d, h, color,
    signText, neonColor = '#f59e0b', enterable = true, doorSide = 'S',
    hasElevator = false, style = 'modern', shapeVariant = 0
  }) {
    const group = new THREE.Group();
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.55, roughness: 0.38 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.78, roughness: 0.24 });

    if (style === 'glass_skyscraper' || style === 'glass_terminal') {
      // Tempered-glass corporate skyscraper with reflective curtain walls, metallic fins & stepped crown!
      const glassTex = shapeVariant % 2 === 0 ? this._glassTexA : this._glassTexB;
      const glassMat = new THREE.MeshPhysicalMaterial({
        map: glassTex,
        color: style === 'glass_terminal' ? 0xbae6fd : 0x93c5fd,
        metalness: 0.42,
        roughness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        emissive: new THREE.Color('#0c4a6e'),
        emissiveIntensity: 0.08
      });
      this.weather.registerNightEmissive(glassMat, 0.32);

      // Lower podium + main glass tower + stepped upper crown
      const podiumH = style === 'glass_terminal' ? h : Math.min(12, h * 0.14);
      const podium = new THREE.Mesh(new THREE.BoxGeometry(w, podiumH, d), glassMat);
      podium.position.set(x, podiumH / 2 + 0.2, z);
      podium.castShadow = true;
      podium.receiveShadow = true;
      group.add(podium);

      if (style === 'glass_skyscraper') {
        const midH = h * 0.68;
        const mainTower = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, midH, d * 0.86), glassMat);
        mainTower.position.set(x, podiumH + midH / 2, z);
        mainTower.castShadow = true;
        mainTower.receiveShadow = true;
        group.add(mainTower);

        // Stepped executive upper tier
        const topH = h * 0.22;
        const topTier = new THREE.Mesh(new THREE.BoxGeometry(w * 0.64, topH, d * 0.64), glassMat);
        topTier.position.set(x, podiumH + midH + topH / 2, z);
        topTier.castShadow = true;
        group.add(topTier);

        // Vertical tempered-glass corner steel fins
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const fin = new THREE.Mesh(new THREE.BoxGeometry(0.9, podiumH + midH + 2, 0.9), steelMat);
            fin.position.set(x + sx * (w * 0.43), (podiumH + midH) / 2, z + sz * (d * 0.43));
            group.add(fin);
          }
        }

        // Illuminated corporate crown band + twin communication spires
        const crownMat = new THREE.MeshStandardMaterial({
          color: neonColor,
          emissive: new THREE.Color(neonColor),
          emissiveIntensity: 1.6,
          roughness: 0.2
        });
        const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.66, 1.4, d * 0.66), crownMat);
        crown.position.set(x, podiumH + midH + topH + 0.6, z);
        group.add(crown);

        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.48, 16, 10), steelMat);
        spire.position.set(x, podiumH + midH + topH + 9.2, z);
        group.add(spire);
      }
    } else if (style === 'concrete_midrise') {
      // 5–6 story concrete buildings ("palazzi in cemento") with varied shapes & protruding 3D balconies!
      const tex = this._concTextures[Math.abs(Math.round(x + z + shapeVariant)) % this._concTextures.length];
      const concMat = new THREE.MeshStandardMaterial({
        map: tex,
        color: color || '#d1d5db',
        roughness: 0.76,
        metalness: 0.08
      });
      this.weather.registerNightEmissive(concMat, 0.08);
      const balconyMat = new THREE.MeshStandardMaterial({ color: 0xb8bec8, roughness: 0.82 });
      const railMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.55, roughness: 0.4 });

      if (shapeVariant % 3 === 1) {
        // L-shaped concrete residential block
        const wingA = new THREE.Mesh(new THREE.BoxGeometry(w, h, d * 0.52), concMat);
        wingA.position.set(x, h / 2 + 0.2, z - d * 0.24);
        wingA.castShadow = true; wingA.receiveShadow = true;
        const wingB = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, h * 0.88, d * 0.48), concMat);
        wingB.position.set(x - w * 0.24, (h * 0.88) / 2 + 0.2, z + d * 0.26);
        wingB.castShadow = true; wingB.receiveShadow = true;
        group.add(wingA, wingB);
      } else if (shapeVariant % 3 === 2) {
        // Stepped terrace concrete apartment building
        const base = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.72, d), concMat);
        base.position.set(x, (h * 0.72) / 2 + 0.2, z);
        base.castShadow = true; base.receiveShadow = true;
        const penthouse = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, h * 0.34, d * 0.74), concMat);
        penthouse.position.set(x + w * 0.1, h * 0.72 + (h * 0.34) / 2, z);
        penthouse.castShadow = true;
        group.add(base, penthouse);
      } else {
        // Classic Italian 5–6 floor concrete palazzo with projecting balconies
        const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), concMat);
        body.position.set(x, h / 2 + 0.2, z);
        body.castShadow = true; body.receiveShadow = true;
        group.add(body);

        // 3D Concrete Balconies on floors 2..5
        const floors = Math.max(3, Math.min(6, Math.floor(h / 3.8)));
        for (let f = 1; f < floors; f++) {
          const fy = f * 3.7 + 0.8;
          for (const sz of [-1, 1]) {
            const slab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.28, 1.35), balconyMat);
            slab.position.set(x, fy, z + sz * (d / 2 + 0.65));
            const rail = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.88, 0.12), railMat);
            rail.position.set(x, fy + 0.55, z + sz * (d / 2 + 1.28));
            group.add(slab, rail);
          }
        }
      }

      // Concrete cornice + rooftop stair bulkhead
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.65, d + 0.7), trimMat);
      roof.position.set(x, h + 0.45, z);
      const bulkhead = new THREE.Mesh(new THREE.BoxGeometry(w * 0.26, 2.6, d * 0.24), balconyMat);
      bulkhead.position.set(x - w * 0.15, h + 1.8, z - d * 0.1);
      group.add(roof, bulkhead);
    } else if (style === 'concrete_house') {
      // Concrete residential house ("casa in cemento", 2–3 floors) with terrace/sloped roof & yard wall
      const tex = this._concTextures[5];
      const houseMat = new THREE.MeshStandardMaterial({ map: tex, color: color || '#cbd5e1', roughness: 0.8, metalness: 0.05 });
      const roofMat = new THREE.MeshStandardMaterial({ color: shapeVariant % 2 === 0 ? 0x9a3412 : 0x475569, roughness: 0.78 });
      const wallMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });

      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), houseMat);
      body.position.set(x, h / 2 + 0.2, z);
      body.castShadow = true; body.receiveShadow = true;
      group.add(body);

      if (shapeVariant % 2 === 0) {
        // Sloped Italian concrete/terracotta pyramid roof
        const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.74, 3.2, 4), roofMat);
        roof.rotation.y = Math.PI / 4;
        roof.position.set(x, h + 1.8, z);
        roof.castShadow = true;
        group.add(roof);
      } else {
        // Modern flat concrete terrace roof + balcony overhang
        const overhang = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, 0.55, d + 1.4), wallMat);
        overhang.position.set(x, h + 0.45, z);
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 1.1, 0.85, d + 1.1), wallMat);
        parapet.position.set(x, h + 0.9, z);
        group.add(overhang, parapet);
      }

      // Entry porch canopy
      const porch = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.35, 2.2), wallMat);
      porch.position.set(x, 3.2, z + d / 2 + 1.0);
      group.add(porch);
    } else {
      // Standard modern landmark / commercial building
      const tex = this._concTextures[Math.abs(Math.round(x * 0.3 + z * 0.7)) % 5];
      const bodyMat = new THREE.MeshStandardMaterial({
        map: tex,
        color: color || '#64748b',
        roughness: 0.58,
        metalness: 0.18,
        emissive: new THREE.Color(neonColor),
        emissiveIntensity: 0.0
      });
      this.weather.registerNightEmissive(bodyMat, 0.12);

      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
      mesh.position.set(x, h / 2 + 0.2, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 1.3, d + 0.6), trimMat);
      plinth.position.set(x, 0.85, z);
      const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.9, 0.95, d + 0.9), trimMat);
      roofTrim.position.set(x, h + 0.65, z);
      group.add(plinth, roofTrim);

      if (h >= 18) {
        const hvac = new THREE.Mesh(
          new THREE.BoxGeometry(w * 0.32, Math.min(4.0, h * 0.12), d * 0.32),
          new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, metalness: 0.35 })
        );
        hvac.position.set(x - w * 0.14, h + 1.1 + Math.min(2.0, h * 0.06), z - d * 0.12);
        group.add(hvac);
      }
    }

    // Enterable glass sliding doors, architectural entrance canopy & glowing neon sign
    let doorX = x, doorZ = z + d / 2 + 0.35, rotY = 0;
    if (doorSide === 'N') { doorZ = z - d / 2 - 0.35; rotY = Math.PI; }
    if (doorSide === 'E') { doorX = x + w / 2 + 0.35; doorZ = z; rotY = Math.PI / 2; }
    if (doorSide === 'W') { doorX = x - w / 2 - 0.35; doorZ = z; rotY = -Math.PI / 2; }

    if (enterable) {
      const doorFrame = new THREE.Group();
      doorFrame.position.set(doorX, 0.2, doorZ);
      doorFrame.rotation.y = rotY;

      const frameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.68, roughness: 0.28 });
      const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 3.8, 0.48), frameMat);
      pillarL.position.set(-2.0, 1.9, 0.1);
      const pillarR = pillarL.clone();
      pillarR.position.set(2.0, 1.9, 0.1);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.34, 2.3), frameMat);
      canopy.position.set(0, 3.9, 0.95);
      doorFrame.add(pillarL, pillarR, canopy);

      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8, transparent: true, opacity: 0.52, roughness: 0.08, metalness: 0.15
      });
      const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.5, 0.18), glassMat);
      leftLeaf.position.set(-0.92, 1.75, 0);
      const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.5, 0.18), glassMat);
      rightLeaf.position.set(0.92, 1.75, 0);
      doorFrame.add(leftLeaf, rightLeaf);

      const signTex = makeSignTexture(signText || name, '#0b1120', neonColor, neonColor);
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color(neonColor),
        emissiveIntensity: 1.25,
        roughness: 0.28
      });
      const signMesh = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w - 2, 13), 2.2, 0.36), signMat);
      signMesh.position.set(0, 5.2, 0.25);
      doorFrame.add(signMesh);

      const pad = new THREE.Mesh(
        new THREE.RingGeometry(1.25, 1.75, 24),
        new THREE.MeshBasicMaterial({ color: neonColor, side: THREE.DoubleSide })
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(0, 0.06, 2.5);
      doorFrame.add(pad);

      group.add(doorFrame);

      const entryWorld = new THREE.Vector3(0, 0, 2.5)
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
        .add(new THREE.Vector3(doorX, 0, doorZ));
      this.buildings.push({
        id, name, type, city, x, z, w, d, h, hasElevator,
        entryX: entryWorld.x,
        entryZ: entryWorld.z,
        neonColor
      });
      this.slidingDoors.push({ leftLeaf, rightLeaf, entryX: entryWorld.x, entryZ: entryWorld.z, openAmt: 0 });
    }

    this.scene.add(group);
    this._registerStaticBox(
      x - w / 2 - 0.5,
      x + w / 2 + 0.5,
      z - d / 2 - 0.5,
      z + d / 2 + 0.5,
      'building'
    );
  }

  _buildCitiesAndBuildings() {
    const specialBlocks = new Map();
    const putSpecial = (bx, bz, cfg) => {
      specialBlocks.set(`${bx},${bz}`, cfg);
      this._addBuilding({ ...cfg, x: bx, z: bz });
    };

    // --- 1. METROPOLI CORE LANDMARKS (Enterable + Iconic Corporate Tempered-Glass Skyscrapers!) ---
    putSpecial(-33, -33, { id: 'metro_hospital', name: 'Ospedale Centrale Metropoli', type: 'hospital', city: 'Metropoli', w: 42, d: 38, h: 28, color: '#dbeafe', signText: 'OSPEDALE METROPOLI', neonColor: '#38bdf8', doorSide: 'S', style: 'modern' });
    putSpecial(33, -33, { id: 'metro_er', name: 'Pronto Soccorso Metropoli', type: 'er', city: 'Metropoli', w: 40, d: 34, h: 16, color: '#f1f5f9', signText: '✚ PRONTO SOCCORSO', neonColor: '#ef4444', doorSide: 'S', style: 'modern' });
    putSpecial(-33, 33, { id: 'metro_jobs', name: 'Trova Lavoro — Metropoli', type: 'jobs', city: 'Metropoli', w: 38, d: 34, h: 22, color: '#475569', signText: 'TROVA LAVORO €', neonColor: '#f59e0b', doorSide: 'N', style: 'concrete_midrise' });

    // Corporate Tempered-Glass Skyscraper #1 (122m)
    putSpecial(33, 33, { id: 'metro_tower', name: 'Grattacielo Horizon Corp', type: 'tower', city: 'Metropoli', w: 38, d: 38, h: 122, color: '#0ea5e9', signText: 'HORIZON CORP [ASCENSORE]', neonColor: '#38bdf8', doorSide: 'N', hasElevator: true, style: 'glass_skyscraper', shapeVariant: 0 });
    // Corporate Tempered-Glass Skyscraper #2 (108m)
    putSpecial(99, -99, { id: 'metro_aether_hq', name: 'Torre Aether Group HQ', type: 'tower', city: 'Metropoli', w: 38, d: 38, h: 108, color: '#0284c7', signText: 'AETHER GROUP HQ [ASCENSORE]', neonColor: '#22d3ee', doorSide: 'S', hasElevator: true, style: 'glass_skyscraper', shapeVariant: 1 });

    putSpecial(-99, -33, { id: 'metro_school', name: 'Scuola & Università Metropoli', type: 'school', city: 'Metropoli', w: 44, d: 38, h: 20, color: '#b45309', signText: 'SCUOLA & UNIVERSITÀ', neonColor: '#fbbf24', doorSide: 'S', style: 'concrete_midrise' });
    putSpecial(99, -33, { id: 'metro_bank', name: 'Banca Centrale Metropoli', type: 'bank', city: 'Metropoli', w: 40, d: 36, h: 48, color: '#1e3a5f', signText: 'BANCA CENTRALE €', neonColor: '#22c55e', doorSide: 'S', style: 'glass_skyscraper', shapeVariant: 1 });
    putSpecial(-99, 33, { id: 'metro_gunshop', name: 'Armeria Centrale', type: 'gunshop', city: 'Metropoli', w: 34, d: 32, h: 14, color: '#52525b', signText: 'ARMERIA METROPOLI', neonColor: '#f97316', doorSide: 'N', style: 'modern' });
    putSpecial(99, 33, { id: 'metro_mall', name: 'Centro Commerciale Galleria', type: 'mall', city: 'Metropoli', w: 46, d: 42, h: 24, color: '#4338ca', signText: 'MALL • ARMERIA • MODA', neonColor: '#e879f9', doorSide: 'N', style: 'modern' });

    putSpecial(-33, -99, { id: 'metro_market', name: 'Supermercato EuroFresh', type: 'market', city: 'Metropoli', w: 38, d: 32, h: 14, color: '#334155', signText: 'SUPERMERCATO €', neonColor: '#22c55e', doorSide: 'S', style: 'modern' });
    putSpecial(33, -99, { id: 'metro_gamedev', name: 'NovaPlay Game Studio', type: 'gamedev', city: 'Metropoli', w: 38, d: 34, h: 32, color: '#1d4ed8', signText: 'STUDIO VIDEOGIOCHI', neonColor: '#38bdf8', doorSide: 'S', style: 'glass_skyscraper', shapeVariant: 0 });
    putSpecial(-33, 99, { id: 'metro_residence', name: 'Residenze Torri Sud', type: 'tower', city: 'Metropoli', w: 34, d: 34, h: 78, color: '#475569', signText: 'CASE & ATTICI [ASCENSORE]', neonColor: '#f59e0b', doorSide: 'N', hasElevator: true, style: 'glass_skyscraper', shapeVariant: 1 });
    putSpecial(33, 99, { id: 'metro_depot', name: 'Deposito Rifiuti & Logistica', type: 'depot', city: 'Metropoli', w: 40, d: 34, h: 14, color: '#4d7c0f', signText: 'RACCOLTA RIFIUTI', neonColor: '#84cc16', doorSide: 'N', style: 'modern' });

    // --- 2. GRADUATED 10x10 METROPOLI SKYLINE (Smooth taper: Corporate Glass Towers -> Mixed Urban -> 5-6 Floor Concrete -> Concrete Houses!) ---
    const coords = [-297, -231, -165, -99, -33, 33, 99, 165, 231, 297];
    const concretePalette = ['#c7cbd1', '#d6cfc2', '#aeb7c4', '#c5beb2', '#9ea9b8', '#dcd6ca'];
    const housePalette = ['#e2e8f0', '#ddd6c7', '#cbd5e1', '#d6ccc2', '#cfd8dc'];

    for (const bx of coords) {
      for (const bz of coords) {
        if (specialBlocks.has(`${bx},${bz}`)) continue;
        const dist = Math.hypot(bx, bz);
        const hash = Math.abs((bx * 17 + bz * 31) ^ (bx * 7 - bz * 13));

        if (dist < 148) {
          // DOWNTOWN CORE: Mix of a couple more tall tempered-glass corporate towers & varied normal offices
          const isGlassTower = (hash % 3 === 0);
          const h = isGlassTower ? 74 + (hash % 42) : 34 + (hash % 30);
          this._addBuilding({
            id: `core_${bx}_${bz}`,
            name: isGlassTower ? 'Torre Aziendale' : 'Palazzo Direzionale',
            type: 'deco',
            city: 'Metropoli',
            x: bx, z: bz,
            w: 34 + (hash % 7),
            d: 34 + ((hash >> 2) % 7),
            h,
            color: isGlassTower ? '#0ea5e9' : concretePalette[hash % concretePalette.length],
            style: isGlassTower ? 'glass_skyscraper' : 'concrete_midrise',
            shapeVariant: hash,
            neonColor: isGlassTower ? '#38bdf8' : '#f59e0b',
            enterable: false
          });
        } else if (dist < 268) {
          // MID-RING: Smoothly varying heights! Mostly 5–6 story concrete apartment buildings (18–25m)
          // blended with occasional taller 8–10 story urban blocks near center and lower 4-story near edge
          const ringProgress = (dist - 148) / 120; // 0 -> 1
          const baseH = THREE.MathUtils.lerp(32, 17, ringProgress);
          const jitter = ((hash % 13) - 5) * 1.4;
          const h = Math.max(15, Math.min(44, baseH + jitter));
          const isAccentGlass = ringProgress < 0.25 && (hash % 7 === 0);

          this._addBuilding({
            id: `mid_${bx}_${bz}`,
            name: 'Palazzo in Cemento',
            type: 'deco',
            city: 'Metropoli',
            x: bx, z: bz,
            w: 32 + (hash % 9),
            d: 30 + ((hash >> 3) % 9),
            h,
            color: concretePalette[hash % concretePalette.length],
            style: isAccentGlass ? 'glass_skyscraper' : 'concrete_midrise',
            shapeVariant: hash,
            enterable: false
          });
        } else {
          // OUTER PERIPHERY: Gradual transition into concrete residential houses ("case in cemento", 2–3 floors)
          // plus occasional 4-story concrete palazzina so it never feels artificially uniform!
          if (hash % 5 === 0) {
            this._addBuilding({
              id: `sub_mid_${bx}_${bz}`,
              name: 'Palazzina in Cemento',
              type: 'deco',
              city: 'Metropoli',
              x: bx, z: bz,
              w: 30, d: 28,
              h: 14 + (hash % 6),
              color: concretePalette[hash % concretePalette.length],
              style: 'concrete_midrise',
              shapeVariant: hash,
              enterable: false
            });
          } else {
            // Subdivide block into 2 or 4 individual concrete houses with space between them!
            const offsets = hash % 2 === 0
              ? [[-11.5, -11.5], [11.5, -11.5], [-11.5, 11.5], [11.5, 11.5]]
              : [[-11.5, 0], [11.5, 0]];
            offsets.forEach(([ox, oz], k) => {
              const hHash = hash + k * 19;
              this._addBuilding({
                id: `house_${bx}_${bz}_${k}`,
                name: 'Casa in Cemento',
                type: 'deco',
                city: 'Metropoli',
                x: bx + ox,
                z: bz + oz,
                w: offsets.length === 4 ? 15.5 : 17.5,
                d: offsets.length === 4 ? 15.5 : 24,
                h: 6.8 + (hHash % 5),
                color: housePalette[hHash % housePalette.length],
                style: 'concrete_house',
                shapeVariant: hHash,
                enterable: false
              });
            });
          }
        }
      }
    }

    // --- 3. EXPANDED VALVERDE (North Countryside Town around 0, -880) ---
    this._addBuilding({ id: 'valv_hospital', name: 'Ospedale di Valverde', type: 'hospital', city: 'Valverde', x: -33, z: -913, w: 34, d: 30, h: 16, color: '#dbeafe', signText: 'OSPEDALE VALVERDE', neonColor: '#38bdf8', doorSide: 'S', style: 'modern' });
    this._addBuilding({ id: 'valv_er', name: 'Pronto Soccorso Valverde', type: 'er', city: 'Valverde', x: 33, z: -913, w: 32, d: 28, h: 12, color: '#f1f5f9', signText: '✚ PS VALVERDE', neonColor: '#ef4444', doorSide: 'S', style: 'modern' });
    this._addBuilding({ id: 'valv_jobs', name: 'Trova Lavoro — Valverde', type: 'jobs', city: 'Valverde', x: -33, z: -847, w: 30, d: 28, h: 14, color: '#cbd5e1', signText: 'TROVA LAVORO', neonColor: '#f59e0b', doorSide: 'N', style: 'concrete_midrise' });
    this._addBuilding({ id: 'valv_bank', name: 'Filiale Banca Valverde', type: 'bank', city: 'Valverde', x: 33, z: -847, w: 30, d: 28, h: 14, color: '#b4a99a', signText: 'BANCA VALVERDE €', neonColor: '#22c55e', doorSide: 'N', style: 'concrete_midrise' });
    this._addBuilding({ id: 'valv_gunshop', name: 'Armeria di Campagna Valverde', type: 'gunshop', city: 'Valverde', x: -99, z: -913, w: 26, d: 26, h: 10, color: '#78716c', signText: 'ARMERIA VALVERDE', neonColor: '#f97316', doorSide: 'E', style: 'concrete_house' });
    this._addBuilding({ id: 'valv_market', name: 'Negozietto di Valverde', type: 'market', city: 'Valverde', x: 99, z: -913, w: 26, d: 26, h: 10, color: '#d6ccc2', signText: 'ALIMENTARI VALVERDE', neonColor: '#22c55e', doorSide: 'W', style: 'concrete_house' });
    // Extra concrete village houses around Valverde
    for (const [hx, hz, hv] of [[-99, -847, 0], [99, -847, 1], [-33, -978, 2], [33, -978, 3]]) {
      this._addBuilding({ id: `valv_h_${hv}`, name: 'Casa Valverde', type: 'deco', city: 'Valverde', x: hx, z: hz, w: 22, d: 20, h: 8 + (hv % 3) * 2, color: housePalette[hv % housePalette.length], style: 'concrete_house', shapeVariant: hv, enterable: false });
    }

    // --- 4. EXPANDED PIETRALTA (East Countryside Town around 940, 0) ---
    this._addBuilding({ id: 'piet_hospital', name: 'Ospedale di Pietralta', type: 'hospital', city: 'Pietralta', x: 907, z: -33, w: 34, d: 30, h: 16, color: '#dbeafe', signText: 'OSPEDALE PIETRALTA', neonColor: '#38bdf8', doorSide: 'S', style: 'modern' });
    this._addBuilding({ id: 'piet_er', name: 'Pronto Soccorso Pietralta', type: 'er', city: 'Pietralta', x: 973, z: -33, w: 32, d: 28, h: 12, color: '#f1f5f9', signText: '✚ PS PIETRALTA', neonColor: '#ef4444', doorSide: 'S', style: 'modern' });
    this._addBuilding({ id: 'piet_jobs', name: 'Trova Lavoro — Pietralta', type: 'jobs', city: 'Pietralta', x: 907, z: 33, w: 30, d: 28, h: 14, color: '#cbd5e1', signText: 'TROVA LAVORO', neonColor: '#f59e0b', doorSide: 'N', style: 'concrete_midrise' });
    this._addBuilding({ id: 'piet_bank', name: 'Filiale Banca Pietralta', type: 'bank', city: 'Pietralta', x: 973, z: 33, w: 30, d: 28, h: 14, color: '#b4a99a', signText: 'BANCA PIETRALTA €', neonColor: '#22c55e', doorSide: 'N', style: 'concrete_midrise' });
    this._addBuilding({ id: 'piet_market', name: 'Bottega di Pietralta', type: 'market', city: 'Pietralta', x: 907, z: 99, w: 26, d: 26, h: 10, color: '#d6ccc2', signText: 'BOTTEGA PIETRALTA', neonColor: '#f59e0b', doorSide: 'N', style: 'concrete_house' });
    this._addBuilding({ id: 'piet_hotel', name: 'Locanda Torre Pietralta', type: 'tower', city: 'Pietralta', x: 973, z: -99, w: 28, d: 28, h: 32, color: '#94a3b8', signText: 'HOTEL PIETRALTA', neonColor: '#38bdf8', doorSide: 'S', hasElevator: true, style: 'concrete_midrise' });
    // Extra concrete village houses around Pietralta
    for (const [hx, hz, hv] of [[907, -99, 0], [973, 99, 1], [1038, -33, 2], [1038, 33, 3]]) {
      this._addBuilding({ id: `piet_h_${hv}`, name: 'Casa Pietralta', type: 'deco', city: 'Pietralta', x: hx, z: hz, w: 22, d: 20, h: 8 + (hv % 3) * 2, color: housePalette[hv % housePalette.length], style: 'concrete_house', shapeVariant: hv, enterable: false });
    }

    this.trashPoints = [
      { x: 0, z: 66, label: 'Piazza Centrale' },
      { x: -66, z: 0, label: 'Viale Università' },
      { x: 66, z: -66, label: 'Corso Banca' },
      { x: 0, z: -132, label: 'Quartiere Nord' },
      { x: 132, z: 66, label: 'Galleria Sud' },
      { x: -198, z: 132, label: 'Quartiere Residenziale Ovest' }
    ];
  }

  _buildInstancedEnvironment() {
    const dummy = new THREE.Object3D();

    // 1. High-Poly 3-Tier Layered Mountain & Hill Trees (base sunk -0.45m into slopes so trunks NEVER float!)
    const treePositions = [];
    for (let i = 0; i < 820; i++) {
      const x = (Math.random() - 0.5) * 2300;
      const z = (Math.random() - 0.5) * 2100;
      if (z > 600) continue; // Keep coast/ocean clear
      if (getBridgeElevation(x, z) !== null) continue; // Never spawn on viaduct decks
      const y = getGroundHeight(x, z);
      if (y > 1.8 && y < 68) {
        const s = 0.82 + Math.random() * 0.46; // varied realistic scale 0.82..1.28
        const yaw = Math.random() * Math.PI * 2;
        treePositions.push({ x, y: y - 0.45, z, s, yaw });
        this._registerStaticCircle(x, z, 0.72 * s, 'tree');
      }
    }
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.48, 4.4, 10);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.95 });
    const tier1Geo = new THREE.ConeGeometry(2.8, 4.4, 10);
    const tier2Geo = new THREE.ConeGeometry(2.15, 3.8, 10);
    const tier3Geo = new THREE.ConeGeometry(1.4, 3.2, 10);
    const crownMatA = new THREE.MeshStandardMaterial({ color: 0x26532b, roughness: 0.85 });
    const crownMatB = new THREE.MeshStandardMaterial({ color: 0x2f6834, roughness: 0.82 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    const t1 = new THREE.InstancedMesh(tier1Geo, crownMatA, treePositions.length);
    const t2 = new THREE.InstancedMesh(tier2Geo, crownMatB, treePositions.length);
    const t3 = new THREE.InstancedMesh(tier3Geo, crownMatA, treePositions.length);
    treePositions.forEach((p, idx) => {
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.setScalar(p.s);
      dummy.position.set(p.x, p.y + 2.0 * p.s, p.z);
      dummy.updateMatrix(); trunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 4.4 * p.s, p.z);
      dummy.updateMatrix(); t1.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 6.7 * p.s, p.z);
      dummy.updateMatrix(); t2.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 8.6 * p.s, p.z);
      dummy.updateMatrix(); t3.setMatrixAt(idx, dummy.matrix);
    });
    trunks.instanceMatrix.needsUpdate = true;
    t1.instanceMatrix.needsUpdate = true;
    t2.instanceMatrix.needsUpdate = true;
    t3.instanceMatrix.needsUpdate = true;
    this.scene.add(trunks, t1, t2, t3);

    // 2. High-Poly Sculpted Boulders on hills & mountain slopes (+ solid rock colliders)
    const rockGeo = new THREE.IcosahedronGeometry(1.7, 1);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88 });
    const rockPos = [];
    for (let i = 0; i < 240; i++) {
      const x = (Math.random() - 0.5) * 2200;
      const z = (Math.random() - 0.5) * 2000;
      if (z > 610 || getBridgeElevation(x, z) !== null) continue;
      const y = getGroundHeight(x, z);
      if (y > 3.0) {
        const s = 0.7 + Math.random() * 1.8;
        rockPos.push({ x, y: y - 0.35, z, s });
        this._registerStaticCircle(x, z, 1.45 * s, 'rock');
      }
    }
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockPos.length);
    rockPos.forEach((p, idx) => {
      dummy.position.set(p.x, p.y + 0.5 * p.s, p.z);
      dummy.scale.set(p.s * 1.25, p.s * 0.78, p.s);
      dummy.rotation.set(idx, idx * 0.4, 0);
      dummy.updateMatrix();
      rocks.setMatrixAt(idx, dummy.matrix);
    });
    rocks.instanceMatrix.needsUpdate = true;
    this.scene.add(rocks);

    // 3. High-Poly Cantilevered Curved Streetlamps strictly outside roadway & ramps!
    const lampList = [];
    const isInsideRoadOrRamp = (lx, lz) => {
      // Exclude bridge/ramp corridors completely so NO pole can ever stand in a ramp lane!
      if (Math.abs(lx) < 12.2 && (lz < -326 || (lz > -795 && lz < -326))) return true;
      if (Math.abs(lz) < 12.2 && lx > 326 && lx < 845) return true;
      if (Math.abs(lx + 66) < 11.8 && lz > 326 && lz < 462) return true;
      // Exclude Metropoli intersections (road halfWidth = 7.0 + 1.5 clearance = 8.5)
      if (Math.abs(lx) <= 340 && Math.abs(lz) <= 340) {
        const dxGrid = Math.abs(lx - Math.round(lx / 66) * 66);
        const dzGrid = Math.abs(lz - Math.round(lz / 66) * 66);
        if (dxGrid < 8.3 || dzGrid < 8.3) return true;
      }
      return false;
    };

    const pushLampSafe = (lp) => {
      if (!isInsideRoadOrRamp(lp.x, lp.z)) {
        lampList.push(lp);
      }
    };

    // Metropoli sidewalks along all avenues (strictly within city blocks, offset >= 9.2m from centerline)
    for (let gx = -330; gx <= 330; gx += 66) {
      for (let gz = -330; gz <= 264; gz += 66) {
        pushLampSafe({ x: gx + 9.2, z: gz + 22, y: 0.22, rotY: Math.PI });
        pushLampSafe({ x: gx - 9.2, z: gz + 44, y: 0.22, rotY: 0 });
      }
    }
    // East High Cable-Stayed Viaduct streetlamps (mounted strictly on outer parapet ±12.2m, clear of 23.2m deck!)
    for (let x = 375; x <= 795; x += 42) {
      const y = getBridgeElevation(x, 0) ?? 0;
      lampList.push({ x, z: 12.2, y: y + 0.5, rotY: -Math.PI / 2 });
      lampList.push({ x, z: -12.2, y: y + 0.5, rotY: Math.PI / 2 });
    }
    // North Scenic Arch Viaduct streetlamps (mounted strictly on outer parapet ±12.2m!)
    for (let z = -375; z >= -745; z -= 42) {
      const y = getBridgeElevation(0, z) ?? 0;
      lampList.push({ x: 12.2, z, y: y + 0.5, rotY: Math.PI });
      lampList.push({ x: -12.2, z, y: y + 0.5, rotY: 0 });
    }
    // Airport Coastal Boulevard streetlamps (outside 22m wide road => ±12.2m from x=-66)
    for (let z = 362; z <= 445; z += 32) {
      lampList.push({ x: -53.5, z, y: 0, rotY: Math.PI });
      lampList.push({ x: -78.5, z, y: 0, rotY: 0 });
    }
    // Valverde & Pietralta streetlamps (strictly on sidewalks outside road lanes)
    for (let i = -1; i <= 1; i++) {
      lampList.push({ x: i * 66 + 9.2, z: -880 + 22, y: 0.22, rotY: Math.PI });
      lampList.push({ x: 940 + i * 66 + 9.2, z: 22, y: 0.22, rotY: Math.PI });
    }

    const poleGeo = new THREE.CylinderGeometry(0.11, 0.2, 7.6, 8);
    const armGeo = new THREE.BoxGeometry(2.4, 0.16, 0.16);
    const hoodGeo = new THREE.BoxGeometry(0.85, 0.22, 0.42);
    const bulbGeo = new THREE.BoxGeometry(0.68, 0.12, 0.3);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.72, roughness: 0.34 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffefc2,
      emissive: 0xffc864,
      emissiveIntensity: 0.0
    });
    this.weather.registerNightEmissive(bulbMat, 1.55);

    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampList.length);
    const arms = new THREE.InstancedMesh(armGeo, poleMat, lampList.length);
    const hoods = new THREE.InstancedMesh(hoodGeo, poleMat, lampList.length);
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampList.length);

    lampList.forEach((lp, idx) => {
      const cosR = Math.cos(lp.rotY), sinR = Math.sin(lp.rotY);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, lp.rotY, 0);
      dummy.position.set(lp.x, lp.y + 3.8, lp.z);
      dummy.updateMatrix(); poles.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lp.x + cosR * 1.15, lp.y + 7.55, lp.z - sinR * 1.15);
      dummy.updateMatrix(); arms.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lp.x + cosR * 2.15, lp.y + 7.5, lp.z - sinR * 2.15);
      dummy.updateMatrix(); hoods.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lp.x + cosR * 2.15, lp.y + 7.36, lp.z - sinR * 2.15);
      dummy.updateMatrix(); bulbs.setMatrixAt(idx, dummy.matrix);

      this._registerStaticCircle(lp.x, lp.z, 0.3, 'lamp');
    });
    poles.instanceMatrix.needsUpdate = true;
    arms.instanceMatrix.needsUpdate = true;
    hoods.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
    this.scene.add(poles, arms, hoods, bulbs);
  }

  _buildGpsBeacon() {
    const g = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.8, 130, 14, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.y = 65;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.0, 3.0, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.28;
    g.add(beam, ring);
    g.visible = false;
    this.gpsBeacon = g;
    this.scene.add(g);
  }

  setGpsTarget(target) {
    this.gpsTarget = target;
    if (target) {
      const y = getTerrainHeight(target.x, target.z);
      this.gpsBeacon.position.set(target.x, y, target.z);
      this.gpsBeacon.visible = true;
    } else {
      this.gpsBeacon.visible = false;
    }
  }

  // Unified solid collision against buildings, guardrails, seawalls, trees, rocks, lamps & traffic light poles
  resolveWallCollision(x, z, radius = 0.8) {
    let rx = x, rz = z, hit = false;
    let nx = 0, nz = 0;
    let hitTag = '';

    const cs = this.spatialCellSize;
    const cx0 = Math.floor((rx - radius - 2) / cs);
    const cx1 = Math.floor((rx + radius + 2) / cs);
    const cz0 = Math.floor((rz - radius - 2) / cs);
    const cz1 = Math.floor((rz + radius + 2) / cs);

    const visitedBoxes = new Set();
    const visitedCircles = new Set();

    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const list = this.staticBoxGrid.get(this._cellKey(cx, cz));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const c = list[i];
          if (visitedBoxes.has(c)) continue;
          visitedBoxes.add(c);
          if (rx + radius > c.minX && rx - radius < c.maxX && rz + radius > c.minZ && rz - radius < c.maxZ) {
            const dxL = Math.abs((rx + radius) - c.minX);
            const dxR = Math.abs(c.maxX - (rx - radius));
            const dzT = Math.abs((rz + radius) - c.minZ);
            const dzB = Math.abs(c.maxZ - (rz - radius));
            const minPen = Math.min(dxL, dxR, dzT, dzB);
            if (minPen === dxL) { rx = c.minX - radius; nx = -1; nz = 0; }
            else if (minPen === dxR) { rx = c.maxX + radius; nx = 1; nz = 0; }
            else if (minPen === dzT) { rz = c.minZ - radius; nx = 0; nz = -1; }
            else { rz = c.maxZ + radius; nx = 0; nz = 1; }
            hit = true;
            hitTag = c.tag;
          }
        }
      }
    }

    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const list = this.staticCircleGrid.get(this._cellKey(cx, cz));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          if (visitedCircles.has(p)) continue;
          visitedCircles.add(p);
          const dx = rx - p.x;
          const dz = rz - p.z;
          const minDist = radius + p.r;
          const dSq = dx * dx + dz * dz;
          if (dSq < minDist * minDist) {
            const dist = Math.sqrt(dSq) || 0.001;
            const push = minDist - dist;
            const px = dx / dist;
            const pz = dz / dist;
            rx += px * push;
            rz += pz * push;
            nx = px;
            nz = pz;
            hit = true;
            hitTag = p.tag;
          }
        }
      }
    }

    // Elastic guardrail / soft map perimeter containment (prevents driving out into empty outer hills)
    if (rx < -460) { rx = -460; hit = true; nx = 1; nz = 0; hitTag = 'guardrail'; }
    if (rx > 1095) { rx = 1095; hit = true; nx = -1; nz = 0; hitTag = 'guardrail'; }
    if (rz < -1045) { rz = -1045; hit = true; nx = 0; nz = 1; hitTag = 'guardrail'; }
    if (rz > 642) { rz = 642; hit = true; nx = 0; nz = -1; hitTag = 'guardrail'; }

    // Keep viaduct decks safely contained within parapet lanes (±10.8m) even at high speed
    if (rx > 348 && rx < 822 && Math.abs(rz) < 16) {
      if (rz < -10.8) { rz = -10.8; hit = true; nx = 0; nz = 1; hitTag = 'guardrail'; }
      if (rz > 10.8) { rz = 10.8; hit = true; nx = 0; nz = -1; hitTag = 'guardrail'; }
    }
    if (rz < -348 && rz > -772 && Math.abs(rx) < 16) {
      if (rx < -10.8) { rx = -10.8; hit = true; nx = 1; nz = 0; hitTag = 'guardrail'; }
      if (rx > 10.8) { rx = 10.8; hit = true; nx = -1; nz = 0; hitTag = 'guardrail'; }
    }

    return { x: rx, z: rz, hit, nx, nz, hitTag };
  }

  // Updates sliding glass doors, synchronized 3D traffic lights, airport radar, ocean & animated airliner
  updateDoors(dt, playerPos) {
    for (let i = 0; i < this.slidingDoors.length; i++) {
      const d = this.slidingDoors[i];
      const dist = Math.hypot(playerPos.x - d.entryX, playerPos.z - d.entryZ);
      const target = dist < 5.5 ? 1 : 0;
      d.openAmt += (target - d.openAmt) * Math.min(1, dt * 6);
      d.leftLeaf.position.x = -0.92 - d.openAmt * 1.45;
      d.rightLeaf.position.x = 0.92 + d.openAmt * 1.45;
    }
    if (this.gpsBeacon.visible) {
      this.gpsBeacon.rotation.y += dt * 1.8;
    }
    if (this.trafficLights) {
      this.trafficLights.update(dt);
    }
    if (this.coastAnim) {
      if (this.coastAnim.radarDish) {
        this.coastAnim.radarDish.rotation.y += dt * 1.45;
      }
      if (this.coastAnim.oceanMesh) {
        this.coastAnim.oceanMesh.position.y = -1.65 + Math.sin(performance.now() * 0.0014) * 0.12;
      }
      // Animate commercial airliner taking off from coastal runway, climbing over sea & looping back!
      for (const a of this.coastAnim.airliners) {
        a.phase = (a.phase + dt * 0.055) % 1;
        const p = a.phase;
        if (p < 0.25) {
          // Runway roll & climb-out heading East
          const t = p / 0.25;
          const x = THREE.MathUtils.lerp(-230, 360, t);
          const climb = t > 0.45 ? Math.pow((t - 0.45) / 0.55, 1.8) * 78 : 0;
          a.mesh.position.set(x, 0.1 + climb, 598);
          a.mesh.rotation.set(0, 0, t > 0.42 ? 0.18 : 0);
        } else if (p < 0.78) {
          // Wide scenic coastal banking loop over the Mediterranean Ocean
          const t = (p - 0.25) / 0.53;
          const ang = -Math.PI / 2 + t * Math.PI * 1.5;
          const cx = -40, cz = 840;
          const rx = 560, rz = 242;
          const x = cx + Math.cos(ang) * rx;
          const z = cz + Math.sin(ang) * rz;
          const dx = -Math.sin(ang) * rx;
          const dz = Math.cos(ang) * rz;
          const alt = 78 + Math.sin(t * Math.PI) * 52;
          a.mesh.position.set(x, alt, z);
          a.mesh.rotation.set(0.24, Math.atan2(-dz, dx), 0);
        } else {
          // Final glide approach from West back onto coastal runway 09
          const t = (p - 0.78) / 0.22;
          const x = THREE.MathUtils.lerp(-640, -230, t);
          const alt = (1 - t) * 76 + 0.1;
          a.mesh.position.set(x, alt, 598);
          a.mesh.rotation.set(0, 0, -0.11);
        }
      }
    }
  }

  findNearestBuilding(x, z, maxDist = 5.4) {
    let best = null, bestD = maxDist;
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      const d = Math.hypot(x - b.entryX, z - b.entryZ);
      if (d < bestD) { bestD = d; best = b; }
    }
    return best;
  }

  findNearestER(x, z) {
    const ers = this.buildings.filter(b => b.type === 'er');
    let best = ers[0], bestD = Infinity;
    for (const b of ers) {
      const d = Math.hypot(x - b.entryX, z - b.entryZ);
      if (d < bestD) { bestD = d; best = b; }
    }
    return best;
  }
}
