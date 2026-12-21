import * as THREE from 'three';
import {
  buildCoastAndAirport,
  buildHighMountainViaducts,
  buildCityTollGates,
  TrafficLightSystem
} from './world_landmarks.js';
import {
  SEA_LEVEL,
  ISLAND_CENTER_X,
  ISLAND_CENTER_Z,
  LIDO_KIOSK_POS,
  LIDO_DOCK_POS,
  getIslandSignedDistance,
  makeNaturalGroundTexture,
  buildMediterraneanSeaAndCoastFeatures,
  buildMediterraneanFloraAndParks,
  updateSeaAndFloraAnimation
} from './world_flora.js';

// Unified Highway & Zone Registry shared by HUD, minimap & overhead portals (#34)
export const HIGHWAY_ZONES = {
  A1: { code: 'A1', label: 'Viadotto A1', northText: 'A1 NORD  ↑  VALVERDE', southText: 'A1 SUD  ↑  METROPOLI' },
  A4: { code: 'A4', label: 'Viadotto A4', eastText: 'A4 EST  ↑  PIETRALTA', westText: 'A4 OVEST  ↑  METROPOLI' },
  SC: { code: 'SC', label: 'Costiera', southText: 'SC SUD  ↑  AEROPORTO' }
};

// Smooth cosine ramp helper [0..1]
function cosineRamp(t) {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return 0.5 - 0.5 * Math.cos(c * Math.PI);
}

// Elevated Bridge deck height (Widened 2+2 lane East Cable-Stayed Viaduct & North Arch Viaduct #220)
export function getBridgeElevation(x, z) {
  // 1. East High Cable-Stayed Bridge (A4 Est -> Pietralta, peak y = 28m above datum / 42m above canyon!)
  if (x >= 345 && x <= 825 && Math.abs(z) <= 14.8) {
    if (x < 465) return 28 * cosineRamp((x - 345) / 120);
    if (x <= 705) return 28;
    return 28 * cosineRamp((825 - x) / 120);
  }
  // 2. North Elevated Arch Viaduct (A1 Nord -> Valverde, peak y = 22m above datum / 32m above valley!)
  if (z <= -345 && z >= -775 && Math.abs(x) <= 14.8) {
    if (z > -465) return 22 * cosineRamp((-345 - z) / 120);
    if (z >= -655) return 22;
    return 22 * cosineRamp((z + 775) / 120);
  }
  return null;
}

// Curved Extraurban Scenic Spline Roads (#221) sampled every 6 units
function _sampleCurvedSpline(ctrlPts, halfWidth = 6.4) {
  const curve = new THREE.CatmullRomCurve3(
    ctrlPts.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'catmullrom',
    0.5
  );
  const approxLen = curve.getLength();
  const steps = Math.max(24, Math.round(approxLen / 6));
  const pts = [];
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    const len = Math.hypot(tan.x, tan.z) || 1;
    const tx = tan.x / len, tz = tan.z / len;
    const nx = -tz, nz = tx;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
    pts.push({ x: p.x, z: p.z, y: 0, tx, tz, nx, nz });
  }
  return { pts, halfWidth, minX: minX - halfWidth - 10, maxX: maxX + halfWidth + 10, minZ: minZ - halfWidth - 10, maxZ: maxZ + halfWidth + 10 };
}

export const CURVED_ROADS = [
  // Strada Panoramica Ovest: Metropoli Ovest (-330, -198) -> Colline Occidentali -> Valverde Ovest (-105, -880)
  _sampleCurvedSpline([
    [-330, -198], [-440, -240], [-495, -390], [-465, -560], [-365, -720], [-235, -835], [-105, -880]
  ], 6.4),
  // Strada Costiera Est: Pietralta Sud (940, 105) -> Belvedere Colline Est -> Porto Marina / Aeroporto Est (230, 480)
  _sampleCurvedSpline([
    [940, 105], [895, 255], [765, 365], [595, 435], [420, 468], [230, 480]
  ], 6.4)
];
let _curvedHeightsComputed = false;
function _ensureCurvedRoadHeights() {
  if (_curvedHeightsComputed) return;
  _curvedHeightsComputed = true;
  for (const r of CURVED_ROADS) {
    const rawY = r.pts.map(p => Math.max(0.18, getGroundHeight(p.x, p.z) + 0.14));
    // Smooth longitudinal road profile so hills never create jagged steps
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 1; i < rawY.length - 1; i++) {
        rawY[i] = rawY[i - 1] * 0.25 + rawY[i] * 0.5 + rawY[i + 1] * 0.25;
      }
    }
    for (let i = 0; i < r.pts.length; i++) r.pts[i].y = rawY[i];
  }
}

export function getCurvedRoadInfo(x, z) {
  _ensureCurvedRoadHeights();
  for (let rIdx = 0; rIdx < CURVED_ROADS.length; rIdx++) {
    const r = CURVED_ROADS[rIdx];
    if (x < r.minX || x > r.maxX || z < r.minZ || z > r.maxZ) continue;
    let bestD2 = (r.halfWidth + 0.6) * (r.halfWidth + 0.6);
    let bestY = null;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1];
      const abx = b.x - a.x, abz = b.z - a.z;
      const abLen2 = abx * abx + abz * abz || 1;
      const t = THREE.MathUtils.clamp(((x - a.x) * abx + (z - a.z) * abz) / abLen2, 0, 1);
      const px = a.x + abx * t, pz = a.z + abz * t;
      const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
      if (d2 < bestD2) {
        bestD2 = d2;
        bestY = a.y + (b.y - a.y) * t;
      }
    }
    if (bestY !== null) return { onRoad: true, y: bestY };
  }
  return null;
}

