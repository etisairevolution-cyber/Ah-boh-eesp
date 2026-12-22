import * as THREE from 'three';

// Shared 120 FPS Material & CanvasTexture Dictionary
// Uses MeshLambertMaterial / MeshBasicMaterial + mipmapped CanvasTexture (anisotropy <= 4)
// and castShadow = false everywhere to stay strictly under the 8.3 ms mobile frame budget.

export const ROAD_Y = {
  TERRAIN_DEPRESS: 0.55,
  DEPRESS_INNER_PAD: 4.2,
  DEPRESS_OUTER_PAD: 6.5,
  SHOULDER: 0.03,
  ASPHALT: 0.06,
  LINES: 0.09,
  CROSSWALK: 0.10,
  SIDEWALK: 0.20,
  CURB_WIDTH: 0.24,
  SIDEWALK_WIDTH: 2.20,
  GRAVEL_WIDTH: 1.25
};

const _lambertCache = new Map();
const _basicCache = new Map();
let _sharedTex = null;

function _prepTexture(tex, repeatX = 1, repeatY = 1, srgb = true) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function _createCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function getLambertMaterial(hex, opts = {}) {
  const key = `${hex}_${opts.side || 0}_${opts.transparent ? 1 : 0}_${opts.opacity ?? 1}_${opts.emissive || 0}_${opts.emissiveIntensity ?? 0}_${opts.vertexColors ? 1 : 0}_${opts.mapKey || ''}`;
  let m = _lambertCache.get(key);
  if (m) return m;
  const params = {
    color: hex,
    side: opts.side ?? THREE.FrontSide
  };
  if (opts.map) params.map = opts.map;
  if (opts.transparent) params.transparent = true;
  if (opts.opacity !== undefined) params.opacity = opts.opacity;
  if (opts.emissive !== undefined) params.emissive = new THREE.Color(opts.emissive);
  if (opts.emissiveIntensity !== undefined) params.emissiveIntensity = opts.emissiveIntensity;
  if (opts.vertexColors) params.vertexColors = true;
  if (opts.depthWrite !== undefined) params.depthWrite = opts.depthWrite;
  if (opts.polygonOffset) {
    params.polygonOffset = true;
    params.polygonOffsetFactor = opts.polygonOffsetFactor ?? -1;
    params.polygonOffsetUnits = opts.polygonOffsetUnits ?? -1;
  }
  m = new THREE.MeshLambertMaterial(params);
  _lambertCache.set(key, m);
  return m;
}

export function getBasicMaterial(hex, opts = {}) {
  const key = `${hex}_${opts.side || 0}_${opts.transparent ? 1 : 0}_${opts.opacity ?? 1}_${opts.polygonOffsetFactor ?? 0}_${opts.depthWrite === false ? 0 : 1}_${opts.mapKey || ''}`;
  let m = _basicCache.get(key);
  if (m) return m;
  const params = {
    color: hex,
    side: opts.side ?? THREE.FrontSide
  };
  if (opts.map) params.map = opts.map;
  if (opts.transparent) params.transparent = true;
  if (opts.opacity !== undefined) params.opacity = opts.opacity;
  if (opts.depthWrite !== undefined) params.depthWrite = opts.depthWrite;
  if (opts.polygonOffset) {
    params.polygonOffset = true;
    params.polygonOffsetFactor = opts.polygonOffsetFactor ?? -2;
    params.polygonOffsetUnits = opts.polygonOffsetUnits ?? -2;
  }
  m = new THREE.MeshBasicMaterial(params);
  _basicCache.set(key, m);
  return m;
}

