import * as THREE from 'three';
import { createHumanoidRig } from './vehicles.js';

export class InteriorSystem {
  constructor(scene, world, sound) {
    this.scene = scene;
    this.world = world;
    this.sound = sound;

    this.activeBuilding = null;
    this.activeFloor = 0; // For elevators: 0 (P0 Hall), 10 (P10 Suite), 20 (P20 Attico), 30 (T Tetto)
    this.interiorGroup = new THREE.Group();
    this.scene.add(this.interiorGroup);

    this.interactables = []; // { x, y, z, radius, label, action }
    this.npcs = [];
    this.bounds = null;
    this.elevatorDoors = null;
    this.doorOpen = 1;
    this.doorAnimating = false;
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
    // Real altitude for panoramic tower floors!
    let baseY = 0;
    if (building.type === 'tower') {
      if (floor === 10) baseY = 34;
      else if (floor === 20) baseY = 68;
      else if (floor === 30) baseY = Math.max(38, building.h + 1);
      else baseY = 0.2;
    } else {
      // Dedicated clean interior deck positioned directly above/inside building footprint at y=180
      // so outdoor world never clips while windows show sky & weather
      baseY = 180;
    }

    this._buildRoomForType(building, bx, baseY, bz, floor);
    this.sound?.playElevatorDing();

    // Return spawn point inside the room
    return {
      x: bx,
      y: baseY,
      z: bz + 7.5
    };
  }

  exitBuilding() {
    if (!this.activeBuilding) return null;
    const b = this.activeBuilding;
    this.clearInterior();
    return {
      x: b.entryX,
      y: 0,
      z: b.entryZ + 1.5
    };
  }

  clearInterior() {
    while (this.interiorGroup.children.length > 0) {
      this.interiorGroup.remove(this.interiorGroup.children[0]);
    }
    this.interactables = [];
    this.npcs = [];
    this.activeBuilding = null;
    this.bounds = null;
    this.elevatorDoors = null;
  }

