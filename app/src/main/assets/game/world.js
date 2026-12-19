import * as THREE from 'three';

// Single authoritative terrain height function:
// Flat (y = 0) in Metropoli (6x6 blocks), Valverde (North), Pietralta (East), and both 2-lane highways.
// Smooth driveable 3D hills everywhere outside.
export function getTerrainHeight(x, z) {
  // Smooth flat mask (0 = completely flat, 1 = full hills)
  let flatFactor = 1.0;

  // 1. Metropoli central footprint (-230..230, -230..230)
  const dMetro = Math.max(Math.abs(x) - 215, Math.abs(z) - 215);
  if (dMetro < 55) {
    flatFactor = Math.min(flatFactor, THREE.MathUtils.smoothstep(dMetro, 0, 55));
  }

  // 2. Valverde (North town around 0, -560)
  const dValv = Math.max(Math.abs(x) - 105, Math.abs(z + 560) - 105);
  if (dValv < 50) {
    flatFactor = Math.min(flatFactor, THREE.MathUtils.smoothstep(dValv, 0, 50));
  }

  // 3. Pietralta (East town around 560, 0)
  const dPiet = Math.max(Math.abs(x - 560) - 105, Math.abs(z) - 105);
  if (dPiet < 50) {
    flatFactor = Math.min(flatFactor, THREE.MathUtils.smoothstep(dPiet, 0, 50));
  }

  // 4. North Highway corridor (x in [-24, 24], z in [-520, -190])
  if (z <= -180 && z >= -540) {
    const dHN = Math.abs(x) - 20;
    if (dHN < 32) {
      flatFactor = Math.min(flatFactor, THREE.MathUtils.smoothstep(dHN, 0, 32));
    }
  }

  // 5. East Highway corridor (z in [-24, 24], x in [190, 520])
  if (x >= 180 && x <= 540) {
    const dHE = Math.abs(z) - 20;
    if (dHE < 32) {
      flatFactor = Math.min(flatFactor, THREE.MathUtils.smoothstep(dHE, 0, 32));
    }
  }

  if (flatFactor <= 0.0001) return 0;

  const h1 = Math.sin(x * 0.0085) * Math.cos(z * 0.0085) * 26;
  const h2 = Math.sin(x * 0.019 + 1.4) * Math.sin(z * 0.016 - 0.7) * 11;
  const h3 = Math.cos((x + z) * 0.005) * 14 + 10;
  return Math.max(0, (h1 + h2 + h3) * flatFactor);
}

const _nTmp = new THREE.Vector3();
export function getTerrainNormal(x, z, out = _nTmp) {
  const e = 1.5;
  const hL = getTerrainHeight(x - e, z);
  const hR = getTerrainHeight(x + e, z);
  const hD = getTerrainHeight(x, z - e);
  const hU = getTerrainHeight(x, z + e);
  return out.set(hL - hR, 2 * e, hD - hU).normalize();
}

export function getZoneName(x, z) {
  if (Math.abs(x) <= 220 && Math.abs(z) <= 220) {
    if (Math.abs(x) <= 72 && Math.abs(z) <= 72) return 'Metropoli Centro';
    if (z < -72) return 'Metropoli Nord';
    if (x > 72) return 'Metropoli Est';
    return 'Metropoli Sud-Ovest';
  }
  if (Math.abs(x) <= 125 && Math.abs(z + 560) <= 125) return 'Valverde (Campagna Nord)';
  if (Math.abs(x - 560) <= 125 && Math.abs(z) <= 125) return 'Pietralta (Campagna Est)';
  if (Math.abs(x) <= 28 && z < -210 && z > -460) return 'Autostrada A1 Nord';
  if (Math.abs(z) <= 28 && x > 210 && x < 460) return 'Autostrada A4 Est';
  return 'Colline Panoramiche';
}

function makeAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#22262e';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const v = 24 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(30, 30);
  return tex;
}