function _hash(seed, a, b) {
  const n = Math.sin(seed * 127.1 + a * 311.7 + b * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

export function getSharedTextures() {
  if (_sharedTex) return _sharedTex;

  // 1. Crisp dark asphalt (matte, never glaring white in rain)
  const ac = _createCanvas(256, 256);
  const actx = ac.getContext('2d');
  actx.fillStyle = '#252a33';
  actx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const v = 28 + Math.floor(_hash(1, i, 3) * 24);
    actx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    actx.fillRect(_hash(2, i, 5) * 256, _hash(3, i, 7) * 256, 2, 2);
  }
  const asphalt = _prepTexture(new THREE.CanvasTexture(ac), 24, 24, true);

  // 2. Light limestone sidewalk paving (#b9b5aa)
  const sc = _createCanvas(256, 256);
  const sctx = sc.getContext('2d');
  sctx.fillStyle = '#b9b5aa';
  sctx.fillRect(0, 0, 256, 256);
  sctx.strokeStyle = '#918d82';
  sctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    sctx.beginPath(); sctx.moveTo(i, 0); sctx.lineTo(i, 256); sctx.stroke();
    sctx.beginPath(); sctx.moveTo(0, i); sctx.lineTo(256, i); sctx.stroke();
  }
  for (let i = 0; i < 900; i++) {
    const v = 165 + Math.floor(_hash(4, i, 2) * 26);
    sctx.fillStyle = `rgba(${v},${v - 2},${v - 8},0.3)`;
    sctx.fillRect(_hash(5, i, 1) * 256, _hash(6, i, 3) * 256, 2, 2);
  }
  const sidewalk = _prepTexture(new THREE.CanvasTexture(sc), 4, 4, true);

  // 3. Gravel shoulder texture for extraurban roads
  const gc = _createCanvas(128, 128);
  const gctx = gc.getContext('2d');
  gctx.fillStyle = '#9b9588';
  gctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1200; i++) {
    const v = 120 + Math.floor(_hash(7, i, 9) * 58);
    gctx.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
    gctx.fillRect(_hash(8, i, 2) * 128, _hash(9, i, 4) * 128, 2, 2);
  }
  const gravel = _prepTexture(new THREE.CanvasTexture(gc), 4, 18, true);

  // 4. Radial contact shadow texture (used under vehicles, player & NPCs)
  const shc = _createCanvas(128, 128);
  const shctx = shc.getContext('2d');
  const shGrad = shctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(0,0,0,0.85)');
  shGrad.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0.0)');
  shctx.fillStyle = shGrad;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shc);
  contactShadow.minFilter = THREE.LinearMipmapLinearFilter;
  contactShadow.anisotropy = 2;

  // 5. Warm streetlamp ground pool texture (night-only, opacity 0.22, zero PointLight!)
  const lpc = _createCanvas(128, 128);
  const lpctx = lpc.getContext('2d');
  const lpGrad = lpctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  lpGrad.addColorStop(0, 'rgba(255, 224, 150, 1.0)');
  lpGrad.addColorStop(0.45, 'rgba(255, 200, 110, 0.45)');
  lpGrad.addColorStop(1, 'rgba(255, 180, 90, 0.0)');
  lpctx.fillStyle = lpGrad;
  lpctx.fillRect(0, 0, 128, 128);
  const lampPool = new THREE.CanvasTexture(lpc);
  lampPool.colorSpace = THREE.SRGBColorSpace;
  lampPool.minFilter = THREE.LinearMipmapLinearFilter;

  // 6. Building facade textures (shared across all 4 cities)
  const makeGlass = (tintA, tintB, accent) => {
    const c = _createCanvas(256, 512);
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 256, 512);
    grad.addColorStop(0, tintA);
    grad.addColorStop(0.5, tintB);
    grad.addColorStop(1, '#0b1e33');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 512);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, 90); ctx.lineTo(256, 0); ctx.lineTo(256, 75); ctx.lineTo(0, 165);
    ctx.fill();
    for (let y = 0; y < 512; y += 32) {
      ctx.fillStyle = '#0b1322';
      ctx.fillRect(0, y, 256, 5);
      for (let x = 0; x < 256; x += 32) {
        if (_hash(11, x, y) > 0.58) {
          ctx.fillStyle = 'rgba(224, 242, 254, 0.25)';
          ctx.fillRect(x + 3, y + 8, 26, 21);
        }
        ctx.fillStyle = 'rgba(15, 23, 42, 0.62)';
        ctx.fillRect(x, y, 3, 32);
      }
    }
    return _prepTexture(new THREE.CanvasTexture(c), 1, 1, true);
  };

  const makeFacade = (baseHex, rows, cols, seed, stoneMode = false) => {
    const c = _createCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    if (stoneMode) {
      ctx.strokeStyle = 'rgba(72, 58, 44, 0.22)';
      ctx.lineWidth = 2;
      for (let y = 0; y < 256; y += 24) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
      }
    }
    for (let i = 0; i < 1200; i++) {
      ctx.fillStyle = (i % 2 === 0) ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect(_hash(seed, i, 1) * 256, _hash(seed, i, 2) * 256, 3, 3);
    }
    const padX = 14, padY = 12;
    const w = (256 - padX * (cols + 1)) / cols;
    const h = (256 - padY * (rows + 1)) / rows;
    for (let r = 0; r < rows; r++) {
      const ry = padY + r * (h + padY);
      const isGround = (r === rows - 1);
      ctx.fillStyle = 'rgba(15,23,42,0.20)';
      ctx.fillRect(0, ry - 4, 256, 3);
      for (let col = 0; col < cols; col++) {
        const rx = padX + col * (w + padX);
        const roll = _hash(seed, r, col);
        let winCol = '#1b2434';
        if (isGround) winCol = roll > 0.35 ? '#ffd28a' : '#263348';
        else if (roll > 0.72) winCol = '#ffd28a';
        else if (roll > 0.56) winCol = '#cfe6ff';
        ctx.fillStyle = stoneMode ? '#5c4033' : '#334155';
        ctx.fillRect(rx - 2, ry - 2, w + 4, h + 4);
        ctx.fillStyle = winCol;
        ctx.fillRect(rx, ry, w, h);
      }
    }
    return _prepTexture(new THREE.CanvasTexture(c), 1, 1, true);
  };

  _sharedTex = {
    asphalt,
    sidewalk,
    gravel,
    contactShadow,
    lampPool,
    glassBlue: makeGlass('#0d3b66', '#1e78a8', 'rgba(186,230,253,0.16)'),
    glassTeal: makeGlass('#13293d', '#2a6f97', 'rgba(186,230,253,0.14)'),
    glassGold: makeGlass('#1e293b', '#475569', 'rgba(251,191,36,0.20)'),
    concrete: [
      makeFacade('#9ca3af', 6, 4, 1),
      makeFacade('#b4a99a', 6, 4, 2),
      makeFacade('#8d99ae', 5, 4, 3),
      makeFacade('#cbd5e1', 5, 3, 4)
    ],
    stone: [
      makeFacade('#d6c3a5', 4, 3, 11, true),
      makeFacade('#ccb08e', 3, 3, 12, true)
    ],
    coastal: [
      makeFacade('#f4ebd9', 4, 3, 21, false),
      makeFacade('#e9e2d0', 3, 3, 22, false)
    ]
  };
  return _sharedTex;
}

