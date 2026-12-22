import * as THREE from 'three';
import { ROAD_Y } from './materials.js';

// Authoritative 4-City Coordinates, 2+2 Spline Viaducts, Extraurban Scenic Roads & Unified Directed ROAD_GRAPH
// Eliminates all simplified city stubs and axial bridge U-turn loops.

export const CITY_DEFS = {
  Metropoli: {
    id: 'Metropoli',
    centerX: 0,
    centerZ: 0,
    gridIndices: [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5], // 11 avenues -> 10x10 blocks (-330..330)
    spacing: 66,
    roadHalfWidth: 7.6, // 2 lanes x 3.8 each (7.6 halfWidth = 15.2 total carriageway)
    baseY: 0,
    radius: 356,
    hasTrafficLights: true
  },
  Valverde: {
    id: 'Valverde',
    centerX: 0,
    centerZ: -880,
    gridIndices: [-2, -1, 0, 1, 2], // 5 avenues -> 4x4 full urban blocks (-132..+132 around 0,-880)
    spacing: 66,
    roadHalfWidth: 7.6,
    baseY: 0,
    radius: 175,
    hasTrafficLights: true
  },
  Pietralta: {
    id: 'Pietralta',
    centerX: 940,
    centerZ: 0,
    gridIndices: [-2, -1, 0, 1, 2], // 5 avenues -> 4x4 full urban blocks (808..1072, -132..+132)
    spacing: 66,
    roadHalfWidth: 7.6,
    baseY: 0,
    radius: 175,
    hasTrafficLights: true
  },
  Lingotto: {
    id: 'Lingotto',
    centerX: -860,
    centerZ: 264,
    gridIndices: [-2, -1, 0, 1, 2], // 5 avenues -> 4x4 full financial mega-city (-992..-728, 132..396)
    spacing: 66,
    roadHalfWidth: 7.6,
    baseY: 0,
    radius: 175,
    hasTrafficLights: true
  }
};

export const HIGHWAY_ZONES = {
  A1: { code: 'A1', label: 'Viadotto A1', northText: 'A1 NORD  ↑  VALVERDE', southText: 'A1 SUD  ↑  METROPOLI' },
  A4: { code: 'A4', label: 'Viadotto A4', eastText: 'A4 EST  ↑  PIETRALTA', westText: 'A4 OVEST  ↑  METROPOLI' },
  A4S: { code: 'A4S', label: 'Viadotto A4 Sud', westText: 'A4 SUD  ↑  LINGOTTO • ZECCA', eastText: 'A4 SUD  ↑  METROPOLI' },
  SC: { code: 'SC', label: 'Costiera', southText: 'SC SUD  ↑  AEROPORTO' }
};

// 2+2 Viaduct cross-section constants:
// - Central concrete divider: width 2.4 (±1.2), height 0.95
// - 2 lanes x 3.6 per direction: lane centers at ±3.0 and ±6.6 (edge at ±8.4)
// - Outer emergency shoulders: 2.0 wide (±8.4 to ±10.4)
// - Outer concrete New Jersey walls at ±10.9 (total carriageway halfWidth = 10.6, full deck halfWidth = 11.4)
export const VIADUCT_SPEC = {
  dividerHalfW: 1.2,
  dividerHeight: 0.95,
  laneCenters: [3.0, 6.6],
  laneWidth: 3.6,
  shoulderWidth: 2.0,
  carriagewayHalfW: 10.4,
  barrierOffset: 10.9,
  deckHalfW: 11.5,
  girderThickness: 1.2
};

function cosineRamp(t) {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return 0.5 - 0.5 * Math.cos(c * Math.PI);
}