// Pure ground elevation (organic Mediterranean island surrounded by sloping seabed to SEA_LEVEL - 8, flat cities/airport, twin mountains, canyons)
export function getGroundHeight(x, z) {
  const coastDist = getIslandSignedDistance(x, z);
  // Outside organic island shoreline: smooth sandy slope into Mediterranean seabed (SEA_LEVEL - 8 = -9.6m)
  if (coastDist > 0) {
    const seaT = THREE.MathUtils.clamp(coastDist / 135, 0, 1);
    return THREE.MathUtils.lerp(SEA_LEVEL + 0.12, SEA_LEVEL - 8.0, cosineRamp(seaT));
  }
  // South sandy beach slope directly below Airport seawall (z > 635)
  if (z > 635 && x > -360 && x < 275) {
    const seaT = THREE.MathUtils.clamp((z - 635) / 52, 0, 1);
    return THREE.MathUtils.lerp(0, SEA_LEVEL - 2.2, seaT);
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

  // Smoothly taper island outer margin down to sandy beach & shoreline (-78..0m inside coast)
  if (coastDist > -78) {
    const beachT = THREE.MathUtils.smoothstep(coastDist, -78, 0);
    y = THREE.MathUtils.lerp(y, SEA_LEVEL + 0.12, beachT);
  }

  return y;
}

// Single authoritative surface height (airport tarmac/hangar clamped to 0.06, bridges & curved roads prioritized!)
export function getSurfaceHeight(x, z) {
  // Airport tarmac, runway & open main hangar floor strictly flat at 0.06 so aircraft/trucks NEVER sink
  if (x >= -322 && x <= 232 && z >= 446 && z <= 634) {
    return 0.06;
  }
  const gY = getGroundHeight(x, z);
  const bY = getBridgeElevation(x, z);
  if (bY !== null) return Math.max(gY, bY);
  const cr = getCurvedRoadInfo(x, z);
  if (cr && cr.onRoad) return Math.max(gY, cr.y);
  return gY;
}

export function getTerrainHeight(x, z) {
  return getSurfaceHeight(x, z);
}

// Authoritative surface material classification for physics grip, splash & footsteps
export function getSurfaceType(x, z) {
  if (x >= -322 && x <= 232 && z >= 446 && z <= 634) return 'runway';
  if (getBridgeElevation(x, z) !== null) return 'road';
  if (getGroundHeight(x, z) < SEA_LEVEL - 0.12) return 'water';
  if (getCurvedRoadInfo(x, z)) return 'road';
  if (Math.abs(x) <= 340 && Math.abs(z) <= 340) {
    const dx = Math.abs(x - Math.round(x / 66) * 66);
    const dz = Math.abs(z - Math.round(z / 66) * 66);
    if (dx <= 7.8 || dz <= 7.8) return 'road';
  }
  if (Math.abs(x + 66) <= 12 && z >= 325 && z <= 455) return 'road';
  if (Math.abs(x) <= 110 && Math.abs(z + 880) <= 110) return 'road';
  if (Math.abs(x - 940) <= 110 && Math.abs(z) <= 110) return 'road';
  if (getIslandSignedDistance(x, z) > -26) return 'sand';
  return 'grass';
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

// Short crisp zone names backed by unified HIGHWAY_ZONES registry (#34)
export function getZoneName(x, z) {
  if (Math.hypot(x - LIDO_KIOSK_POS.x, z - LIDO_KIOSK_POS.z) < 75 || Math.hypot(x - LIDO_DOCK_POS.x, z - LIDO_DOCK_POS.z) < 55) return 'Lido Valverde';
  if (getIslandSignedDistance(x, z) > 8) return 'Mare';
  if (z > 635 && x > 320 && x < 420) return 'Porto Marina';
  if (z > 638) return 'Costa Sud';
  if (z >= 440 && z <= 638 && x >= -340 && x <= 250) return 'Aeroporto';
  if (Math.abs(x) <= 345 && Math.abs(z) <= 345) {
    const r = Math.hypot(x, z);
    if (r <= 125) return 'Metropoli';
    if (r <= 250) return 'Centro Nord';
    return 'Periferia';
  }
  if (Math.abs(x) <= 165 && Math.abs(z + 880) <= 165) return 'Valverde';
  if (Math.abs(x - 940) <= 165 && Math.abs(z) <= 165) return 'Pietralta';
  if (x >= 345 && x <= 825 && Math.abs(z) <= 28) return HIGHWAY_ZONES.A4.label;
  if (z <= -345 && z >= -775 && Math.abs(x) <= 28) return HIGHWAY_ZONES.A1.label;
  if (Math.abs(x + 66) <= 28 && z > 335 && z < 450) return HIGHWAY_ZONES.SC.label;
  if (getCurvedRoadInfo(x, z)) return 'Strada Panoramica';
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
    this.buildingAABBs = []; // Full 3D building AABBs for Jet 3-zone collision (#40)
    this.parkBlocks = [];    // 20-25% of Metropoli blocks reserved as parks, piazzas & parking (#73)
    this.slidingDoors = [];
    this.trashPoints = [];
    this.atms = [];
    this.tollGates = [];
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
    this._buildCurvedScenicRoads();
    this._buildCitiesAndBuildings();
    this._buildPhysicalATMsAndTownDetails();

    // Build High Mountain Cable-Stayed & Arch Viaducts
    buildHighMountainViaducts(
      this.scene,
      this.weather,
      getBridgeElevation,
      getGroundHeight,
      (a, b, c, d, tag) => this._registerStaticBox(a, b, c, d, tag)
    );

    // Build 3 Architectural City Toll / Dogana Gates (#222)
    this.tollGates = buildCityTollGates(
      this.scene,
      (a, b, c, d, tag) => this._registerStaticBox(a, b, c, d, tag)
    );

    // Build Fenced Coastal International Airport, Open Walkable Hangar, Living Skies & Animated Gates
    this.coastAnim = buildCoastAndAirport(
      this,
      this.scene,
      this.weather,
      (cfg) => this._addBuilding(cfg),
      (a, b, c, d, tag) => this._registerStaticBox(a, b, c, d, tag),
      (x, z, r, tag) => this._registerStaticCircle(x, z, r, tag),
      (aabb) => this.buildingAABBs.push(aabb)
    );

    // Build Full 360° Mediterranean Sea, Lido Valverde, Outer Buoys, Marina Pier & Coastal Lighthouse
    const seaFeatures = buildMediterraneanSeaAndCoastFeatures(
      this.scene,
      getGroundHeight,
      (a, b, c, d, tag) => this._registerStaticBox(a, b, c, d, tag),
      (x, z, r, tag) => this._registerStaticCircle(x, z, r, tag)
    );
    Object.assign(this.coastAnim, seaFeatures);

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
    const size = 2900;
    const segs = 192;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    geo.translate(ISLAND_CENTER_X, 0, ISLAND_CENTER_Z);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const col = new THREE.Color();
    const cLush = new THREE.Color(0x3e7a34);
    const cOlive = new THREE.Color(0x5b7f36);
    const cEarth = new THREE.Color(0x8a7d56);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getGroundHeight(x, z);
      pos.setY(i, y);

      const coastDist = getIslandSignedDistance(x, z);
      const nLow = 0.5 + 0.5 * Math.sin(x * 0.011 + Math.cos(z * 0.009) * 1.6);
      const nPatch = 0.5 + 0.5 * Math.cos(x * 0.023 - z * 0.019);

      if (coastDist > -22 || (z > 628 && x > -360 && x < 275)) {
        // Sandy Mediterranean beach & submerged coastal seabed
        col.setHex(coastDist > 18 ? 0x6b8799 : 0xd9c293);
      } else if (y < -4) {
        col.setHex(0x566473); // rocky canyon gorge walls
      } else if (y <= 0.18) {
        // Flat urban grass / natural meadow tint
        col.copy(cLush).lerp(cOlive, nLow * 0.65);
      } else if (y < 24) {
        // Natural rolling Mediterranean hills (#60: #3e7a34, #5b7f36, #8a7d56)
        col.copy(cLush).lerp(cOlive, nLow);
        if (nPatch > 0.64) col.lerp(cEarth, (nPatch - 0.64) * 1.4);
      } else if (y < 52) {
        col.copy(cOlive).lerp(cEarth, 0.55 + nLow * 0.25);
      } else {
        col.setHex(0x868c92); // rocky high mountain peaks
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const groundTex = makeNaturalGroundTexture();
    const mat = new THREE.MeshStandardMaterial({
      map: groundTex,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02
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

    const addRoad = (x, z, w, l, horizontal, skipCenterLine = false) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, l), roadMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.03, z);
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      if (!skipCenterLine) {
        const dash = new THREE.Mesh(
          new THREE.PlaneGeometry(horizontal ? w : 0.34, horizontal ? 0.34 : l),
          yellowLineMat
        );
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(x, 0.06, z);
        this.scene.add(dash);
      }
    };

    // 1. EXPANDED METROPOLI 10x10 BLOCKS (11 roads N-S + 11 roads E-W from -330 to +330)
    // Skip continuous yellow centerlines so they break 1.5m before every crosswalk (#67)
    for (let i = -5; i <= 5; i++) {
      const p = i * 66;
      addRoad(p, 0, 14, 676, false, true);
      addRoad(0, p, 676, 14, true, true);
    }

    // Instanced segmented yellow centerlines between Metropoli intersections (broken 11.7m from intersection center = 1.5m before crosswalks #67!)
    const segLen = 66 - 23.4; // 42.6m clean mid-block segment
    const nsSegGeo = new THREE.PlaneGeometry(0.32, segLen);
    nsSegGeo.rotateX(-Math.PI / 2);
    const ewSegGeo = new THREE.PlaneGeometry(segLen, 0.32);
    ewSegGeo.rotateX(-Math.PI / 2);
    const nsSegPos = [];
    const ewSegPos = [];
    for (let i = -5; i <= 5; i++) {
      const roadC = i * 66;
      for (let j = -5; j < 5; j++) {
        const mid = j * 66 + 33;
        nsSegPos.push({ x: roadC, z: mid });
        ewSegPos.push({ x: mid, z: roadC });
      }
    }
    const lineDummy = new THREE.Object3D();
    const nsLines = new THREE.InstancedMesh(nsSegGeo, yellowLineMat, nsSegPos.length);
    nsSegPos.forEach((p, idx) => {
      lineDummy.position.set(p.x, 0.06, p.z);
      lineDummy.rotation.set(0, 0, 0);
      lineDummy.scale.set(1, 1, 1);
      lineDummy.updateMatrix();
      nsLines.setMatrixAt(idx, lineDummy.matrix);
    });
    nsLines.instanceMatrix.needsUpdate = true;
    const ewLines = new THREE.InstancedMesh(ewSegGeo, yellowLineMat, ewSegPos.length);
    ewSegPos.forEach((p, idx) => {
      lineDummy.position.set(p.x, 0.06, p.z);
      lineDummy.updateMatrix();
      ewLines.setMatrixAt(idx, lineDummy.matrix);
    });
    ewLines.instanceMatrix.needsUpdate = true;
    this.scene.add(nsLines, ewLines);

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

    // 3. Expanded VALVERDE (North Countryside Town centered at 0, -880 — clean lot pads added per building #76/#77!)
    for (let i = -1; i <= 1; i++) {
      addRoad(i * 66, -880, 14, 210, false, true);
      addRoad(0, -880 + i * 66, 210, 14, true, true);
    }
    addRoad(0, -782, 24, 24, false, true); // smooth connector from North Viaduct

    // 4. Expanded PIETRALTA (East Countryside Town centered at 940, 0 — clean lot pads added per building #76/#77!)
    for (let i = -1; i <= 1; i++) {
      addRoad(940 + i * 66, 0, 14, 210, false, true);
      addRoad(940, i * 66, 210, 14, true, true);
    }
    addRoad(832, 0, 24, 24, true, true); // smooth connector from East Mountain Bridge

    // Italian green highway overhead signs using unified HIGHWAY_ZONES registry (#34, #56 — clearance >= 7.2m!)
    this._addHighwaySign(0, -342, 0, HIGHWAY_ZONES.A1.northText);
    this._addHighwaySign(0, -778, Math.PI, HIGHWAY_ZONES.A1.southText);
    this._addHighwaySign(342, 0, -Math.PI / 2, HIGHWAY_ZONES.A4.eastText);
    this._addHighwaySign(828, 0, Math.PI / 2, HIGHWAY_ZONES.A4.westText);
    this._addHighwaySign(-66, 355, Math.PI, HIGHWAY_ZONES.SC.southText);
  }

  // Curved Extraurban Scenic Roads with sloped gray road-cut embankments (#135, #221)
  _buildCurvedScenicRoads() {
    _ensureCurvedRoadHeights();
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x2a303a, roughness: 0.88, metalness: 0.04 });
    this.weather.registerRoadMaterial(roadMat);
    const bankMat = new THREE.MeshStandardMaterial({ color: 0x7c8591, roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide });
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

    for (const road of CURVED_ROADS) {
      const pts = road.pts;
      const hw = road.halfWidth;
      const pos = [];
      const uvs = [];
      const idx = [];
      const bankPos = [];
      const bankIdx = [];
      const linePos = [];
      const lineIdx = [];

      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const lx = p.x - p.nx * hw, lz = p.z - p.nz * hw;
        const rx = p.x + p.nx * hw, rz = p.z + p.nz * hw;
        pos.push(lx, p.y + 0.05, lz, rx, p.y + 0.05, rz);
        uvs.push(0, i * 0.25, 1, i * 0.25);

        // White center dashed ribbon every other segment
        const clx = p.x - p.nx * 0.18, clz = p.z - p.nz * 0.18;
        const crx = p.x + p.nx * 0.18, crz = p.z + p.nz * 0.18;
        linePos.push(clx, p.y + 0.09, clz, crx, p.y + 0.09, crz);

        // Sloped gray cut/fill embankments on both shoulders whenever hill differs by > 0.6m (#135)
        const bankW = 4.6;
        const gL = getGroundHeight(lx - p.nx * bankW, lz - p.nz * bankW);
        const gR = getGroundHeight(rx + p.nx * bankW, rz + p.nz * bankW);
        const baseIdx = i * 4;
        bankPos.push(
          lx, p.y + 0.02, lz,
          lx - p.nx * bankW, Math.min(p.y - 0.1, gL - 0.4), lz - p.nz * bankW,
          rx, p.y + 0.02, rz,
          rx + p.nx * bankW, Math.min(p.y - 0.1, gR - 0.4), rz + p.nz * bankW
        );

        if (i > 0) {
          const a = (i - 1) * 2, b = a + 1, c = i * 2, d = c + 1;
          idx.push(a, c, b, b, c, d);
          if (i % 2 === 1) lineIdx.push(a, c, b, b, c, d);

          const pPrev = pts[i - 1];
          const needBank = Math.abs(getGroundHeight(p.x, p.z) - p.y) > 0.55 || Math.abs(getGroundHeight(pPrev.x, pPrev.z) - pPrev.y) > 0.55;
          if (needBank) {
            const pBase = (i - 1) * 4;
            bankIdx.push(pBase, baseIdx, pBase + 1, pBase + 1, baseIdx, baseIdx + 1);
            bankIdx.push(pBase + 2, pBase + 3, baseIdx + 2, pBase + 3, baseIdx + 3, baseIdx + 2);
          }
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, roadMat);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.scene.add(mesh);

      if (lineIdx.length > 0) {
        const lGeo = new THREE.BufferGeometry();
        lGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
        lGeo.setIndex(lineIdx);
        const lMesh = new THREE.Mesh(lGeo, lineMat);
        lMesh.castShadow = false;
        this.scene.add(lMesh);
      }

      if (bankIdx.length > 0) {
        const bGeo = new THREE.BufferGeometry();
        bGeo.setAttribute('position', new THREE.Float32BufferAttribute(bankPos, 3));
        bGeo.setIndex(bankIdx);
        bGeo.computeVertexNormals();
        const bMesh = new THREE.Mesh(bGeo, bankMat);
        bMesh.castShadow = false;
        bMesh.receiveShadow = false;
        this.scene.add(bMesh);
      }
    }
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

      // Glowing door lintel strip ONLY on enterable buildings (#152)
      const lintel = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 0.16, 0.22),
        new THREE.MeshBasicMaterial({ color: neonColor })
      );
      lintel.position.set(0, 3.74, 0.18);
      doorFrame.add(lintel);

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

    // Clean light stone-paver lot pad calibrated to building footprint + 2.2m for village/suburban lots (#76, #77)
    if (city === 'Valverde' || city === 'Pietralta') {
      const gY = getGroundHeight(x, z);
      const paverMat = new THREE.MeshStandardMaterial({ color: 0xb9b5aa, roughness: 0.86, metalness: 0.02 });
      const lotPad = new THREE.Mesh(new THREE.BoxGeometry(w + 2.2, 0.12, d + 2.2), paverMat);
      lotPad.position.set(x, gY + 0.06, z);
      lotPad.receiveShadow = true;
      group.add(lotPad);
    }

    this.scene.add(group);
    this._registerStaticBox(
      x - w / 2 - 0.5,
      x + w / 2 + 0.5,
      z - d / 2 - 0.5,
      z + d / 2 + 0.5,
      'building'
    );
    // Register full 3D AABB for Jet Privato Coastal 3-zone building collision (#40)
    const totalH = style === 'glass_skyscraper' ? h + 14 : h + 1.5;
    this.buildingAABBs.push({
      id: id || `bld_${Math.round(x)}_${Math.round(z)}`,
      minX: x - w / 2,
      maxX: x + w / 2,
      minY: 0,
      maxY: totalH,
      minZ: z - d / 2,
      maxZ: z + d / 2
    });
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
    // New Phase 3 Enterable Landmarks: Dealership & Free Starter Periferia Studio (#185, #186)
    putSpecial(-165, -33, { id: 'metro_dealership', name: 'Concessionaria Auto Metropoli', type: 'dealership', city: 'Metropoli', w: 42, d: 34, h: 14, color: '#1e293b', signText: 'CONCESSIONARIA AUTO', neonColor: '#f43f5e', doorSide: 'S', style: 'glass_terminal' });
    putSpecial(-231, 99, { id: 'starter_studio_periferia', name: 'Monolocale Periferia (Casa)', type: 'home_studio', city: 'Metropoli', w: 28, d: 26, h: 12, color: '#d6ccc2', signText: 'CASA • MONOLOCALE', neonColor: '#22c55e', doorSide: 'N', style: 'concrete_house', shapeVariant: 1 });

    // --- 2. GRADUATED 10x10 METROPOLI SKYLINE (Smooth taper: Corporate Glass Towers -> Mixed Urban -> 5-6 Floor Concrete -> Concrete Houses!) ---
    const coords = [-297, -231, -165, -99, -33, 33, 99, 165, 231, 297];
    const concretePalette = ['#c7cbd1', '#d6cfc2', '#aeb7c4', '#c5beb2', '#9ea9b8', '#dcd6ca'];
    const housePalette = ['#e2e8f0', '#ddd6c7', '#cbd5e1', '#d6ccc2', '#cfd8dc'];

    // Reserve ~22% of Metropoli blocks as urban parks, Italian piazzas & open parking lots (#73)
    const reservedOpenBlocks = new Map([
      ['-99,-99', 'park'], ['165,-33', 'park'], ['-165,33', 'park'], ['99,99', 'park'],
      ['-231,-99', 'park'], ['231,99', 'park'], ['-165,-231', 'park'], ['165,231', 'park'],
      ['0,0', 'plaza'], ['-165,-99', 'plaza'], ['165,33', 'plaza'], ['-99,165', 'plaza'],
      ['99,-165', 'plaza'], ['231,-165', 'plaza'], ['-231,165', 'plaza'],
      ['-33,165', 'parking'], ['33,-165', 'parking'], ['165,-99', 'parking'],
      ['-165,99', 'parking'], ['231,-33', 'parking'], ['-231,33', 'parking']
    ]);

    for (const bx of coords) {
      for (const bz of coords) {
        if (specialBlocks.has(`${bx},${bz}`)) continue;
        const openKind = reservedOpenBlocks.get(`${bx},${bz}`);
        if (openKind) {
          this.parkBlocks.push({ bx, bz, kind: openKind });
          continue;
        }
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

    // --- 3. EXPANDED VALVERDE (North Coastal Town around 0, -880 — Mediterranean pastel & sea villas!) ---
    this._addBuilding({ id: 'valv_hospital', name: 'Ospedale di Valverde', type: 'hospital', city: 'Valverde', x: -33, z: -913, w: 34, d: 30, h: 16, color: '#dbeafe', signText: 'OSPEDALE VALVERDE', neonColor: '#38bdf8', doorSide: 'S', style: 'modern' });
    this._addBuilding({ id: 'valv_er', name: 'Pronto Soccorso Valverde', type: 'er', city: 'Valverde', x: 33, z: -913, w: 32, d: 28, h: 12, color: '#f1f5f9', signText: '✚ PS VALVERDE', neonColor: '#ef4444', doorSide: 'S', style: 'modern' });
    this._addBuilding({ id: 'valv_jobs', name: 'Trova Lavoro — Valverde', type: 'jobs', city: 'Valverde', x: -33, z: -847, w: 30, d: 28, h: 14, color: '#f5ebe0', signText: 'TROVA LAVORO', neonColor: '#f59e0b', doorSide: 'N', style: 'concrete_midrise' });
    this._addBuilding({ id: 'valv_bank', name: 'Filiale Banca Valverde', type: 'bank', city: 'Valverde', x: 33, z: -847, w: 30, d: 28, h: 14, color: '#e3d5ca', signText: 'BANCA VALVERDE €', neonColor: '#22c55e', doorSide: 'N', style: 'concrete_midrise' });
    this._addBuilding({ id: 'valv_gunshop', name: 'Armeria di Campagna Valverde', type: 'gunshop', city: 'Valverde', x: -99, z: -913, w: 26, d: 26, h: 10, color: '#d5bdaf', signText: 'ARMERIA VALVERDE', neonColor: '#f97316', doorSide: 'E', style: 'concrete_house' });
    this._addBuilding({ id: 'valv_market', name: 'Negozietto di Valverde', type: 'market', city: 'Valverde', x: 99, z: -913, w: 26, d: 26, h: 10, color: '#f2e8cf', signText: 'ALIMENTARI VALVERDE', neonColor: '#22c55e', doorSide: 'W', style: 'concrete_house' });
    // Buyable Sea-View Villa & Nautical Shop facing Lido Valverde (#185, #186)
    this._addBuilding({ id: 'villa_valverde', name: 'Villa Valverde Vista Mare', type: 'home_villa', city: 'Valverde', x: -33, z: -972, w: 24, d: 20, h: 10, color: '#fefae0', signText: 'VILLA VISTA MARE', neonColor: '#38bdf8', doorSide: 'S', style: 'concrete_house', shapeVariant: 1 });
    this._addBuilding({ id: 'nautica_valverde', name: 'Nautica Lido Valverde', type: 'nautical', city: 'Valverde', x: 33, z: -972, w: 24, d: 20, h: 9, color: '#e0f2fe', signText: 'NAUTICA & BARCHE', neonColor: '#0ea5e9', doorSide: 'N', style: 'concrete_house', shapeVariant: 1 });
    for (const [hx, hz, hv] of [[-99, -847, 0], [99, -847, 1]]) {
      this._addBuilding({ id: `valv_h_${hv}`, name: 'Casa Costiera Valverde', type: 'deco', city: 'Valverde', x: hx, z: hz, w: 22, d: 20, h: 8 + (hv % 3) * 2, color: hv === 0 ? '#faedcd' : '#e9edc9', style: 'concrete_house', shapeVariant: hv, enterable: false });
    }

    // --- 4. EXPANDED PIETRALTA (East Hilltop Town around 940, 0 — warm terracotta & stone!) ---
    this._addBuilding({ id: 'piet_hospital', name: 'Ospedale di Pietralta', type: 'hospital', city: 'Pietralta', x: 907, z: -33, w: 34, d: 30, h: 16, color: '#dbeafe', signText: 'OSPEDALE PIETRALTA', neonColor: '#38bdf8', doorSide: 'S', style: 'modern' });
    this._addBuilding({ id: 'piet_er', name: 'Pronto Soccorso Pietralta', type: 'er', city: 'Pietralta', x: 973, z: -33, w: 32, d: 28, h: 12, color: '#f1f5f9', signText: '✚ PS PIETRALTA', neonColor: '#ef4444', doorSide: 'S', style: 'modern' });
    this._addBuilding({ id: 'piet_jobs', name: 'Trova Lavoro — Pietralta', type: 'jobs', city: 'Pietralta', x: 907, z: 33, w: 30, d: 28, h: 14, color: '#e6ccb2', signText: 'TROVA LAVORO', neonColor: '#f59e0b', doorSide: 'N', style: 'concrete_midrise' });
    this._addBuilding({ id: 'piet_bank', name: 'Filiale Banca Pietralta', type: 'bank', city: 'Pietralta', x: 973, z: 33, w: 30, d: 28, h: 14, color: '#ddb892', signText: 'BANCA PIETRALTA €', neonColor: '#22c55e', doorSide: 'N', style: 'concrete_midrise' });
    this._addBuilding({ id: 'piet_market', name: 'Bottega di Pietralta', type: 'market', city: 'Pietralta', x: 907, z: 99, w: 26, d: 26, h: 10, color: '#e9c46a', signText: 'BOTTEGA PIETRALTA', neonColor: '#f59e0b', doorSide: 'N', style: 'concrete_house', shapeVariant: 0 });
    this._addBuilding({ id: 'piet_hotel', name: 'Locanda Torre Pietralta', type: 'tower', city: 'Pietralta', x: 973, z: -99, w: 28, d: 28, h: 32, color: '#c9ada7', signText: 'HOTEL PIETRALTA', neonColor: '#38bdf8', doorSide: 'S', hasElevator: true, style: 'concrete_midrise' });
    // Buyable Rustic Hilltop House in Pietralta (#185)
    this._addBuilding({ id: 'casa_pietralta', name: 'Casa Rustica Pietralta', type: 'home_rustic', city: 'Pietralta', x: 907, z: -99, w: 22, d: 20, h: 9.5, color: '#e09f7d', signText: 'CASA RUSTICA', neonColor: '#f59e0b', doorSide: 'S', style: 'concrete_house', shapeVariant: 0 });
    for (const [hx, hz, hv] of [[973, 99, 1], [1038, -33, 2], [1038, 33, 3]]) {
      this._addBuilding({ id: `piet_h_${hv}`, name: 'Casa Pietralta', type: 'deco', city: 'Pietralta', x: hx, z: hz, w: 22, d: 20, h: 8 + (hv % 3) * 2, color: hv % 2 === 0 ? '#e6b89c' : '#d8b499', style: 'concrete_house', shapeVariant: 0, enterable: false });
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

  // Physical Wall ATMs (#190), Rooftop 'H' Helipads (#147), Valverde Piazza Fountain & Pietralta Panoramic Belvedere
  _buildPhysicalATMsAndTownDetails() {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.35 });
    const screenMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.2 });
    const padMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide });

    const atmConfigs = [
      { id: 'atm_banca', label: 'Bancomat Banca Centrale', x: 119.8, z: -16, rotY: Math.PI / 2 },
      { id: 'atm_market', label: 'Bancomat Supermercato EuroFresh', x: -13.2, z: -86, rotY: Math.PI / 2 },
      { id: 'atm_valverde', label: 'Bancomat Piazza Valverde', x: 48.8, z: -844, rotY: Math.PI / 2 }
    ];
    for (const a of atmConfigs) {
      const g = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.05, 0.72), bodyMat);
      box.position.y = 1.02;
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.48), screenMat);
      scr.position.set(0, 1.38, 0.37);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.0, 20), padMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.06, 1.35);
      g.add(box, scr, ring);
      g.position.set(a.x, getGroundHeight(a.x, a.z), a.z);
      g.rotation.y = a.rotY;
      this.scene.add(g);
      this.atms.push({
        id: a.id,
        label: a.label,
        x: a.x + Math.sin(a.rotY) * 1.35,
        z: a.z + Math.cos(a.rotY) * 1.35
      });
    }

    // Rooftop 'H' Helipad markings on Ospedale Metropoli (-33,-33, h=28), Horizon Corp (33,33, h=122) & Torri Sud (-33,99, h=78)
    const hWhite = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const hRingMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
    for (const rp of [
      { x: -33, y: 28.9, z: -33, r: 6.2 },
      { x: 33, y: 126.1, z: 33, r: 6.5 },
      { x: -33, y: 79.8, z: 99, r: 6.0 }
    ]) {
      const hg = new THREE.Group();
      const rMesh = new THREE.Mesh(new THREE.RingGeometry(rp.r - 0.55, rp.r, 24), hRingMat);
      rMesh.rotation.x = -Math.PI / 2;
      const lBar = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 4.8), hWhite);
      lBar.rotation.x = -Math.PI / 2; lBar.position.set(-1.4, 0.02, 0);
      const rBar = lBar.clone(); rBar.position.x = 1.4;
      const cBar = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.85), hWhite);
      cBar.rotation.x = -Math.PI / 2; cBar.position.set(0, 0.02, 0);
      hg.add(rMesh, lBar, rBar, cBar);
      hg.position.set(rp.x, rp.y, rp.z);
      this.scene.add(hg);
    }

    // Valverde Piazza Coastal Fountain + Belltower at (-68, -948)
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.75 });
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.25 });
    const fY = getGroundHeight(-68, -948);
    const fGrp = new THREE.Group();
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.9, 16), stoneMat);
    basin.position.y = 0.45;
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.8, 16), waterMat);
    pool.rotation.x = -Math.PI / 2; pool.position.y = 0.82;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.65, 2.4, 10), stoneMat);
    spire.position.y = 1.4;
    fGrp.add(basin, pool, spire);
    fGrp.position.set(-68, fY, -948);
    this.scene.add(fGrp);
    this._registerStaticCircle(-68, -948, 3.5, 'prop');

    // Pietralta Panoramic Belvedere Balcony overlooking the mountain canyon at (852, -46)
    const bY = getGroundHeight(852, -46);
    const belv = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(10, 0.5, 16), stoneMat);
    deck.position.y = 0.25;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.0, 16), stoneMat);
    rail.position.set(-4.8, 0.9, 0);
    belv.add(deck, rail);
    belv.position.set(852, bY, -46);
    this.scene.add(belv);
  }

  _buildInstancedEnvironment() {
    const dummy = new THREE.Object3D();

    // 1 & 2. Instanced Mediterranean Flora Groves (Pines, Oaks, Cypresses, Bushes, Rocks, Coastal Palms, Tamarisks, Beach Reeds)
    // + Urban Parks, Piazzas, Parking Lots & Sidewalk Tree Planters (#61, #72, #73, #74, #75 + Coastal Flora)
    const floraAnim = buildMediterraneanFloraAndParks(
      this.scene,
      getGroundHeight,
      getBridgeElevation,
      (x, z, r, tag) => this._registerStaticCircle(x, z, r, tag),
      this.parkBlocks
    );
    if (this.coastAnim && floraAnim.reedUniforms) {
      this.coastAnim.reedUniforms = floraAnim.reedUniforms;
    }

    // 3. High-Poly Cantilevered Streetlamps strictly recessed away from curves, corners & ramps (#26, #44)
    const lampList = [];
    const isInsideRoadOrRamp = (lx, lz) => {
      // Exclude bridge/ramp corridors & canalized approaches completely
      if (Math.abs(lx) < 13.8 && lz < -315 && lz > -800) return true;
      if (Math.abs(lz) < 13.8 && lx > 315 && lx < 850) return true;
      if (Math.abs(lx + 66) < 13.2 && lz > 320 && lz < 465) return true;
      // Exclude Metropoli lanes AND intersection corner sweep zones (>= 10.2m from centerline, >= 14.5m from crossroad)
      if (Math.abs(lx) <= 345 && Math.abs(lz) <= 345) {
        const dxGrid = Math.abs(lx - Math.round(lx / 66) * 66);
        const dzGrid = Math.abs(lz - Math.round(lz / 66) * 66);
        if (dxGrid < 10.2 || dzGrid < 10.2) return true;
        if (dxGrid < 15.0 && dzGrid < 15.0) return true;
      }
      return false;
    };

    const pushLampSafe = (lp) => {
      if (!isInsideRoadOrRamp(lp.x, lp.z)) {
        lampList.push(lp);
      }
    };

    // Metropoli sidewalks recessed cleanly inside blocks (offset 10.6m from centerline, mid-block away from corners #26)
    for (let gx = -330; gx <= 330; gx += 66) {
      for (let gz = -330; gz <= 264; gz += 66) {
        pushLampSafe({ x: gx + 10.6, z: gz + 25, y: 0.22, rotY: Math.PI });
        pushLampSafe({ x: gx - 10.6, z: gz + 41, y: 0.22, rotY: 0 });
      }
    }
    // East High Cable-Stayed Viaduct streetlamps mounted strictly on outer parapet ±14.2m (#220)
    for (let x = 385; x <= 785; x += 44) {
      const y = getBridgeElevation(x, 0) ?? 0;
      lampList.push({ x, z: 14.2, y: y + 0.5, rotY: -Math.PI / 2 });
      lampList.push({ x, z: -14.2, y: y + 0.5, rotY: Math.PI / 2 });
    }
    // North Scenic Arch Viaduct streetlamps mounted strictly on outer parapet ±14.2m
    for (let z = -385; z >= -735; z -= 44) {
      const y = getBridgeElevation(0, z) ?? 0;
      lampList.push({ x: 14.2, z, y: y + 0.5, rotY: Math.PI });
      lampList.push({ x: -14.2, z, y: y + 0.5, rotY: 0 });
    }
    // Airport Coastal Boulevard streetlamps (±13.2m from x=-66)
    for (let z = 366; z <= 438; z += 36) {
      lampList.push({ x: -52.8, z, y: 0, rotY: Math.PI });
      lampList.push({ x: -79.2, z, y: 0, rotY: 0 });
    }
    // Valverde & Pietralta streetlamps (recessed 10.6m outside road lanes)
    for (let i = -1; i <= 1; i++) {
      lampList.push({ x: i * 66 + 10.6, z: -880 + 26, y: 0.12, rotY: Math.PI });
      lampList.push({ x: 940 + i * 66 + 10.6, z: 26, y: 0.12, rotY: Math.PI });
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

      this._registerStaticCircle(lp.x, lp.z, 0.35, 'lamp');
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

    // Outer Ocean Buoy Ring Containment (coastDist > 212m — beaches & coastal sea are 100% open for swimming & boating! #184)
    const coastDist = getIslandSignedDistance(rx, rz);
    if (coastDist > 212) {
      const dx = rx - ISLAND_CENTER_X;
      const dz = rz - ISLAND_CENTER_Z;
      const r = Math.hypot(dx, dz) || 1;
      const push = coastDist - 212;
      const inX = -dx / r;
      const inZ = -dz / r;
      rx += inX * push;
      rz += inZ * push;
      nx = inX;
      nz = inZ;
      hit = true;
      hitTag = 'sea_buoy';
    }

    // Keep widened 2+2 lane viaduct decks safely contained within parapet lanes (±12.8m) (#25, #220)
    if (rx > 356 && rx < 816 && Math.abs(rz) < 17) {
      if (rz < -12.8) { rz = -12.8; hit = true; nx = 0; nz = 1; hitTag = 'guardrail'; }
      if (rz > 12.8) { rz = 12.8; hit = true; nx = 0; nz = -1; hitTag = 'guardrail'; }
    }
    if (rz < -356 && rz > -766 && Math.abs(rx) < 17) {
      if (rx < -12.8) { rx = -12.8; hit = true; nx = 1; nz = 0; hitTag = 'guardrail'; }
      if (rx > 12.8) { rx = 12.8; hit = true; nx = -1; nz = 0; hitTag = 'guardrail'; }
    }

    return { x: rx, z: rz, hit, nx, nz, hitTag };
  }

  // Updates sliding glass doors, traffic lights, airport gates, ocean/foam/boats/lighthouse/reeds & full AI airliner circuit
  updateDoors(dt, playerPos) {
    const timeSec = performance.now() * 0.001;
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
      // Animate airport lifting barrier access gates (#43)
      if (this.coastAnim.airportGates) {
        for (const g of this.coastAnim.airportGates) {
          const d = Math.hypot(playerPos.x - g.x, playerPos.z - g.z);
          const target = d < 24 ? 1 : 0;
          g.openAmt += (target - g.openAmt) * Math.min(1, dt * 4.5);
          g.pivot.rotation.z = g.openAmt * 1.32;
        }
      }
      // Update Mediterranean sea shader uniforms, foam, moored boats, lighthouse beam & coastal reeds
      updateSeaAndFloraAnimation(this.coastAnim, dt, timeSec, this.weather);

      // Update City Toll Gate arms (open if paid, smashed, or AI traffic passing)
      if (this.tollGates) {
        for (const tg of this.tollGates) {
          if (tg.smashedTimer > 0) tg.smashedTimer = Math.max(0, tg.smashedTimer - dt);
          if (tg.promptCooldown > 0) tg.promptCooldown = Math.max(0, tg.promptCooldown - dt);
          const isOpen = tg.smashedTimer > 0 || tg.paidUntil > timeSec;
          const target = isOpen ? 1 : 0;
          tg.openAmt += (target - tg.openAmt) * Math.min(1, dt * 6.5);
          for (const arm of tg.arms) {
            arm.pivot.rotation.z = arm.side * tg.openAmt * 1.32;
          }
        }
      }

      // Update Living Skies (#219): 2 High-Altitude Orbiting Airliners + 2 Helipad-Cycling AI Helicopters
      if (this.coastAnim.highOrbitAirliners) {
        for (const ha of this.coastAnim.highOrbitAirliners) {
          ha.angle += ha.speed * dt;
          const x = ha.cx + Math.cos(ha.angle) * ha.rx;
          const z = ha.cz + Math.sin(ha.angle) * ha.rz;
          const dx = -Math.sin(ha.angle) * ha.rx * Math.sign(ha.speed);
          const dz = Math.cos(ha.angle) * ha.rz * Math.sign(ha.speed);
          ha.mesh.position.set(x, ha.alt, z);
          ha.mesh.rotation.set(0.08 * Math.sign(ha.speed), Math.atan2(-dz, dx), 0);
        }
      }
      if (this.coastAnim.aiHelicopters) {
        for (const h of this.coastAnim.aiHelicopters) {
          h.mainRotor.rotation.y += dt * (h.phase === 'idle' ? 7.5 : 22.0);
          h.tailRotor.rotation.x += dt * 28.0;
          const curPad = h.pads[h.padIdx];
          const nxtPad = h.pads[h.nextPadIdx];
          if (h.phase === 'idle') {
            h.timer -= dt;
            h.root.rotation.x *= Math.exp(-4 * dt);
            if (h.timer <= 0) h.phase = 'takeoff';
          } else if (h.phase === 'takeoff') {
            h.y += 12 * dt;
            if (h.y >= Math.max(curPad.y + 24, h.cruiseAlt)) {
              h.phase = 'cruise';
            }
          } else if (h.phase === 'cruise') {
            const dx = nxtPad.x - h.x;
            const dz = nxtPad.z - h.z;
            const dist = Math.hypot(dx, dz);
            const targetH = Math.atan2(-dx, -dz);
            let dh = targetH - h.heading;
            while (dh > Math.PI) dh -= Math.PI * 2;
            while (dh < -Math.PI) dh += Math.PI * 2;
            h.heading += dh * Math.min(1, dt * 2.5);
            const spd = Math.min(28, Math.max(8, dist * 0.65));
            if (dist > 3.5) {
              h.x += (dx / dist) * spd * dt;
              h.z += (dz / dist) * spd * dt;
              h.y += (h.cruiseAlt - h.y) * Math.min(1, dt * 1.4);
              h.root.rotation.x = THREE.MathUtils.lerp(h.root.rotation.x, -0.14, Math.min(1, dt * 3));
            } else {
              h.phase = 'descend';
            }
          } else if (h.phase === 'descend') {
            h.x += (nxtPad.x - h.x) * Math.min(1, dt * 3);
            h.z += (nxtPad.z - h.z) * Math.min(1, dt * 3);
            h.y -= 9.5 * dt;
            h.root.rotation.x *= Math.exp(-4 * dt);
            if (h.y <= nxtPad.y) {
              h.y = nxtPad.y;
              h.padIdx = h.nextPadIdx;
              h.nextPadIdx = (h.padIdx + 1) % h.pads.length;
              h.phase = 'idle';
              h.timer = 12.0;
            }
          }
          h.root.position.set(h.x, h.y, h.z);
          h.root.rotation.y = h.heading;
        }
      }

      // Full-runway commercial AI airliner state machine: yields to player on runway, smooth roll/rotate/climb, y >= 88m circuit (#36, #49, #51)
      const playerOnRunway = playerPos &&
        playerPos.x >= -275 && playerPos.x <= 215 &&
        Math.abs(playerPos.z - 598) < 22 &&
        (playerPos.y || 0) < 16;

      for (const a of this.coastAnim.airliners) {
        if (a.state === 'hold_threshold') {
          a.x = -245; a.y = 0.1; a.z = 598; a.speed = 0;
          a.mesh.position.set(a.x, a.y, a.z);
          a.mesh.rotation.set(0, 0, 0);
          if (!playerOnRunway) {
            a.timer -= dt;
            if (a.timer <= 0) {
              a.state = 'takeoff_roll';
              a.speed = 4;
            }
          }
        } else if (a.state === 'takeoff_roll') {
          a.speed = Math.min(68, a.speed + 16.5 * dt);
          a.x += a.speed * dt;
          const rotT = THREE.MathUtils.clamp((a.x - 10) / 85, 0, 1);
          const pitch = rotT * 0.21;
          if (a.x > 65) {
            a.y += Math.sin(pitch) * a.speed * dt;
          }
          a.mesh.position.set(a.x, a.y, 598);
          a.mesh.rotation.set(0, 0, pitch);
          if (a.x >= 165) {
            a.state = 'rotate_climb';
          }
        } else if (a.state === 'rotate_climb') {
          a.speed = Math.min(78, a.speed + 8 * dt);
          a.x += a.speed * dt;
          a.y = Math.min(96, a.y + 18.5 * dt);
          const pitch = a.y < 92 ? 0.20 : THREE.MathUtils.lerp(0.20, 0.04, (a.y - 92) / 4);
          a.mesh.position.set(a.x, a.y, 598);
          a.mesh.rotation.set(0, 0, pitch);
          if (a.x >= 460 && a.y >= 92) {
            a.state = 'coastal_circuit';
            a.circuitT = 0;
          }
        } else if (a.state === 'coastal_circuit') {
          // Wide elevated scenic circuit strictly over the open ocean (y >= 94m everywhere!)
          a.circuitT += dt * 0.036;
          const t = Math.min(1, a.circuitT);
          const ang = -Math.PI * 0.5 + t * Math.PI * 1.5;
          const cx = -90, cz = 960;
          const rx = 550, rz = 362;
          const x = cx + Math.cos(ang) * rx;
          const z = cz + Math.sin(ang) * rz;
          const dx = -Math.sin(ang) * rx;
          const dz = Math.cos(ang) * rz;
          const alt = 94 + Math.sin(t * Math.PI) * 46;
          a.x = x; a.y = alt; a.z = z;
          a.mesh.position.set(x, alt, z);
          a.mesh.rotation.set(0.22, Math.atan2(-dz, dx), 0);
          if (t >= 1) {
            a.state = 'final_approach';
            a.circuitT = 0;
          }
        } else if (a.state === 'final_approach') {
          // If player is occupying runway during approach, stay high (go-around at y = 94m!)
          if (playerOnRunway && a.x < -300) {
            a.state = 'coastal_circuit';
            a.circuitT = 0.08;
            continue;
          }
          a.circuitT += dt * 0.11;
          const t = Math.min(1, a.circuitT);
          a.x = THREE.MathUtils.lerp(-640, -245, t);
          a.y = THREE.MathUtils.lerp(94, 0.1, t);
          a.z = 598;
          a.mesh.position.set(a.x, a.y, a.z);
          a.mesh.rotation.set(0, 0, -0.10 * (1 - t * 0.6));
          if (t >= 1) {
            a.state = 'hold_threshold';
            a.timer = 5.5;
          }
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

  findNearestATM(x, z, maxDist = 4.2) {
    let best = null, bestD = maxDist;
    for (let i = 0; i < this.atms.length; i++) {
      const a = this.atms[i];
      const d = Math.hypot(x - a.x, z - a.z);
      if (d < bestD) { bestD = d; best = a; }
    }
    return best;
  }

  getSurfaceHeight(x, z) {
    return getSurfaceHeight(x, z);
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