  _buildShell(cx, cy, cz, w, h, d, wallColor, floorColor, panoramicGlass = false, openRoof = false) {
    const floorMat = new THREE.MeshStandardMaterial({ color: floorColor, roughness: 0.42, metalness: 0.12 });
    const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.65 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd, transparent: true, opacity: 0.22, roughness: 0.06, metalness: 0.1
    });

    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), floorMat);
    floor.position.set(cx, cy - 0.2, cz);
    floor.receiveShadow = true;
    this.interiorGroup.add(floor);

    if (!openRoof) {
      const ceil = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), wallMat);
      ceil.position.set(cx, cy + h + 0.2, cz);
      this.interiorGroup.add(ceil);

      // Warm overhead interior lighting
      const light = new THREE.PointLight(0xfff5e4, 2.2, 34);
      light.position.set(cx, cy + h - 0.6, cz);
      this.interiorGroup.add(light);

      // Glowing ceiling panel
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.45, 0.12, d * 0.25),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3d6, emissiveIntensity: 1.8 })
      );
      panel.position.set(cx, cy + h - 0.08, cz);
      this.interiorGroup.add(panel);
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

    this.bounds = {
      minX: cx - w / 2 + 1.1,
      maxX: cx + w / 2 - 1.1,
      minZ: cz - d / 2 + 1.1,
      maxZ: cz + d / 2 - 1.1,
      y: cy
    };
  }

  _addInteractMarker(x, y, z, color = 0xf59e0b) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.95, 22),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.08, z);
    this.interiorGroup.add(ring);
  }

  _addDesk(x, y, z, w = 3.2, d = 1.1, color = 0x334155) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, 1.05, d),
      new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.2 })
    );
    m.position.set(x, y + 0.525, z);
    m.castShadow = true;
    this.interiorGroup.add(m);
  }

  _addNpc(x, y, z, rotY, opts) {
    const rig = createHumanoidRig(opts);
    rig.root.position.set(x, y, z);
    rig.root.rotation.y = rotY;
    this.interiorGroup.add(rig.root);
    this.npcs.push(rig);
    return rig;
  }

  _addElevatorCabin(cx, cy, cz) {
    const cab = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.25 });
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.2 });

    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.6, 2.8), steelMat);
    frame.position.set(0, 1.8, -1.6);
    const doorL = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.1, 0.14), doorMat);
    doorL.position.set(-1.35, 1.55, -0.15);
    const doorR = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.1, 0.14), doorMat);
    doorR.position.set(1.35, 1.55, -0.15);

    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.7, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x38bdf8, emissiveIntensity: 1.6 })
    );
    panel.position.set(2.1, 1.5, -0.1);

    cab.add(frame, doorL, doorR, panel);
    cab.position.set(cx, cy, cz);
    this.interiorGroup.add(cab);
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
        isRoof ? 0x334155 : (isPenthouse ? 0x0f172a : 0x1e293b),
        isPenthouse || isSuite,
        isRoof
      );

      // Working 3D Elevator at North wall
      this._addElevatorCabin(cx, cy, cz - 8.2);
      this._addInteractMarker(cx, cy, cz - 6.2, 0x38bdf8);
      this.interactables.push({
        x: cx, y: cy, z: cz - 6.2, radius: 2.8,
        label: `Pulsantiera Ascensore (Piano attuale: ${floor === 30 ? 'T' : 'P' + floor})`,
        action: { type: 'elevator', building: b }
      });

      if (floor === 0) {
        // Lobby reception + Street Exit
        this._addDesk(cx - 5.5, cy, cz - 2, 4.2, 1.1, 0x0f172a);
        this._addNpc(cx - 5.5, cy, cz - 3.4, 0, { shirtColor: 0x1e40af, role: 'clerk' });
        this._addInteractMarker(cx, cy, cz + 9.0, 0x22c55e);
        this.interactables.push({
          x: cx, y: cy, z: cz + 9.0, radius: 2.8,
          label: `Esci su strada da ${b.name}`,
          action: { type: 'exit' }
        });
      } else if (isSuite) {
        // P10 Suite with Bed to sleep +8h & heal
        const bedBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.7, 4.2), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 }));
        bedBase.position.set(cx + 5.5, cy + 0.35, cz - 2);
        const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.45, 3.9), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 }));
        mattress.position.set(cx + 5.5, cy + 0.85, cz - 2);
        const blanket = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.25, 2.4), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.8 }));
        blanket.position.set(cx + 5.5, cy + 1.05, cz - 1.2);
        this.interiorGroup.add(bedBase, mattress, blanket);
        this._addInteractMarker(cx + 3.2, cy, cz - 2, 0xf59e0b);
        this.interactables.push({
          x: cx + 3.2, y: cy, z: cz - 2, radius: 2.8,
          label: 'Dormi nella Suite (+8 ore, cura 100%)',
          action: { type: 'sleep' }
        });
      } else if (isPenthouse) {
        // P20 Panoramic Penthouse lounge with real glass walls overlooking the city & live weather
        this._addDesk(cx, cy, cz + 2, 4.5, 1.8, 0x0f172a);
        const sofa = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.9, 1.6), new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.7 }));
        sofa.position.set(cx - 5.5, cy + 0.45, cz + 2);
        this.interiorGroup.add(sofa);
      } else if (isRoof) {
        // T Rooftop helipad H circle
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

    // Standard enterable interiors
    this._buildShell(cx, cy, cz, 24, 5.4, 22, 0xe2e8f0, 0x1e293b, false, false);

    // Exit door at South wall
    this._addInteractMarker(cx, cy, cz + 9.2, 0x22c55e);
    this.interactables.push({
      x: cx, y: cy, z: cz + 9.2, radius: 2.6,
      label: `Esci da ${b.name}`,
      action: { type: 'exit' }
    });

    if (type === 'hospital' || type === 'er') {
      // Reception, waiting benches, triage desk, operating room table, ECG monitors, beds, staff
      this._addDesk(cx - 6, cy, cz + 3, 4.5, 1.1, 0x0284c7); // Reception
      this._addNpc(cx - 6, cy, cz + 1.6, 0, { shirtColor: 0x38bdf8, pantsColor: 0xffffff, role: 'nurse' });

      // Waiting chairs
      for (let i = 0; i < 3; i++) {
        const chair = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 1.0), new THREE.MeshStandardMaterial({ color: 0x3b82f6 }));
        chair.position.set(cx + 6.5, cy + 0.42, cz + 5 - i * 2.2);
        this.interiorGroup.add(chair);
      }

      // Operating table + surgical lamp + ECG monitor
      const opTable = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.95, 3.0), new THREE.MeshStandardMaterial({ color: 0x14b8a6, metalness: 0.4, roughness: 0.3 }));
      opTable.position.set(cx - 5.5, cy + 0.48, cz - 5.5);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.6, 0.25, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x93c5fd, emissiveIntensity: 2.4 }));
      lamp.position.set(cx - 5.5, cy + 3.4, cz - 5.5);
      const ecg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.2), new THREE.MeshStandardMaterial({ color: 0x064e3b, emissive: 0x22c55e, emissiveIntensity: 1.8 }));
      ecg.position.set(cx - 3.6, cy + 1.6, cz - 5.5);
      this.interiorGroup.add(opTable, lamp, ecg);

      // Hospital beds & patient/doctor rigs
      for (const bxOff of [2.5, 7.2]) {
        const bed = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 2.8), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
        bed.position.set(cx + bxOff, cy + 0.4, cz - 5.5);
        this.interiorGroup.add(bed);
      }
      this._addNpc(cx - 7.5, cy, cz - 5.5, Math.PI / 2, { shirtColor: 0xffffff, pantsColor: 0x0284c7, role: 'doctor' });
      this._addNpc(cx + 0.6, cy, cz - 5.5, -Math.PI / 2, { shirtColor: 0x0ea5e9, pantsColor: 0x0ea5e9, role: 'nurse' });
      this._addNpc(cx + 5.2, cy, cz - 5.2, 0, { shirtColor: 0x94a3b8, pantsColor: 0x64748b, role: 'patient' });

      // Interactables: Paid ER Cure + Medical Career Shift
      this._addInteractMarker(cx - 6, cy, cz + 4.8, 0xef4444);
      this.interactables.push({
        x: cx - 6, y: cy, z: cz + 4.8, radius: 2.8,
        label: 'Reception Pronto Soccorso — Cure Mediche (€120)',
        action: { type: 'er_cure', building: b }
      });

      this._addInteractMarker(cx, cy, cz - 3.0, 0x38bdf8);
      this.interactables.push({
        x: cx, y: cy, z: cz - 3.0, radius: 3.2,
        label: 'Reparto Sanitario — Turno Infermiere / Dottore Specialista',
        action: { type: 'medical_shift', building: b }
      });
    } else if (type === 'gunshop') {
      this._addDesk(cx, cy, cz - 3.5, 10, 1.3, 0x27272a);
      // 3D displayed weapons on counter
      const gunMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.85, roughness: 0.25 });
      for (const gx of [-3, 0, 3]) {
        const gMesh = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 0.18), gunMat);
        gMesh.position.set(cx + gx, cy + 1.25, cz - 3.5);
        this.interiorGroup.add(gMesh);
      }
      this._addNpc(cx, cy, cz - 5.2, 0, { shirtColor: 0x3f3f46, role: 'clerk' });
      this._addInteractMarker(cx, cy, cz - 1.5, 0xf97316);
      this.interactables.push({
        x: cx, y: cy, z: cz - 1.5, radius: 3.0,
        label: 'Bancone Armeria — Acquista Armi, Munizioni e Giubbotto',
        action: { type: 'gunshop' }
      });
    } else if (type === 'mall') {
      // Mall atrium: Gun Shop counter on West, Clothing Store on East
      this._addDesk(cx - 6.5, cy, cz - 3.5, 5.5, 1.2, 0x27272a);
      this._addNpc(cx - 6.5, cy, cz - 5.0, 0, { shirtColor: 0x3f3f46, role: 'clerk' });
      this._addInteractMarker(cx - 6.5, cy, cz - 1.6, 0xf97316);
      this.interactables.push({
        x: cx - 6.5, y: cy, z: cz - 1.6, radius: 2.8,
        label: 'Armeria del Centro Commerciale',
        action: { type: 'gunshop' }
      });

      this._addDesk(cx + 6.5, cy, cz - 3.5, 5.5, 1.2, 0x4c1d95);
      this._addNpc(cx + 6.5, cy, cz - 5.0, 0, { shirtColor: 0xe879f9, role: 'clerk' });
      this._addInteractMarker(cx + 6.5, cy, cz - 1.6, 0xe879f9);
      this.interactables.push({
        x: cx + 6.5, y: cy, z: cz - 1.6, radius: 2.8,
        label: 'Negozio Abbigliamento — Cambia Stile e Completo',
        action: { type: 'clothing' }
      });
    } else if (type === 'school') {
      // Classroom desks, teacher's desk, green chalkboard
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(8, 2.6, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85 })
      );
      board.position.set(cx, cy + 2.5, cz - 10.6);
      this.interiorGroup.add(board);

      this._addDesk(cx, cy, cz - 6.8, 3.6, 1.1, 0x78350f);
      this._addNpc(cx, cy, cz - 8.2, 0, { shirtColor: 0x451a03, role: 'teacher' });

      for (let r = 0; r < 2; r++) {
        for (let col = -1; col <= 1; col++) {
          this._addDesk(cx + col * 5.2, cy, cz - 1.2 + r * 3.8, 2.4, 1.0, 0x92400e);
          this._addNpc(cx + col * 5.2, cy, cz + 0.1 + r * 3.8, Math.PI, { shirtColor: 0x2563eb, role: 'student' });
        }
      }
      this._addInteractMarker(cx, cy, cz - 5.0, 0xfbbf24);
      this.interactables.push({
        x: cx, y: cy, z: cz - 5.0, radius: 3.4,
        label: 'Scuola & Università — Lezioni Studente / Esame Insegnante',
        action: { type: 'school' }
      });
    } else if (type === 'jobs') {
      this._addDesk(cx - 5, cy, cz - 5, 4.5, 1.1, 0x1e293b);
      this._addDesk(cx + 5, cy, cz - 5, 4.5, 1.1, 0x1e293b);
      this._addNpc(cx - 5, cy, cz - 6.6, 0, { shirtColor: 0xf59e0b, role: 'clerk' });
      this._addNpc(cx + 5, cy, cz - 6.6, 0, { shirtColor: 0x38bdf8, role: 'clerk' });
      this._addInteractMarker(cx, cy, cz - 2.4, 0xf59e0b);
      this.interactables.push({
        x: cx, y: cy, z: cz - 2.4, radius: 3.5,
        label: 'Terminale Trova Lavoro — Offerte, Stipendi Lordo/Netto e Contratti',
        action: { type: 'job_center' }
      });
    } else if (type === 'bank') {
      this._addDesk(cx, cy, cz - 4.5, 11, 1.3, 0x0f172a);
      this._addNpc(cx - 3, cy, cz - 6.1, 0, { shirtColor: 0x1e3a8a, role: 'clerk' });
      this._addNpc(cx + 3, cy, cz - 6.1, 0, { shirtColor: 0x1e3a8a, role: 'clerk' });
      // Vault door at back
      const vault = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 0.4, 20), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.2 }));
      vault.rotation.x = Math.PI / 2;
      vault.position.set(cx, cy + 2.2, cz - 10.6);
      this.interiorGroup.add(vault);

      this._addInteractMarker(cx - 3, cy, cz - 2.2, 0x22c55e);
      this.interactables.push({
        x: cx - 3, y: cy, z: cz - 2.2, radius: 2.8,
        label: 'Sportello Bancario — Depositi, Prelievi o Turno Lavoro Banca',
        action: { type: 'bank_counter' }
      });

      this._addInteractMarker(cx + 4.5, cy, cz - 2.2, 0xef4444);
      this.interactables.push({
        x: cx + 4.5, y: cy, z: cz - 2.2, radius: 2.8,
        label: 'Caveau Banca — Avvia Rapina al Caveau (Alto Rischio!)',
        action: { type: 'bank_robbery', building: b }
      });
    } else if (type === 'market') {
      for (const sx of [-6.5, 0, 6.5]) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.4, 7.0), new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.6 }));
        shelf.position.set(cx + sx, cy + 1.2, cz - 4.5);
        this.interiorGroup.add(shelf);
      }
      this._addDesk(cx - 4.5, cy, cz + 3.2, 4.2, 1.1, 0x1e293b);
      this._addNpc(cx - 4.5, cy, cz + 1.8, 0, { shirtColor: 0x22c55e, role: 'clerk' });
      this._addInteractMarker(cx - 4.5, cy, cz + 5.0, 0x22c55e);
      this.interactables.push({
        x: cx - 4.5, y: cy, z: cz + 5.0, radius: 3.0,
        label: 'Cassa Supermercato — Acquisti, Turno Cassiere o Rapina',
        action: { type: 'market_counter', building: b }
      });
    } else if (type === 'gamedev') {
      for (const dx of [-5, 0, 5]) {
        this._addDesk(cx + dx, cy, cz - 3.5, 3.0, 1.2, 0x172554);
        const mon = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 0.1), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x38bdf8, emissiveIntensity: 1.5 }));
        mon.position.set(cx + dx, cy + 1.5, cz - 3.5);
        this.interiorGroup.add(mon);
        this._addNpc(cx + dx, cy, cz - 5.0, 0, { shirtColor: 0x38bdf8, role: 'clerk' });
      }
      this._addInteractMarker(cx, cy, cz - 1.2, 0x38bdf8);
      this.interactables.push({
        x: cx, y: cy, z: cz - 1.2, radius: 3.4,
        label: 'Postazione Team Sviluppo Videogiochi',
        action: { type: 'gamedev_work' }
      });
    } else if (type === 'depot') {
      this._addDesk(cx, cy, cz - 4, 5, 1.2, 0x365314);
      this._addNpc(cx, cy, cz - 5.5, 0, { shirtColor: 0x84cc16, role: 'clerk' });
      this._addInteractMarker(cx, cy, cz - 1.8, 0x84cc16);
      this.interactables.push({
        x: cx, y: cy, z: cz - 1.8, radius: 3.4,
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