// Sample a Catmull-Rom 2+2 viaduct spline with smooth peak elevation & gentle curve banking
function _sampleViaductSpline({ id, label, ctrlPts, peakY, rampFrac = 0.26, fromCity, toCity, fromNode, toNode, style }) {
  const curve = new THREE.CatmullRomCurve3(
    ctrlPts.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'catmullrom',
    0.5
  );
  const length = curve.getLength();
  const steps = Math.max(40, Math.round(length / 8));
  const pts = [];
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const p = curve.getPointAt(u);
    const tan = curve.getTangentAt(u);
    const tLen = Math.hypot(tan.x, tan.z) || 1;
    const tx = tan.x / tLen;
    const tz = tan.z / tLen;
    // Right-hand normal (pointing right when looking along +t)
    const nx = -tz;
    const nz = tx;

    // Smooth cosine climb -> flat deck -> cosine descent
    let y = 0;
    if (u < rampFrac) y = peakY * cosineRamp(u / rampFrac);
    else if (u > 1 - rampFrac) y = peakY * cosineRamp((1 - u) / rampFrac);
    else y = peakY;

    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
    pts.push({ x: p.x, z: p.z, y, tx, tz, nx, nz, bank: 0, u });
  }

  // Compute gentle superelevation (banking) proportional to horizontal curvature
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1], cur = pts[i], next = pts[i + 1];
    const dtx = next.tx - prev.tx;
    const dtz = next.tz - prev.tz;
    const cross = cur.tx * dtz - cur.tz * dtx;
    cur.bank = THREE.MathUtils.clamp(cross * 0.28, -0.055, 0.055);
  }

  const pad = VIADUCT_SPEC.deckHalfW + 14;
  return {
    id, label, style, pts, length, peakY,
    halfWidth: VIADUCT_SPEC.deckHalfW,
    fromCity, toCity, fromNode, toNode,
    minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad
  };
}

// 4 Fluid Spline Viaducts / Highways connecting all 4 Cities + Airport
export const VIADUCT_SPLINES = [
  // 1. Viadotto A4 (Est): Metropoli (330, 0) -> Pietralta (808, 0) with gentle scenic curve over twin canyon
  _sampleViaductSpline({
    id: 'viaduct_a4',
    label: HIGHWAY_ZONES.A4.label,
    style: 'cable_stayed',
    ctrlPts: [
      [330, 0],
      [420, -8],
      [530, -14],
      [640, -8],
      [740, -2],
      [808, 0]
    ],
    peakY: 28,
    rampFrac: 0.26,
    fromCity: 'Metropoli',
    toCity: 'Pietralta',
    fromNode: 'Metropoli_5_0',
    toNode: 'Pietralta_-2_0'
  }),
  // 2. Viadotto A1 (Nord): Metropoli (0, -330) -> Valverde (0, -748) with fluid arch pass
  _sampleViaductSpline({
    id: 'viaduct_a1',
    label: HIGHWAY_ZONES.A1.label,
    style: 'arch',
    ctrlPts: [
      [0, -330],
      [8, -430],
      [14, -540],
      [8, -650],
      [0, -748]
    ],
    peakY: 22,
    rampFrac: 0.27,
    fromCity: 'Metropoli',
    toCity: 'Valverde',
    fromNode: 'Metropoli_0_-5',
    toNode: 'Valverde_0_2'
  }),
  // 3. Viadotto A4 Sud (Ovest / Sud-Ovest -> Lingotto!): Metropoli (-330, 66) -> Lingotto (-728, 264)
  _sampleViaductSpline({
    id: 'viaduct_a4_sud',
    label: HIGHWAY_ZONES.A4S.label,
    style: 'modern_arch',
    ctrlPts: [
      [-330, 66],
      [-418, 92],
      [-515, 152],
      [-618, 224],
      [-688, 256],
      [-728, 264]
    ],
    peakY: 24,
    rampFrac: 0.25,
    fromCity: 'Metropoli',
    toCity: 'Lingotto',
    fromNode: 'Metropoli_-5_1',
    toNode: 'Lingotto_2_0'
  }),
  // 4. Raccordo Costiero Sud (Metropoli Sud -66,330 -> Aeroporto -66,446)
  _sampleViaductSpline({
    id: 'viaduct_sc',
    label: HIGHWAY_ZONES.SC.label,
    style: 'ground_hwy',
    ctrlPts: [
      [-66, 330],
      [-66, 370],
      [-66, 412],
      [-66, 452]
    ],
    peakY: 0,
    rampFrac: 0.2,
    fromCity: 'Metropoli',
    toCity: 'Aeroporto',
    fromNode: 'Metropoli_-1_5',
    toNode: 'Airport_Entry'
  })
];

