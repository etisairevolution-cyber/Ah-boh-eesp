import * as THREE from 'three';
import { createHumanoidRig } from './vehicles.js';
import { getLambertMaterial } from './materials.js';
import { getLambertMaterial } from './materials.js';

// Anti-Clipping Multi-Room Interiors (#141-#152, #198, #200, #201, #207)
// - THREE.DoubleSide on ALL walls/floors/ceilings/partitions + outer opaque containment shell
// - Exposes strict `this.bounds = { minX, maxX, minZ, maxZ, floorY, ceilY, y }` for camera clamping
// - Dedicated Airport Terminal (Departures Gate -> Guided Tour Flight), Dealership, Nautical Shop
// - Multi-room residential interiors (Starter Studio, Valverde Villa, Pietralta Rustic House, Tower P10 & P20)
//   with Living Room + Interactive 3-Channel TV (10 Hz CanvasTexture), Bedroom (Sleep +8h), Enclosed Bathroom (Sink/Shower/WC)
// - Tower Roof P30 panoramic binoculars & helipad

function makeFloorTexture(style = 'tile', baseHex = '#2a3444', lineHex = '#1e293b') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  if (style === 'wood') {
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = (y / 32) % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(0, y, 256, 30);
      ctx.fillStyle = lineHex;
      ctx.fillRect(0, y + 30, 256, 2);
    }
  } else {
    ctx.strokeStyle = lineHex;
    ctx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let r = 0; r < 4; r++) {
      for (let col = 0; col < 4; col++) {
        if ((r + col) % 2 === 0) ctx.fillRect(col * 64 + 2, r * 64 + 2, 60, 60);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeExitSignTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#064e3b';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.fillStyle = '#ecfdf5';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('USCITA →', 128, 48);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class InteriorSystem {
  constructor(scene, world, sound) {
    this.scene = scene;
    this.world = world;
    this.sound = sound;

    this.activeBuilding = null;
    this.activeFloor = 0;
    this.interiorGroup = new THREE.Group();
    this.scene.add(this.interiorGroup);

    this.interactables = [];
    this.furnitureColliders = [];
    this.npcs = [];
    this.bounds = null;
    this.elevatorDoors = null;
    this.doorOpen = 1;
    this.doorAnimating = false;

    // Interactive 3-Channel Living Room TV (#201)
    this.tvCanvas = document.createElement('canvas');
    this.tvCanvas.width = 256;
    this.tvCanvas.height = 144;
    this.tvCtx = this.tvCanvas.getContext('2d');
    this.tvTex = new THREE.CanvasTexture(this.tvCanvas);
    this.tvTex.colorSpace = THREE.SRGBColorSpace;
    this.tvMesh = null;
    this.tvOn = false;
    this.tvChannel = 1; // 1=Notizie, 2=Cartone 2D, 3=Film 21:9
    this._tvTimer = 0;
    this._tvAnimT = 0;

    // Shower particle spray & Zecca printing rollers
    this.showerSpray = null;
    this.showerTimer = 0;
    this.zeccaRollers = [];

    this._tileFloorTex = makeFloorTexture('tile', '#293548', '#172030');
    this._clinicFloorTex = makeFloorTexture('tile', '#cbd5e1', '#94a3b8');
    this._woodFloorTex = makeFloorTexture('wood', '#6e4c2e', '#452e1b');
    this._villaFloorTex = makeFloorTexture('tile', '#e7dfd5', '#cbbba6');
    this._exitSignTex = makeExitSignTexture();
  }

  isIndoors() {
    return this.activeBuilding !== null;
  }

  enterBuilding(building, floor = 0) {
    this.clearInterior();
    this.activeBuilding = building;
    this.activeFloor = floor;

    const bx = building.x;
    const bz = building.z;
    let baseY = 0;
    if (building.type === 'tower') {
      if (floor === 10) baseY = 34;
      else if (floor === 20) baseY = 68;
      else if (floor === 30) baseY = Math.max(38, building.h + 1);
      else baseY = 0.2;
    } else {
      baseY = 180;
    }

    this._buildRoomForType(building, bx, baseY, bz, floor);
    this.sound?.playElevatorDing();

    return {
      x: bx,
      y: baseY,
      z: bz + 7.4
    };
  }

  exitBuilding() {
    if (!this.activeBuilding) return null;
    const b = this.activeBuilding;
    this.clearInterior();
    return {
      x: b.entryX,
      y: this.world.getSurfaceHeight(b.entryX, b.entryZ + 1.8),
      z: b.entryZ + 1.8
    };
  }

  clearInterior() {
    while (this.interiorGroup.children.length > 0) {
      this.interiorGroup.remove(this.interiorGroup.children[0]);
    }
    this.interactables = [];
    this.furnitureColliders = [];
    this.npcs = [];
    this.activeBuilding = null;
    this.bounds = null;
    this.elevatorDoors = null;
    this.tvMesh = null;
    this.showerSpray = null;
    this.showerTimer = 0;
    this.zeccaRollers = [];
  }

  toggleTv() {
    this.tvOn = !this.tvOn;
    this.sound?.playTvClick();
    this._drawTvScreen(null);
    return this.tvOn;
  }

  nextTvChannel() {
    if (!this.tvOn) this.tvOn = true;
    else this.tvChannel = (this.tvChannel % 3) + 1;
    this.sound?.playTvClick();
    this._drawTvScreen(null);
    return this.tvChannel;
  }

  triggerShowerSpray() {
    this.showerTimer = 2.4;
    if (this.showerSpray) this.showerSpray.visible = true;
    this.sound?.playShower();
  }

  _addSolidBox(cx, cz, w, d) {
    this.furnitureColliders.push({
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2
    });
  }

  resolveInteriorCollision(x, z, radius = 0.55) {
    if (!this.bounds) return { x, z, hit: false };
    const b = this.bounds;
    let rx = THREE.MathUtils.clamp(x, b.minX, b.maxX);
    let rz = THREE.MathUtils.clamp(z, b.minZ, b.maxZ);
    let hit = (rx !== x || rz !== z);

    for (let i = 0; i < this.furnitureColliders.length; i++) {
      const c = this.furnitureColliders[i];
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

    rx = THREE.MathUtils.clamp(rx, b.minX, b.maxX);
    rz = THREE.MathUtils.clamp(rz, b.minZ, b.maxZ);
    return { x: rx, z: rz, hit };
  }

  _buildShell(cx, cy, cz, w, h, d, wallColor, floorTex, accentColor = 0x38bdf8, panoramicGlass = false, openRoof = false) {
    const floorMat = new THREE.MeshLambertMaterial({
      map: floorTex,
      side: THREE.DoubleSide
    });
    const wallMat = getLambertMaterial(wallColor, { side: THREE.DoubleSide });
    const trimMat = getLambertMaterial(accentColor, { side: THREE.DoubleSide });
    const glassMat = getLambertMaterial(0x93c5fd, { transparent: true, opacity: 0.24, side: THREE.DoubleSide });

    const floor = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.4, d + 0.6), floorMat);
    floor.position.set(cx, cy - 0.2, cz);
    floor.receiveShadow = false;
    floor.castShadow = false;
    this.interiorGroup.add(floor);

    if (!openRoof) {
      const ceil = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.4, d + 0.6), wallMat);
      ceil.position.set(cx, cy + h + 0.2, cz);
      this.interiorGroup.add(ceil);

      // Opaque outer containment shell (+0.5m each side) so camera never leaks into empty void (#198)
      if (!panoramicGlass) {
        const outerMat = new THREE.MeshBasicMaterial({ color: 0x0b1120, side: THREE.BackSide });
        const outerBox = new THREE.Mesh(new THREE.BoxGeometry(w + 1.0, h + 1.0, d + 1.0), outerMat);
        outerBox.position.set(cx, cy + h / 2, cz);
        this.interiorGroup.add(outerBox);
      }

      const lightA = new THREE.PointLight(0xfff6e8, 1.35, 32);
      lightA.position.set(cx - w * 0.22, cy + h - 0.8, cz);
      const lightB = new THREE.PointLight(0xeef6ff, 1.15, 32);
      lightB.position.set(cx + w * 0.22, cy + h - 0.8, cz);
      this.interiorGroup.add(lightA, lightB);

      for (const lx of [-w * 0.22, w * 0.22]) {
        const panel = new THREE.Mesh(
          new THREE.BoxGeometry(w * 0.26, 0.08, d * 0.12),
          new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xfff5e0, emissiveIntensity: 0.72, side: THREE.DoubleSide })
        );
        panel.position.set(cx + lx, cy + h - 0.06, cz);
        this.interiorGroup.add(panel);
      }
    }

    const backMat = panoramicGlass ? glassMat : wallMat;
    const wallH = openRoof ? 1.35 : h;
    const wallY = cy + wallH / 2;

    const wN = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, 0.35), backMat);
    wN.position.set(cx, wallY, cz - d / 2);
    const wS = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, 0.35), openRoof ? glassMat : wallMat);
    wS.position.set(cx, wallY, cz + d / 2);
    const wE = new THREE.Mesh(new THREE.BoxGeometry(0.35, wallH, d), backMat);
    wE.position.set(cx + w / 2, wallY, cz);
    const wW = new THREE.Mesh(new THREE.BoxGeometry(0.35, wallH, d), backMat);
    wW.position.set(cx - w / 2, wallY, cz);
    this.interiorGroup.add(wN, wS, wE, wW);

    if (!panoramicGlass && !openRoof) {
      const stripN = new THREE.Mesh(new THREE.BoxGeometry(w - 0.5, 0.18, 0.08), trimMat);
      stripN.position.set(cx, cy + 1.15, cz - d / 2 + 0.2);
      const stripE = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, d - 0.5), trimMat);
      stripE.position.set(cx + w / 2 - 0.2, cy + 1.15, cz);
      const stripW = stripE.clone();
      stripW.position.set(cx - w / 2 + 0.2, cy + 1.15, cz);
      this.interiorGroup.add(stripN, stripE, stripW);
    }

    this.bounds = {
      minX: cx - w / 2 + 0.85,
      maxX: cx + w / 2 - 0.85,
      minZ: cz - d / 2 + 0.85,
      maxZ: cz + d / 2 - 0.85,
      floorY: cy,
      ceilY: openRoof ? cy + 12 : cy + h,
      y: cy
    };
  }

  _addPartitionWall(x, cy, z, w, h, d, color = 0xd6d3d1) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      getLambertMaterial(color, { side: THREE.DoubleSide })
    );
    m.position.set(x, cy + h / 2, z);
    this.interiorGroup.add(m);
    this._addSolidBox(x, z, w + 0.06, d + 0.06);
  }

  _addExitDoorFrame(cx, cy, cz, d) {
    const zDoor = cz + d / 2 - 0.25;
    const frameMat = getLambertMaterial(0x0f172a, { side: THREE.DoubleSide });
    const glassMat = getLambertMaterial(0x38bdf8, { transparent: true, opacity: 0.36, side: THREE.DoubleSide });
    const door = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.2, 0.16), glassMat);
    door.position.set(cx, cy + 1.6, zDoor);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.28, 0.3), frameMat);
    topBar.position.set(cx, cy + 3.3, zDoor);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.65, 0.12),
      new THREE.MeshLambertMaterial({ map: this._exitSignTex, emissiveMap: this._exitSignTex, emissive: 0x22c55e, emissiveIntensity: 0.85, side: THREE.DoubleSide })
    );
    sign.position.set(cx, cy + 3.9, zDoor - 0.08);
    this.interiorGroup.add(door, topBar, sign);
  }

  _addPottedPlant(x, y, z) {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.28, 0.62, 10),
      getLambertMaterial(0x9a3412)
    );
    pot.position.set(x, y + 0.31, z);
    const bush = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.55, 1),
      getLambertMaterial(0x15803d)
    );
    bush.position.set(x, y + 0.95, z);
    this.interiorGroup.add(pot, bush);
    this._addSolidBox(x, z, 0.85, 0.85);
  }

  _addInteractMarker(x, y, z, color = 0xf59e0b) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.85, 24),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.05, z);
    this.interiorGroup.add(ring);
  }

  _addDesk(x, y, z, w = 3.2, d = 1.1, color = 0x334155, withMonitor = false) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, 1.05, d),
      getLambertMaterial(color, { side: THREE.DoubleSide })
    );
    m.position.set(x, y + 0.525, z);
    m.castShadow = false;
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.14, 0.1, d + 0.14),
      getLambertMaterial(0x0f172a, { side: THREE.DoubleSide })
    );
    top.position.set(x, y + 1.08, z);
    this.interiorGroup.add(m, top);

    if (withMonitor) {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.14), getLambertMaterial(0x475569));
      stand.position.set(x, y + 1.24, z - 0.1);
      const scr = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.58, 0.08),
        new THREE.MeshLambertMaterial({ color: 0x0c4a6e, emissive: 0x38bdf8, emissiveIntensity: 0.75 })
      );
      scr.position.set(x, y + 1.56, z - 0.1);
      this.interiorGroup.add(stand, scr);
    }

    this._addSolidBox(x, z, w + 0.15, d + 0.15);
  }

  _addNpc(x, y, z, rotY, opts) {
    const rig = createHumanoidRig(opts);
    rig.root.position.set(x, y, z);
    rig.root.rotation.y = rotY;
    this.interiorGroup.add(rig.root);
    this.npcs.push(rig);
    this._addSolidBox(x, z, 0.7, 0.7);
    return rig;
  }

  _addElevatorCabin(cx, cy, cz) {
    const cab = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.75, roughness: 0.28, side: THREE.DoubleSide });
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.22, side: THREE.DoubleSide });

    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.6, 2.8), steelMat);
    frame.position.set(0, 1.8, -1.6);
    const doorL = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.1, 0.14), doorMat);
    doorL.position.set(-1.35, 1.55, -0.15);
    const doorR = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.1, 0.14), doorMat);
    doorR.position.set(1.35, 1.55, -0.15);

    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.7, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x38bdf8, emissiveIntensity: 1.2 })
    );
    panel.position.set(2.1, 1.5, -0.1);

    cab.add(frame, doorL, doorR, panel);
    cab.position.set(cx, cy, cz);
    this.interiorGroup.add(cab);
    this._addSolidBox(cx, cz - 1.6, 3.7, 2.9);
    this.elevatorDoors = { doorL, doorR };
    this.doorOpen = 0;
    this.doorAnimating = true;
  }

  // Multi-room apartment / house furnishings: Living Room + Interactive 3-Channel TV, Bedroom, Enclosed Bathroom (#200, #201)
  _buildMultiRoomHome(cx, cy, cz, w, h, d, style = 'studio', hasElevator = false) {
    const partCol = style === 'villa' ? 0xf1ece4 : style === 'rustic' ? 0xe7d8c5 : 0xcbd5e1;

    // Partition walls separating Bedroom (East-North) & Enclosed Bathroom (West-North) with >= 1.9m doorways
    const zDiv = cz - 0.8;
    // Left partition leaving doorway at x = cx - 4.2..cx - 2.2
    this._addPartitionWall(cx - w / 2 + 2.2, cy, zDiv, 4.4, h, 0.24, partCol);
    // Center spine wall separating Bathroom (West) and Bedroom (East) from zDiv to north wall (leave space if tower elevator at cx)
    if (!hasElevator) {
      this._addPartitionWall(cx, cy, cz - d / 4 - 0.4, 0.24, h, d / 2 - 0.8, partCol);
      // Right partition leaving doorway at x = cx + 2.2..cx + 4.2
      this._addPartitionWall(cx + w / 2 - 2.2, cy, zDiv, 4.4, h, 0.24, partCol);
    } else {
      // Tower suite/penthouse: elevator sits at (cx, cz - 8.2), so put bathroom West & bedroom East cleanly
      this._addPartitionWall(cx - 4.2, cy, cz - 4.8, 0.24, h, 6.2, partCol);
      this._addPartitionWall(cx + 4.2, cy, cz - 4.8, 0.24, h, 6.2, partCol);
    }

    // --- 1. LIVING ROOM (South half: Sofa, Coffee Table, Interactive 3-Channel TV) ---
    const tvX = cx - 5.2;
    const tvZ = cz + 2.2;
    const tvStand = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.72, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, side: THREE.DoubleSide })
    );
    tvStand.position.set(tvX, cy + 0.36, tvZ);
    const tvFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.5, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.35, metalness: 0.4 })
    );
    tvFrame.position.set(tvX, cy + 1.58, tvZ);
    this.tvMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 1.35),
      new THREE.MeshBasicMaterial({ map: this.tvTex, side: THREE.DoubleSide })
    );
    this.tvMesh.position.set(tvX, cy + 1.58, tvZ + 0.09);
    this.interiorGroup.add(tvStand, tvFrame, this.tvMesh);
    this._addSolidBox(tvX, tvZ, 3.3, 0.9);
    this._drawTvScreen(null);

    const sofaCol = style === 'villa' ? 0x0369a1 : style === 'rustic' ? 0x9a3412 : 0x334155;
    const sofa = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.85, 1.3), new THREE.MeshStandardMaterial({ color: sofaCol, roughness: 0.78 }));
    sofa.position.set(tvX, cy + 0.42, tvZ + 3.6);
    const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.7, 0.3), new THREE.MeshStandardMaterial({ color: sofaCol, roughness: 0.78 }));
    sofaBack.position.set(tvX, cy + 0.95, tvZ + 4.1);
    this.interiorGroup.add(sofa, sofaBack);
    this._addSolidBox(tvX, tvZ + 3.6, 3.9, 1.4);

    this._addInteractMarker(tvX, cy, tvZ + 1.45, 0x38bdf8);
    this.interactables.push({
      x: tvX, y: cy, z: tvZ + 1.45, radius: 2.3,
      label: 'TV Soggiorno (Accendi/Spegni o Cambia Canale 1-3)',
      action: { type: 'home_tv' }
    });

    // Kitchenette counter (East-South)
    this._addDesk(cx + 6.4, cy, cz + 3.6, 3.4, 1.0, 0x475569, false);
    this._addInteractMarker(cx + 4.2, cy, cz + 3.6, 0x22c55e);
    this.interactables.push({
      x: cx + 4.2, y: cy, z: cz + 3.6, radius: 2.2,
      label: 'Angolo Caffè & Frigo (+25 Energia, +15 Salute)',
      action: { type: 'home_kitchen' }
    });

    // --- 2. BEDROOM (East-North: Bed + Nightstand + Sleep +8h) ---
    const bedX = cx + 6.4;
    const bedZ = cz - 5.4;
    const bedBase = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.65, 3.8), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 }));
    bedBase.position.set(bedX, cy + 0.32, bedZ);
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.42, 3.55), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 }));
    mattress.position.set(bedX, cy + 0.82, bedZ);
    const blanketCol = style === 'villa' ? 0x0ea5e9 : style === 'rustic' ? 0xb45309 : 0x2563eb;
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.22, 2.2), new THREE.MeshStandardMaterial({ color: blanketCol, roughness: 0.8 }));
    blanket.position.set(bedX, cy + 1.02, bedZ + 0.6);
    this.interiorGroup.add(bedBase, mattress, blanket);
    this._addSolidBox(bedX, bedZ, 3.1, 3.9);

    this._addInteractMarker(bedX - 2.3, cy, bedZ + 0.4, 0xf59e0b);
    this.interactables.push({
      x: bedX - 2.3, y: cy, z: bedZ + 0.4, radius: 2.4,
      label: 'Dormi nel Letto (+8 ore, Salute & Energia 100%)',
      action: { type: 'sleep' }
    });

    // --- 3. ENCLOSED FUNCTIONAL BATHROOM (West-North: Sink+Mirror, Shower with spray, Flushing WC) ---
    const bathX = cx - 7.4;
    const bathZ = cz - 5.6;
    const porcelainMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.1 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.2, metalness: 0.85 });

    // Sink & Mirror
    const sink = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.88, 0.75), porcelainMat);
    sink.position.set(bathX - 1.2, cy + 0.44, bathZ + 2.4);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 0.9), new THREE.MeshStandardMaterial({ color: 0xbae6fd, metalness: 0.9, roughness: 0.1 }));
    mirror.position.set(bathX - 1.85, cy + 1.58, bathZ + 2.4);
    this.interiorGroup.add(sink, mirror);
    this._addSolidBox(bathX - 1.2, bathZ + 2.4, 1.15, 0.8);
    this._addInteractMarker(bathX + 0.1, cy, bathZ + 2.4, 0x38bdf8);
    this.interactables.push({
      x: bathX + 0.1, y: cy, z: bathZ + 2.4, radius: 1.9,
      label: 'Lavandino Bagno (+10 Energia)',
      action: { type: 'bath_sink' }
    });

    // Shower Cabin + Water Spray Particle Group
    const showerBase = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 1.9), porcelainMat);
    showerBase.position.set(bathX - 0.8, cy + 0.08, bathZ - 1.8);
    const showerGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 2.3, 1.9),
      getLambertMaterial(0xbae6fd, { transparent: true, opacity: 0.35, side: THREE.DoubleSide })
    );
    showerGlass.position.set(bathX + 0.15, cy + 1.2, bathZ - 1.8);
    const showerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.08, 10), chromeMat);
    showerHead.position.set(bathX - 0.8, cy + 2.25, bathZ - 1.8);
    this.interiorGroup.add(showerBase, showerGlass, showerHead);

    // Spray particles inside shower stall
    const sprayGroup = new THREE.Group();
    const dropMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.72 });
    const dropGeo = new THREE.BoxGeometry(0.03, 0.24, 0.03);
    for (let i = 0; i < 16; i++) {
      const drop = new THREE.Mesh(dropGeo, dropMat);
      drop.position.set(
        bathX - 0.8 + ((i % 4) - 1.5) * 0.22,
        cy + 0.4 + Math.random() * 1.7,
        bathZ - 1.8 + (Math.floor(i / 4) - 1.5) * 0.22
      );
      sprayGroup.add(drop);
    }
    sprayGroup.visible = false;
    this.interiorGroup.add(sprayGroup);
    this.showerSpray = sprayGroup;

    this._addInteractMarker(bathX + 0.8, cy, bathZ - 1.6, 0x06b6d4);
    this.interactables.push({
      x: bathX + 0.8, y: cy, z: bathZ - 1.6, radius: 2.1,
      label: 'Doccia Calda (+20 Salute, +20 Energia)',
      action: { type: 'bath_shower' }
    });

    // Flushing WC
    const wcBase = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.52, 12), porcelainMat);
    wcBase.position.set(bathX + 1.5, cy + 0.26, bathZ - 2.2);
    const wcTank = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 0.26), porcelainMat);
    wcTank.position.set(bathX + 1.5, cy + 0.72, bathZ - 2.55);
    this.interiorGroup.add(wcBase, wcTank);
    this._addSolidBox(bathX + 1.5, bathZ - 2.3, 0.75, 0.85);
    this._addInteractMarker(bathX + 1.5, cy, bathZ - 1.1, 0x94a3b8);
    this.interactables.push({
      x: bathX + 1.5, y: cy, z: bathZ - 1.1, radius: 1.8,
      label: 'WC Bagno (Usa e Sciacqua)',
      action: { type: 'bath_wc' }
    });

    this._addPottedPlant(cx + 8.8, cy, cz + 7.6);
    this._addPottedPlant(cx - 8.8, cy, cz + 7.6);
  }

  _drawTvScreen(liveInfo) {
    const ctx = this.tvCtx;
    if (!ctx) return;
    if (!this.tvOn) {
      ctx.fillStyle = '#070b14';
      ctx.fillRect(0, 0, 256, 144);
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TV SPENTA — PREMI INTERAGISCI', 128, 76);
      this.tvTex.needsUpdate = true;
      return;
    }

    const t = this._tvAnimT;
    if (this.tvChannel === 1) {
      // Channel 1: Metropoli 24 Live News Ticker
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 256, 144);
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(0, 0, 256, 26);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(6, 5, 42, 16);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('LIVE', 14, 16);
      ctx.fillText('CH 1 • METROPOLI NEWS 24', 56, 16);

      // Anchor silhouette
      ctx.fillStyle = '#334155';
      ctx.fillRect(16, 36, 94, 72);
      ctx.fillStyle = '#e2b89b';
      ctx.beginPath(); ctx.arc(63, 58, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(42, 72, 42, 36);

      // Live info panel + Dynamic Story Headline (Section 6.1 & 6.3)
      const wName = liveInfo?.weatherLabel || 'Sereno';
      const wanted = liveInfo?.wantedLevel || 0;
      const timeStr = liveInfo?.timeStr || '14:00';
      const storyHead = liveInfo?.storyHeadline || null;
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(`METEO: ${wName}`, 120, 52);
      ctx.fillText(`ORA: ${timeStr}`, 120, 70);
      ctx.fillStyle = wanted > 0 ? '#f87171' : (storyHead ? '#38bdf8' : '#4ade80');
      const statusTxt = wanted > 0
        ? `ALLERTA POLIZIA: ${wanted}★`
        : (storyHead?.alert || 'VIADOTTO A4: SCORREVOLE');
      ctx.fillText(statusTxt.slice(0, 22), 120, 88);

      // Scrolling news ticker
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(0, 118, 256, 26);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 11px sans-serif';
      const ticker = storyHead?.ticker || '  VOLO TOUR PANORAMICO APERTO IN AEROPORTO  •  LIDO VALVERDE AFFOLLATO  •  CONCESSIONARIA AUTO APERTA  ';
      const span = Math.max(420, ticker.length * 6.5);
      const off = -((t * 48) % span);
      ctx.fillText(ticker + ticker, off, 135);
    } else if (this.tvChannel === 2) {
      // Channel 2: 2D Animated Cartoon (bouncing sun, car & hill)
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, 0, 256, 98);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(0, 98, 256, 46);
      // Sun
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.arc(210, 34 + Math.sin(t * 2) * 5, 16, 0, Math.PI * 2); ctx.fill();
      // Cartoon bouncing character & car
      const cx = (t * 52) % 280 - 20;
      const jump = Math.abs(Math.sin(t * 4.2)) * 22;
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(cx, 82 - jump, 36, 18);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(cx + 8, 72 - jump, 18, 12);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(cx + 8, 100 - jump, 6, 0, Math.PI * 2); ctx.arc(cx + 28, 100 - jump, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('CH 2 • ISOLA TOONS', 8, 16);
    } else {
      // Channel 3: 21:9 Cinema Film with alternating shots & Italian subtitles
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, 256, 144);
      const shot = Math.floor(t / 3.5) % 3;
      const grad = ctx.createLinearGradient(0, 22, 0, 118);
      if (shot === 0) { grad.addColorStop(0, '#1e1b4b'); grad.addColorStop(1, '#9d174d'); }
      else if (shot === 1) { grad.addColorStop(0, '#083344'); grad.addColorStop(1, '#0284c7'); }
      else { grad.addColorStop(0, '#451a03'); grad.addColorStop(1, '#d97706'); }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 22, 256, 98);
      // City skyline silhouette in film frame
      ctx.fillStyle = '#090d16';
      for (let i = 0; i < 8; i++) {
        const bh = 24 + ((i * 19 + shot * 11) % 44);
        ctx.fillRect(i * 34 + 4, 120 - bh, 26, bh);
      }
      ctx.fillStyle = '#fde047';
      ctx.font = 'italic 10px sans-serif';
      ctx.textAlign = 'center';
      const subs = [
        '"Ci vediamo al Faro di Valverde prima dell\'alba."',
        '"L\'aereo privato decolla dalla pista tra due minuti!"',
        '"Questa isola non dorme mai... CH 3 CINEMA"'
      ];
      ctx.fillText(subs[shot], 128, 134);
    }
    this.tvTex.needsUpdate = true;
  }

  _buildRoomForType(b, cx, cy, cz, floor) {
    const type = b.type;

    if (type === 'tower') {
      const isRoof = floor === 30;
      const isPenthouse = floor === 20;
      const isSuite = floor === 10;
      this._buildShell(
        cx, cy, cz,
        22, isRoof ? 2 : 5.4, 22,
        isPenthouse ? 0x1e293b : 0x263247,
        (isSuite || isPenthouse) ? this._woodFloorTex : this._tileFloorTex,
        0x38bdf8,
        isPenthouse || isSuite,
        isRoof
      );

      this._addElevatorCabin(cx, cy, cz - 8.2);
      this._addInteractMarker(cx, cy, cz - 6.0, 0x38bdf8);
      this.interactables.push({
        x: cx, y: cy, z: cz - 6.0, radius: 2.8,
        label: `Pulsantiera Ascensore (Piano attuale: ${floor === 30 ? 'Tetto' : 'P' + floor})`,
        action: { type: 'elevator', building: b }
      });

      if (floor === 0) {
        this._addExitDoorFrame(cx, cy, cz, 22);
        this._addDesk(cx - 5.5, cy, cz - 2, 4.2, 1.1, 0x0f172a, true);
        this._addNpc(cx - 5.5, cy, cz - 3.4, 0, { shirtColor: 0x1e40af, role: 'clerk' });
        this._addPottedPlant(cx + 8.5, cy, cz - 8.5);
        this._addPottedPlant(cx - 8.5, cy, cz + 8.5);
        this._addInteractMarker(cx, cy, cz + 9.0, 0x22c55e);
        this.interactables.push({
          x: cx, y: cy, z: cz + 9.0, radius: 2.8,
          label: `Esci su strada da ${b.name}`,
          action: { type: 'exit' }
        });
      } else if (isSuite || isPenthouse) {
        this._buildMultiRoomHome(cx, cy, cz, 22, 5.4, 22, isPenthouse ? 'villa' : 'studio', true);
      } else if (isRoof) {
        // Rooftop Helipad 'H' & Panoramic Binoculars (#147)
        const pad = new THREE.Mesh(
          new THREE.RingGeometry(4.2, 4.9, 32),
          new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
        );
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(cx, cy + 0.08, cz + 2);
        this.interiorGroup.add(pad);

        // Panoramic Binoculars pedestal on South parapet
        const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.35, 10), new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7 }));
        stand.position.set(cx, cy + 0.68, cz + 9.4);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.38), new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.6 }));
        head.position.set(cx, cy + 1.4, cz + 9.4);
        this.interiorGroup.add(stand, head);
        this._addSolidBox(cx, cz + 9.4, 0.6, 0.6);
        this._addInteractMarker(cx, cy, cz + 8.2, 0xf59e0b);
        this.interactables.push({
          x: cx, y: cy, z: cz + 8.2, radius: 2.4,
          label: 'Binocolo Panoramico 360° sul Tetto',
          action: { type: 'roof_binoculars' }
        });
      }
      return;
    }

    // Dedicated Airport Terminal Room (Departures Gate -> Guided Tour Flight #215)
    if (b.id === 'coast_airport_terminal') {
      this._buildShell(cx, cy, cz, 24, 5.6, 22, 0xdce6f2, this._tileFloorTex, 0x0ea5e9, false, false);
      this._addExitDoorFrame(cx, cy, cz, 22);
      this._addInteractMarker(cx, cy, cz + 9.1, 0x22c55e);
      this.interactables.push({ x: cx, y: cy, z: cz + 9.1, radius: 2.6, label: `Esci su pista da ${b.name}`, action: { type: 'exit' } });

      // Check-in Counter & Departures Board
      this._addDesk(cx - 5.5, cy, cz - 3.5, 5.2, 1.2, 0x0f172a, true);
      this._addNpc(cx - 5.5, cy, cz - 5.0, 0, { shirtColor: 0x0284c7, role: 'clerk' });
      const depBoard = new THREE.Mesh(
        new THREE.BoxGeometry(6.8, 1.8, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x0ea5e9, emissiveIntensity: 0.65 })
      );
      depBoard.position.set(cx, cy + 3.4, cz - 10.6);
      this.interiorGroup.add(depBoard);

      // Gate 1 Boarding Jetway
      const gateArch = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.6, 0.45), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.4, side: THREE.DoubleSide }));
      gateArch.position.set(cx + 5.5, cy + 1.8, cz - 9.8);
      this.interiorGroup.add(gateArch);
      this._addNpc(cx + 3.0, cy, cz - 8.2, 0.4, { shirtColor: 0x1e40af, role: 'attendant' });
      this._addPottedPlant(cx - 9.5, cy, cz + 7.8);
      this._addPottedPlant(cx + 9.5, cy, cz + 7.8);

      this._addInteractMarker(cx + 5.5, cy, cz - 7.4, 0xf59e0b);
      this.interactables.push({
        x: cx + 5.5, y: cy, z: cz - 7.4, radius: 3.4,
        label: 'Gate 1 — Imbarco Volo Tour Panoramico Isola (€50)',
        action: { type: 'start_tour_flight' }
      });
      this._addInteractMarker(cx - 5.5, cy, cz - 1.3, 0x38bdf8);
      this.interactables.push({
        x: cx - 5.5, y: cy, z: cz - 1.3, radius: 3.0,
        label: 'Biglietteria Volo Tour Isola (€50)',
        action: { type: 'start_tour_flight' }
      });
      return;
    }

    // Multi-Room Residential Homes (Starter Studio, Valverde Villa, Pietralta Rustic House #185, #200)
    if (type === 'home_studio' || type === 'home_villa' || type === 'home_rustic') {
      const style = type === 'home_villa' ? 'villa' : type === 'home_rustic' ? 'rustic' : 'studio';
      const wallCol = style === 'villa' ? 0xf5efe6 : style === 'rustic' ? 0xecdcc7 : 0xdbe4ef;
      const fTex = style === 'villa' ? this._villaFloorTex : this._woodFloorTex;
      const accent = style === 'villa' ? 0x0ea5e9 : style === 'rustic' ? 0xd97706 : 0x38bdf8;
      this._buildShell(cx, cy, cz, 24, 5.2, 22, wallCol, fTex, accent, false, false);
      this._addExitDoorFrame(cx, cy, cz, 22);
      this._addInteractMarker(cx, cy, cz + 9.1, 0x22c55e);
      this.interactables.push({ x: cx, y: cy, z: cz + 9.1, radius: 2.6, label: `Esci da ${b.name}`, action: { type: 'exit' } });
      this._buildMultiRoomHome(cx, cy, cz, 24, 5.2, 22, style, false);
      return;
    }

    // Dealership Showroom (#186)
    if (type === 'dealership') {
      this._buildShell(cx, cy, cz, 24, 5.4, 22, 0x1e293b, this._tileFloorTex, 0x0ea5e9, false, false);
      this._addExitDoorFrame(cx, cy, cz, 22);
      this._addInteractMarker(cx, cy, cz + 9.1, 0x22c55e);
      this.interactables.push({ x: cx, y: cy, z: cz + 9.1, radius: 2.6, label: `Esci da ${b.name}`, action: { type: 'exit' } });

      // 2 Showcase Podiums with display cars
      for (const [px, col] of [[-5.8, 0xef4444], [5.8, 0x38bdf8]]) {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.25, 24), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.5 }));
        pod.position.set(cx + px, cy + 0.12, cz - 3.5);
        const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.72, 4.3), new THREE.MeshStandardMaterial({ color: col, roughness: 0.22, metalness: 0.75 }));
        body.position.set(cx + px, cy + 0.75, cz - 3.5);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 2.0), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.8 }));
        cab.position.set(cx + px, cy + 1.32, cz - 3.6);
        this.interiorGroup.add(pod, body, cab);
        this._addSolidBox(cx + px, cz - 3.5, 3.2, 4.6);
      }
      this._addDesk(cx, cy, cz - 7.6, 4.2, 1.1, 0x0f172a, true);
      this._addNpc(cx, cy, cz - 9.0, 0, { shirtColor: 0x0ea5e9, role: 'clerk' });
      this._addInteractMarker(cx, cy, cz - 5.4, 0xf59e0b);
      this.interactables.push({
        x: cx, y: cy, z: cz - 5.4, radius: 3.4,
        label: 'Concessionaria Auto & Moto — Acquista & Vernicia Veicoli',
        action: { type: 'dealership' }
      });
      return;
    }

    // Nautical Shop Showroom (#186)
    if (type === 'nautical') {
      this._buildShell(cx, cy, cz, 24, 5.4, 22, 0xe0f2fe, this._villaFloorTex, 0x0284c7, false, false);
      this._addExitDoorFrame(cx, cy, cz, 22);
      this._addInteractMarker(cx, cy, cz + 9.1, 0x22c55e);
      this.interactables.push({ x: cx, y: cy, z: cz + 9.1, radius: 2.6, label: `Esci da ${b.name}`, action: { type: 'exit' } });

      // Showcase Speedboat hull
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.85, 5.8), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 }));
      hull.position.set(cx + 5.5, cy + 0.6, cz - 3.0);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.22, 5.5), new THREE.MeshStandardMaterial({ color: 0x0284c7 }));
      stripe.position.set(cx + 5.5, cy + 0.72, cz - 3.0);
      this.interiorGroup.add(hull, stripe);
      this._addSolidBox(cx + 5.5, cz - 3.0, 2.8, 6.0);

      this._addDesk(cx - 4.8, cy, cz - 4.0, 4.4, 1.1, 0x0c4a6e, true);
      this._addNpc(cx - 4.8, cy, cz - 5.5, 0, { shirtColor: 0x0ea5e9, role: 'clerk' });
      this._addInteractMarker(cx - 4.8, cy, cz - 1.8, 0x0ea5e9);
      this.interactables.push({
        x: cx - 4.8, y: cy, z: cz - 1.8, radius: 3.4,
        label: 'Nautica Valverde — Acquista Motoscafo & Idrovolante',
        action: { type: 'nautical_shop' }
      });
      return;
    }

    // --- ZECCA DI STATO LINGOTTO ("Fabbrica dei Soldi") — 2-Room Closed Anti-Clipping Interior ---
    if (type === 'zecca') {
      const W = 28, H = 5.8, D = 24;
      this._buildShell(cx, cy, cz, W, H, D, 0x1e293b, this._tileFloorTex, 0xf59e0b, false, false);
      this._addExitDoorFrame(cx, cy, cz, D);
      this._addInteractMarker(cx, cy, cz + D / 2 - 1.9, 0x22c55e);
      this.interactables.push({ x: cx, y: cy, z: cz + D / 2 - 1.9, radius: 2.8, label: `Esci da ${b.name}`, action: { type: 'exit' } });

      // Solid armored security partition wall dividing Sala Stampa (South) & Caveau Blindato (North) with central 3.4m doorway
      const zDiv = cz - 1.4;
      this._addPartitionWall(cx - 7.8, cy, zDiv, 12.2, H, 0.42, 0x334155);
      this._addPartitionWall(cx + 7.8, cy, zDiv, 12.2, H, 0.42, 0x334155);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.8, 0.48), getLambertMaterial(0x0f172a, { side: THREE.DoubleSide }));
      lintel.position.set(cx, cy + H - 0.9, zDiv);
      this.interiorGroup.add(lintel);

      // ROOM 1 (South): SALA STAMPA BANCONOTE — 2 industrial banknote printing presses + animated rollers + Euro pallets
      const steelMat = getLambertMaterial(0x475569);
      const rollerMat = getLambertMaterial(0xcbd5e1);
      const euroMat = getLambertMaterial(0x16a34a);
      const goldMat = getLambertMaterial(0xfacc15);
      for (const px of [-7.4, 7.4]) {
        const pressBase = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.35, 3.0), steelMat);
        pressBase.position.set(cx + px, cy + 0.68, cz + 3.4);
        const sheet = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 1.8), euroMat);
        sheet.position.set(cx + px, cy + 1.42, cz + 3.4);
        const roller1 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 2.2, 12), rollerMat);
        roller1.rotation.x = Math.PI / 2;
        roller1.position.set(cx + px - 1.1, cy + 1.72, cz + 3.4);
        const roller2 = roller1.clone();
        roller2.position.x = cx + px + 1.1;
        this.interiorGroup.add(pressBase, sheet, roller1, roller2);
        this.zeccaRollers.push(roller1, roller2);
        this._addSolidBox(cx + px, cz + 3.4, 5.4, 3.2);
      }

      // Operator console & Director Clara De Santis
      this._addDesk(cx - 5.2, cy, cz + 0.4, 3.8, 1.0, 0x0f172a, true);
      this._addNpc(cx - 5.2, cy, cz + 1.6, Math.PI, { shirtColor: 0xe2e8f0, pantsColor: 0x334155, role: 'clerk' });
      this._addInteractMarker(cx - 5.2, cy, cz + 7.2, 0x22c55e);
      this.interactables.push({
        x: cx - 5.2, y: cy, z: cz + 7.2, radius: 3.2,
        label: 'Sala Stampa Banconote — Turno Operatore (€180, +2 REP)',
        action: { type: 'zecca_print', building: b }
      });

      // ROOM 2 (North): CAVEAU BLINDATO — giant circular steel vault door + stacked gold bullion + Euro pallets
      const vaultDoor = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.55, 0.55, 24), getLambertMaterial(0x64748b));
      vaultDoor.rotation.x = Math.PI / 2;
      vaultDoor.position.set(cx, cy + 2.65, cz - D / 2 + 0.55);
      const vaultWheel = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.12, 8, 18), goldMat);
      vaultWheel.position.set(cx, cy + 2.65, cz - D / 2 + 0.92);
      const vaultAlert = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.32, 0.25),
        new THREE.MeshLambertMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.2 })
      );
      vaultAlert.position.set(cx, cy + 5.1, cz - D / 2 + 0.45);
      this.interiorGroup.add(vaultDoor, vaultWheel, vaultAlert);

      // Gold bullion tables & banknote pallets inside Caveau
      for (const gx of [-8.2, 8.2]) {
        const pallet = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.95, 2.4), getLambertMaterial(0x1e293b));
        pallet.position.set(cx + gx, cy + 0.48, cz - 7.4);
        this.interiorGroup.add(pallet);
        this._addSolidBox(cx + gx, cz - 7.4, 4.0, 2.6);
        for (let bIdx = 0; bIdx < 6; bIdx++) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.34, 0.46), gx < 0 ? goldMat : euroMat);
          bar.position.set(cx + gx + ((bIdx % 3) - 1) * 1.05, cy + 1.12 + Math.floor(bIdx / 3) * 0.35, cz - 7.4);
          this.interiorGroup.add(bar);
        }
      }
      this._addNpc(cx + 4.4, cy, cz - 4.2, 0, { shirtColor: 0x0f172a, pantsColor: 0x0f172a, hatColor: 0x1e3a8a, role: 'police' });

      this._addInteractMarker(cx, cy, cz - 6.8, 0xef4444);
      this.interactables.push({
        x: cx, y: cy, z: cz - 6.8, radius: 3.4,
        label: 'Caveau Blindato Zecca — Forzatura (+€2.500, Allarme 4★)',
        action: { type: 'zecca_vault', building: b }
      });
      return;
    }

    // --- VALVERDE BAR / GELATERIA LUNGOMARE ---
    if (type === 'bar_gelateria') {
      this._buildShell(cx, cy, cz, 22, 5.0, 20, 0xfef3c7, this._villaFloorTex, 0x0ea5e9, false, false);
      this._addExitDoorFrame(cx, cy, cz, 20);
      this._addInteractMarker(cx, cy, cz + 8.1, 0x22c55e);
      this.interactables.push({ x: cx, y: cy, z: cz + 8.1, radius: 2.6, label: `Esci da ${b.name}`, action: { type: 'exit' } });

      // Espresso bar & colorful gelato display counter
      this._addDesk(cx - 2.6, cy, cz - 4.2, 7.6, 1.3, 0x0369a1, false);
      const flavors = [0xfef08a, 0xf472b6, 0x86efac, 0x78350f, 0xf8fafc, 0xfb923c];
      for (let i = 0; i < flavors.length; i++) {
        const tub = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.32, 0.72), getLambertMaterial(flavors[i]));
        tub.position.set(cx - 5.4 + i * 1.12, cy + 1.24, cz - 4.2);
        this.interiorGroup.add(tub);
      }
      this._addNpc(cx - 2.6, cy, cz - 5.8, 0, { shirtColor: 0x0ea5e9, pantsColor: 0xf8fafc, role: 'clerk' });

      // Bistro tables
      for (const [tx, tz] of [[-6.2, 2.2], [5.8, 2.2], [5.8, -3.2]]) {
        const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.85, 14), getLambertMaterial(0x78350f));
        tbl.position.set(cx + tx, cy + 0.43, cz + tz);
        this.interiorGroup.add(tbl);
        this._addSolidBox(cx + tx, cz + tz, 2.0, 2.0);
      }
      this._addPottedPlant(cx - 8.6, cy, cz + 6.8);
      this._addPottedPlant(cx + 8.6, cy, cz + 6.8);

      this._addInteractMarker(cx - 2.6, cy, cz - 1.8, 0xf59e0b);
      this.interactables.push({
        x: cx - 2.6, y: cy, z: cz - 1.8, radius: 3.2,
        label: 'Bancone Bar & Gelateria — Gelato, Caffè o Turno Barista',
        action: { type: 'bar_gelateria', building: b }
      });
      return;
    }

    // --- PIETRALTA OFFICINA BORGO ---
    if (type === 'officina') {
      this._buildShell(cx, cy, cz, 24, 5.4, 22, 0xd6d3d1, this._tileFloorTex, 0xea580c, false, false);
      this._addExitDoorFrame(cx, cy, cz, 22);
      this._addInteractMarker(cx, cy, cz + 9.1, 0x22c55e);
      this.interactables.push({ x: cx, y: cy, z: cz + 9.1, radius: 2.6, label: `Esci da ${b.name}`, action: { type: 'exit' } });

      // Hydraulic car lift + red tool cabinets + tire rack
      const liftMat = getLambertMaterial(0xea580c);
      for (const lx of [-2.4, 2.4]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.6, 0.36), liftMat);
        post.position.set(cx + 4.8 + lx, cy + 1.8, cz - 2.5);
        this.interiorGroup.add(post);
      }
      const liftCar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.95, 4.4), getLambertMaterial(0x2563eb));
      liftCar.position.set(cx + 4.8, cy + 1.85, cz - 2.5);
      this.interiorGroup.add(liftCar);
      this._addSolidBox(cx + 4.8, cz - 2.5, 5.0, 4.6);

      const cabinet = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 0.9), getLambertMaterial(0xdc2626));
      cabinet.position.set(cx - 7.5, cy + 0.7, cz - 7.8);
      this.interiorGroup.add(cabinet);
      this._addSolidBox(cx - 7.5, cz - 7.8, 3.4, 1.1);

      this._addDesk(cx - 5.2, cy, cz - 2.8, 4.0, 1.1, 0x334155, true);
      this._addNpc(cx - 5.2, cy, cz - 4.3, 0, { shirtColor: 0xea580c, pantsColor: 0x1e293b, role: 'clerk' });
      this._addInteractMarker(cx - 5.2, cy, cz - 0.6, 0xea580c);
      this.interactables.push({
        x: cx - 5.2, y: cy, z: cz - 0.6, radius: 3.4,
        label: 'Officina Borgo — Ripara Veicolo (100% HP) & Verniciatura',
        action: { type: 'officina_repair', building: b }
      });
      return;
    }

    // --- ZECCA DI STATO LINGOTTO ("Fabbrica dei Soldi") — 2-Room Closed Anti-Clipping Interior ---
    if (type === 'zecca') {
      const W = 28, H = 5.8, D = 24;
      this._buildShell(cx, cy, cz, W, H, D, 0x1e293b, this._tileFloorTex, 0xf59e0b, false, false);
      this._addExitDoorFrame(cx, cy, cz, D);
      this._addInteractMarker(cx, cy, cz + D / 2 - 1.9, 0x22c55e);
      this.interactables.push({ x: cx, y: cy, z: cz + D / 2 - 1.9, radius: 2.8, label: `Esci da ${b.name}`, action: { type: 'exit' } });

      // Solid armored security partition wall dividing Sala Stampa (South) & Caveau Blindato (North) with central 3.4m doorway
      const zDiv = cz - 1.4;
      this._addPartitionWall(cx - 7.8, cy, zDiv, 12.2, H, 0.42, 0x334155);
      this._addPartitionWall(cx + 7.8, cy, zDiv, 12.2, H, 0.42, 0x334155);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.8, 0.48), getLambertMaterial(0x0f172a, { side: THREE.DoubleSide }));
      lintel.position.set(cx, cy + H - 0.9, zDiv);
      this.interiorGroup.add(lintel);

      // ROOM 1 (South): SALA STAMPA BANCONOTE — 2 industrial banknote printing presses + animated rollers + Euro pallets
      const steelMat = getLambertMaterial(0x475569);
      const rollerMat = getLambertMaterial(0xcbd5e1);
      const euroMat = getLambertMaterial(0x16a34a);
      const goldMat = getLambertMaterial(0xfacc15);
      for (const px of [-7.4, 7.4]) {
        const pressBase = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.35, 3.0), steelMat);
        pressBase.position.set(cx + px, cy + 0.68, cz + 3.4);
        const sheet = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 1.8), euroMat);
        sheet.position.set(cx + px, cy + 1.42, cz + 3.4);
        const roller1 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 2.2, 12), rollerMat);
        roller1.rotation.x = Math.PI / 2;
        roller1.position.set(cx + px - 1.1, cy + 1.72, cz + 3.4);
        const roller2 = roller1.clone();
        roller2.position.x = cx + px + 1.1;
        this.interiorGroup.add(pressBase, sheet, roller1, roller2);
        this.zeccaRollers.push(roller1, roller2);
        this._addSolidBox(cx + px, cz + 3.4, 5.4, 3.2);
      }

      // Operator console & Director Clara De Santis
      this._addDesk(cx - 5.2, cy, cz + 0.4, 3.8, 1.0, 0x0f172a, true);
      this._addNpc(cx - 5.2, cy, cz + 1.6, Math.PI, { shirtColor: 0xe2e8f0, pantsColor: 0x334155, role: 'clerk' });
      this._addInteractMarker(cx - 5.2, cy, cz + 7.2, 0x22c55e);
      this.interactables.push({
        x: cx - 5.2, y: cy, z: cz + 7.2, radius: 3.2,
        label: 'Sala Stampa Banconote — Turno Operatore (€180, +2 REP)',
        action: { type: 'zecca_print', building: b }
      });

      // ROOM 2 (North): CAVEAU BLINDATO — giant circular steel vault door + stacked gold bullion + Euro pallets
      const vaultDoor = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.55, 0.55, 24), getLambertMaterial(0x64748b));
      vaultDoor.rotation.x = Math.PI / 2;
      vaultDoor.position.set(cx, cy + 2.65, cz - D / 2 + 0.55);
      const vaultWheel = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.12, 8, 18), goldMat);
      vaultWheel.position.set(cx, cy + 2.65, cz - D / 2 + 0.92);
      const vaultAlert = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.32, 0.25),
        new THREE.MeshLambertMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.2 })
      );
      vaultAlert.position.set(cx, cy + 5.1, cz - D / 2 + 0.45);
      this.interiorGroup.add(vaultDoor, vaultWheel, vaultAlert);

      // Gold bullion tables & banknote pallets inside Caveau
      for (const gx of [-8.2, 8.2]) {
        const pallet = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.95, 2.4), getLambertMaterial(0x1e293b));
        pallet.position.set(cx + gx, cy + 0.48, cz - 7.4);
        this.interiorGroup.add(pallet);
        this._addSolidBox(cx + gx, cz - 7.4, 4.0, 2.6);
        for (let bIdx = 0; bIdx < 6; bIdx++) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.34, 0.46), gx < 0 ? goldMat : euroMat);
          bar.position.set(cx + gx + ((bIdx % 3) - 1) * 1.05, cy + 1.12 + Math.floor(bIdx / 3) * 0.35, cz - 7.4);
          this.interiorGroup.add(bar);
        }
      }
      this._addNpc(cx + 4.4, cy, cz - 4.2, 0, { shirtColor: 0x0f172a, pantsColor: 0x0f172a, hatColor: 0x1e3a8a, role: 'police' });

      this._addInteractMarker(cx, cy, cz - 6.8, 0xef4444);
      this.interactables.push({
        x: cx, y: cy, z: cz - 6.8, radius: 3.4,
        label: 'Caveau Blindato Zecca — Forzatura (+€2.500, Allarme 4★)',
        action: { type: 'zecca_vault', building: b }
      });
      return;
    }

    // --- VALVERDE BAR / GELATERIA LUNGOMARE ---
    if (type === 'bar_gelateria') {
      this._buildShell(cx, cy, cz, 22, 5.0, 20, 0xfef3c7, this._villaFloorTex, 0x0ea5e9, false, false);
      this._addExitDoorFrame(cx, cy, cz, 20);
      this._addInteractMarker(cx, cy, cz + 8.1, 0x22c55e);
      this.interactables.push({ x: cx, y: cy, z: cz + 8.1, radius: 2.6, label: `Esci da ${b.name}`, action: { type: 'exit' } });

      // Espresso bar & colorful gelato display counter
      this._addDesk(cx - 2.6, cy, cz - 4.2, 7.6, 1.3, 0x0369a1, false);
      const flavors = [0xfef08a, 0xf472b6, 0x86efac, 0x78350f, 0xf8fafc, 0xfb923c];
      for (let i = 0; i < flavors.length; i++) {
        const tub = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.32, 0.72), getLambertMaterial(flavors[i]));
        tub.position.set(cx - 5.4 + i * 1.12, cy + 1.24, cz - 4.2);
        this.interiorGroup.add(tub);
      }
      this._addNpc(cx - 2.6, cy, cz - 5.8, 0, { shirtColor: 0x0ea5e9, pantsColor: 0xf8fafc, role: 'clerk' });

      // Bistro tables
      for (const [tx, tz] of [[-6.2, 2.2], [5.8, 2.2], [5.8, -3.2]]) {
        const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.85, 14), getLambertMaterial(0x78350f));
        tbl.position.set(cx + tx, cy + 0.43, cz + tz);
        this.interiorGroup.add(tbl);
        this._addSolidBox(cx + tx, cz + tz, 2.0, 2.0);
      }
      this._addPottedPlant(cx - 8.6, cy, cz + 6.8);
      this._addPottedPlant(cx + 8.6, cy, cz + 6.8);

      this._addInteractMarker(cx - 2.6, cy, cz - 1.8, 0xf59e0b);
      this.interactables.push({
        x: cx - 2.6, y: cy, z: cz - 1.8, radius: 3.2,
        label: 'Bancone Bar & Gelateria — Gelato, Caffè o Turno Barista',
        action: { type: 'bar_gelateria', building: b }
      });
      return;
    }

    // --- PIETRALTA OFFICINA BORGO ---
    if (type === 'officina') {
      this._buildShell(cx, cy, cz, 24, 5.4, 22, 0xd6d3d1, this._tileFloorTex, 0xea580c, false, false);
      this._addExitDoorFrame(cx, cy, cz, 22);
      this._addInteractMarker(cx, cy, cz + 9.1, 0x22c55e);
      this.interactables.push({ x: cx, y: cy, z: cz + 9.1, radius: 2.6, label: `Esci da ${b.name}`, action: { type: 'exit' } });

      // Hydraulic car lift + red tool cabinets + tire rack
      const liftMat = getLambertMaterial(0xea580c);
      for (const lx of [-2.4, 2.4]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.6, 0.36), liftMat);
        post.position.set(cx + 4.8 + lx, cy + 1.8, cz - 2.5);
        this.interiorGroup.add(post);
      }
      const liftCar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.95, 4.4), getLambertMaterial(0x2563eb));
      liftCar.position.set(cx + 4.8, cy + 1.85, cz - 2.5);
      this.interiorGroup.add(liftCar);
      this._addSolidBox(cx + 4.8, cz - 2.5, 5.0, 4.6);

      const cabinet = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 0.9), getLambertMaterial(0xdc2626));
      cabinet.position.set(cx - 7.5, cy + 0.7, cz - 7.8);
      this.interiorGroup.add(cabinet);
      this._addSolidBox(cx - 7.5, cz - 7.8, 3.4, 1.1);

      this._addDesk(cx - 5.2, cy, cz - 2.8, 4.0, 1.1, 0x334155, true);
      this._addNpc(cx - 5.2, cy, cz - 4.3, 0, { shirtColor: 0xea580c, pantsColor: 0x1e293b, role: 'clerk' });
      this._addInteractMarker(cx - 5.2, cy, cz - 0.6, 0xea580c);
      this.interactables.push({
        x: cx - 5.2, y: cy, z: cz - 0.6, radius: 3.4,
        label: 'Officina Borgo — Ripara Veicolo (100% HP) & Verniciatura',
        action: { type: 'officina_repair', building: b }
      });
      return;
    }

    const isClinic = (type === 'hospital' || type === 'er');
    const isWood = (type === 'school' || type === 'gunshop');
    const floorTex = isClinic ? this._clinicFloorTex : isWood ? this._woodFloorTex : this._tileFloorTex;
    const wallCol = isClinic ? 0xe2e8f0 : type === 'market' ? 0xdbe7df : 0xd8e0ec;
    const accent = isClinic ? 0x0ea5e9 : type === 'market' ? 0x22c55e : type === 'bank' ? 0x16a34a : 0xf59e0b;

    this._buildShell(cx, cy, cz, 24, 5.4, 22, wallCol, floorTex, accent, false, false);
    this._addExitDoorFrame(cx, cy, cz, 22);

    this._addInteractMarker(cx, cy, cz + 9.1, 0x22c55e);
    this.interactables.push({
      x: cx, y: cy, z: cz + 9.1, radius: 2.6,
      label: `Esci da ${b.name}`,
      action: { type: 'exit' }
    });

    if (isClinic) {
      this._addDesk(cx - 6, cy, cz + 3, 4.5, 1.1, 0x0284c7, true);
      this._addNpc(cx - 6, cy, cz + 1.6, 0, { shirtColor: 0x38bdf8, pantsColor: 0xffffff, role: 'nurse' });

      for (let i = 0; i < 3; i++) {
        const czChair = cz + 5 - i * 2.2;
        const chair = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 1.0), new THREE.MeshStandardMaterial({ color: 0x3b82f6 }));
        chair.position.set(cx + 6.5, cy + 0.42, czChair);
        this.interiorGroup.add(chair);
        this._addSolidBox(cx + 6.5, czChair, 1.15, 1.05);
      }

      const opTable = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.95, 3.0), new THREE.MeshStandardMaterial({ color: 0x14b8a6, metalness: 0.35, roughness: 0.35 }));
      opTable.position.set(cx - 5.5, cy + 0.48, cz - 5.5);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.6, 0.25, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x93c5fd, emissiveIntensity: 1.1 }));
      lamp.position.set(cx - 5.5, cy + 3.4, cz - 5.5);
      const ecg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.2), new THREE.MeshStandardMaterial({ color: 0x064e3b, emissive: 0x22c55e, emissiveIntensity: 1.2 }));
      ecg.position.set(cx - 3.6, cy + 1.6, cz - 5.5);
      this.interiorGroup.add(opTable, lamp, ecg);
      this._addSolidBox(cx - 5.5, cz - 5.5, 1.7, 3.1);

      for (const bxOff of [2.5, 7.2]) {
        const bed = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 2.8), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
        bed.position.set(cx + bxOff, cy + 0.4, cz - 5.5);
        this.interiorGroup.add(bed);
        this._addSolidBox(cx + bxOff, cz - 5.5, 1.6, 2.9);
      }
      this._addNpc(cx - 7.5, cy, cz - 5.5, Math.PI / 2, { shirtColor: 0xffffff, pantsColor: 0x0284c7, role: 'doctor' });
      this._addNpc(cx + 0.6, cy, cz - 5.5, -Math.PI / 2, { shirtColor: 0x0ea5e9, pantsColor: 0x0ea5e9, role: 'nurse' });
      this._addNpc(cx + 5.2, cy, cz - 5.2, 0, { shirtColor: 0x94a3b8, pantsColor: 0x64748b, role: 'patient' });
      this._addPottedPlant(cx - 9.8, cy, cz + 8.5);
      this._addPottedPlant(cx + 9.8, cy, cz + 8.5);

      this._addInteractMarker(cx - 6, cy, cz + 4.9, 0xef4444);
      this.interactables.push({
        x: cx - 6, y: cy, z: cz + 4.9, radius: 2.8,
        label: 'Reception Pronto Soccorso — Cure Mediche (€120)',
        action: { type: 'er_cure', building: b }
      });

      this._addInteractMarker(cx, cy, cz - 2.6, 0x38bdf8);
      this.interactables.push({
        x: cx, y: cy, z: cz - 2.6, radius: 3.2,
        label: 'Reparto Sanitario — Turno Infermiere / Dottore Specialista',
        action: { type: 'medical_shift', building: b }
      });
    } else if (type === 'gunshop') {
      this._addDesk(cx, cy, cz - 3.5, 10, 1.3, 0x27272a, false);
      const gunMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.85, roughness: 0.25 });
      for (const gx of [-3, 0, 3]) {
        const gMesh = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 0.18), gunMat);
        gMesh.position.set(cx + gx, cy + 1.25, cz - 3.5);
        this.interiorGroup.add(gMesh);
      }
      this._addNpc(cx, cy, cz - 5.2, 0, { shirtColor: 0x3f3f46, role: 'clerk' });
      this._addInteractMarker(cx, cy, cz - 1.3, 0xf97316);
      this.interactables.push({
        x: cx, y: cy, z: cz - 1.3, radius: 3.0,
        label: 'Bancone Armeria — Acquista Armi, Munizioni e Giubbotto',
        action: { type: 'gunshop' }
      });
    } else if (type === 'mall') {
      this._addDesk(cx - 6.5, cy, cz - 3.5, 5.5, 1.2, 0x27272a, true);
      this._addNpc(cx - 6.5, cy, cz - 5.0, 0, { shirtColor: 0x3f3f46, role: 'clerk' });
      this._addInteractMarker(cx - 6.5, cy, cz - 1.4, 0xf97316);
      this.interactables.push({
        x: cx - 6.5, y: cy, z: cz - 1.4, radius: 2.8,
        label: 'Armeria del Centro Commerciale',
        action: { type: 'gunshop' }
      });

      this._addDesk(cx + 6.5, cy, cz - 3.5, 5.5, 1.2, 0x4c1d95, true);
      this._addNpc(cx + 6.5, cy, cz - 5.0, 0, { shirtColor: 0xe879f9, role: 'clerk' });
      this._addPottedPlant(cx, cy, cz - 6.0);
      this._addInteractMarker(cx + 6.5, cy, cz - 1.4, 0xe879f9);
      this.interactables.push({
        x: cx + 6.5, y: cy, z: cz - 1.4, radius: 2.8,
        label: 'Negozio Abbigliamento — Cambia Stile e Completo',
        action: { type: 'clothing' }
      });
    } else if (type === 'school') {
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(8, 2.6, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85 })
      );
      board.position.set(cx, cy + 2.5, cz - 10.6);
      this.interiorGroup.add(board);

      this._addDesk(cx, cy, cz - 6.8, 3.6, 1.1, 0x78350f, false);
      this._addNpc(cx, cy, cz - 8.2, 0, { shirtColor: 0x451a03, role: 'teacher' });

      for (let r = 0; r < 2; r++) {
        for (let col = -1; col <= 1; col++) {
          this._addDesk(cx + col * 5.4, cy, cz - 1.2 + r * 3.8, 2.3, 1.0, 0x92400e, false);
          this._addNpc(cx + col * 5.4, cy, cz + 0.1 + r * 3.8, Math.PI, { shirtColor: 0x2563eb, role: 'student' });
        }
      }
      this._addInteractMarker(cx, cy, cz - 4.7, 0xfbbf24);
      this.interactables.push({
        x: cx, y: cy, z: cz - 4.7, radius: 3.4,
        label: 'Scuola & Università — Lezioni, Esame Medicina & Insegnante',
        action: { type: 'school' }
      });
    } else if (type === 'jobs') {
      this._addDesk(cx - 5.2, cy, cz - 5, 4.4, 1.1, 0x1e293b, true);
      this._addDesk(cx + 5.2, cy, cz - 5, 4.4, 1.1, 0x1e293b, true);
      this._addNpc(cx - 5.2, cy, cz - 6.6, 0, { shirtColor: 0xf59e0b, role: 'clerk' });
      this._addNpc(cx + 5.2, cy, cz - 6.6, 0, { shirtColor: 0x38bdf8, role: 'clerk' });
      this._addPottedPlant(cx - 9.8, cy, cz - 8.8);
      this._addPottedPlant(cx + 9.8, cy, cz - 8.8);
      this._addPottedPlant(cx - 9.8, cy, cz + 8.5);
      this._addPottedPlant(cx + 9.8, cy, cz + 8.5);
      this._addInteractMarker(cx, cy, cz - 2.4, 0xf59e0b);
      this.interactables.push({
        x: cx, y: cy, z: cz - 2.4, radius: 3.5,
        label: 'Terminale Trova Lavoro — Offerte, Stipendi Lordo/Netto e Contratti',
        action: { type: 'job_center' }
      });
    } else if (type === 'bank') {
      this._addDesk(cx, cy, cz - 4.5, 11, 1.3, 0x0f172a, true);
      this._addNpc(cx - 3, cy, cz - 6.1, 0, { shirtColor: 0x1e3a8a, role: 'clerk' });
      this._addNpc(cx + 3, cy, cz - 6.1, 0, { shirtColor: 0x1e3a8a, role: 'clerk' });
      const vault = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.4, 20), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.2 }));
      vault.rotation.x = Math.PI / 2;
      vault.position.set(cx, cy + 2.2, cz - 10.6);
      this.interiorGroup.add(vault);
      this._addPottedPlant(cx - 9.6, cy, cz + 7.5);
      this._addPottedPlant(cx + 9.6, cy, cz + 7.5);

      this._addInteractMarker(cx - 3, cy, cz - 2.1, 0x22c55e);
      this.interactables.push({
        x: cx - 3, y: cy, z: cz - 2.1, radius: 2.8,
        label: 'Sportello Bancario — Depositi, Prelievi o Turno Lavoro Banca',
        action: { type: 'bank_counter' }
      });

      this._addInteractMarker(cx + 4.5, cy, cz - 2.1, 0xef4444);
      this.interactables.push({
        x: cx + 4.5, y: cy, z: cz - 2.1, radius: 2.8,
        label: 'Caveau Banca — Avvia Rapina al Caveau (Alto Rischio!)',
        action: { type: 'bank_robbery', building: b }
      });
    } else if (type === 'market' || type === 'emporio') {
      const shelfFrameMat = getLambertMaterial(type === 'emporio' ? 0x78350f : 0x1e293b);
      const prodColors = [0xef4444, 0xf59e0b, 0x22c55e, 0x38bdf8, 0xe879f9];
      for (const sx of [-6.8, 0, 6.8]) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.3, 6.6), shelfFrameMat);
        shelf.position.set(cx + sx, cy + 1.15, cz - 4.4);
        this.interiorGroup.add(shelf);
        this._addSolidBox(cx + sx, cz - 4.4, 1.55, 6.75);

        for (let tier = 0; tier < 3; tier++) {
          const pMat = new THREE.MeshStandardMaterial({ color: prodColors[(Math.abs(Math.round(sx)) + tier) % prodColors.length], roughness: 0.65 });
          for (const side of [-0.74, 0.74]) {
            const prod = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 5.8), pMat);
            prod.position.set(cx + sx + side, cy + 0.55 + tier * 0.65, cz - 4.4);
            this.interiorGroup.add(prod);
          }
        }
      }
      this._addDesk(cx - 4.5, cy, cz + 3.2, 4.2, 1.1, 0x1e293b, true);
      this._addNpc(cx - 4.5, cy, cz + 1.8, 0, { shirtColor: 0x22c55e, role: 'clerk' });
      this._addInteractMarker(cx - 4.5, cy, cz + 5.1, 0x22c55e);
      this.interactables.push({
        x: cx - 4.5, y: cy, z: cz + 5.1, radius: 3.0,
        label: 'Cassa Supermercato — Acquisti, Turno Cassiere o Rapina',
        action: { type: 'market_counter', building: b }
      });
    } else if (type === 'gamedev') {
      for (const dx of [-5.2, 0, 5.2]) {
        this._addDesk(cx + dx, cy, cz - 3.5, 3.0, 1.2, 0x172554, true);
        this._addNpc(cx + dx, cy, cz - 5.0, 0, { shirtColor: 0x38bdf8, role: 'clerk' });
      }
      this._addPottedPlant(cx - 9.8, cy, cz + 7.2);
      this._addPottedPlant(cx + 9.8, cy, cz + 7.2);
      this._addInteractMarker(cx, cy, cz - 1.1, 0x38bdf8);
      this.interactables.push({
        x: cx, y: cy, z: cz - 1.1, radius: 3.4,
        label: 'Postazione Team Sviluppo Videogiochi',
        action: { type: 'gamedev_work' }
      });
    } else if (type === 'depot') {
      this._addDesk(cx, cy, cz - 4, 5, 1.2, 0x365314, true);
      this._addNpc(cx, cy, cz - 5.5, 0, { shirtColor: 0x84cc16, role: 'clerk' });
      this._addInteractMarker(cx, cy, cz - 1.6, 0x84cc16);
      this.interactables.push({
        x: cx, y: cy, z: cz - 1.6, radius: 3.4,
        label: 'Deposito Logistica — Turni sul Campo (Rifiuti/Corriere/Taxi/Polizia/Ambulanza)',
        action: { type: 'field_work' }
      });
    }
  }

  update(dt, liveInfo = null) {
    if (this.elevatorDoors && this.doorAnimating) {
      this.doorOpen = Math.min(1, this.doorOpen + dt * 1.4);
      this.elevatorDoors.doorL.position.x = -0.68 - this.doorOpen * 1.05;
      this.elevatorDoors.doorR.position.x = 0.68 + this.doorOpen * 1.05;
      if (this.doorOpen >= 1) this.doorAnimating = false;
    }
    for (const npc of this.npcs) {
      npc.animate(dt, 0, false, false);
    }
    // 10 Hz Living Room TV CanvasTexture update ONLY when ON & indoors (#201)
    if (this.tvMesh && this.tvOn && this.isIndoors()) {
      this._tvAnimT += dt;
      this._tvTimer += dt;
      if (this._tvTimer >= 0.1) {
        this._tvTimer = 0;
        this._drawTvScreen(liveInfo);
      }
    }
    // Animate Zecca printing rollers when inside Zecca di Stato Lingotto
    if (this.zeccaRollers && this.zeccaRollers.length > 0) {
      for (let i = 0; i < this.zeccaRollers.length; i++) {
        this.zeccaRollers[i].rotation.y += dt * (i % 2 === 0 ? 4.2 : -4.2);
      }
    }
    // Animate Zecca printing rollers when inside Zecca di Stato Lingotto
    if (this.zeccaRollers && this.zeccaRollers.length > 0) {
      for (let i = 0; i < this.zeccaRollers.length; i++) {
        this.zeccaRollers[i].rotation.y += dt * (i % 2 === 0 ? 4.2 : -4.2);
      }
    }
    // Animate shower spray droplets
    if (this.showerSpray && this.showerTimer > 0) {
      this.showerTimer = Math.max(0, this.showerTimer - dt);
      const baseY = this.bounds ? this.bounds.floorY : 180;
      for (const drop of this.showerSpray.children) {
        drop.position.y -= dt * 3.2;
        if (drop.position.y < baseY + 0.25) drop.position.y = baseY + 2.15;
      }
      if (this.showerTimer <= 0) this.showerSpray.visible = false;
    }
  }

  findNearestInteractable(px, pz) {
    let best = null, bestD = Infinity;
    for (const it of this.interactables) {
      const d = Math.hypot(px - it.x, pz - it.z);
      if (d <= it.radius && d < bestD) {
        bestD = d;
        best = it;
      }
    }
    return best;
  }
}