export function getSharedRoadMaterials() {
  const tex = getSharedTextures();
  return {
    asphalt: getLambertMaterial(0xd8dde6, { map: tex.asphalt, mapKey: 'asphalt' }),
    viaductAsphalt: getLambertMaterial(0x2a303a, { mapKey: 'viaduct_asph' }),
    sidewalk: getLambertMaterial(0xffffff, { map: tex.sidewalk, mapKey: 'sidewalk' }),
    curb: getLambertMaterial(0x88919e, { mapKey: 'curb' }),
    gravel: getLambertMaterial(0xd8d2c6, { map: tex.gravel, mapKey: 'gravel' }),
    embankment: getLambertMaterial(0x7c8591, { side: THREE.DoubleSide, mapKey: 'embank' }),
    concrete: getLambertMaterial(0xcbd5e1, { mapKey: 'bridge_conc' }),
    darkConcrete: getLambertMaterial(0x64748b, { mapKey: 'bridge_dconc' }),
    whiteLine: getBasicMaterial(0xf1f5f9, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, mapKey: 'wline' }),
    yellowLine: getBasicMaterial(0xf59e0b, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, mapKey: 'yline' }),
    crosswalk: getBasicMaterial(0xf8fafc, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, mapKey: 'xwalk' })
  };
}