// Extraurban Scenic Curved Roads (2-lane + 1.25 gravel shoulders) connecting outer ring of all 4 cities
function _sampleScenicSpline(id, name, ctrlPts, halfWidth = 6.2) {
  const curve = new THREE.CatmullRomCurve3(
    ctrlPts.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'catmullrom',
    0.5
  );
  const length = curve.getLength();
  const steps = Math.max(28, Math.round(length / 6));
  const pts = [];
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const p = curve.getPointAt(u);
    const tan = curve.getTangentAt(u);
    const len = Math.hypot(tan.x, tan.z) || 1;
    const tx = tan.x / len, tz = tan.z / len;
    const nx = -tz, nz = tx;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
    pts.push({ x: p.x, z: p.z, y: 0, tx, tz, nx, nz });
  }
  const pad = halfWidth + 14;
  return {
    id, name, pts, halfWidth,
    minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad
  };
}

export const CURVED_ROADS = [
  // Strada Panoramica Ovest: Metropoli Ovest (-330, -198) -> Colline -> Valverde Ovest (-132, -880)
  _sampleScenicSpline('scenic_west', 'Strada Panoramica', [
    [-330, -198], [-440, -245], [-505, -405], [-468, -585], [-360, -735], [-235, -838], [-132, -880]
  ], 6.2),
  // Strada Panoramica Est: Pietralta Sud (940, 132) -> Colline Est -> Aeroporto Est (230, 476)
  _sampleScenicSpline('scenic_east', 'Strada Costiera Est', [
    [940, 132], [895, 275], [760, 378], [590, 442], [415, 470], [230, 476]
  ], 6.2),
  // Anello Panoramico Ovest-Sud: Lingotto Nord (-860, 132) -> Colline Occidentali -> Metropoli Ovest (-330, -66)
  _sampleScenicSpline('scenic_lingotto', 'Anello Lingotto', [
    [-860, 132], [-810, 18], [-715, -62], [-565, -88], [-440, -80], [-330, -66]
  ], 6.2)
];

// Terminal roundabouts at outer urban avenue ends (radius = 12.5)
export const ROUNDABOUTS = [
  { x: -132, z: -880, r: 12.0, city: 'Valverde' },
  { x: 132, z: -880, r: 12.0, city: 'Valverde' },
  { x: 940, z: -132, r: 12.0, city: 'Pietralta' },
  { x: 1072, z: 0, r: 12.0, city: 'Pietralta' },
  { x: -992, z: 264, r: 12.0, city: 'Lingotto' },
  { x: -860, z: 396, r: 12.0, city: 'Lingotto' }
];

let _scenicHeightsReady = false;
export function ensureScenicRoadHeights(getGroundHeightFn) {
  if (_scenicHeightsReady) return;
  _scenicHeightsReady = true;
  for (const r of CURVED_ROADS) {
    const rawY = r.pts.map((p, idx) => {
      if (idx === 0 || idx === r.pts.length - 1) return 0;
      return Math.max(0.08, getGroundHeightFn(p.x, p.z));
    });
    // Smooth longitudinal road profile so hills never produce jagged bumps
    for (let pass = 0; pass < 6; pass++) {
      for (let i = 1; i < rawY.length - 1; i++) {
        rawY[i] = rawY[i - 1] * 0.25 + rawY[i] * 0.5 + rawY[i + 1] * 0.25;
      }
    }
    // Pin exact endpoints smoothly into city grade (y = 0)
    for (let k = 0; k < 4 && k < rawY.length; k++) {
      const f = k / 4;
      rawY[k] *= f;
      rawY[rawY.length - 1 - k] *= f;
    }
    for (let i = 0; i < r.pts.length; i++) r.pts[i].y = rawY[i];
  }
}

// Helper: closest point on polyline
function _closestOnPolyline(x, z, pts) {
  let bestD2 = Infinity;
  let bestY = 0;
  let bestLat = 0;
  let bestBank = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const abx = b.x - a.x, abz = b.z - a.z;
    const abLen2 = abx * abx + abz * abz || 1;
    const t = THREE.MathUtils.clamp(((x - a.x) * abx + (z - a.z) * abz) / abLen2, 0, 1);
    const px = a.x + abx * t;
    const pz = a.z + abz * t;
    const dx = x - px;
    const dz = z - pz;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestY = a.y + (b.y - a.y) * t;
      const nx = a.nx + (b.nx - a.nx) * t;
      const nz = a.nz + (b.nz - a.nz) * t;
      bestLat = dx * nx + dz * nz;
      bestBank = (a.bank || 0) + ((b.bank || 0) - (a.bank || 0)) * t;
    }
  }
  return { dist: Math.sqrt(bestD2), y: bestY, lat: bestLat, bank: bestBank };
}

