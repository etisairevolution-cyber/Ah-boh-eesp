import * as THREE from 'three';
import { createHumanoidRig } from './vehicles.js';

function makeFloorTexture(style = 'tile', baseHex = '#2a3444', lineHex = '#1e293b') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  if (style === 'wood') {
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = (y / 32) % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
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
    // Subtle checkerboard sheen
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
    this.furnitureColliders = []; // Solid AABBs so player cannot walk through desks/shelves/beds/sofas
    this.npcs = [];
    this.bounds = null;
    this.elevatorDoors = null;
    this.doorOpen = 1;
    this.doorAnimating = false;

    this._tileFloorTex = makeFloorTexture('tile', '#293548', '#172030');
    this._clinicFloorTex = makeFloorTexture('tile', '#cbd5e1', '#94a3b8');
    this._woodFloorTex = makeFloorTexture('wood', '#5c4028', '#3e2a19');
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
      y: 0,
      z: b.entryZ + 1.6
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
  }

  // Register solid furniture bounding box so player cannot pass through any interior prop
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
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.78, // Matte-satin so Bloom never washes out interior floors
      metalness: 0.06
    });
    const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.78, metalness: 0.05 });
    const trimMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.5, metalness: 0.25 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd, transparent: true, opacity: 0.22, roughness: 0.08, metalness: 0.1
    });

    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), floorMat);
    floor.position.set(cx, cy - 0.2, cz);
    floor.receiveShadow = true;
    this.interiorGroup.add(floor);

    if (!openRoof) {
      const ceil = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), wallMat);
      ceil.position.set(cx, cy + h + 0.2, cz);
      this.interiorGroup.add(ceil);

      // Balanced overhead interior lighting (warm & crisp without overexposing Bloom)
      const lightA = new THREE.PointLight(0xfff6e8, 1.35, 30);
      lightA.position.set(cx - w * 0.2, cy + h - 0.8, cz);
      const lightB = new THREE.PointLight(0xeef6ff, 1.15, 30);
      lightB.position.set(cx + w * 0.2, cy + h - 0.8, cz);
      this.interiorGroup.add(lightA, lightB);

      // Subtle architectural ceiling light bars (below Bloom threshold washout)
      for (const lx of [-w * 0.22, w * 0.22]) {
        const panel = new THREE.Mesh(
          new THREE.BoxGeometry(w * 0.26, 0.08, d * 0.12),
          new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xfff5e0, emissiveIntensity: 0.72 })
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

    // Wall accent trim strip & baseboards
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
      minX: cx - w / 2 + 1.0,
      maxX: cx + w / 2 - 1.0,
      minZ: cz - d / 2 + 1.0,
      maxZ: cz + d / 2 - 1.0,
      y: cy
    };
  }

  _addExitDoorFrame(cx, cy, cz, d) {
    const zDoor = cz + d / 2 - 0.25;
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.5, roughness: 0.4 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.38, roughness: 0.1 });
    const door = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.2, 0.16), glassMat);
    door.position.set(cx, cy + 1.6, zDoor);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.28, 0.3), frameMat);
    topBar.position.set(cx, cy + 3.3, zDoor);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.65, 0.12),
      new THREE.MeshStandardMaterial({ map: this._exitSignTex, emissiveMap: this._exitSignTex, emissive: 0x22c55e, emissiveIntensity: 0.85 })
    );
    sign.position.set(cx, cy + 3.9, zDoor - 0.08);
    this.interiorGroup.add(door, topBar, sign);
  }

  _addPottedPlant(x, y, z) {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.28, 0.62, 10),
      new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.8 })
    );
    pot.position.set(x, y + 0.31, z);
    const bush = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.55, 1),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 })
    );
    bush.position.set(x, y + 0.95, z);
    this.interiorGroup.add(pot, bush);
    this._addSolidBox(x, z, 0.85, 0.85);
  }

  _addInteractMarker(x, y, z, color = 0xf59e0b) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.95, 24),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.06, z);
    this.interiorGroup.add(ring);
  }

  _addDesk(x, y, z, w = 3.2, d = 1.1, color = 0x334155, withMonitor = false) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, 1.05, d),
      new THREE.MeshStandardMaterial({ color, roughness: 0.48, metalness: 0.2 })
    );
    m.position.set(x, y + 0.525, z);
    m.castShadow = true;
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.14, 0.1, d + 0.14),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.3 })
    );
    top.position.set(x, y + 1.08, z);
    this.interiorGroup.add(m, top);

    if (withMonitor) {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.14), new THREE.MeshStandardMaterial({ color: 0x475569 }));
      stand.position.set(x, y + 1.24, z - 0.1);
      const scr = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.58, 0.08),
        new THREE.MeshStandardMaterial({ color: 0x0c4a6e, emissive: 0x38bdf8, emissiveIntensity: 0.75 })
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
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.75, roughness: 0.28 });
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.22 });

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

  _buildRoomForType(b, cx, cy, cz, floor) {
    const type = b.type;

    if (type === 'tower') {
      const isRoof = floor === 30;
      const isPenthouse = floor === 20;
      const isSuite = floor === 10;
      this._buildShell(
        cx, cy, cz,
        22, isRoof ? 2 : 5.5, 22,
        isPenthouse ? 0x1e293b : 0x263247,
        isSuite ? this._woodFloorTex : this._tileFloorTex,
        0x38bdf8,
        isPenthouse || isSuite,
        isRoof
      );

      this._addElevatorCabin(cx, cy, cz - 8.2);
      this._addInteractMarker(cx, cy, cz - 6.0, 0x38bdf8);
      this.interactables.push({
        x: cx, y: cy, z: cz - 6.0, radius: 2.8,
        label: `Pulsantiera Ascensore (Piano attuale: ${floor === 30 ? 'T' : 'P' + floor})`,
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
      } else if (isSuite) {
        const bedBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.7, 4.2), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 }));
        bedBase.position.set(cx + 5.5, cy + 0.35, cz - 2);
        const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.45, 3.9), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 }));
        mattress.position.set(cx + 5.5, cy + 0.85, cz - 2);
        const blanket = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.25, 2.4), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.8 }));
        blanket.position.set(cx + 5.5, cy + 1.05, cz - 1.2);
        this.interiorGroup.add(bedBase, mattress, blanket);
        this._addSolidBox(cx + 5.5, cz - 2, 3.3, 4.3);
        this._addPottedPlant(cx - 7.5, cy, cz - 6.5);
        this._addInteractMarker(cx + 2.8, cy, cz - 2, 0xf59e0b);
        this.interactables.push({
          x: cx + 2.8, y: cy, z: cz - 2, radius: 2.8,
          label: 'Dormi nella Suite (+8 ore, cura 100%)',
          action: { type: 'sleep' }
        });
      } else if (isPenthouse) {
        this._addDesk(cx, cy, cz + 2, 4.5, 1.8, 0x0f172a, false);
        const sofa = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.9, 1.6), new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.7 }));
        sofa.position.set(cx - 5.5, cy + 0.45, cz + 2);
        this.interiorGroup.add(sofa);
        this._addSolidBox(cx - 5.5, cz + 2, 5.3, 1.7);
        this._addPottedPlant(cx + 7.8, cy, cz + 7.5);
      } else if (isRoof) {
        const pad = new THREE.Mesh(
          new THREE.RingGeometry(4.2, 4.9, 32),
          new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
        );
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(cx, cy + 0.08, cz + 2);
        this.interiorGroup.add(pad);
      }
      return;
    }

    const isClinic = (type === 'hospital' || type === 'er');
    const isWood = (type === 'school' || type === 'gunshop');
    const floorTex = isClinic ? this._clinicFloorTex : isWood ? this._woodFloorTex : this._tileFloorTex;
    const wallCol = isClinic ? 0xe2e8f0 : type === 'market' ? 0xdbe7df : 0xd8e0ec;
    const accent = isClinic ? 0x0ea5e9 : type === 'market' ? 0x22c55e : type === 'bank' ? 0x16a34a : 0xf59e0b;

    this._buildShell(cx, cy, cz, 24, 5.4, 22, wallCol, floorTex, accent, false, false);
    this._addExitDoorFrame(cx, cy, cz, 22);

    // Exit door interactable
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
        label: 'Scuola & Università — Lezioni Studente / Esame Insegnante',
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
    } else if (type === 'market') {
      // Multi-tier stocked supermarket aisles with solid colliders
      const shelfFrameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.2 });
      const prodColors = [0xef4444, 0xf59e0b, 0x22c55e, 0x38bdf8, 0xe879f9];
      for (const sx of [-6.8, 0, 6.8]) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.3, 6.6), shelfFrameMat);
        shelf.position.set(cx + sx, cy + 1.15, cz - 4.4);
        this.interiorGroup.add(shelf);
        this._addSolidBox(cx + sx, cz - 4.4, 1.55, 6.75);

        // Colorful stocked product rows on both sides of each aisle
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
        label: 'Deposito Logistica — Turno Raccolta Rifiuti / Pulizie / Corriere',
        action: { type: 'field_work' }
      });
    }
  }

  update(dt) {
    if (this.elevatorDoors && this.doorAnimating) {
      this.doorOpen = Math.min(1, this.doorOpen + dt * 1.4);
      this.elevatorDoors.doorL.position.x = -0.68 - this.doorOpen * 1.05;
      this.elevatorDoors.doorR.position.x = 0.68 + this.doorOpen * 1.05;
      if (this.doorOpen >= 1) this.doorAnimating = false;
    }
    for (const npc of this.npcs) {
      npc.animate(dt, 0, false, false);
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
