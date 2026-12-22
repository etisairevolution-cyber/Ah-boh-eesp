import * as THREE from 'three';
import {
  ROAD_Y,
  getLambertMaterial,
  getBasicMaterial,
  getSharedTextures,
  getSharedRoadMaterials
} from './materials.js';
import {
  CITY_DEFS,
  HIGHWAY_ZONES,
  VIADUCT_SPLINES,
  VIADUCT_SPEC,
  CURVED_ROADS,
  ROUNDABOUTS,
  ROAD_GRAPH,
  ensureScenicRoadHeights,
  getViaductInfo,
  getCurvedRoadInfo as _getCurvedRoadInfoRaw,
  getUrbanRoadInfo,
  getTerrainDepressionForRoad
} from './road_network.js';
import {
  buildCoastAndAirport,
  buildSplineViaducts,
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

export { HIGHWAY_ZONES, CURVED_ROADS, VIADUCT_SPLINES, CITY_DEFS, ROAD_GRAPH };

function cosineRamp(t) {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return 0.5 - 0.5 * Math.cos(c * Math.PI);
}

// Authoritative spline viaduct deck elevation (delegates to VIADUCT_SPLINES in road_network.js)
export function getBridgeElevation(x, z) {
  const info = getViaductInfo(x, z);
  return info ? info.roadY : null;
}

export function getCurvedRoadInfo(x, z) {
  return _getCurvedRoadInfoRaw(x, z, getGroundHeight);
}

// Pure natural island terrain elevation (flat city plateaus for all 4 cities + airport, mountains, canyons, sloping beaches)
export function getGroundHeight(x, z) {
  const coastDist = getIslandSignedDistance(x, z);
  if (coastDist > 0) {
    const seaT = THREE.MathUtils.clamp(coastDist / 135, 0, 1);
    return THREE.MathUtils.lerp(SEA_LEVEL + 0.12, SEA_LEVEL - 8.0, cosineRamp(seaT));
  }
  // South sandy beach slope below Airport & Marina seawall (z > 635)
  if (z > 635 && x > -365 && x < 425) {
    const seaT = THREE.MathUtils.clamp((z - 635) / 48, 0, 1);
    return THREE.MathUtils.lerp(0, SEA_LEVEL - 2.4, seaT);
  }

  let flatFactor = 1.0;

  // 1. Metropoli 10x10 urban plateau (-352..352)
  const dMetro = Math.max(Math.abs(x) - 352, Math.abs(z) - 352);
  if (dMetro < 65) flatFactor = Math.min(flatFactor, THREE.MathUtils.smoothstep(dMetro, 0, 65));

  // 2. Coastal Airport & Waterfront plateau (x: -410..420, z: 345..635)
  const dAir = Math.max(Math.abs(x - 5) - 415, Math.abs(z - 490) - 148);
  if (dAir < 55) flatFactor = Math.min(flatFactor, THREE.MathUtils.smoothstep(dAir, 0, 55));

  // 3. Valverde 4x4 coastal city plateau around (0, -880)
  const dValv = Math.max(Math.abs(x) - 166, Math.abs(z + 880) - 166);
  if (dValv < 58) flatFactor = Math.min(flatFactor, THREE.MathUtils.smoothstep(dValv, 0, 58));

  // 4. Pietralta 4x4 hilltop town plateau around (940, 0)
  const dPiet = Math.max(Math.abs(x - 940) - 166, Math.abs(z) - 166);
  if (dPiet < 58) flatFactor = Math.min(flatFactor, THREE.MathUtils.smoothstep(dPiet, 0, 58));

  // 5. Lingotto 4x4 financial mega-city plateau around (-860, 264)
  const dLing = Math.max(Math.abs(x + 860) - 166, Math.abs(z - 264) - 166);
  if (dLing < 58) flatFactor = Math.min(flatFactor, THREE.MathUtils.smoothstep(dLing, 0, 58));

  // 6. Southern Coastal Highway corridor (x = -66, z = 315..475)
  if (z >= 315 && z <= 475) {
    const dSC = Math.abs(x + 66) - 24;
    if (dSC < 36) flatFactor = Math.min(flatFactor, THREE.MathUtils.smoothstep(dSC, 0, 36));
  }

  // Rolling Mediterranean hills
  const h1 = Math.sin(x * 0.0068) * Math.cos(z * 0.0068) * 24;
  const h2 = Math.sin(x * 0.015 + 1.2) * Math.sin(z * 0.013 - 0.6) * 10;
  const h3 = Math.cos((x + z) * 0.0042) * 13 + 10;
  let y = Math.max(0, (h1 + h2 + h3) * flatFactor);

  // Twin dramatic mountains flanking Viadotto A4 Est (x ~ 585, z ~ ±142)
  const dMtEN = Math.hypot((x - 585) / 135, (z + 142) / 96);
  if (dMtEN < 1.25) y += Math.pow(Math.max(0, 1 - dMtEN / 1.25), 1.65) * 90;
  const dMtES = Math.hypot((x - 585) / 135, (z - 142) / 96);
  if (dMtES < 1.25) y += Math.pow(Math.max(0, 1 - dMtES / 1.25), 1.65) * 84;

  // Deep canyon gorge carved cleanly beneath Viadotto A4
  if (x > 410 && x < 760 && Math.abs(z + 8) < 84) {
    const cx = 1 - Math.abs(x - 585) / 175;
    const cz = 1 - Math.abs(z + 8) / 84;
    if (cx > 0 && cz > 0) {
      y = THREE.MathUtils.lerp(y, -13.5, cosineRamp(cx * 1.45) * cosineRamp(cz * 1.35));
    }
  }

  // Twin northern hills flanking Viadotto A1 Nord
  const dMtNW = Math.hypot((x + 145) / 100, (z + 550) / 130);
  if (dMtNW < 1.25) y += Math.pow(Math.max(0, 1 - dMtNW / 1.25), 1.65) * 66;
  const dMtNE = Math.hypot((x - 155) / 100, (z + 550) / 130);
  if (dMtNE < 1.25) y += Math.pow(Math.max(0, 1 - dMtNE / 1.25), 1.65) * 62;

  // Deep valley carved beneath Viadotto A1
  if (z < -405 && z > -705 && Math.abs(x - 10) < 78) {
    const cz = 1 - Math.abs(z + 550) / 150;
    const cx = 1 - Math.abs(x - 10) / 78;
    if (cx > 0 && cz > 0) {
      y = THREE.MathUtils.lerp(y, -10.0, cosineRamp(cz * 1.45) * cosineRamp(cx * 1.35));
    }
  }

  // Western Valley beneath Viadotto A4 Sud (connecting Metropoli -330,66 -> Lingotto -728,264)
  if (x < -385 && x > -680 && z > 60 && z < 285) {
    const dxV = (x + 530) / 145;
    const dzV = (z - 165) / 92;
    const dValW = Math.hypot(dxV, dzV);
    if (dValW < 1.0) {
      y = THREE.MathUtils.lerp(y, -6.5, cosineRamp(1 - dValW));
    }
  }

  // Smooth taper along island coastline down to sandy beach
  if (coastDist > -78) {
    const beachT = THREE.MathUtils.smoothstep(coastDist, -78, 0);
    y = THREE.MathUtils.lerp(y, SEA_LEVEL + 0.12, beachT);
  }
  return y;
}

// Single authoritative visual top surface height everywhere on the island:
// - Airport tarmac, runway & open hangar: exact 0.06
// - Spline 2+2 viaducts: exact roadY + 0.06
// - Curved scenic roads: exact roadY + 0.06 (asphalt) or roadY + 0.03 (gravel shoulder)
// - All 4 urban cities: exact roadY + 0.06 (asphalt) or roadY + 0.20 (curbs/sidewalks/blocks)
// - Natural terrain elsewhere
export function getSurfaceHeight(x, z) {
  if (x >= -322 && x <= 232 && z >= 446 && z <= 634) {
    return ROAD_Y.ASPHALT;
  }
  const vInfo = getViaductInfo(x, z);
  if (vInfo) {
    return vInfo.roadY + ROAD_Y.ASPHALT;
  }
  const uInfo = getUrbanRoadInfo(x, z);
  if (uInfo) {
    return uInfo.surfaceY;
  }
  const crInfo = getCurvedRoadInfo(x, z);
  if (crInfo) {
    return crInfo.surfaceY;
  }
  return getGroundHeight(x, z);
}

export function getTerrainHeight(x, z) {
  return getSurfaceHeight(x, z);
}

export function getSurfaceType(x, z) {
  if (x >= -322 && x <= 232 && z >= 446 && z <= 634) return 'runway';
  if (getViaductInfo(x, z)) return 'road';
  if (getGroundHeight(x, z) < SEA_LEVEL - 0.12) return 'water';
  const uInfo = getUrbanRoadInfo(x, z);
  if (uInfo) return uInfo.kind === 'road' || uInfo.kind === 'roundabout' ? 'road' : 'sidewalk';
  const crInfo = getCurvedRoadInfo(x, z);
  if (crInfo) return crInfo.onRoad ? 'road' : 'gravel';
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

export function getZoneName(x, z) {
  if (Math.hypot(x - LIDO_KIOSK_POS.x, z - LIDO_KIOSK_POS.z) < 75 || Math.hypot(x - LIDO_DOCK_POS.x, z - LIDO_DOCK_POS.z) < 55) return 'Lido Valverde';
  if (getIslandSignedDistance(x, z) > 8) return 'Mare';
  if (z > 635 && x > 320 && x < 425) return 'Porto Marina';
  if (z > 638) return 'Costa Sud';
  if (z >= 440 && z <= 638 && x >= -340 && x <= 250) return 'Aeroporto';
  if (Math.abs(x) <= 350 && Math.abs(z) <= 350) {
    const r = Math.hypot(x, z);
    if (r <= 125) return 'Metropoli';
    if (r <= 250) return 'Centro Nord';
    return 'Periferia';
  }
  if (Math.abs(x) <= 170 && Math.abs(z + 880) <= 170) return 'Valverde';
  if (Math.abs(x - 940) <= 170 && Math.abs(z) <= 170) return 'Pietralta';
  if (Math.abs(x + 860) <= 170 && Math.abs(z - 264) <= 170) {
    if (Math.hypot(x + 893, z - 231) < 34) return 'Zecca di Stato';
    return 'Lingotto';
  }
  const vInfo = getViaductInfo(x, z);
  if (vInfo) return vInfo.viaduct.label;
  const crInfo = getCurvedRoadInfo(x, z);
  if (crInfo) return crInfo.road.name;
  return 'Colline';
}

// Auto-scaling sign texture with guaranteed 10% horizontal padding so text NEVER truncates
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

  const maxWidth = 512 * 0.80;
  let fontSize = 36;
  ctx.font = `bold ${fontSize}px sans-serif`;
  while (ctx.measureText(text).width > maxWidth && fontSize > 16) {
    fontSize -= 2;
    ctx.font = `bold ${fontSize}px sans-serif`;
  }
  ctx.fillText(text, 256, 65);
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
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
    this.buildingAABBs = [];
    this.parkBlocks = [];
    this.slidingDoors = [];
    this.trashPoints = [];
    this.atms = [];
    this.tollGates = [];
    this.lampPoolMesh = null;
    this.lampPoolMat = null;
    this.gpsTarget = null;
    this._cityPlanters = [];
    this._cityLamps = [];

    this._tex = getSharedTextures();
    this._rm = getSharedRoadMaterials();
    this.weather.registerRoadMaterial(this._rm.asphalt);

    this._buildTerrain();
    this._buildAllFourCitiesRoadNetworks();
    this._buildCurvedScenicRoads();
    this._buildCitiesAndBuildings();
    this._buildPhysicalATMsAndTownDetails();

    // Build all 4 fluid Catmull-Rom 2+2 spline viaducts (replaces old straight buildHighMountainViaducts)
    buildSplineViaducts(
      this.scene,
      this.weather,
      getGroundHeight,
      (a, b, c, d, tag) => this._registerStaticBox(a, b, c, d, tag)
    );

    // Build 4 Architectural City Toll / Dogana Gates (Metropoli, Valverde, Pietralta, Lingotto)
    this.tollGates = buildCityTollGates(
      this.scene,
      (a, b, c, d, tag) => this._registerStaticBox(a, b, c, d, tag)
    );

    // Build Coastal International Airport, Open Walkable Hangar, Living Skies & Gates
    this.coastAnim = buildCoastAndAirport(
      this,
      this.scene,
      this.weather,
      (cfg) => this._addBuilding(cfg),
      (a, b, c, d, tag) => this._registerStaticBox(a, b, c, d, tag),
      (x, z, r, tag) => this._registerStaticCircle(x, z, r, tag),
      (aabb) => this.buildingAABBs.push(aabb)
    );

    // Build Mediterranean Sea Shader, Outer Buoys, Marina Pier, Headland Lighthouse & Lido Valverde
    const seaFeatures = buildMediterraneanSeaAndCoastFeatures(
      this.scene,
      getGroundHeight,
      (a, b, c, d, tag) => this._registerStaticBox(a, b, c, d, tag),
      (x, z, r, tag) => this._registerStaticCircle(x, z, r, tag)
    );
    Object.assign(this.coastAnim, seaFeatures);

    // Synchronized 3D Traffic Lights across ALL 4 CITIES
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

  // Terrain mesh (buildTerrainMesh) with mandatory road depression (-0.55 within roadHalfWidth + 4.2, soft blend to +6.5)
  _buildTerrain() {
    ensureScenicRoadHeights(getGroundHeight);
    const width = 3600;
    const height = 3200;
    const segsX = 216;
    const segsZ = 192;
    const geo = new THREE.PlaneGeometry(width, height, segsX, segsZ);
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
      const rawY = getGroundHeight(x, z);
      // Strict depression under ANY road, curve, roundabout, ramp or viaduct approach so grass NEVER pierces asphalt!
      const y = getTerrainDepressionForRoad(x, z, rawY, getGroundHeight);
      pos.setY(i, y);

      const coastDist = getIslandSignedDistance(x, z);
      const nLow = 0.5 + 0.5 * Math.sin(x * 0.011 + Math.cos(z * 0.009) * 1.6);
      const nPatch = 0.5 + 0.5 * Math.cos(x * 0.023 - z * 0.019);

      if (coastDist > -22 || (z > 628 && x > -365 && x < 425)) {
        col.setHex(coastDist > 18 ? 0x6b8799 : 0xd9c293);
      } else if (rawY < -4) {
        col.setHex(0x566473);
      } else if (rawY <= 0.18) {
        col.copy(cLush).lerp(cOlive, nLow * 0.65);
      } else if (rawY < 24) {
        col.copy(cLush).lerp(cOlive, nLow);
        if (nPatch > 0.64) col.lerp(cEarth, (nPatch - 0.64) * 1.4);
      } else if (rawY < 52) {
        col.copy(cOlive).lerp(cEarth, 0.55 + nLow * 0.25);
      } else {
        col.setHex(0x868c92);
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const groundTex = makeNaturalGroundTexture();
    const mat = new THREE.MeshLambertMaterial({
      map: groundTex,
      vertexColors: true
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    this.scene.add(mesh);
  }

  // =========================================================================
  // UNIFIED URBAN CITY ROAD BUILDER — Applied identically to ALL 4 CITIES:
  // Metropoli, Valverde, Pietralta & Lingotto!
  // Removes all legacy simplified 3-line town builders & dark block plates.
  // Strict Y hierarchy:
  //   Asphalt: roadY + 0.06 (renderOrder 0)
  //   Yellow/White lines: roadY + 0.09 (renderOrder 1, polygonOffsetFactor -2)
  //   Crosswalks & stop lines: roadY + 0.10 (renderOrder 2, polygonOffsetFactor -3)
  //   Curbs (0.24) + Light Sidewalks (2.20, #b9b5aa): roadY + 0.20
  //   Streetlamps at roadHalfWidth + 1.15, Sidewalk trees in planters every 18 u
  // =========================================================================
  _buildAllFourCitiesRoadNetworks() {
    const rm = this._rm;
    const dummy = new THREE.Object3D();

    const nsYellowPos = [];
    const ewYellowPos = [];
    const xwalkStripes = [];
    const stopLines = [];
    const curbPads = [];
    const sidewalkPads = [];

    const buildCityRoads = (c) => {
      const indices = c.gridIndices;
      const minG = indices[0] * c.spacing;
      const maxG = indices[indices.length - 1] * c.spacing;
      const spanLen = (maxG - minG) + c.roadHalfWidth * 2;
      const roadW = c.roadHalfWidth * 2; // 15.2 units (2 full 3.8 lanes each way + margins)
      const baseY = c.baseY;

      // 1. N-S and E-W Asphalt Avenues at baseY + ROAD_Y.ASPHALT (0.06, renderOrder = 0)
      for (const idx of indices) {
        const off = idx * c.spacing;
        const mNS = new THREE.Mesh(new THREE.PlaneGeometry(roadW, spanLen), rm.asphalt);
        mNS.rotation.x = -Math.PI / 2;
        mNS.position.set(c.centerX + off, baseY + ROAD_Y.ASPHALT, c.centerZ);
        mNS.renderOrder = 0;
        this.scene.add(mNS);

        const mEW = new THREE.Mesh(new THREE.PlaneGeometry(spanLen, roadW), rm.asphalt);
        mEW.rotation.x = -Math.PI / 2;
        mEW.position.set(c.centerX, baseY + ROAD_Y.ASPHALT, c.centerZ + off);
        mEW.renderOrder = 0;
        this.scene.add(mEW);
      }

      // 2. Segmented yellow centerlines broken 1.5 units BEFORE every crosswalk (12.2u from intersection center!)
      for (const idx of indices) {
        const roadCoord = idx * c.spacing;
        for (let j = 0; j < indices.length - 1; j++) {
          const mid = (indices[j] + 0.5) * c.spacing;
          nsYellowPos.push({ x: c.centerX + roadCoord, y: baseY + ROAD_Y.LINES, z: c.centerZ + mid });
          ewYellowPos.push({ x: c.centerX + mid, y: baseY + ROAD_Y.LINES, z: c.centerZ + roadCoord });
        }
      }

      // 3. Crosswalks & White Stop Lines at every urban intersection at baseY + ROAD_Y.CROSSWALK (0.10, renderOrder = 2)
      for (const ix of indices) {
        for (const iz of indices) {
          const gx = c.centerX + ix * c.spacing;
          const gz = c.centerZ + iz * c.spacing;
          const hasN = iz > indices[0];
          const hasS = iz < indices[indices.length - 1];
          const hasW = ix > indices[0];
          const hasE = ix < indices[indices.length - 1];

          for (let s = -4.8; s <= 4.8; s += 2.4) {
            if (hasS) xwalkStripes.push({ x: gx + s, y: baseY + ROAD_Y.CROSSWALK, z: gz + 9.2, rot: 0 });
            if (hasN) xwalkStripes.push({ x: gx + s, y: baseY + ROAD_Y.CROSSWALK, z: gz - 9.2, rot: 0 });
            if (hasE) xwalkStripes.push({ x: gx + 9.2, y: baseY + ROAD_Y.CROSSWALK, z: gz + s, rot: Math.PI / 2 });
            if (hasW) xwalkStripes.push({ x: gx - 9.2, y: baseY + ROAD_Y.CROSSWALK, z: gz + s, rot: Math.PI / 2 });
          }
          // Stop lines 1.2u behind crosswalk on right-hand approach
          if (hasS) stopLines.push({ x: gx + 3.6, y: baseY + ROAD_Y.CROSSWALK, z: gz + 11.4, rot: 0 });
          if (hasN) stopLines.push({ x: gx - 3.6, y: baseY + ROAD_Y.CROSSWALK, z: gz - 11.4, rot: 0 });
          if (hasE) stopLines.push({ x: gx + 11.4, y: baseY + ROAD_Y.CROSSWALK, z: gz - 3.6, rot: Math.PI / 2 });
          if (hasW) stopLines.push({ x: gx - 11.4, y: baseY + ROAD_Y.CROSSWALK, z: gz + 3.6, rot: Math.PI / 2 });
        }
      }

      // 4. Continuous 4-Sided Raised Light Sidewalks (#b9b5aa) + Beveled Stone Curbs (0.24) at baseY + ROAD_Y.SIDEWALK (0.20)
      // Block clear inner span = 66 - 2*7.6 = 50.8 -> curb outer = 50.8, sidewalk top = 50.32
      for (let i = 0; i < indices.length - 1; i++) {
        for (let j = 0; j < indices.length - 1; j++) {
          const bx = c.centerX + (indices[i] + 0.5) * c.spacing;
          const bz = c.centerZ + (indices[j] + 0.5) * c.spacing;
          curbPads.push({ x: bx, y: baseY + ROAD_Y.SIDEWALK * 0.48, z: bz });
          sidewalkPads.push({ x: bx, y: baseY + ROAD_Y.SIDEWALK * 0.5, z: bz });
        }
      }

      // 5. Streetlamps at roadHalfWidth + 1.15 (8.75 u) & Sidewalk Planter Trees every 18 units on main avenues!
      const lampOff = c.roadHalfWidth + 1.15;
      for (let i = 0; i < indices.length; i++) {
        const roadCoord = indices[i] * c.spacing;
        for (let j = 0; j < indices.length - 1; j++) {
          const segStart = c.centerZ + indices[j] * c.spacing;
          // Streetlamps alternating along N-S avenue (recessed from intersection corners)
          if (i < indices.length - 1) {
            this._cityLamps.push({ x: c.centerX + roadCoord + lampOff, y: baseY + ROAD_Y.SIDEWALK, z: segStart + 22, rotY: Math.PI });
          }
          if (i > 0) {
            this._cityLamps.push({ x: c.centerX + roadCoord - lampOff, y: baseY + ROAD_Y.SIDEWALK, z: segStart + 44, rotY: 0 });
          }
          // Planter trees every 18 units along inner avenues (at +18, +36, +54 -> clamped to +18, +36, +48 away from crosswalks)
          if (i > 0 && i < indices.length - 1 && (c.id !== 'Metropoli' || i % 2 === 1)) {
            for (const along of [18, 36, 48]) {
              this._cityPlanters.push({ x: c.centerX + roadCoord + lampOff + 0.5, z: segStart + along });
            }
          }
        }
      }
    };

    // Build ALL 4 CITIES with the exact same complete urban builder!
    for (const key in CITY_DEFS) {
      buildCityRoads(CITY_DEFS[key]);
    }

    // Instanced segmented yellow centerlines (41.6u segment -> leaves 12.2u clear at intersections = 1.5u before crosswalks!)
    const segLen = 66 - 24.4;
    const nsSegGeo = new THREE.PlaneGeometry(0.32, segLen);
    nsSegGeo.rotateX(-Math.PI / 2);
    const ewSegGeo = new THREE.PlaneGeometry(segLen, 0.32);
    ewSegGeo.rotateX(-Math.PI / 2);

    const makeInst = (geo, mat, list, renderOrder = 0) => {
      if (list.length === 0) return;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rot || 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      im.renderOrder = renderOrder;
      im.castShadow = im.receiveShadow = false;
      im.frustumCulled = true;
      im.computeBoundingSphere();
      this.scene.add(im);
    };

    makeInst(nsSegGeo, rm.yellowLine, nsYellowPos, 1);
    makeInst(ewSegGeo, rm.yellowLine, ewYellowPos, 1);

    const stripeGeo = new THREE.PlaneGeometry(0.95, 3.0);
    stripeGeo.rotateX(-Math.PI / 2);
    makeInst(stripeGeo, rm.crosswalk, xwalkStripes, 2);

    const stopGeo = new THREE.PlaneGeometry(5.6, 0.48);
    stopGeo.rotateX(-Math.PI / 2);
    makeInst(stopGeo, rm.crosswalk, stopLines, 2);

    const curbGeo = new THREE.BoxGeometry(50.8, ROAD_Y.SIDEWALK * 0.96, 50.8);
    const padGeo = new THREE.BoxGeometry(50.32, ROAD_Y.SIDEWALK, 50.32);
    makeInst(curbGeo, rm.curb, curbPads, 0);
    makeInst(padGeo, rm.sidewalk, sidewalkPads, 0);

    // Terminal Roundabouts at outer urban avenue ends (Valverde, Pietralta, Lingotto)
    const islandGrassMat = getLambertMaterial(0x457c3a);
    for (const rb of ROUNDABOUTS) {
      const disk = new THREE.Mesh(new THREE.CylinderGeometry(rb.r, rb.r, ROAD_Y.ASPHALT, 24), rm.asphalt);
      disk.position.set(rb.x, ROAD_Y.ASPHALT * 0.5, rb.z);
      disk.renderOrder = 0;
      const ringLine = new THREE.Mesh(new THREE.RingGeometry(rb.r - 1.1, rb.r - 0.8, 24), rm.whiteLine);
      ringLine.rotation.x = -Math.PI / 2;
      ringLine.position.set(rb.x, ROAD_Y.LINES, rb.z);
      ringLine.renderOrder = 1;
      const centerCurb = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.7, 0.34, 18), rm.curb);
      centerCurb.position.set(rb.x, 0.17, rb.z);
      const centerGrass = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.0, 0.38, 18), islandGrassMat);
      centerGrass.position.set(rb.x, 0.19, rb.z);
      this.scene.add(disk, ringLine, centerCurb, centerGrass);
      this._registerStaticCircle(rb.x, rb.z, 4.5, 'prop');
    }
  }

  // Curved Extraurban Scenic Roads (Strada Panoramica, Costiera Est, Anello Lingotto)
  // Strict Y hierarchy: Asphalt roadY + 0.06 (renderOrder 0), White lines roadY + 0.09 (renderOrder 1),
  // 1.25 Gravel shoulders roadY + 0.03, and gray sloped embankments where |terrainY - roadY| > 0.6!
  _buildCurvedScenicRoads() {
    ensureScenicRoadHeights(getGroundHeight);
    const rm = this._rm;

    for (const road of CURVED_ROADS) {
      const pts = road.pts;
      const hw = road.halfWidth;
      const shW = ROAD_Y.GRAVEL_WIDTH;

      const pos = [], uvs = [], idx = [];
      const gravPos = [], gravUvs = [], gravIdx = [];
      const linePos = [], lineIdx = [];
      const edgePos = [], edgeIdx = [];
      const bankPos = [], bankIdx = [];

      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const lx = p.x - p.nx * hw, lz = p.z - p.nz * hw;
        const rx = p.x + p.nx * hw, rz = p.z + p.nz * hw;
        pos.push(lx, p.y + ROAD_Y.ASPHALT, lz, rx, p.y + ROAD_Y.ASPHALT, rz);
        uvs.push(0, i * 0.25, 1, i * 0.25);

        // 1.25 gravel shoulders on both sides at roadY + 0.03
        const glx = p.x - p.nx * (hw + shW), glz = p.z - p.nz * (hw + shW);
        const grx = p.x + p.nx * (hw + shW), grz = p.z + p.nz * (hw + shW);
        gravPos.push(
          glx, p.y + ROAD_Y.SHOULDER, glz, lx, p.y + ROAD_Y.SHOULDER, lz,
          rx, p.y + ROAD_Y.SHOULDER, rz, grx, p.y + ROAD_Y.SHOULDER, grz
        );
        gravUvs.push(0, i * 0.3, 1, i * 0.3, 0, i * 0.3, 1, i * 0.3);

        // White dashed center line at roadY + 0.09
        const clx = p.x - p.nx * 0.16, clz = p.z - p.nz * 0.16;
        const crx = p.x + p.nx * 0.16, crz = p.z + p.nz * 0.16;
        linePos.push(clx, p.y + ROAD_Y.LINES, clz, crx, p.y + ROAD_Y.LINES, crz);

        // Solid white outer edge lines at roadY + 0.09
        const elA = hw - 0.45, elB = hw - 0.18;
        edgePos.push(
          p.x - p.nx * elA, p.y + ROAD_Y.LINES, p.z - p.nz * elA,
          p.x - p.nx * elB, p.y + ROAD_Y.LINES, p.z - p.nz * elB,
          p.x + p.nx * elB, p.y + ROAD_Y.LINES, p.z + p.nz * elB,
          p.x + p.nx * elA, p.y + ROAD_Y.LINES, p.z + p.nz * elA
        );

        // Sloped gray cut/fill embankments wherever |terrainY - roadY| > 0.6
        const bankW = 5.4;
        const gL = getGroundHeight(glx - p.nx * bankW, glz - p.nz * bankW);
        const gR = getGroundHeight(grx + p.nx * bankW, grz + p.nz * bankW);
        bankPos.push(
          glx, p.y + ROAD_Y.SHOULDER, glz,
          glx - p.nx * bankW, Math.min(p.y - 0.15, gL - 0.6), glz - p.nz * bankW,
          grx, p.y + ROAD_Y.SHOULDER, grz,
          grx + p.nx * bankW, Math.min(p.y - 0.15, gR - 0.6), grz + p.nz * bankW
        );

        if (i > 0) {
          const a = (i - 1) * 2, b = a + 1, c = i * 2, d = c + 1;
          idx.push(a, c, b, b, c, d);
          if (i % 2 === 1) lineIdx.push(a, c, b, b, c, d);

          const p4 = (i - 1) * 4, c4 = i * 4;
          gravIdx.push(p4, c4, p4 + 1, p4 + 1, c4, c4 + 1);
          gravIdx.push(p4 + 2, c4 + 2, p4 + 3, p4 + 3, c4 + 2, c4 + 3);
          edgeIdx.push(p4, c4, p4 + 1, p4 + 1, c4, c4 + 1);
          edgeIdx.push(p4 + 2, c4 + 2, p4 + 3, p4 + 3, c4 + 2, c4 + 3);

          const pPrev = pts[i - 1];
          const needBank = Math.abs(getGroundHeight(p.x, p.z) - p.y) > 0.6 ||
                           Math.abs(getGroundHeight(pPrev.x, pPrev.z) - pPrev.y) > 0.6;
          if (needBank) {
            bankIdx.push(p4, c4, p4 + 1, p4 + 1, c4, c4 + 1);
            bankIdx.push(p4 + 2, p4 + 3, c4 + 2, p4 + 3, c4 + 3, c4 + 2);
          }
        }
      }

      const addGeo = (pArr, uArr, iArr, mat, renderOrder) => {
        if (iArr.length === 0) return;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pArr, 3));
        if (uArr) g.setAttribute('uv', new THREE.Float32BufferAttribute(uArr, 2));
        g.setIndex(iArr);
        g.computeVertexNormals();
        const m = new THREE.Mesh(g, mat);
        m.renderOrder = renderOrder;
        m.castShadow = m.receiveShadow = false;
        this.scene.add(m);
      };

      addGeo(pos, uvs, idx, rm.viaductAsphalt, 0);
      addGeo(gravPos, gravUvs, gravIdx, rm.gravel, 0);
      addGeo(linePos, null, lineIdx, rm.whiteLine, 1);
      addGeo(edgePos, null, edgeIdx, rm.whiteLine, 1);
      addGeo(bankPos, null, bankIdx, rm.embankment, 0);
    }
  }

  // Architectural Building Generator using shared MeshLambertMaterial / MeshBasicMaterial (castShadow = false)
  _addBuilding({
    id, name, type, city, x, z, w, d, h, color,
    signText, neonColor = '#f59e0b', enterable = true, doorSide = 'S',
    hasElevator = false, style = 'modern', shapeVariant = 0
  }) {
    const group = new THREE.Group();
    const trimMat = getLambertMaterial(0x1e293b);
    const steelMat = getLambertMaterial(0x94a3b8);
    const baseY = ROAD_Y.SIDEWALK;

    if (style === 'glass_skyscraper' || style === 'glass_terminal') {
      const glassTex = shapeVariant % 3 === 0 ? this._tex.glassBlue : (shapeVariant % 3 === 1 ? this._tex.glassTeal : this._tex.glassGold);
      const glassMat = new THREE.MeshLambertMaterial({
        map: glassTex,
        color: style === 'glass_terminal' ? 0xbae6fd : (color || 0x93c5fd),
        emissive: new THREE.Color('#0c4a6e'),
        emissiveIntensity: 0.08
      });
      this.weather.registerNightEmissive(glassMat, 0.30);

      const podiumH = style === 'glass_terminal' ? h : Math.min(12, h * 0.14);
      const podium = new THREE.Mesh(new THREE.BoxGeometry(w, podiumH, d), glassMat);
      podium.position.set(x, baseY + podiumH / 2, z);
      group.add(podium);

      if (style === 'glass_skyscraper') {
        const midH = h * 0.68;
        const mainTower = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, midH, d * 0.86), glassMat);
        mainTower.position.set(x, baseY + podiumH + midH / 2, z);
        group.add(mainTower);

        const topH = h * 0.22;
        const topTier = new THREE.Mesh(new THREE.BoxGeometry(w * 0.64, topH, d * 0.64), glassMat);
        topTier.position.set(x, baseY + podiumH + midH + topH / 2, z);
        group.add(topTier);

        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const fin = new THREE.Mesh(new THREE.BoxGeometry(0.9, podiumH + midH + 2, 0.9), steelMat);
            fin.position.set(x + sx * (w * 0.43), baseY + (podiumH + midH) / 2, z + sz * (d * 0.43));
            group.add(fin);
          }
        }
        const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.66, 1.4, d * 0.66), getBasicMaterial(neonColor));
        crown.position.set(x, baseY + podiumH + midH + topH + 0.6, z);
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.48, 14, 8), steelMat);
        spire.position.set(x, baseY + podiumH + midH + topH + 8.2, z);
        group.add(crown, spire);
      }
    } else if (style === 'zecca_monument') {
      // Monumental Italian State Mint ("Zecca di Stato Lingotto") — limestone columns + gold frieze + domed security vault roof
      const marbleMat = getLambertMaterial(0xe5e0d5);
      const goldMat = getLambertMaterial(0xd4a017);
      const darkBronze = getLambertMaterial(0x3b3328);

      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), marbleMat);
      body.position.set(x, baseY + h / 2, z);
      const frieze = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, 1.6, d + 1.4), goldMat);
      frieze.position.set(x, baseY + h + 0.6, z);
      const attic = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, 3.8, d * 0.82), darkBronze);
      attic.position.set(x, baseY + h + 3.1, z);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(Math.min(w, d) * 0.28, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), goldMat);
      dome.position.set(x, baseY + h + 5.0, z);
      group.add(body, frieze, attic, dome);

      // Classical facade colonnade along front face
      for (let cx = -w * 0.38; cx <= w * 0.38; cx += w * 0.19) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, h - 1.2, 10), marbleMat);
        col.position.set(x + cx, baseY + (h - 1.2) / 2, z + d / 2 + 0.7);
        group.add(col);
      }
    } else if (style === 'pietralta_stone') {
      // Warm hilltop stone & plaster village building with pitched terracotta roof
      const tex = this._tex.stone[Math.abs(shapeVariant) % this._tex.stone.length];
      const stoneMat = getLambertMaterial(color || '#e6ccb2', { map: tex, mapKey: `stone_${shapeVariant % 2}_${color}` });
      const roofMat = getLambertMaterial(0xa44a2a);
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneMat);
      body.position.set(x, baseY + h / 2, z);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.74, 3.8, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.set(x, baseY + h + 1.9, z);
      const eaves = new THREE.Mesh(new THREE.BoxGeometry(w + 1.1, 0.4, d + 1.1), getLambertMaterial(0x7c5434));
      eaves.position.set(x, baseY + h + 0.1, z);
      group.add(body, roof, eaves);
    } else if (style === 'valverde_coastal') {
      // Bright Mediterranean coastal pastel building with sunny balconies & terracotta cornice
      const tex = this._tex.coastal[Math.abs(shapeVariant) % this._tex.coastal.length];
      const wallMat = getLambertMaterial(color || '#f4ebd9', { map: tex, mapKey: `coast_${shapeVariant % 2}_${color}` });
      const roofMat = getLambertMaterial(0xc85a32);
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      body.position.set(x, baseY + h / 2, z);
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.9, 0.65, d + 0.9), roofMat);
      cornice.position.set(x, baseY + h + 0.3, z);
      group.add(body, cornice);
    } else if (style === 'concrete_midrise') {
      const tex = this._tex.concrete[Math.abs(Math.round(x + z + shapeVariant)) % this._tex.concrete.length];
      const concMat = getLambertMaterial(color || '#d1d5db', { map: tex, mapKey: `conc_${Math.abs(shapeVariant) % 4}_${color}` });
      const balconyMat = getLambertMaterial(0xb8bec8);
      const railMat = getLambertMaterial(0x334155);

      if (shapeVariant % 3 === 1) {
        const wingA = new THREE.Mesh(new THREE.BoxGeometry(w, h, d * 0.52), concMat);
        wingA.position.set(x, baseY + h / 2, z - d * 0.24);
        const wingB = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, h * 0.88, d * 0.48), concMat);
        wingB.position.set(x - w * 0.24, baseY + (h * 0.88) / 2, z + d * 0.26);
        group.add(wingA, wingB);
      } else if (shapeVariant % 3 === 2) {
        const base = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.72, d), concMat);
        base.position.set(x, baseY + (h * 0.72) / 2, z);
        const penthouse = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, h * 0.34, d * 0.74), concMat);
        penthouse.position.set(x + w * 0.1, baseY + h * 0.72 + (h * 0.34) / 2, z);
        group.add(base, penthouse);
      } else {
        const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), concMat);
        body.position.set(x, baseY + h / 2, z);
        group.add(body);
        const floors = Math.max(2, Math.min(5, Math.floor(h / 4.2)));
        for (let f = 1; f < floors; f++) {
          const fy = baseY + f * 3.9 + 0.6;
          for (const sz of [-1, 1]) {
            const slab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, 0.26, 1.25), balconyMat);
            slab.position.set(x, fy, z + sz * (d / 2 + 0.6));
            const rail = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, 0.84, 0.12), railMat);
            rail.position.set(x, fy + 0.52, z + sz * (d / 2 + 1.2));
            group.add(slab, rail);
          }
        }
      }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.65, d + 0.7), trimMat);
      roof.position.set(x, baseY + h + 0.32, z);
      group.add(roof);
    } else if (style === 'concrete_house') {
      const tex = this._tex.concrete[3];
      const houseMat = getLambertMaterial(color || '#cbd5e1', { map: tex, mapKey: `house_${color}` });
      const roofMat = getLambertMaterial(shapeVariant % 2 === 0 ? 0x9a3412 : 0x475569);
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), houseMat);
      body.position.set(x, baseY + h / 2, z);
      group.add(body);
      if (shapeVariant % 2 === 0) {
        const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.74, 3.2, 4), roofMat);
        roof.rotation.y = Math.PI / 4;
        roof.position.set(x, baseY + h + 1.6, z);
        group.add(roof);
      } else {
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 1.1, 0.85, d + 1.1), getLambertMaterial(0x94a3b8));
        parapet.position.set(x, baseY + h + 0.42, z);
        group.add(parapet);
      }
    } else {
      const tex = this._tex.concrete[Math.abs(Math.round(x * 0.3 + z * 0.7)) % this._tex.concrete.length];
      const bodyMat = getLambertMaterial(color || '#64748b', { map: tex, mapKey: `mod_${color}` });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
      mesh.position.set(x, baseY + h / 2, z);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 1.2, d + 0.5), trimMat);
      plinth.position.set(x, baseY + 0.6, z);
      const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.85, d + 0.8), trimMat);
      roofTrim.position.set(x, baseY + h + 0.42, z);
      group.add(mesh, plinth, roofTrim);
    }

    // Enterable glass sliding doors + neon sign + luminous lintel
    let doorX = x, doorZ = z + d / 2 + 0.35, rotY = 0;
    if (doorSide === 'N') { doorZ = z - d / 2 - 0.35; rotY = Math.PI; }
    if (doorSide === 'E') { doorX = x + w / 2 + 0.35; doorZ = z; rotY = Math.PI / 2; }
    if (doorSide === 'W') { doorX = x - w / 2 - 0.35; doorZ = z; rotY = -Math.PI / 2; }

    if (enterable) {
      const doorFrame = new THREE.Group();
      doorFrame.position.set(doorX, baseY, doorZ);
      doorFrame.rotation.y = rotY;

      const frameMat = getLambertMaterial(0x0f172a);
      const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 3.8, 0.48), frameMat);
      pillarL.position.set(-2.0, 1.9, 0.1);
      const pillarR = pillarL.clone();
      pillarR.position.set(2.0, 1.9, 0.1);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.34, 2.3), frameMat);
      canopy.position.set(0, 3.9, 0.95);
      doorFrame.add(pillarL, pillarR, canopy);

      const glassMat = getLambertMaterial(0x38bdf8, { transparent: true, opacity: 0.52 });
      const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.5, 0.18), glassMat);
      leftLeaf.position.set(-0.92, 1.75, 0);
      const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.5, 0.18), glassMat);
      rightLeaf.position.set(0.92, 1.75, 0);
      doorFrame.add(leftLeaf, rightLeaf);

      const signTex = makeSignTexture(signText || name, '#0b1120', neonColor, neonColor);
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });
      const signMesh = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w - 2, 13), 2.2, 0.36), signMat);
      signMesh.position.set(0, 5.2, 0.25);
      doorFrame.add(signMesh);

      const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 0.22), getBasicMaterial(neonColor));
      lintel.position.set(0, 3.74, 0.18);
      doorFrame.add(lintel);

      const pad = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.75, 20), getBasicMaterial(neonColor, { side: THREE.DoubleSide }));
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
    this._registerStaticBox(x - w / 2 - 0.5, x + w / 2 + 0.5, z - d / 2 - 0.5, z + d / 2 + 0.5, 'building');
    const totalH = style === 'glass_skyscraper' ? h + 14 : h + 2.5;
    this.buildingAABBs.push({
      id: id || `bld_${Math.round(x)}_${Math.round(z)}`,
      minX: x - w / 2, maxX: x + w / 2,
      minY: 0, maxY: totalH,
      minZ: z - d / 2, maxZ: z + d / 2
    });
  }

  _buildCitiesAndBuildings() {
    const specialBlocks = new Map();
    const putSpecial = (bx, bz, cfg) => {
      specialBlocks.set(`${bx},${bz}`, cfg);
      this._addBuilding({ ...cfg, x: bx, z: bz });
    };

    // =========================================================
    // 1. METROPOLI (10x10 Modern Financial & Urban Capital)
    // =========================================================
    putSpecial(-33, -33, { id: 'metro_hospital', name: 'Ospedale Centrale Metropoli', type: 'hospital', city: 'Metropoli', w: 40, d: 36, h: 28, color: '#dbeafe', signText: 'OSPEDALE METROPOLI', neonColor: '#38bdf8', doorSide: 'S', style: 'modern' });
    putSpecial(33, -33, { id: 'metro_er', name: 'Pronto Soccorso Metropoli', type: 'er', city: 'Metropoli', w: 38, d: 34, h: 16, color: '#f1f5f9', signText: '✚ PRONTO SOCCORSO', neonColor: '#ef4444', doorSide: 'S', style: 'modern' });
    putSpecial(-33, 33, { id: 'metro_jobs', name: 'Trova Lavoro — Metropoli', type: 'jobs', city: 'Metropoli', w: 36, d: 34, h: 22, color: '#475569', signText: 'TROVA LAVORO €', neonColor: '#f59e0b', doorSide: 'N', style: 'concrete_midrise' });
    putSpecial(33, 33, { id: 'metro_tower', name: 'Grattacielo Horizon Corp', type: 'tower', city: 'Metropoli', w: 38, d: 38, h: 122, color: '#0ea5e9', signText: 'HORIZON CORP [ASCENSORE]', neonColor: '#38bdf8', doorSide: 'N', hasElevator: true, style: 'glass_skyscraper', shapeVariant: 0 });
    putSpecial(99, -99, { id: 'metro_aether_hq', name: 'Torre Aether Group HQ', type: 'tower', city: 'Metropoli', w: 38, d: 38, h: 108, color: '#0284c7', signText: 'AETHER GROUP HQ [ASCENSORE]', neonColor: '#22d3ee', doorSide: 'S', hasElevator: true, style: 'glass_skyscraper', shapeVariant: 1 });
    putSpecial(-99, -33, { id: 'metro_school', name: 'Scuola & Università Metropoli', type: 'school', city: 'Metropoli', w: 42, d: 36, h: 20, color: '#b45309', signText: 'SCUOLA & UNIVERSITÀ', neonColor: '#fbbf24', doorSide: 'S', style: 'concrete_midrise' });
    putSpecial(99, -33, { id: 'metro_bank', name: 'Banca Centrale Metropoli', type: 'bank', city: 'Metropoli', w: 38, d: 36, h: 48, color: '#1e3a5f', signText: 'BANCA CENTRALE €', neonColor: '#22c55e', doorSide: 'S', style: 'glass_skyscraper', shapeVariant: 1 });
    putSpecial(-99, 33, { id: 'metro_gunshop', name: 'Armeria Centrale', type: 'gunshop', city: 'Metropoli', w: 34, d: 32, h: 14, color: '#52525b', signText: 'ARMERIA METROPOLI', neonColor: '#f97316', doorSide: 'N', style: 'modern' });
    putSpecial(99, 33, { id: 'metro_mall', name: 'Centro Commerciale Galleria', type: 'mall', city: 'Metropoli', w: 44, d: 40, h: 24, color: '#4338ca', signText: 'MALL • ARMERIA • MODA', neonColor: '#e879f9', doorSide: 'N', style: 'modern' });
    putSpecial(-33, -99, { id: 'metro_market', name: 'Supermercato EuroFresh', type: 'market', city: 'Metropoli', w: 38, d: 32, h: 14, color: '#334155', signText: 'SUPERMERCATO €', neonColor: '#22c55e', doorSide: 'S', style: 'modern' });
    putSpecial(33, -99, { id: 'metro_gamedev', name: 'NovaPlay Game Studio', type: 'gamedev', city: 'Metropoli', w: 38, d: 34, h: 32, color: '#1d4ed8', signText: 'STUDIO VIDEOGIOCHI', neonColor: '#38bdf8', doorSide: 'S', style: 'glass_skyscraper', shapeVariant: 0 });
    putSpecial(-33, 99, { id: 'metro_residence', name: 'Residenze Torri Sud', type: 'tower', city: 'Metropoli', w: 34, d: 34, h: 78, color: '#475569', signText: 'CASE & ATTICI [ASCENSORE]', neonColor: '#f59e0b', doorSide: 'N', hasElevator: true, style: 'glass_skyscraper', shapeVariant: 1 });
    putSpecial(33, 99, { id: 'metro_depot', name: 'Deposito Rifiuti & Logistica', type: 'depot', city: 'Metropoli', w: 40, d: 34, h: 14, color: '#4d7c0f', signText: 'RACCOLTA RIFIUTI', neonColor: '#84cc16', doorSide: 'N', style: 'modern' });
    putSpecial(-99, 99, { id: 'metro_police', name: 'Centrale Polizia di Stato', type: 'jobs', city: 'Metropoli', w: 38, d: 34, h: 22, color: '#1e3a8a', signText: 'POLIZIA DI STATO', neonColor: '#38bdf8', doorSide: 'N', style: 'modern' });
    putSpecial(-165, -33, { id: 'metro_dealership', name: 'Concessionaria Auto Metropoli', type: 'dealership', city: 'Metropoli', w: 40, d: 34, h: 14, color: '#1e293b', signText: 'CONCESSIONARIA AUTO', neonColor: '#f43f5e', doorSide: 'S', style: 'glass_terminal' });
    putSpecial(-231, 99, { id: 'starter_studio_periferia', name: 'Monolocale Periferia (Casa)', type: 'home_studio', city: 'Metropoli', w: 28, d: 26, h: 12, color: '#d6ccc2', signText: 'CASA • MONOLOCALE', neonColor: '#22c55e', doorSide: 'N', style: 'concrete_house', shapeVariant: 1 });

    const coords = [-297, -231, -165, -99, -33, 33, 99, 165, 231, 297];
    const concretePalette = ['#c7cbd1', '#d6cfc2', '#aeb7c4', '#c5beb2', '#9ea9b8', '#dcd6ca'];
    const housePalette = ['#e2e8f0', '#ddd6c7', '#cbd5e1', '#d6ccc2', '#cfd8dc'];

    const reservedOpenBlocks = new Map([
      ['-99,-99', 'park'], ['165,-33', 'park'], ['-165,33', 'park'], ['99,99', 'park'],
      ['-231,-99', 'park'], ['231,99', 'park'], ['-165,-231', 'park'], ['165,231', 'park'],
      ['-165,-99', 'plaza'], ['165,33', 'plaza'], ['-99,165', 'plaza'],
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
          const isGlassTower = (hash % 3 === 0);
          const h = isGlassTower ? 74 + (hash % 42) : 34 + (hash % 30);
          this._addBuilding({
            id: `core_${bx}_${bz}`, name: isGlassTower ? 'Torre Aziendale' : 'Palazzo Direzionale',
            type: 'deco', city: 'Metropoli', x: bx, z: bz, w: 34 + (hash % 6), d: 34 + ((hash >> 2) % 6), h,
            color: isGlassTower ? '#0ea5e9' : concretePalette[hash % concretePalette.length],
            style: isGlassTower ? 'glass_skyscraper' : 'concrete_midrise', shapeVariant: hash,
            neonColor: isGlassTower ? '#38bdf8' : '#f59e0b', enterable: false
          });
        } else if (dist < 268) {
          const ringProgress = (dist - 148) / 120;
          const baseH = THREE.MathUtils.lerp(32, 17, ringProgress);
          const h = Math.max(15, Math.min(44, baseH + ((hash % 13) - 5) * 1.4));
          const isAccentGlass = ringProgress < 0.25 && (hash % 7 === 0);
          this._addBuilding({
            id: `mid_${bx}_${bz}`, name: 'Palazzo in Cemento', type: 'deco', city: 'Metropoli',
            x: bx, z: bz, w: 32 + (hash % 8), d: 30 + ((hash >> 3) % 8), h,
            color: concretePalette[hash % concretePalette.length],
            style: isAccentGlass ? 'glass_skyscraper' : 'concrete_midrise', shapeVariant: hash, enterable: false
          });
        } else {
          if (hash % 5 === 0) {
            this._addBuilding({
              id: `sub_mid_${bx}_${bz}`, name: 'Palazzina in Cemento', type: 'deco', city: 'Metropoli',
              x: bx, z: bz, w: 30, d: 28, h: 14 + (hash % 6),
              color: concretePalette[hash % concretePalette.length], style: 'concrete_midrise', shapeVariant: hash, enterable: false
            });
          } else {
            const offsets = hash % 2 === 0
              ? [[-11.5, -11.5], [11.5, -11.5], [-11.5, 11.5], [11.5, 11.5]]
              : [[-11.5, 0], [11.5, 0]];
            offsets.forEach(([ox, oz], k) => {
              const hHash = hash + k * 19;
              this._addBuilding({
                id: `house_${bx}_${bz}_${k}`, name: 'Casa in Cemento', type: 'deco', city: 'Metropoli',
                x: bx + ox, z: bz + oz, w: offsets.length === 4 ? 15.5 : 17.5, d: offsets.length === 4 ? 15.5 : 24,
                h: 6.8 + (hHash % 5), color: housePalette[hHash % housePalette.length],
                style: 'concrete_house', shapeVariant: hHash, enterable: false
              });
            });
          }
        }
      }
    }

    // =========================================================
    // 2. VALVERDE (Full 4x4 Coastal City around 0, -880)
    // Piazza + Fontana, Chiesa/Municipio, Lungomare -> Lido Valverde,
    // 2 Visitabili: Noleggio Nautico + Bar/Gelateria + Services!
    // =========================================================
    this._addBuilding({ id: 'valv_hospital', name: 'Ospedale di Valverde', type: 'hospital', city: 'Valverde', x: -33, z: -913, w: 34, d: 30, h: 16, color: '#dbeafe', signText: 'OSPEDALE VALVERDE', neonColor: '#38bdf8', doorSide: 'S', style: 'valverde_coastal' });
    this._addBuilding({ id: 'valv_er', name: 'Pronto Soccorso Valverde', type: 'er', city: 'Valverde', x: 33, z: -913, w: 32, d: 28, h: 12, color: '#f1f5f9', signText: '✚ PS VALVERDE', neonColor: '#ef4444', doorSide: 'S', style: 'valverde_coastal' });
    this._addBuilding({ id: 'valv_jobs', name: 'Trova Lavoro — Valverde', type: 'jobs', city: 'Valverde', x: -33, z: -847, w: 30, d: 28, h: 14, color: '#f5ebe0', signText: 'TROVA LAVORO', neonColor: '#f59e0b', doorSide: 'N', style: 'valverde_coastal' });
    this._addBuilding({ id: 'valv_bank', name: 'Filiale Banca Valverde', type: 'bank', city: 'Valverde', x: 33, z: -847, w: 30, d: 28, h: 14, color: '#e3d5ca', signText: 'BANCA VALVERDE €', neonColor: '#22c55e', doorSide: 'N', style: 'valverde_coastal' });
    this._addBuilding({ id: 'valv_gunshop', name: 'Armeria Costiera Valverde', type: 'gunshop', city: 'Valverde', x: -99, z: -913, w: 28, d: 26, h: 10, color: '#d5bdaf', signText: 'ARMERIA VALVERDE', neonColor: '#f97316', doorSide: 'E', style: 'valverde_coastal' });
    this._addBuilding({ id: 'valv_municipio', name: 'Chiesa & Municipio Valverde', type: 'deco', city: 'Valverde', x: 99, z: -913, w: 30, d: 26, h: 18, color: '#f4ebd9', style: 'valverde_coastal', shapeVariant: 1, enterable: false });
    // Visitable Bar/Gelateria & Noleggio Nautico directly on Valverde seafront facing Lido!
    this._addBuilding({ id: 'valv_bar_gelateria', name: 'Bar & Gelateria Lungomare Valverde', type: 'bar_gelateria', city: 'Valverde', x: -33, z: -979, w: 26, d: 22, h: 10, color: '#fef3c7', signText: 'BAR • GELATERIA', neonColor: '#fb7185', doorSide: 'S', style: 'valverde_coastal', shapeVariant: 0 });
    this._addBuilding({ id: 'nautica_valverde', name: 'Noleggio Nautico Lido Valverde', type: 'nautical', city: 'Valverde', x: 33, z: -979, w: 26, d: 22, h: 9.5, color: '#e0f2fe', signText: 'NOLEGGIO NAUTICO', neonColor: '#0ea5e9', doorSide: 'S', style: 'valverde_coastal', shapeVariant: 1 });
    // Buyable Sea-View Villa & Coastal Houses filling remaining 4x4 Valverde blocks
    this._addBuilding({ id: 'villa_valverde', name: 'Villa Valverde Vista Mare', type: 'home_villa', city: 'Valverde', x: -99, z: -979, w: 24, d: 22, h: 10, color: '#fefae0', signText: 'VILLA VISTA MARE', neonColor: '#38bdf8', doorSide: 'S', style: 'valverde_coastal', shapeVariant: 1 });
    this._addBuilding({ id: 'valv_market', name: 'Alimentari Valverde', type: 'market', city: 'Valverde', x: 99, z: -847, w: 28, d: 26, h: 10, color: '#f2e8cf', signText: 'ALIMENTARI VALVERDE', neonColor: '#22c55e', doorSide: 'W', style: 'valverde_coastal' });
    this._addBuilding({ id: 'valv_h_0', name: 'Residenza Costiera', type: 'deco', city: 'Valverde', x: -99, z: -847, w: 26, d: 24, h: 12, color: '#faedcd', style: 'valverde_coastal', shapeVariant: 0, enterable: false });
    this._addBuilding({ id: 'valv_h_1', name: 'Palazzina Mare', type: 'deco', city: 'Valverde', x: 99, z: -979, w: 26, d: 24, h: 11, color: '#e9edc9', style: 'valverde_coastal', shapeVariant: 1, enterable: false });
    this._addBuilding({ id: 'valv_h_2', name: 'Case del Borgo Marino', type: 'deco', city: 'Valverde', x: -33, z: -781, w: 28, d: 24, h: 11, color: '#f4ebd9', style: 'valverde_coastal', shapeVariant: 0, enterable: false });
    this._addBuilding({ id: 'valv_h_3', name: 'Villette Valverde Sud', type: 'deco', city: 'Valverde', x: 33, z: -781, w: 28, d: 24, h: 10, color: '#e9e2d0', style: 'valverde_coastal', shapeVariant: 1, enterable: false });
    this.parkBlocks.push({ bx: -99, bz: -781, kind: 'park' });
    this.parkBlocks.push({ bx: 99, bz: -781, kind: 'plaza' });

    // =========================================================
    // 3. PIETRALTA (Full 4x4 Hilltop Stone Town around 940, 0)
    // Stone/warm plaster facades, pitched roofs, Belvedere on Viadotto A4,
    // 2 Visitabili: Emporio Alimentari + Officina Borgo + Services!
    // =========================================================
    this._addBuilding({ id: 'piet_hospital', name: 'Ospedale di Pietralta', type: 'hospital', city: 'Pietralta', x: 907, z: -33, w: 34, d: 30, h: 16, color: '#e2e8f0', signText: 'OSPEDALE PIETRALTA', neonColor: '#38bdf8', doorSide: 'S', style: 'pietralta_stone' });
    this._addBuilding({ id: 'piet_er', name: 'Pronto Soccorso Pietralta', type: 'er', city: 'Pietralta', x: 973, z: -33, w: 32, d: 28, h: 12, color: '#f1f5f9', signText: '✚ PS PIETRALTA', neonColor: '#ef4444', doorSide: 'S', style: 'pietralta_stone' });
    this._addBuilding({ id: 'piet_jobs', name: 'Trova Lavoro — Pietralta', type: 'jobs', city: 'Pietralta', x: 907, z: 33, w: 30, d: 28, h: 14, color: '#e6ccb2', signText: 'TROVA LAVORO', neonColor: '#f59e0b', doorSide: 'N', style: 'pietralta_stone' });
    this._addBuilding({ id: 'piet_bank', name: 'Filiale Banca Pietralta', type: 'bank', city: 'Pietralta', x: 973, z: 33, w: 30, d: 28, h: 14, color: '#ddb892', signText: 'BANCA PIETRALTA €', neonColor: '#22c55e', doorSide: 'N', style: 'pietralta_stone' });
    // Visitable Emporio Alimentari & Officina Borgo in Pietralta!
    this._addBuilding({ id: 'piet_emporio', name: 'Emporio Alimentari Pietralta', type: 'emporio', city: 'Pietralta', x: 907, z: 99, w: 28, d: 26, h: 10.5, color: '#e9c46a', signText: 'EMPORIO ALIMENTARI', neonColor: '#22c55e', doorSide: 'N', style: 'pietralta_stone', shapeVariant: 0 });
    this._addBuilding({ id: 'piet_officina', name: 'Officina Borgo Pietralta', type: 'officina', city: 'Pietralta', x: 973, z: 99, w: 30, d: 26, h: 10.5, color: '#c9ada7', signText: 'OFFICINA BORGO', neonColor: '#f97316', doorSide: 'N', style: 'pietralta_stone', shapeVariant: 1 });
    this._addBuilding({ id: 'piet_hotel', name: 'Locanda Torre Pietralta', type: 'tower', city: 'Pietralta', x: 973, z: -99, w: 28, d: 28, h: 30, color: '#c9ada7', signText: 'HOTEL PIETRALTA', neonColor: '#38bdf8', doorSide: 'S', hasElevator: true, style: 'pietralta_stone', shapeVariant: 1 });
    this._addBuilding({ id: 'casa_pietralta', name: 'Casa Rustica Pietralta', type: 'home_rustic', city: 'Pietralta', x: 907, z: -99, w: 24, d: 22, h: 9.5, color: '#e09f7d', signText: 'CASA RUSTICA', neonColor: '#f59e0b', doorSide: 'S', style: 'pietralta_stone', shapeVariant: 0 });
    // Remaining 4x4 Pietralta stone houses + Belvedere plaza block on western cliff overlooking Viadotto A4!
    this.parkBlocks.push({ bx: 841, bz: -33, kind: 'plaza' }); // Piazza Belvedere overlooking Viadotto A4!
    this.parkBlocks.push({ bx: 841, bz: 99, kind: 'park' });
    for (const [hx, hz, hv] of [[841, 33, 1], [841, -99, 2], [1039, -99, 3], [1039, -33, 4], [1039, 33, 5], [1039, 99, 6]]) {
      this._addBuilding({
        id: `piet_h_${hv}`, name: 'Dimora in Pietra', type: 'deco', city: 'Pietralta',
        x: hx, z: hz, w: 24, d: 22, h: 9 + (hv % 3) * 2.5,
        color: hv % 2 === 0 ? '#e6b89c' : '#d8b499', style: 'pietralta_stone', shapeVariant: hv, enterable: false
      });
    }

    // =========================================================
    // 4. LINGOTTO (NEW 4th Financial Mega-City around -860, 264)
    // Connected by Viadotto A4 Sud! Features Financial Skyscrapers,
    // Banca Centrale Lingotto, Piazza della Moneta, and the
    // Zecca di Stato Lingotto ("Fabbrica dei Soldi")!
    // =========================================================
    // Zecca di Stato Lingotto (Fabbrica dei Soldi) — Flagship enterable building!
    this._addBuilding({
      id: 'lingotto_zecca', name: 'Zecca di Stato Lingotto (Fabbrica dei Soldi)', type: 'zecca', city: 'Lingotto',
      x: -893, z: 231, w: 40, d: 36, h: 24, color: '#e5e0d5',
      signText: 'ZECCA DI STATO • FABBRICA SOLDI', neonColor: '#facc15', doorSide: 'S', style: 'zecca_monument'
    });
    // Banca Centrale Lingotto
    this._addBuilding({
      id: 'lingotto_bank', name: 'Banca Centrale di Lingotto', type: 'bank', city: 'Lingotto',
      x: -827, z: 231, w: 38, d: 36, h: 64, color: '#d4a017',
      signText: 'BANCA CENTRALE LINGOTTO €', neonColor: '#22c55e', doorSide: 'S', style: 'glass_skyscraper', shapeVariant: 2
    });
    // Piazza della Moneta right in front of Zecca di Stato (-893, 297)
    this.parkBlocks.push({ bx: -893, bz: 297, kind: 'plaza' });
    this._addBuilding({
      id: 'lingotto_jobs', name: 'Borsa & Trova Lavoro Lingotto', type: 'jobs', city: 'Lingotto',
      x: -827, z: 297, w: 36, d: 34, h: 52, color: '#0ea5e9',
      signText: 'BORSA & LAVORO LINGOTTO', neonColor: '#f59e0b', doorSide: 'N', style: 'glass_skyscraper', shapeVariant: 0
    });
    this._addBuilding({
      id: 'lingotto_hospital', name: 'Clinica Finanziaria Lingotto', type: 'hospital', city: 'Lingotto',
      x: -761, z: 231, w: 34, d: 30, h: 22, color: '#dbeafe',
      signText: 'OSPEDALE LINGOTTO', neonColor: '#38bdf8', doorSide: 'S', style: 'modern'
    });
    this._addBuilding({
      id: 'lingotto_er', name: 'Pronto Soccorso Lingotto', type: 'er', city: 'Lingotto',
      x: -761, z: 297, w: 32, d: 28, h: 14, color: '#f1f5f9',
      signText: '✚ PS LINGOTTO', neonColor: '#ef4444', doorSide: 'N', style: 'modern'
    });
    this._addBuilding({
      id: 'lingotto_gunshop', name: 'Armeria Blindata Lingotto', type: 'gunshop', city: 'Lingotto',
      x: -959, z: 231, w: 30, d: 28, h: 14, color: '#475569',
      signText: 'ARMERIA LINGOTTO', neonColor: '#f97316', doorSide: 'S', style: 'modern'
    });
    this._addBuilding({
      id: 'lingotto_tower', name: 'Torre Aurum Lingotto', type: 'tower', city: 'Lingotto',
      x: -893, z: 165, w: 36, d: 36, h: 96, color: '#f59e0b',
      signText: 'TORRE AURUM [ASCENSORE]', neonColor: '#facc15', doorSide: 'S', hasElevator: true, style: 'glass_skyscraper', shapeVariant: 2
    });
    this._addBuilding({
      id: 'lingotto_market', name: 'Market Lingotto', type: 'market', city: 'Lingotto',
      x: -959, z: 297, w: 32, d: 28, h: 14, color: '#334155',
      signText: 'SUPERMERCATO LINGOTTO', neonColor: '#22c55e', doorSide: 'N', style: 'modern'
    });
    this.parkBlocks.push({ bx: -761, bz: 165, kind: 'park' });
    this.parkBlocks.push({ bx: -761, bz: 363, kind: 'parking' });
    // Financial skyscrapers filling the remaining Lingotto 4x4 grid blocks
    for (const [lx, lz, lh, lv] of [
      [-827, 165, 78, 0], [-959, 165, 56, 1], [-959, 363, 46, 2], [-893, 363, 68, 0], [-827, 363, 62, 1]
    ]) {
      this._addBuilding({
        id: `ling_sky_${lv}_${lx}_${lz}`, name: 'Grattacielo Finanziario Lingotto', type: 'deco', city: 'Lingotto',
        x: lx, z: lz, w: 34, d: 34, h: lh,
        color: lv === 2 ? '#d4a017' : '#0284c7', style: 'glass_skyscraper', shapeVariant: lv,
        neonColor: lv === 2 ? '#facc15' : '#38bdf8', enterable: false
      });
    }

    this.trashPoints = [
      { x: 0, z: 66, label: 'Piazza Centrale' },
      { x: -66, z: 0, label: 'Viale Università' },
      { x: 66, z: -66, label: 'Corso Banca' },
      { x: 0, z: -132, label: 'Quartiere Nord' },
      { x: 132, z: 66, label: 'Galleria Sud' },
      { x: -860, z: 264, label: 'Distretto Lingotto' }
    ];
  }

  // Physical Wall ATMs (all 4 cities), Rooftop 'H' Helipads, Valverde Piazza Fountain + Promenade,
  // Pietralta Panoramic Belvedere Parapet Walls, and Lingotto Monumental Gold Coin Sculpture!
  _buildPhysicalATMsAndTownDetails() {
    const bodyMat = getLambertMaterial(0x1e293b);
    const screenMat = getBasicMaterial(0x38bdf8);
    const padMat = getBasicMaterial(0x22c55e, { side: THREE.DoubleSide });

    const atmConfigs = [
      { id: 'atm_banca', label: 'Bancomat Banca Centrale', x: 119.5, z: -16, rotY: Math.PI / 2 },
      { id: 'atm_market', label: 'Bancomat Supermercato EuroFresh', x: -13.2, z: -86, rotY: Math.PI / 2 },
      { id: 'atm_valverde', label: 'Bancomat Piazza Valverde', x: 48.8, z: -844, rotY: Math.PI / 2 },
      { id: 'atm_pietralta', label: 'Bancomat Borgo Pietralta', x: 956, z: 33, rotY: -Math.PI / 2 },
      { id: 'atm_lingotto', label: 'Bancomat Zecca Lingotto', x: -872, z: 251, rotY: 0 }
    ];
    for (const a of atmConfigs) {
      const g = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.05, 0.72), bodyMat);
      box.position.y = 1.02;
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.48), screenMat);
      scr.position.set(0, 1.38, 0.37);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.0, 18), padMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.06, 1.35);
      g.add(box, scr, ring);
      g.position.set(a.x, ROAD_Y.SIDEWALK, a.z);
      g.rotation.y = a.rotY;
      this.scene.add(g);
      this.atms.push({
        id: a.id, label: a.label,
        x: a.x + Math.sin(a.rotY) * 1.35,
        z: a.z + Math.cos(a.rotY) * 1.35
      });
    }

    // Rooftop 'H' Helipads (Metropoli + Lingotto)
    const hWhite = getBasicMaterial(0xf8fafc);
    const hRingMat = getBasicMaterial(0xfacc15, { side: THREE.DoubleSide });
    for (const rp of [
      { x: -33, y: 28.9, z: -33, r: 6.2 },
      { x: 33, y: 126.1, z: 33, r: 6.5 },
      { x: -33, y: 79.8, z: 99, r: 6.0 },
      { x: -827, y: 66.2, z: 231, r: 6.2 }
    ]) {
      const hg = new THREE.Group();
      const rMesh = new THREE.Mesh(new THREE.RingGeometry(rp.r - 0.55, rp.r, 20), hRingMat);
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

    // 1. VALVERDE: Raised Coastal Seafront Promenade + Piazza Fountain + Church Belltower
    const stoneMat = getLambertMaterial(0xd6d3d1);
    const waterMat = getLambertMaterial(0x38bdf8);
    const prom = new THREE.Mesh(new THREE.BoxGeometry(240, 0.45, 10), stoneMat);
    prom.position.set(0, 0.24, -1018);
    this.scene.add(prom);
    const fGrp = new THREE.Group();
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 0.9, 14), stoneMat);
    basin.position.y = 0.45;
    const pool = new THREE.Mesh(new THREE.CircleGeometry(3.0, 14), waterMat);
    pool.rotation.x = -Math.PI / 2; pool.position.y = 0.84;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.65, 2.6, 10), stoneMat);
    spire.position.y = 1.5;
    fGrp.add(basin, pool, spire);
    fGrp.position.set(0, ROAD_Y.SIDEWALK, -946);
    this.scene.add(fGrp);
    this._registerStaticCircle(0, -946, 3.8, 'prop');
    // Valverde Belltower beside Municipio
    const bTower = new THREE.Mesh(new THREE.BoxGeometry(4.2, 26, 4.2), getLambertMaterial(0xf4ebd9));
    bTower.position.set(114, 13.2, -913);
    const bSpire = new THREE.Mesh(new THREE.ConeGeometry(3.1, 6.2, 4), getLambertMaterial(0xc85a32));
    bSpire.rotation.y = Math.PI / 4;
    bSpire.position.set(114, 29.2, -913);
    this.scene.add(bTower, bSpire);
    this._registerStaticBox(111.5, 116.5, -915.5, -910.5, 'building');

    // 2. PIETRALTA: Panoramic Stone Parapet Walls on exposed edges + Belvedere overlooking Viadotto A4
    const wallStoneMat = getLambertMaterial(0xb8a995);
    for (const [wx, wz, ww, wd] of [
      [818, -33, 0.8, 46],   // West Belvedere parapet looking down at Viadotto A4!
      [818, 99, 0.8, 46],
      [818, -99, 0.8, 46],
      [940, -142, 240, 0.8]  // North hilltop panoramic parapet
    ]) {
      const muretto = new THREE.Mesh(new THREE.BoxGeometry(ww, 1.15, wd), wallStoneMat);
      muretto.position.set(wx, ROAD_Y.SIDEWALK + 0.55, wz);
      this.scene.add(muretto);
      this._registerStaticBox(wx - ww / 2, wx + ww / 2, wz - wd / 2, wz + wd / 2, 'guardrail');
    }

    // 3. LINGOTTO: Piazza della Moneta — Giant Golden Monumental Euro Coin Sculpture in front of Zecca di Stato!
    const coinGrp = new THREE.Group();
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.4, 1.8, 16), getLambertMaterial(0x334155));
    ped.position.y = 0.9;
    const coinRim = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 0.9, 24), getLambertMaterial(0xf59e0b));
    coinRim.rotation.z = Math.PI / 2;
    coinRim.position.y = 6.2;
    const coinCore = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 0.96, 20), getLambertMaterial(0xfef08a));
    coinCore.rotation.z = Math.PI / 2;
    coinCore.position.y = 6.2;
    coinGrp.add(ped, coinRim, coinCore);
    coinGrp.position.set(-893, ROAD_Y.SIDEWALK, 297);
    this.scene.add(coinGrp);
    this._registerStaticCircle(-893, 297, 5.2, 'prop');
  }

  _buildInstancedEnvironment() {
    const dummy = new THREE.Object3D();

    // 1. Instanced Mediterranean Flora Groves, Urban Parks, Plazas, Parking & Sidewalk Planters (all 4 cities)
    const floraAnim = buildMediterraneanFloraAndParks(
      this.scene,
      getGroundHeight,
      getBridgeElevation,
      (x, z, r, tag) => this._registerStaticCircle(x, z, r, tag),
      this.parkBlocks,
      this._cityPlanters
    );
    if (this.coastAnim && floraAnim.reedUniforms) {
      this.coastAnim.reedUniforms = floraAnim.reedUniforms;
    }

    // 2. Instanced Streetlamps across ALL 4 Cities + Viaducts + Night-Only Warm Ground Light Pools (zero PointLights!)
    const lampList = [...this._cityLamps];
    for (const v of VIADUCT_SPLINES) {
      if (v.peakY <= 0.1) continue;
      for (let i = 4; i < v.pts.length - 4; i += 5) {
        const p = v.pts[i];
        const yaw = Math.atan2(p.tx, p.tz);
        const off = VIADUCT_SPEC.barrierOffset + 0.3;
        lampList.push({ x: p.x + p.nx * off, y: p.y + 0.5, z: p.z + p.nz * off, rotY: yaw - Math.PI / 2 });
        lampList.push({ x: p.x - p.nx * off, y: p.y + 0.5, z: p.z - p.nz * off, rotY: yaw + Math.PI / 2 });
      }
    }

    const poleGeo = new THREE.CylinderGeometry(0.11, 0.2, 7.4, 6);
    const armGeo = new THREE.BoxGeometry(2.2, 0.16, 0.16);
    const hoodGeo = new THREE.BoxGeometry(0.85, 0.22, 0.42);
    const bulbGeo = new THREE.BoxGeometry(0.68, 0.12, 0.3);
    const poleMat = getLambertMaterial(0x334155);
    const bulbMat = new THREE.MeshLambertMaterial({ color: 0xffefc2, emissive: 0xffc864, emissiveIntensity: 0.0 });
    this.weather.registerNightEmissive(bulbMat, 1.45);

    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampList.length);
    const arms = new THREE.InstancedMesh(armGeo, poleMat, lampList.length);
    const hoods = new THREE.InstancedMesh(hoodGeo, poleMat, lampList.length);
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampList.length);

    // Night-only circular warm ground pool decals under main lamps (opacity 0.22 at night, 0.0 in day, zero PointLight!)
    const poolGeo = new THREE.PlaneGeometry(11.5, 11.5);
    poolGeo.rotateX(-Math.PI / 2);
    this.lampPoolMat = new THREE.MeshBasicMaterial({
      map: this._tex.lampPool,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const poolStep = 2; // Every other main lamp gets a wide warm pool for crisp 120 FPS draw speed
    const poolCount = Math.ceil(lampList.length / poolStep);
    const pools = new THREE.InstancedMesh(poolGeo, this.lampPoolMat, poolCount);

    let pIdx = 0;
    lampList.forEach((lp, idx) => {
      const cosR = Math.cos(lp.rotY), sinR = Math.sin(lp.rotY);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, lp.rotY, 0);
      dummy.position.set(lp.x, lp.y + 3.7, lp.z);
      dummy.updateMatrix(); poles.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lp.x + cosR * 1.05, lp.y + 7.35, lp.z - sinR * 1.05);
      dummy.updateMatrix(); arms.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lp.x + cosR * 2.0, lp.y + 7.3, lp.z - sinR * 2.0);
      dummy.updateMatrix(); hoods.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lp.x + cosR * 2.0, lp.y + 7.16, lp.z - sinR * 2.0);
      dummy.updateMatrix(); bulbs.setMatrixAt(idx, dummy.matrix);

      if (idx % poolStep === 0 && pIdx < poolCount) {
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(lp.x + cosR * 2.2, lp.y + 0.04, lp.z - sinR * 2.2);
        dummy.updateMatrix();
        pools.setMatrixAt(pIdx++, dummy.matrix);
      }

      this._registerStaticCircle(lp.x, lp.z, 0.34, 'lamp');
    });

    for (const im of [poles, arms, hoods, bulbs, pools]) {
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = im.receiveShadow = false;
      im.frustumCulled = true;
      im.computeBoundingSphere();
      this.scene.add(im);
    }
    pools.renderOrder = 1;
    this.lampPoolMesh = pools;
  }

  _buildGpsBeacon() {
    const g = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.8, 130, 12, 1, true),
      getBasicMaterial(0x38bdf8, { transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.y = 65;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.0, 3.0, 24),
      getBasicMaterial(0x38bdf8, { side: THREE.DoubleSide })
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

  // Unified solid collision against buildings, guardrails, spline viaduct parapets, trees, rocks, lamps & sea buoys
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
            const px = dx / dist, pz = dz / dist;
            rx += px * push;
            rz += pz * push;
            nx = px; nz = pz;
            hit = true;
            hitTag = p.tag;
          }
        }
      }
    }

    // Outer Ocean Buoy Ring Containment (215 units offshore — beaches & coastal sea 100% open!)
    const coastDist = getIslandSignedDistance(rx, rz);
    if (coastDist > 215) {
      const dx = rx - ISLAND_CENTER_X;
      const dz = rz - ISLAND_CENTER_Z;
      const r = Math.hypot(dx, dz) || 1;
      const push = coastDist - 215;
      rx -= (dx / r) * push;
      rz -= (dz / r) * push;
      nx = -dx / r; nz = -dz / r;
      hit = true;
      hitTag = 'sea_buoy';
    }

    // Smooth spline parapet containment on elevated 2+2 viaduct decks (A4, A1, A4 Sud)
    const vInfo = getViaductInfo(rx, rz);
    if (vInfo && vInfo.viaduct.peakY > 1 && vInfo.roadY > 1.8) {
      const maxLat = VIADUCT_SPEC.barrierOffset - 0.85 - radius * 0.4;
      if (Math.abs(vInfo.lat) > maxLat) {
        // Push softly back inside the carriageway using local spline normal
        const sign = Math.sign(vInfo.lat);
        const pen = Math.abs(vInfo.lat) - maxLat;
        const pts = vInfo.viaduct.pts;
        let bestI = 0, bestD2 = Infinity;
        for (let i = 0; i < pts.length; i += 2) {
          const d2 = (rx - pts[i].x) ** 2 + (rz - pts[i].z) ** 2;
          if (d2 < bestD2) { bestD2 = d2; bestI = i; }
        }
        const pt = pts[bestI];
        rx -= pt.nx * sign * pen;
        rz -= pt.nz * sign * pen;
        nx = -pt.nx * sign;
        nz = -pt.nz * sign;
        hit = true;
        hitTag = 'guardrail';
      }
    }

    return { x: rx, z: rz, hit, nx, nz, hitTag };
  }

  // Updates sliding doors, traffic lights, airport gates, night lamp pools, toll arms, sea & living skies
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
    // Night-only warm streetlamp ground pools (opacity 0.22 at evening/night, 0 in daytime)
    if (this.lampPoolMat && this.weather) {
      const nightStrength = this.weather.nightFactor ?? (1 - (this.weather.dayFactor ?? 1));
      const targetOp = nightStrength > 0.25 ? 0.22 * THREE.MathUtils.clamp((nightStrength - 0.25) / 0.4, 0, 1) : 0.0;
      this.lampPoolMat.opacity = targetOp;
      if (this.lampPoolMesh) this.lampPoolMesh.visible = targetOp > 0.01;
    }

    if (this.coastAnim) {
      if (this.coastAnim.radarDish) {
        this.coastAnim.radarDish.rotation.y += dt * 1.45;
      }
      if (this.coastAnim.airportGates) {
        for (const g of this.coastAnim.airportGates) {
          const d = Math.hypot(playerPos.x - g.x, playerPos.z - g.z);
          const target = d < 24 ? 1 : 0;
          g.openAmt += (target - g.openAmt) * Math.min(1, dt * 4.5);
          g.pivot.rotation.z = g.openAmt * 1.32;
        }
      }
      updateSeaAndFloraAnimation(this.coastAnim, dt, timeSec, this.weather);

      // Update 4 City Toll Gate arms: hinged on right pillar, rotating from rotation.z = 0 (closed) to Math.PI * 0.48 (open)!
      if (this.tollGates) {
        for (const tg of this.tollGates) {
          if (tg.smashedTimer > 0) tg.smashedTimer = Math.max(0, tg.smashedTimer - dt);
          if (tg.promptCooldown > 0) tg.promptCooldown = Math.max(0, tg.promptCooldown - dt);
          const isOpen = tg.smashedTimer > 0 || tg.paidUntil > timeSec;
          const target = isOpen ? 1 : 0;
          tg.openAmt += (target - tg.openAmt) * Math.min(1, dt * 6.5);
          for (const arm of tg.arms) {
            arm.pivot.rotation.z = tg.openAmt * (Math.PI * 0.48);
          }
        }
      }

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
            if (h.y >= Math.max(curPad.y + 24, h.cruiseAlt)) h.phase = 'cruise';
          } else if (h.phase === 'cruise') {
            const dx = nxtPad.x - h.x, dz = nxtPad.z - h.z;
            const dist = Math.hypot(dx, dz);
            let dh = Math.atan2(-dx, -dz) - h.heading;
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
            if (a.timer <= 0) { a.state = 'takeoff_roll'; a.speed = 4; }
          }
        } else if (a.state === 'takeoff_roll') {
          a.speed = Math.min(68, a.speed + 16.5 * dt);
          a.x += a.speed * dt;
          const rotT = THREE.MathUtils.clamp((a.x - 10) / 85, 0, 1);
          const pitch = rotT * 0.21;
          if (a.x > 65) a.y += Math.sin(pitch) * a.speed * dt;
          a.mesh.position.set(a.x, a.y, 598);
          a.mesh.rotation.set(0, 0, pitch);
          if (a.x >= 165) a.state = 'rotate_climb';
        } else if (a.state === 'rotate_climb') {
          a.speed = Math.min(78, a.speed + 8 * dt);
          a.x += a.speed * dt;
          a.y = Math.min(96, a.y + 18.5 * dt);
          const pitch = a.y < 92 ? 0.20 : THREE.MathUtils.lerp(0.20, 0.04, (a.y - 92) / 4);
          a.mesh.position.set(a.x, a.y, 598);
          a.mesh.rotation.set(0, 0, pitch);
          if (a.x >= 460 && a.y >= 92) { a.state = 'coastal_circuit'; a.circuitT = 0; }
        } else if (a.state === 'coastal_circuit') {
          a.circuitT += dt * 0.036;
          const t = Math.min(1, a.circuitT);
          const ang = -Math.PI * 0.5 + t * Math.PI * 1.5;
          const cx = -90, cz = 960, rx = 550, rz = 362;
          const x = cx + Math.cos(ang) * rx;
          const z = cz + Math.sin(ang) * rz;
          const dx = -Math.sin(ang) * rx, dz = Math.cos(ang) * rz;
          const alt = 94 + Math.sin(t * Math.PI) * 46;
          a.x = x; a.y = alt; a.z = z;
          a.mesh.position.set(x, alt, z);
          a.mesh.rotation.set(0.22, Math.atan2(-dz, dx), 0);
          if (t >= 1) { a.state = 'final_approach'; a.circuitT = 0; }
        } else if (a.state === 'final_approach') {
          if (playerOnRunway && a.x < -300) {
            a.state = 'coastal_circuit'; a.circuitT = 0.08; continue;
          }
          a.circuitT += dt * 0.11;
          const t = Math.min(1, a.circuitT);
          a.x = THREE.MathUtils.lerp(-640, -245, t);
          a.y = THREE.MathUtils.lerp(94, 0.1, t);
          a.z = 598;
          a.mesh.position.set(a.x, a.y, a.z);
          a.mesh.rotation.set(0, 0, -0.10 * (1 - t * 0.6));
          if (t >= 1) { a.state = 'hold_threshold'; a.timer = 5.5; }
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