// Query spline viaduct elevation + lateral info
export function getViaductInfo(x, z) {
  for (let i = 0; i < VIADUCT_SPLINES.length; i++) {
    const v = VIADUCT_SPLINES[i];
    if (x < v.minX || x > v.maxX || z < v.minZ || z > v.maxZ) continue;
    const hit = _closestOnPolyline(x, z, v.pts);
    if (hit.dist <= v.halfWidth + 0.4) {
      const bankY = hit.lat * Math.sin(hit.bank);
      return {
        viaduct: v,
        dist: hit.dist,
        lat: hit.lat,
        roadY: hit.y + bankY,
        onDeck: hit.dist <= VIADUCT_SPEC.carriagewayHalfW + 0.5
      };
    }
  }
  return null;
}

// Query curved scenic road info (carriageway vs gravel shoulder)
export function getCurvedRoadInfo(x, z, getGroundHeightFn = null) {
  if (getGroundHeightFn) ensureScenicRoadHeights(getGroundHeightFn);
  for (let i = 0; i < CURVED_ROADS.length; i++) {
    const r = CURVED_ROADS[i];
    if (x < r.minX || x > r.maxX || z < r.minZ || z > r.maxZ) continue;
    const hit = _closestOnPolyline(x, z, r.pts);
    if (hit.dist <= r.halfWidth + ROAD_Y.GRAVEL_WIDTH + 0.2) {
      const onAsphalt = hit.dist <= r.halfWidth;
      return {
        road: r,
        dist: hit.dist,
        roadY: hit.y,
        onRoad: onAsphalt,
        onShoulder: !onAsphalt,
        surfaceY: hit.y + (onAsphalt ? ROAD_Y.ASPHALT : ROAD_Y.SHOULDER)
      };
    }
  }
  return null;
}

// Query whether (x, z) lies on an urban carriageway, curb/sidewalk, or roundabout in ANY of the 4 cities
export function getUrbanRoadInfo(x, z) {
  for (const rb of ROUNDABOUTS) {
    const d = Math.hypot(x - rb.x, z - rb.z);
    if (d <= rb.r + 0.4) {
      return { kind: 'roundabout', city: rb.city, roadY: 0, surfaceY: ROAD_Y.ASPHALT, dist: Math.max(0, d - rb.r * 0.5) };
    }
  }
  for (const key in CITY_DEFS) {
    const c = CITY_DEFS[key];
    const minG = c.gridIndices[0] * c.spacing;
    const maxG = c.gridIndices[c.gridIndices.length - 1] * c.spacing;
    const lx = x - c.centerX;
    const lz = z - c.centerZ;
    const margin = c.roadHalfWidth + ROAD_Y.CURB_WIDTH + ROAD_Y.SIDEWALK_WIDTH + 0.6;
    if (lx < minG - margin || lx > maxG + margin || lz < minG - margin || lz > maxG + margin) continue;

    const nearestX = THREE.MathUtils.clamp(Math.round(lx / c.spacing) * c.spacing, minG, maxG);
    const nearestZ = THREE.MathUtils.clamp(Math.round(lz / c.spacing) * c.spacing, minG, maxG);
    const dx = Math.abs(lx - nearestX);
    const dz = Math.abs(lz - nearestZ);
    const dRoad = Math.min(dx, dz);

    if (dRoad <= c.roadHalfWidth) {
      return { kind: 'road', city: c.id, roadY: c.baseY, surfaceY: c.baseY + ROAD_Y.ASPHALT, dist: dRoad, halfWidth: c.roadHalfWidth };
    }
    if (dRoad <= c.roadHalfWidth + ROAD_Y.CURB_WIDTH + ROAD_Y.SIDEWALK_WIDTH) {
      return { kind: 'sidewalk', city: c.id, roadY: c.baseY, surfaceY: c.baseY + ROAD_Y.SIDEWALK, dist: dRoad, halfWidth: c.roadHalfWidth };
    }
    // Interior of urban city block pad (flat raised sidewalk plateau)
    if (lx >= minG && lx <= maxG && lz >= minG && lz <= maxG) {
      return { kind: 'block', city: c.id, roadY: c.baseY, surfaceY: c.baseY + ROAD_Y.SIDEWALK, dist: dRoad, halfWidth: c.roadHalfWidth };
    }
  }
  return null;
}