function makeBuildingFacadeTexture(baseHex, litHex, rows = 8, cols = 4) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  const padX = 12, padY = 10;
  const w = (256 - padX * (cols + 1)) / cols;
  const h = (256 - padY * (rows + 1)) / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const lit = Math.random() > 0.35;
      ctx.fillStyle = lit ? litHex : '#0d1522';
      ctx.fillRect(padX + col * (w + padX), padY + r * (h + padY), w, h);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeSignTexture(text, bgHex = '#0f172a', fgHex = '#f59e0b', borderHex = '#38bdf8') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = fgHex;
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class OpenWorld {
  constructor(scene, weather) {
    this.scene = scene;
    this.weather = weather;
    this.colliders = []; // { minX, maxX, minZ, maxZ, height }
    this.buildings = []; // Enterable buildings registry for doors, GPS, minimap
    this.slidingDoors = [];
    this.trashPoints = []; // Waypoints for garbage collection job
    this.gpsTarget = null;

    this._buildTerrain();
    this._buildRoadsAndHighways();
    this._buildCitiesAndBuildings();
    this._buildInstancedEnvironment();
    this._buildGpsBeacon();
  }

  _buildTerrain() {
    const size = 1800;
    const segs = 130;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const col = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);
      if (y <= 0.15) {
        col.setHex(0x2d372f); // urban park/sidewalk base
      } else if (y < 14) {
        col.setHex(0x3a6136); // lush Italian hill grass
      } else {
        col.setHex(0x526444); // high ridge olive/rock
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

  _buildRoadsAndHighways() {
    const asphaltTex = makeAsphaltTexture();
    const roadMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.88,
      metalness: 0.06
    });
    this.weather.registerRoadMaterial(roadMat);

    const lineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

    const addRoad = (x, z, w, l, horizontal) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, l), roadMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.04, z);
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      // Center lane line
      const dash = new THREE.Mesh(
        new THREE.PlaneGeometry(horizontal ? w : 0.35, horizontal ? 0.35 : l),
        yellowLineMat
      );
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, 0.06, z);
      this.scene.add(dash);
    };

    // Metropoli 6x6 blocks => 7 roads N-S and 7 roads E-W spaced every 66m (-198 to +198)
    for (let i = -3; i <= 3; i++) {
      const p = i * 66;
      addRoad(p, 0, 14, 412, false);
      addRoad(0, p, 412, 14, true);
    }

    // Highway North (Metropoli to Valverde): dual-lane 24m wide
    addRoad(0, -370, 24, 345, false);
    // Side white shoulder markings
    for (const sx of [-10.5, 10.5]) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 340), lineMat);
      s.rotation.x = -Math.PI / 2;
      s.position.set(sx, 0.06, -370);
      this.scene.add(s);
    }

    // Highway East (Metropoli to Pietralta): dual-lane 24m wide
    addRoad(370, 0, 345, 24, true);
    for (const sz of [-10.5, 10.5]) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(340, 0.4), lineMat);
      s.rotation.x = -Math.PI / 2;
      s.position.set(370, 0.06, sz);
      this.scene.add(s);
    }

    // Valverde (North town) 2x2 grid centered at (0, -560)
    for (let i = -1; i <= 1; i++) {
      addRoad(i * 66, -560, 13, 155, false);
      addRoad(0, -560 + i * 66, 155, 13, true);
    }

    // Pietralta (East town) 2x2 grid centered at (560, 0)
    for (let i = -1; i <= 1; i++) {
      addRoad(560 + i * 66, 0, 13, 155, false);
      addRoad(560, i * 66, 155, 13, true);
    }

    // Italian green highway overhead signs
    this._addHighwaySign(0, -245, 0, 'A1 NORD  ↑  VALVERDE 3 km');
    this._addHighwaySign(0, -470, Math.PI, 'A1 SUD  ↑  METROPOLI CENTRO');
    this._addHighwaySign(245, 0, -Math.PI / 2, 'A4 EST  ↑  PIETRALTA 3 km');
    this._addHighwaySign(470, 0, Math.PI / 2, 'A4 OVEST  ↑  METROPOLI CENTRO');
  }

  _addHighwaySign(x, z, rotY, text) {
    const g = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.35 });
    const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 9.5, 8), poleMat);
    pL.position.set(-13.5, 4.75, 0);
    const pR = pL.clone();
    pR.position.set(13.5, 4.75, 0);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(27.5, 0.45, 0.45), poleMat);
    bar.position.set(0, 9.2, 0);

    const signTex = makeSignTexture(text, '#046a38', '#ffffff', '#ffffff');
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(14, 2.8, 0.25),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4, emissive: 0x043d20, emissiveIntensity: 0.5 })
    );
    board.position.set(0, 8.6, 0.2);

    g.add(pL, pR, bar, board);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    this.scene.add(g);
  }

  _addBuilding({ id, name, type, city, x, z, w, d, h, color, signText, neonColor = '#f59e0b', enterable = true, doorSide = 'S', hasElevator = false }) {
    const group = new THREE.Group();
    const facadeTex = makeBuildingFacadeTexture(color, '#ffd98a', Math.max(3, Math.floor(h / 4)), Math.max(3, Math.floor(w / 6)));
    const bodyMat = new THREE.MeshStandardMaterial({
      map: facadeTex,
      roughness: 0.52,
      metalness: 0.25,
      emissive: new THREE.Color(neonColor),
      emissiveIntensity: 0.0
    });
    this.weather.registerNightEmissive(bodyMat, 0.16);

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Roof cornice / parapet
    const roofTrim = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.8, 0.9, d + 0.8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.4 })
    );
    roofTrim.position.set(x, h + 0.45, z);
    group.add(roofTrim);

    // Door & glowing sign
    let doorX = x, doorZ = z + d / 2 + 0.3, rotY = 0;
    if (doorSide === 'N') { doorZ = z - d / 2 - 0.3; rotY = Math.PI; }
    if (doorSide === 'E') { doorX = x + w / 2 + 0.3; doorZ = z; rotY = Math.PI / 2; }
    if (doorSide === 'W') { doorX = x - w / 2 - 0.3; doorZ = z; rotY = -Math.PI / 2; }

    if (enterable) {
      const doorFrame = new THREE.Group();
      doorFrame.position.set(doorX, 0, doorZ);
      doorFrame.rotation.y = rotY;

      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8, transparent: true, opacity: 0.52, roughness: 0.08, metalness: 0.15
      });
      const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.4, 0.18), glassMat);
      leftLeaf.position.set(-0.92, 1.7, 0);
      const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.4, 0.18), glassMat);
      rightLeaf.position.set(0.92, 1.7, 0);
      doorFrame.add(leftLeaf, rightLeaf);

      // Glowing neon sign above entrance (Blooms nicely!)
      const signTex = makeSignTexture(signText || name, '#0b1120', neonColor, neonColor);
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color(neonColor),
        emissiveIntensity: 1.55,
        roughness: 0.25
      });
      const signMesh = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w - 2, 12), 2.2, 0.35), signMat);
      signMesh.position.set(0, 5.1, 0.25);
      doorFrame.add(signMesh);

      // Entrance beacon pad
      const pad = new THREE.Mesh(
        new THREE.RingGeometry(1.3, 1.8, 24),
        new THREE.MeshBasicMaterial({ color: neonColor, side: THREE.DoubleSide })
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(0, 0.09, 2.4);
      doorFrame.add(pad);

      group.add(doorFrame);

      const entryWorld = new THREE.Vector3(0, 0, 2.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY).add(new THREE.Vector3(doorX, 0, doorZ));
      const bObj = {
        id, name, type, city, x, z, w, d, h, hasElevator,
        entryX: entryWorld.x,
        entryZ: entryWorld.z,
        neonColor
      };
      this.buildings.push(bObj);
      this.slidingDoors.push({ leftLeaf, rightLeaf, entryX: entryWorld.x, entryZ: entryWorld.z, openAmt: 0 });
    }

    this.scene.add(group);
    this.colliders.push({
      minX: x - w / 2 - 0.5,
      maxX: x + w / 2 + 0.5,
      minZ: z - d / 2 - 0.5,
      maxZ: z + d / 2 + 0.5,
      height: h
    });
  }

  _buildCitiesAndBuildings() {
    // Key enterable landmarks across Metropoli (6x6 blocks: block centers at -165,-99,-33,+33,+99,+165)
    const specialBlocks = new Map();
    const putSpecial = (bx, bz, cfg) => {
      specialBlocks.set(`${bx},${bz}`, cfg);
      this._addBuilding({ ...cfg, x: bx, z: bz });
    };

    // METROPOLI LANDMARKS
    putSpecial(-33, -33, { id: 'metro_hospital', name: 'Ospedale Centrale Metropoli', type: 'hospital', city: 'Metropoli', w: 42, d: 38, h: 28, color: '#dbeafe', signText: 'OSPEDALE METROPOLI', neonColor: '#38bdf8', doorSide: 'S' });
    putSpecial(33, -33, { id: 'metro_er', name: 'Pronto Soccorso Metropoli', type: 'er', city: 'Metropoli', w: 40, d: 34, h: 16, color: '#f1f5f9', signText: '✚ PRONTO SOCCORSO', neonColor: '#ef4444', doorSide: 'S' });
    putSpecial(-33, 33, { id: 'metro_jobs', name: 'Trova Lavoro — Metropoli', type: 'jobs', city: 'Metropoli', w: 38, d: 34, h: 20, color: '#1e293b', signText: 'TROVA LAVORO €', neonColor: '#f59e0b', doorSide: 'N' });
    putSpecial(33, 33, { id: 'metro_tower', name: 'Grattacielo & Albergo Horizon', type: 'tower', city: 'Metropoli', w: 36, d: 36, h: 104, color: '#162033', signText: 'ALBERGO HORIZON [ASCENSORE]', neonColor: '#38bdf8', doorSide: 'N', hasElevator: true });

    putSpecial(-99, -33, { id: 'metro_school', name: 'Scuola & Università Metropoli', type: 'school', city: 'Metropoli', w: 44, d: 38, h: 20, color: '#7c2d12', signText: 'SCUOLA & UNIVERSITÀ', neonColor: '#fbbf24', doorSide: 'S' });
    putSpecial(99, -33, { id: 'metro_bank', name: 'Banca Centrale Metropoli', type: 'bank', city: 'Metropoli', w: 40, d: 36, h: 32, color: '#1e293b', signText: 'BANCA CENTRALE €', neonColor: '#22c55e', doorSide: 'S' });
    putSpecial(-99, 33, { id: 'metro_gunshop', name: 'Armeria Centrale', type: 'gunshop', city: 'Metropoli', w: 34, d: 32, h: 14, color: '#27272a', signText: 'ARMERIA METROPOLI', neonColor: '#f97316', doorSide: 'N' });
    putSpecial(99, 33, { id: 'metro_mall', name: 'Centro Commerciale Galleria', type: 'mall', city: 'Metropoli', w: 46, d: 42, h: 22, color: '#312e81', signText: 'MALL • ARMERIA • MODA', neonColor: '#e879f9', doorSide: 'N' });

    putSpecial(-33, -99, { id: 'metro_market', name: 'Supermercato EuroFresh', type: 'market', city: 'Metropoli', w: 38, d: 32, h: 13, color: '#1e3a2f', signText: 'SUPERMERCATO €', neonColor: '#22c55e', doorSide: 'S' });
    putSpecial(33, -99, { id: 'metro_gamedev', name: 'NovaPlay Game Studio', type: 'gamedev', city: 'Metropoli', w: 38, d: 34, h: 26, color: '#172554', signText: 'STUDIO VIDEOGIOCHI', neonColor: '#38bdf8', doorSide: 'S' });
    putSpecial(-33, 99, { id: 'metro_residence', name: 'Residenze Torri Sud', type: 'tower', city: 'Metropoli', w: 34, d: 34, h: 72, color: '#1f2937', signText: 'CASE & ATTICI [ASCENSORE]', neonColor: '#f59e0b', doorSide: 'N', hasElevator: true });
    putSpecial(33, 99, { id: 'metro_depot', name: 'Deposito Rifiuti & Logistica', type: 'depot', city: 'Metropoli', w: 40, d: 34, h: 14, color: '#365314', signText: 'RACCOLTA RIFIUTI', neonColor: '#84cc16', doorSide: 'N' });

    // Fill remaining Metropoli 6x6 blocks with varied high-rise & mid-rise skyline
    const coords = [-165, -99, -33, 33, 99, 165];
    const palette = ['#1e293b', '#273043', '#334155', '#2a2438', '#1f323d', '#3a2d28'];
    for (const bx of coords) {
      for (const bz of coords) {
        if (specialBlocks.has(`${bx},${bz}`)) continue;
        const dist = Math.hypot(bx, bz);
        const h = dist < 130 ? 34 + ((Math.abs(bx * 7 + bz * 13) % 44)) : 16 + ((Math.abs(bx * 3 + bz * 11) % 24));
        const col = palette[Math.abs(bx + bz) % palette.length];
        this._addBuilding({
          id: `deco_${bx}_${bz}`,
          name: 'Palazzo Metropoli',
          type: 'deco',
          city: 'Metropoli',
          x: bx, z: bz,
          w: 36, d: 36, h,
          color: col,
          enterable: false
        });
      }
    }

    // VALVERDE (North Countryside Town around 0, -560)
    this._addBuilding({ id: 'valv_hospital', name: 'Ospedale di Valverde', type: 'hospital', city: 'Valverde', x: -33, z: -593, w: 34, d: 30, h: 16, color: '#dbeafe', signText: 'OSPEDALE VALVERDE', neonColor: '#38bdf8', doorSide: 'S' });
    this._addBuilding({ id: 'valv_er', name: 'Pronto Soccorso Valverde', type: 'er', city: 'Valverde', x: 33, z: -593, w: 32, d: 28, h: 12, color: '#f1f5f9', signText: '✚ PS VALVERDE', neonColor: '#ef4444', doorSide: 'S' });
    this._addBuilding({ id: 'valv_jobs', name: 'Trova Lavoro — Valverde', type: 'jobs', city: 'Valverde', x: -33, z: -527, w: 30, d: 28, h: 12, color: '#3b2f2f', signText: 'TROVA LAVORO', neonColor: '#f59e0b', doorSide: 'N' });
    this._addBuilding({ id: 'valv_bank', name: 'Filiale Banca Valverde', type: 'bank', city: 'Valverde', x: 33, z: -527, w: 30, d: 28, h: 13, color: '#1e293b', signText: 'BANCA VALVERDE €', neonColor: '#22c55e', doorSide: 'N' });
    this._addBuilding({ id: 'valv_gunshop', name: 'Armeria di Campagna Valverde', type: 'gunshop', city: 'Valverde', x: -94, z: -560, w: 26, d: 26, h: 10, color: '#451a03', signText: 'ARMERIA VALVERDE', neonColor: '#f97316', doorSide: 'E' });
    this._addBuilding({ id: 'valv_market', name: 'Negozietto di Valverde', type: 'market', city: 'Valverde', x: 94, z: -560, w: 26, d: 26, h: 10, color: '#3f6212', signText: 'ALIMENTARI VALVERDE', neonColor: '#22c55e', doorSide: 'W' });

    // PIETRALTA (East Countryside Town around 560, 0)
    this._addBuilding({ id: 'piet_hospital', name: 'Ospedale di Pietralta', type: 'hospital', city: 'Pietralta', x: 527, z: -33, w: 34, d: 30, h: 16, color: '#dbeafe', signText: 'OSPEDALE PIETRALTA', neonColor: '#38bdf8', doorSide: 'S' });
    this._addBuilding({ id: 'piet_er', name: 'Pronto Soccorso Pietralta', type: 'er', city: 'Pietralta', x: 593, z: -33, w: 32, d: 28, h: 12, color: '#f1f5f9', signText: '✚ PS PIETRALTA', neonColor: '#ef4444', doorSide: 'S' });
    this._addBuilding({ id: 'piet_jobs', name: 'Trova Lavoro — Pietralta', type: 'jobs', city: 'Pietralta', x: 527, z: 33, w: 30, d: 28, h: 12, color: '#44403c', signText: 'TROVA LAVORO', neonColor: '#f59e0b', doorSide: 'N' });
    this._addBuilding({ id: 'piet_bank', name: 'Filiale Banca Pietralta', type: 'bank', city: 'Pietralta', x: 593, z: 33, w: 30, d: 28, h: 13, color: '#1e293b', signText: 'BANCA PIETRALTA €', neonColor: '#22c55e', doorSide: 'N' });
    this._addBuilding({ id: 'piet_market', name: 'Bottega di Pietralta', type: 'market', city: 'Pietralta', x: 560, z: 94, w: 26, d: 26, h: 10, color: '#78350f', signText: 'BOTTEGA PIETRALTA', neonColor: '#f59e0b', doorSide: 'N' });
    this._addBuilding({ id: 'piet_hotel', name: 'Locanda Torre Pietralta', type: 'tower', city: 'Pietralta', x: 560, z: -94, w: 28, d: 28, h: 36, color: '#334155', signText: 'HOTEL PIETRALTA', neonColor: '#38bdf8', doorSide: 'S', hasElevator: true });

    // Garbage collection route waypoints
    this.trashPoints = [
      { x: 0, z: 66, label: 'Piazza Centrale' },
      { x: -66, z: 0, label: 'Viale Università' },
      { x: 66, z: -66, label: 'Corso Banca' },
      { x: 0, z: -132, label: 'Quartiere Nord' },
      { x: 132, z: 66, label: 'Galleria Sud' }
    ];
  }

  _buildInstancedEnvironment() {
    const dummy = new THREE.Object3D();

    // 1. Trees on rolling hills (InstancedMesh trunks + crowns)
    const treePositions = [];
    for (let i = 0; i < 650; i++) {
      const x = (Math.random() - 0.5) * 1550;
      const z = (Math.random() - 0.5) * 1550;
      const y = getTerrainHeight(x, z);
      if (y > 1.2) treePositions.push({ x, y, z, s: 0.8 + Math.random() * 0.9 });
    }
    const trunkGeo = new THREE.CylinderGeometry(0.32, 0.48, 3.6, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.95 });
    const crownGeo = new THREE.ConeGeometry(2.6, 6.8, 7);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x2d5a27, roughness: 0.85 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treePositions.length);
    treePositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y + 1.8 * p.s, p.z);
      dummy.scale.setScalar(p.s);
      dummy.rotation.set(0, idx * 0.7, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 5.6 * p.s, p.z);
      dummy.updateMatrix();
      crowns.setMatrixAt(idx, dummy.matrix);
    });
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    this.scene.add(trunks, crowns);

    // 2. Rocks on hills (InstancedMesh)
    const rockGeo = new THREE.DodecahedronGeometry(1.6, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 });
    const rockPos = [];
    for (let i = 0; i < 240; i++) {
      const x = (Math.random() - 0.5) * 1500;
      const z = (Math.random() - 0.5) * 1500;
      const y = getTerrainHeight(x, z);
      if (y > 2.2) rockPos.push({ x, y, z, s: 0.6 + Math.random() * 1.6 });
    }
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockPos.length);
    rockPos.forEach((p, idx) => {
      dummy.position.set(p.x, p.y + 0.5 * p.s, p.z);
      dummy.scale.set(p.s * 1.2, p.s * 0.75, p.s);
      dummy.rotation.set(idx, idx * 0.4, 0);
      dummy.updateMatrix();
      rocks.setMatrixAt(idx, dummy.matrix);
    });
    rocks.instanceMatrix.needsUpdate = true;
    this.scene.add(rocks);

    // 3. Highway guardrails (InstancedMesh)
    const guardGeo = new THREE.BoxGeometry(0.35, 0.85, 9.6);
    const guardMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.35 });
    const guardList = [];
    for (let z = -220; z >= -500; z -= 10) {
      guardList.push({ x: -12.6, z, rotY: 0 });
      guardList.push({ x: 12.6, z, rotY: 0 });
    }
    for (let x = 220; x <= 500; x += 10) {
      guardList.push({ x, z: -12.6, rotY: Math.PI / 2 });
      guardList.push({ x, z: 12.6, rotY: Math.PI / 2 });
    }
    const guards = new THREE.InstancedMesh(guardGeo, guardMat, guardList.length);
    guardList.forEach((g, idx) => {
      dummy.position.set(g.x, 0.5, g.z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, g.rotY, 0);
      dummy.updateMatrix();
      guards.setMatrixAt(idx, dummy.matrix);
    });
    guards.instanceMatrix.needsUpdate = true;
    this.scene.add(guards);

    // 4. Countryside wooden fences around Valverde & Pietralta (InstancedMesh)
    const fenceGeo = new THREE.BoxGeometry(5.5, 1.1, 0.25);
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0x7c5332, roughness: 0.9 });
    const fenceList = [];
    for (let a = -96; a <= 96; a += 8) {
      if (Math.abs(a) > 16) {
        fenceList.push({ x: a, z: -455, rotY: 0 });
        fenceList.push({ x: a, z: -665, rotY: 0 });
        fenceList.push({ x: 455, z: a, rotY: Math.PI / 2 });
        fenceList.push({ x: 665, z: a, rotY: Math.PI / 2 });
      }
    }
    const fences = new THREE.InstancedMesh(fenceGeo, fenceMat, fenceList.length);
    fenceList.forEach((f, idx) => {
      const y = getTerrainHeight(f.x, f.z);
      dummy.position.set(f.x, y + 0.55, f.z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, f.rotY, 0);
      dummy.updateMatrix();
      fences.setMatrixAt(idx, dummy.matrix);
    });
    fences.instanceMatrix.needsUpdate = true;
    this.scene.add(fences);

    // 5. Streetlamps across Metropoli & highways (InstancedMesh poles + bloom emissive bulbs)
    const lampPositions = [];
    for (let gx = -198; gx <= 198; gx += 66) {
      for (let gz = -198; gz <= 198; gz += 66) {
        lampPositions.push({ x: gx + 9, z: gz + 9 });
      }
    }
    for (let z = -230; z >= -500; z -= 45) lampPositions.push({ x: 13.5, z });
    for (let x = 230; x <= 500; x += 45) lampPositions.push({ x, z: 13.5 });

    const poleGeo = new THREE.CylinderGeometry(0.14, 0.2, 7.2, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 });
    const bulbGeo = new THREE.SphereGeometry(0.45, 8, 6);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffdf99,
      emissive: 0xffb74d,
      emissiveIntensity: 0.0
    });
    this.weather.registerNightEmissive(bulbMat, 3.0);

    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampPositions.length);
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampPositions.length);
    lampPositions.forEach((lp, idx) => {
      dummy.position.set(lp.x, 3.6, lp.z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      poles.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lp.x, 7.3, lp.z);
      dummy.updateMatrix();
      bulbs.setMatrixAt(idx, dummy.matrix);
    });
    poles.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
    this.scene.add(poles, bulbs);
  }

  _buildGpsBeacon() {
    const g = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.8, 120, 14, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.y = 60;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.0, 3.0, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.2;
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

  resolveWallCollision(x, z, radius = 0.8) {
    let rx = x, rz = z, hit = false;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (rx + radius > c.minX && rx - radius < c.maxX && rz + radius > c.minZ && rz - radius < c.maxZ) {
        const dxL = Math.abs((rx + radius) - c.minX);
        const dxR = Math.abs(c.maxX - (rx - radius));
        const dzT = Math.abs((rz + radius) - c.minZ);
        const dzB = Math.abs(c.maxZ - (rz - radius));
        const minPen = Math.min(dxL, dxR, dzT, dzB);
        if (minPen === dxL) rx = c.minX - radius;
        else if (minPen === dxR) rx = c.maxX + radius;
        else if (minPen === dzT) rz = c.minZ - radius;
        else rz = c.maxZ + radius;
        hit = true;
      }
    }
    // Keep within world boundary
    rx = THREE.MathUtils.clamp(rx, -860, 860);
    rz = THREE.MathUtils.clamp(rz, -860, 860);
    return { x: rx, z: rz, hit };
  }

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
  }

  findNearestBuilding(x, z, maxDist = 5.2) {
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