// Used by buildTerrainMesh: minimum clearance (d - roadHalfWidth) from ANY road, curve, roundabout, ramp or viaduct
// If clearance <= 4.2, terrain vertex is depressed by -0.55 below roadY (soft blend out to +6.5)!
export function getTerrainDepressionForRoad(x, z, rawGroundY, getGroundHeightFn) {
  ensureScenicRoadHeights(getGroundHeightFn);
  let bestClearance = Infinity;
  let refRoadY = rawGroundY;

  // 1. Check 4 Urban Cities (avenues & roundabouts)
  for (const key in CITY_DEFS) {
    const c = CITY_DEFS[key];
    const minG = c.gridIndices[0] * c.spacing;
    const maxG = c.gridIndices[c.gridIndices.length - 1] * c.spacing;
    const lx = x - c.centerX;
    const lz = z - c.centerZ;
    const pad = c.roadHalfWidth + ROAD_Y.DEPRESS_OUTER_PAD + 2;
    if (lx < minG - pad || lx > maxG + pad || lz < minG - pad || lz > maxG + pad) continue;

    // Distance to closest X or Z avenue segment inside city extent
    const nearX = THREE.MathUtils.clamp(Math.round(lx / c.spacing) * c.spacing, minG, maxG);
    const clampedZ = THREE.MathUtils.clamp(lz, minG, maxG);
    const dNS = Math.hypot(lx - nearX, lz - clampedZ);

    const nearZ = THREE.MathUtils.clamp(Math.round(lz / c.spacing) * c.spacing, minG, maxG);
    const clampedX = THREE.MathUtils.clamp(lx, minG, maxG);
    const dEW = Math.hypot(lx - clampedX, lz - nearZ);

    const clearance = Math.min(dNS, dEW) - c.roadHalfWidth;
    if (clearance < bestClearance) {
      bestClearance = clearance;
      refRoadY = c.baseY;
    }
  }

  for (const rb of ROUNDABOUTS) {
    const clearance = Math.hypot(x - rb.x, z - rb.z) - rb.r;
    if (clearance < bestClearance) {
      bestClearance = clearance;
      refRoadY = 0;
    }
  }

  // 2. Check Curved Scenic Roads (Strada Panoramica, Costiera Est, Anello Lingotto)
  for (const r of CURVED_ROADS) {
    if (x < r.minX || x > r.maxX || z < r.minZ || z > r.maxZ) continue;
    const hit = _closestOnPolyline(x, z, r.pts);
    const clearance = hit.dist - r.halfWidth;
    if (clearance < bestClearance) {
      bestClearance = clearance;
      refRoadY = hit.y;
    }
  }

  // 3. Check 4 Spline Viaducts & Ramps (only depress terrain near ground approaches where roadY is close to terrain!)
  for (const v of VIADUCT_SPLINES) {
    if (x < v.minX || x > v.maxX || z < v.minZ || z > v.maxZ) continue;
    const hit = _closestOnPolyline(x, z, v.pts);
    const clearance = hit.dist - v.halfWidth;
    if (clearance < bestClearance && rawGroundY > hit.y - 3.0) {
      bestClearance = clearance;
      refRoadY = hit.y;
    }
  }

  if (bestClearance > ROAD_Y.DEPRESS_OUTER_PAD) return rawGroundY;
  const targetLowY = Math.min(rawGroundY, refRoadY) - ROAD_Y.TERRAIN_DEPRESS;
  if (bestClearance <= ROAD_Y.DEPRESS_INNER_PAD) {
    return targetLowY;
  }
  const t = (bestClearance - ROAD_Y.DEPRESS_INNER_PAD) / (ROAD_Y.DEPRESS_OUTER_PAD - ROAD_Y.DEPRESS_INNER_PAD);
  const smooth = t * t * (3 - 2 * t);
  return THREE.MathUtils.lerp(targetLowY, rawGroundY, smooth);
}

// =========================================================================
// UNIFIED DIRECTED ROAD GRAPH (ROAD_GRAPH)
// Connects all 4 Viaducts + Curved Roads + 4 City Grids into ONE graph!
// AI traffic picks outgoing edges with dot(currentDir, nextDir) > -0.3
// -> Zero back-and-forth bridge U-turns!
// =========================================================================

function _buildUnifiedRoadGraph() {
  const nodes = new Map();
  const edges = [];
  const adj = new Map();

  const addNode = (id, x, z, city) => {
    if (!nodes.has(id)) {
      nodes.set(id, { id, x, z, city });
      adj.set(id, []);
    }
    return nodes.get(id);
  };

  const addDirectedEdge = (fromId, toId, pts, meta = {}) => {
    if (pts.length < 2) return;
    const a = pts[0], b = pts[1];
    const sdx = b.x - a.x, sdz = b.z - a.z;
    const sLen = Math.hypot(sdx, sdz) || 1;
    const pLast = pts[pts.length - 1], pPrev = pts[pts.length - 2];
    const edx = pLast.x - pPrev.x, edz = pLast.z - pPrev.z;
    const eLen = Math.hypot(edx, edz) || 1;

    // Precompute cumulative arc lengths
    let totalLen = 0;
    const cumLen = [0];
    for (let i = 1; i < pts.length; i++) {
      totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      cumLen.push(totalLen);
    }

    const edge = {
      id: `e_${edges.length}`,
      from: fromId,
      to: toId,
      pts,
      cumLen,
      length: totalLen,
      startDirX: sdx / sLen,
      startDirZ: sdz / sLen,
      endDirX: edx / eLen,
      endDirZ: edz / eLen,
      city: meta.city || 'Autostrada',
      isHighway: Boolean(meta.isHighway),
      speedLimit: meta.speedLimit || (meta.isHighway ? 27.0 : 13.5),
      laneOffset: meta.laneOffset ?? (meta.isHighway ? 4.8 : 3.5)
    };
    edges.push(edge);
    if (!adj.has(fromId)) adj.set(fromId, []);
    adj.get(fromId).push(edge);
  };

  // 1. Add all 4 City Urban Grids (Metropoli, Valverde, Pietralta, Lingotto)
  for (const key in CITY_DEFS) {
    const c = CITY_DEFS[key];
    const indices = c.gridIndices;
    for (const ix of indices) {
      for (const iz of indices) {
        addNode(`${c.id}_${ix}_${iz}`, c.centerX + ix * c.spacing, c.centerZ + iz * c.spacing, c.id);
      }
    }
    for (let i = 0; i < indices.length; i++) {
      for (let j = 0; j < indices.length; j++) {
        const ix = indices[i], iz = indices[j];
        const fromId = `${c.id}_${ix}_${iz}`;
        const nA = nodes.get(fromId);
        // Horizontal neighbor (+X)
        if (i + 1 < indices.length) {
          const toId = `${c.id}_${indices[i + 1]}_${iz}`;
          const nB = nodes.get(toId);
          addDirectedEdge(fromId, toId, [{ x: nA.x, z: nA.z }, { x: nB.x, z: nB.z }], { city: c.id, isHighway: false });
          addDirectedEdge(toId, fromId, [{ x: nB.x, z: nB.z }, { x: nA.x, z: nA.z }], { city: c.id, isHighway: false });
        }
        // Vertical neighbor (+Z)
        if (j + 1 < indices.length) {
          const toId = `${c.id}_${ix}_${indices[j + 1]}`;
          const nB = nodes.get(toId);
          addDirectedEdge(fromId, toId, [{ x: nA.x, z: nA.z }, { x: nB.x, z: nB.z }], { city: c.id, isHighway: false });
          addDirectedEdge(toId, fromId, [{ x: nB.x, z: nB.z }, { x: nA.x, z: nA.z }], { city: c.id, isHighway: false });
        }
      }
    }
  }

  // Airport junction node
  addNode('Airport_Entry', -66, 452, 'Aeroporto');
  addNode('Airport_East', 230, 476, 'Aeroporto');
  addDirectedEdge('Airport_Entry', 'Airport_East', [{ x: -66, z: 452 }, { x: 80, z: 465 }, { x: 230, z: 476 }], { city: 'Aeroporto', isHighway: false });
  addDirectedEdge('Airport_East', 'Airport_Entry', [{ x: 230, z: 476 }, { x: 80, z: 465 }, { x: -66, z: 452 }], { city: 'Aeroporto', isHighway: false });

  // 2. Connect all 4 Spline Viaducts directly between city intersection nodes (both directions, right-hand carriageways!)
  for (const v of VIADUCT_SPLINES) {
    const fwdPts = v.pts.map(p => ({ x: p.x, z: p.z }));
    const revPts = fwdPts.slice().reverse();
    addDirectedEdge(v.fromNode, v.toNode, fwdPts, { city: v.label, isHighway: true, speedLimit: 27.5, laneOffset: 4.8 });
    addDirectedEdge(v.toNode, v.fromNode, revPts, { city: v.label, isHighway: true, speedLimit: 27.5, laneOffset: 4.8 });
  }

  // 3. Connect all 3 Scenic Curved Roads into the 4 City Grids
  const scenicLinks = [
    { road: CURVED_ROADS[0], from: 'Metropoli_-5_-3', to: 'Valverde_-2_0' },
    { road: CURVED_ROADS[1], from: 'Pietralta_0_2', to: 'Airport_East' },
    { road: CURVED_ROADS[2], from: 'Lingotto_0_-2', to: 'Metropoli_-5_-1' }
  ];
  for (const sl of scenicLinks) {
    const fwd = sl.road.pts.map(p => ({ x: p.x, z: p.z }));
    const rev = fwd.slice().reverse();
    addDirectedEdge(sl.from, sl.to, fwd, { city: sl.road.name, isHighway: false, speedLimit: 19.5, laneOffset: 3.1 });
    addDirectedEdge(sl.to, sl.from, rev, { city: sl.road.name, isHighway: false, speedLimit: 19.5, laneOffset: 3.1 });
  }

  // Helper: sample position + right-hand lane offset + heading along an edge at arc distance s
  const sampleEdgeAt = (edge, s, laneBias = 0) => {
    const clampedS = THREE.MathUtils.clamp(s, 0, edge.length);
    const cl = edge.cumLen;
    let idx = 0;
    while (idx < cl.length - 2 && cl[idx + 1] < clampedS) idx++;
    const segLen = (cl[idx + 1] - cl[idx]) || 1;
    const t = THREE.MathUtils.clamp((clampedS - cl[idx]) / segLen, 0, 1);
    const a = edge.pts[idx], b = edge.pts[idx + 1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const tx = dx / len, tz = dz / len;
    // Right-hand side of travel direction (tx, tz) is (-tz, tx) in XZ where +Z is South and +X is East
    const rx = -tz, rz = tx;
    const lat = edge.laneOffset + laneBias;
    return {
      x: a.x + dx * t + rx * lat,
      z: a.z + dz * t + rz * lat,
      tx, tz,
      heading: Math.atan2(-tx, -tz)
    };
  };

  // Pick next outgoing edge at currentEdge.to WITHOUT U-turn (dot(currentDir, nextDir) > -0.3)
  const pickNextEdge = (currentEdge) => {
    const outs = adj.get(currentEdge.to) || [];
    if (outs.length === 0) return currentEdge;
    const valid = [];
    for (let i = 0; i < outs.length; i++) {
      const cand = outs[i];
      const dot = currentEdge.endDirX * cand.startDirX + currentEdge.endDirZ * cand.startDirZ;
      if (dot > -0.3 && cand.to !== currentEdge.from) {
        valid.push(cand);
      }
    }
    if (valid.length > 0) {
      // Slightly prefer continuing straight or entering cities cleanly
      return valid[Math.floor(Math.random() * valid.length)];
    }
    // Fallback: any non-immediate-reverse edge (e.g. corner turn)
    const nonReverse = outs.filter(e => e.to !== currentEdge.from);
    if (nonReverse.length > 0) return nonReverse[Math.floor(Math.random() * nonReverse.length)];
    return outs[0];
  };

  // Find candidate edges within ring [minR..maxR] around (px, pz) for circular spawner
  const findEdgesInRing = (px, pz, minR = 60, maxR = 140) => {
    const minR2 = minR * minR;
    const maxR2 = maxR * maxR;
    const matches = [];
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      const mid = e.pts[Math.floor(e.pts.length * 0.5)];
      const d2 = (mid.x - px) * (mid.x - px) + (mid.z - pz) * (mid.z - pz);
      if (d2 >= minR2 && d2 <= maxR2) {
        matches.push(e);
      }
    }
    return matches;
  };

  return { nodes, edges, adj, sampleEdgeAt, pickNextEdge, findEdgesInRing };
}

export const ROAD_GRAPH = _buildUnifiedRoadGraph();
