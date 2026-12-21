import * as THREE from 'three';
import { createHumanoidRig } from './vehicles.js';

// Walkable 3D Commercial Airliner Cabin + Timed 2:00 Guided Island Tour (#214, #215)
// Features: DoubleSide fuselage shell, 1.4m aisle, 6 rows (1A-6D) with tray tables & overhead bins,
// illuminated seatbelt sign, 4 seated NPC passengers, snack/drink cart, rear working lavatory (sink + WC),
// animated Flight Attendant walking the aisle & pointing out landmarks with live Italian subtitles + TTS.

const TOUR_SEGMENTS = [
  {
    start: 0, end: 20, side: 'center', targetZ: -3.5,
    title: 'Decollo dall\'Aeroporto Costiero',
    text: 'Benvenuti a bordo del Volo Tour Metropoli! Allacciate le cinture per il decollo: ammirate la pista e il grande Hangar Principale.'
  },
  {
    start: 20, end: 50, side: 'left', targetZ: -1.5,
    title: 'Skyline di Metropoli — Finestrino Sinistro',
    text: 'Guardate dal finestrino a sinistra: ecco lo skyline di Metropoli con le torri Horizon Corp, l\'Ospedale Centrale e la Galleria.'
  },
  {
    start: 50, end: 80, side: 'right', targetZ: 1.5,
    title: 'Viadotto A4 & Pietralta — Finestrino Destro',
    text: 'Ora guardate a destra: l\'Autostrada A4 a quattro corsie attraversa il canyon verso le case in pietra e il belvedere di Pietralta.'
  },
  {
    start: 80, end: 105, side: 'left', targetZ: 4.0,
    title: 'Costa di Valverde, Lido & Faro — Finestrino Sinistro',
    text: 'A sinistra splende il mare di Valverde: riconoscete gli ombrelloni del Lido, il pontile dei motoscafi e il Faro Costiero sul promontorio.'
  },
  {
    start: 105, end: 120, side: 'center', targetZ: -5.0,
    title: 'Avvicinamento & Atterraggio',
    text: 'Stiamo completando il circuito panoramico dell\'isola. Preparatevi all\'atterraggio all\'Aeroporto Costiero: grazie per aver volato con noi!'
  }
];

export class TourFlightController {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.group = new THREE.Group();
    this.game.scene.add(this.group);

    this.origin = { x: 0, y: 260, z: 480 };
    this.bounds = null;
    this.colliders = [];
    this.interactables = [];
    this.attendant = null;
    this.passengers = [];
    this.seatbeltMesh = null;
    this.lavDoor = null;
    this.lavDoorOpen = false;
    this.lavDoorAnim = 0;

    this.elapsed = 0;
    this.duration = 120;
    this.lastSegIdx = -1;
    this.seated = false;
    this.seatPos = { x: -1.45, z: -1.5 };
    this.readingLightOn = false;
    this.readingLight = null;
    this.windowClouds = [];

    this._subEl = document.getElementById('tour-subtitles');
  }

  canAffordAndStart() {
    const g = this.game;
    let paidVia = 'Contanti';
    if (g.state.cashEur >= 50) {
      g.state.cashEur -= 50;
    } else if (g.state.bankBalanceEur >= 50) {
      g.state.bankBalanceEur -= 50;
      g.logTransaction('-€50 Biglietto Volo Tour Isola (Carta Banca)');
      paidVia = 'Carta Banca';
    } else {
      g.ui.showToast('Biglietto Volo Tour €50: fondi insufficienti (contanti o banca).');
      return false;
    }
    g.sound.playCashRegister();
    g.ui.showToast(`Imbarco Volo Tour confermato (-€50 • ${paidVia})!`);
    this.start();
    return true;
  }

  start() {
    this.cleanup();
    // Leave terminal interior cleanly if inside
    if (this.game.interiors.isIndoors()) {
      this.game.interiors.clearInterior();
    }

    this.active = true;
    this.elapsed = 0;
    this.lastSegIdx = -1;
    this.seated = false;
    this.lavDoorOpen = false;
    this.lavDoorAnim = 0;
    this.readingLightOn = false;

    this._buildCabin();

    // Place player in the front aisle
    const o = this.origin;
    this.game.player.x = o.x;
    this.game.player.y = o.y;
    this.game.player.z = o.z - 5.2;
    this.game.player.yaw = 0;
    this.game.player.vy = 0;
    this.game.cameraYaw = 0;
    this.game.cameraPitch = 0.14;
    this.game._snapCameraToPlayer?.();

    this._showSubtitleUI(true);
    this._triggerSegment(0);
    this.game.syncCloudNow();
  }

  skipToLanding() {
    if (!this.active) return;
    this.elapsed = 114;
    if (this.lastSegIdx < 4) this._triggerSegment(4);
    this.game.ui.showToast('Avvicinamento finale all\'Aeroporto Costiero...');
  }

  finish() {
    if (!this.active) return;
    this.active = false;
    this.game.sound.stopSpeech();
    this._showSubtitleUI(false);
    this.cleanup();

    // Disembark outside Airport Terminal apron
    const term = this.game.world.buildings.find(b => b.id === 'coast_airport_terminal');
    if (term) {
      this.game.player.x = term.entryX;
      this.game.player.z = term.entryZ + 2;
      this.game.player.y = this.game.world.getSurfaceHeight(term.entryX, term.entryZ + 2);
    } else {
      this.game.player.x = -148;
      this.game.player.y = 0.06;
      this.game.player.z = 495;
    }
    this.game.player.vy = 0;
    this.game._snapCameraToPlayer?.();
    this.game.weather.advanceMinutes(25);
    this.game.sound.playElevatorDing();
    this.game.ui.showToast('Atterraggio completato! Benvenuto all\'Aeroporto Costiero.');
    this.game.syncCloudNow();
  }

  cleanup() {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.colliders = [];
    this.interactables = [];
    this.passengers = [];
    this.windowClouds = [];
    this.attendant = null;
    this.bounds = null;
    this.seatbeltMesh = null;
    this.lavDoor = null;
    this.readingLight = null;
  }

  _addCollider(cx, cz, w, d) {
    this.colliders.push({
      minX: cx - w / 2, maxX: cx + w / 2,
      minZ: cz - d / 2, maxZ: cz + d / 2
    });
  }

  _buildCabin() {
    const o = this.origin;
    const W = 4.8;   // Cabin width (seats left + 1.4m aisle + seats right)
    const H = 2.95;  // Cabin height
    const L = 19.6;  // Cabin length (-9.8 to +9.8)

    const shellMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65, metalness: 0.08, side: THREE.DoubleSide });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.85, metalness: 0.04, side: THREE.DoubleSide });
    const aisleMat = new THREE.MeshStandardMaterial({ color: 0x0f2544, roughness: 0.9, side: THREE.DoubleSide });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.72, side: THREE.DoubleSide });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.25, side: THREE.DoubleSide });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.28, roughness: 0.08, side: THREE.DoubleSide });

    // Opaque exterior fuselage backup box so camera never sees void gaps
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 0.3, L + 0.6), floorMat);
    floor.position.set(o.x, o.y - 0.15, o.z);
    const aisleStrip = new THREE.Mesh(new THREE.PlaneGeometry(1.4, L - 1.2), aisleMat);
    aisleStrip.rotation.x = -Math.PI / 2;
    aisleStrip.position.set(o.x, o.y + 0.02, o.z);

    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 0.3, L + 0.6), shellMat);
    ceiling.position.set(o.x, o.y + H + 0.15, o.z);

    // Front & rear bulkheads
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, H + 0.4, 0.3), shellMat);
    frontWall.position.set(o.x, o.y + H / 2, o.z - L / 2);
    const rearWall = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, H + 0.4, 0.3), shellMat);
    rearWall.position.set(o.x, o.y + H / 2, o.z + L / 2);
    this.group.add(floor, aisleStrip, ceiling, frontWall, rearWall);

    // Side cabin walls with real transparent window strips (lower + upper solid wall, middle window frames)
    for (const side of [-1, 1]) {
      const wx = o.x + side * (W / 2);
      const lowWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.05, L), shellMat);
      lowWall.position.set(wx, o.y + 0.525, o.z);
      const topWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.9, L), shellMat);
      topWall.position.set(wx, o.y + 2.5, o.z);
      const winGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, L - 2.2), glassMat);
      winGlass.position.set(wx, o.y + 1.55, o.z);
      this.group.add(lowWall, topWall, winGlass);

      // Vertical window mullions between rows
      for (let z = -L / 2 + 1.2; z <= L / 2 - 1.2; z += 2.15) {
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.05, 0.55), shellMat);
        mullion.position.set(wx, o.y + 1.55, o.z + z);
        this.group.add(mullion);
      }

      // Overhead luggage bins
      const bin = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.55, L - 3.0), shellMat);
      bin.position.set(o.x + side * (W / 2 - 0.62), o.y + H - 0.42, o.z - 0.4);
      this.group.add(bin);
    }

    // Cabin interior lighting
    const lightFront = new THREE.PointLight(0xfff7ed, 1.45, 20);
    lightFront.position.set(o.x, o.y + H - 0.35, o.z - 4.0);
    const lightRear = new THREE.PointLight(0xe0f2fe, 1.35, 20);
    lightRear.position.set(o.x, o.y + H - 0.35, o.z + 4.0);
    this.group.add(lightFront, lightRear);

    // Seatbelt illuminated sign above front bulkhead
    this.seatbeltMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 0.28, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.2 })
    );
    this.seatbeltMesh.position.set(o.x, o.y + H - 0.45, o.z - L / 2 + 0.22);
    this.group.add(this.seatbeltMesh);

    // Reading light above player's reserved seat (Row 2A)
    this.readingLight = new THREE.PointLight(0xfef08a, 0.0, 5.5);
    this.readingLight.position.set(o.x - 1.5, o.y + 2.25, o.z - 2.3);
    this.group.add(this.readingLight);

    // 6 Rows of passenger seats (1A-6D) — left side (-1.55) & right side (+1.55) leaving 1.4m aisle (-0.7..+0.7)
    const passengerSlots = [
      { row: 0, side: 1, shirt: 0x0ea5e9 },
      { row: 2, side: -1, shirt: 0xec4899 },
      { row: 3, side: 1, shirt: 0x22c55e },
      { row: 4, side: -1, shirt: 0xf59e0b }
    ];

    for (let r = 0; r < 6; r++) {
      const rz = o.z - 4.4 + r * 1.95;
      for (const side of [-1, 1]) {
        const sx = o.x + side * 1.52;
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.45, 0.72), seatMat);
        base.position.set(sx, o.y + 0.28, rz);
        const back = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.05, 0.2), seatMat);
        back.position.set(sx, o.y + 0.85, rz + 0.28);
        const tray = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.34), trimMat);
        tray.position.set(sx, o.y + 0.76, rz - 0.36);
        this.group.add(base, back, tray);
        this._addCollider(sx, rz, 1.48, 0.82);

        const pSlot = passengerSlots.find(p => p.row === r && p.side === side);
        if (pSlot) {
          const rig = createHumanoidRig({ shirtColor: pSlot.shirt, pantsColor: 0x1e293b, role: 'civilian' });
          rig.root.position.set(sx + side * 0.22, o.y + 0.08, rz - 0.05);
          rig.root.rotation.y = Math.PI; // facing forward
          this.group.add(rig.root);
          this.passengers.push(rig);
        }
      }
    }

    // Player's reserved window seat interactable (Row 2A)
    this.seatPos = { x: o.x - 1.35, z: o.z - 2.45 };
    this.interactables.push({
      x: o.x - 0.55, y: o.y, z: o.z - 2.45, radius: 1.9,
      label: 'Posto 2A Finestrino (Siediti / Alzati + Luce Lettura)',
      action: { type: 'tour_seat' }
    });

    // Snack & Drink Service Cart at front galley
    const cart = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.98, 1.15), trimMat);
    cart.position.set(o.x + 1.45, o.y + 0.49, o.z - 7.3);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.16, 8), new THREE.MeshStandardMaterial({ color: 0xfbbf24 }));
    cup.position.set(o.x + 1.45, o.y + 1.06, o.z - 7.3);
    this.group.add(cart, cup);
    this._addCollider(o.x + 1.45, o.z - 7.3, 0.75, 1.25);
    this.interactables.push({
      x: o.x + 0.5, y: o.y, z: o.z - 7.3, radius: 2.1,
      label: 'Carrello Snack & Bevande (+25 Energia, +15 Salute)',
      action: { type: 'tour_snack' }
    });

    // Front Boarding Door (Early disembark / skip)
    const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 1.35), trimMat);
    doorMesh.position.set(o.x - W / 2 + 0.14, o.y + 1.1, o.z - 7.8);
    this.group.add(doorMesh);
    this.interactables.push({
      x: o.x - 0.7, y: o.y, z: o.z - 7.8, radius: 2.1,
      label: 'Portellone Imbarco — Salta all\'Atterraggio',
      action: { type: 'tour_skip' }
    });

    // Rear Enclosed Lavatory (z = +6.4 .. +9.6) with sliding door, working sink & WC
    const lavWallZ = o.z + 6.4;
    const lavWallL = new THREE.Mesh(new THREE.BoxGeometry(1.6, H, 0.2), shellMat);
    lavWallL.position.set(o.x - 1.6, o.y + H / 2, lavWallZ);
    const lavWallR = new THREE.Mesh(new THREE.BoxGeometry(1.6, H, 0.2), shellMat);
    lavWallR.position.set(o.x + 1.6, o.y + H / 2, lavWallZ);
    this.lavDoor = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.3, 0.12), trimMat);
    this.lavDoor.position.set(o.x, o.y + 1.15, lavWallZ);
    this.group.add(lavWallL, lavWallR, this.lavDoor);
    this._addCollider(o.x - 1.6, lavWallZ, 1.65, 0.26);
    this._addCollider(o.x + 1.6, lavWallZ, 1.65, 0.26);

    // Lavatory Sink & Mirror (left) + WC (right)
    const sink = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.85, 0.65), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 }));
    sink.position.set(o.x - 1.55, o.y + 0.42, o.z + 8.2);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.8, 0.6), new THREE.MeshStandardMaterial({ color: 0xbae6fd, metalness: 0.85, roughness: 0.12 }));
    mirror.position.set(o.x - 2.15, o.y + 1.45, o.z + 8.2);
    const wc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.52, 12), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
    wc.position.set(o.x + 1.45, o.y + 0.26, o.z + 8.3);
    this.group.add(sink, mirror, wc);
    this._addCollider(o.x - 1.55, o.z + 8.2, 0.8, 0.7);
    this._addCollider(o.x + 1.45, o.z + 8.3, 0.7, 0.7);

    this.interactables.push({
      x: o.x, y: o.y, z: lavWallZ - 0.6, radius: 2.0,
      label: 'Porta Bagno Cabina (Apri / Chiudi)',
      action: { type: 'tour_lav_door' }
    });
    this.interactables.push({
      x: o.x - 0.6, y: o.y, z: o.z + 8.1, radius: 1.9,
      label: 'Lavandino Cabina (+10 Energia)',
      action: { type: 'tour_sink' }
    });
    this.interactables.push({
      x: o.x + 0.6, y: o.y, z: o.z + 8.2, radius: 1.9,
      label: 'WC Cabina (Usa e Sciacqua)',
      action: { type: 'tour_wc' }
    });

    // Animated Flight Attendant NPC walking the aisle & pointing out windows
    this.attendant = createHumanoidRig({ shirtColor: 0x1e40af, pantsColor: 0x0f172a, role: 'attendant' });
    this.attendant.root.position.set(o.x, o.y, o.z - 3.2);
    this.group.add(this.attendant.root);

    // Passing exterior clouds outside cabin windows to convey flying motion
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.95 });
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const cl = new THREE.Mesh(new THREE.DodecahedronGeometry(3.2 + (i % 3) * 1.4, 1), cloudMat);
      cl.scale.set(1.5, 0.55, 1.8);
      cl.position.set(o.x + side * (12 + (i % 4) * 5), o.y + (i % 3 - 1) * 2.5, o.z - 35 + i * 7);
      this.group.add(cl);
      this.windowClouds.push(cl);
    }

    this.bounds = {
      minX: o.x - W / 2 + 0.55,
      maxX: o.x + W / 2 - 0.55,
      minZ: o.z - L / 2 + 0.65,
      maxZ: o.z + L / 2 - 0.65,
      floorY: o.y,
      ceilY: o.y + H,
      y: o.y
    };
  }

  resolveCollision(x, z, radius = 0.42) {
    if (!this.bounds) return { x, z, hit: false };
    const b = this.bounds;
    let rx = THREE.MathUtils.clamp(x, b.minX, b.maxX);
    let rz = THREE.MathUtils.clamp(z, b.minZ, b.maxZ);
    let hit = (rx !== x || rz !== z);

    // Closed lavatory door blocks passage past z = o.z + 6.0
    const lavZ = this.origin.z + 6.4;
    if (!this.lavDoorOpen && rz > lavZ - radius - 0.12 && z <= lavZ) {
      rz = lavZ - radius - 0.12;
      hit = true;
    }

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
    return {
      x: THREE.MathUtils.clamp(rx, b.minX, b.maxX),
      z: THREE.MathUtils.clamp(rz, b.minZ, b.maxZ),
      hit
    };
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

  handleAction(action) {
    const g = this.game;
    if (action.type === 'tour_seat') {
      this.seated = !this.seated;
      this.readingLightOn = this.seated;
      if (this.readingLight) this.readingLight.intensity = this.readingLightOn ? 1.4 : 0.0;
      if (this.seated) {
        g.player.x = this.seatPos.x;
        g.player.y = this.origin.y + 0.2;
        g.player.z = this.seatPos.z;
        g.player.yaw = Math.PI;
        g.ui.showToast('Seduto al posto 2A Finestrino (luce lettura accesa).');
      } else {
        g.player.x = this.origin.x;
        g.player.y = this.origin.y;
        g.player.z = this.seatPos.z;
        g.ui.showToast('Ti sei alzato nel corridoio della cabina.');
      }
    } else if (action.type === 'tour_snack') {
      g.state.energy = Math.min(100, (g.state.energy ?? 100) + 25);
      g.state.health = Math.min(100, g.state.health + 15);
      g.sound.playCashRegister();
      g.ui.showToast('Snack & bevanda di bordo: +25 Energia, +15 Salute!');
    } else if (action.type === 'tour_lav_door') {
      this.lavDoorOpen = !this.lavDoorOpen;
      g.sound.playBeep(this.lavDoorOpen ? 720 : 480, 0.07, 0.1);
      g.ui.showToast(this.lavDoorOpen ? 'Porta bagno cabina aperta.' : 'Porta bagno cabina chiusa.');
    } else if (action.type === 'tour_sink') {
      g.state.energy = Math.min(100, (g.state.energy ?? 100) + 10);
      g.sound.playWaterSplash();
      g.ui.showToast('Viso rinfrescato al lavandino: +10 Energia.');
    } else if (action.type === 'tour_wc') {
      g.sound.playWcFlush();
      g.ui.showToast('WC di bordo utilizzato e sciacquato.');
    } else if (action.type === 'tour_skip') {
      this.skipToLanding();
    }
  }

  _showSubtitleUI(visible) {
    if (!this._subEl) this._subEl = document.getElementById('tour-subtitles');
    if (!this._subEl) return;
    this._subEl.classList.toggle('hidden', !visible);
  }

  _triggerSegment(idx) {
    this.lastSegIdx = idx;
    const seg = TOUR_SEGMENTS[idx];
    if (!seg) return;
    if (!this._subEl) this._subEl = document.getElementById('tour-subtitles');
    if (this._subEl) {
      const rem = Math.max(0, Math.ceil(this.duration - this.elapsed));
      const mm = Math.floor(rem / 60);
      const ss = String(rem % 60).padStart(2, '0');
      const dirBadge = seg.side === 'left' ? '⬅️ FINESTRINO SX' : seg.side === 'right' ? '➡️ FINESTRINO DX' : '✈️ CABINA';
      this._subEl.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px">
          <strong style="color:#fbbf24;font-size:11px">${dirBadge} • ${seg.title}</strong>
          <span class="mono" style="font-size:11px;color:#38bdf8" id="tour-timer">${mm}:${ss}</span>
        </div>
        <div style="font-size:12px;line-height:1.35;color:#f8fafc">${seg.text}</div>
        <div style="margin-top:6px;display:flex;justify-content:flex-end">
          <button class="ui-btn secondary" id="btn-tour-skip-inline" style="padding:5px 10px;font-size:11px;min-height:36px">Salta all'atterraggio</button>
        </div>
      `;
      const skipBtn = this._subEl.querySelector('#btn-tour-skip-inline');
      if (skipBtn) skipBtn.onclick = () => this.skipToLanding();
    }
    const ttsOn = this.game.graphics ? this.game.graphics.ttsVoiceEnabled : true;
    this.game.sound.speakItalian(seg.text, ttsOn, 1.04);
  }

  update(dt) {
    if (!this.active) return;
    this.elapsed += dt;

    // Update timer display
    const timerEl = document.getElementById('tour-timer');
    if (timerEl) {
      const rem = Math.max(0, Math.ceil(this.duration - this.elapsed));
      timerEl.textContent = `${Math.floor(rem / 60)}:${String(rem % 60).padStart(2, '0')}`;
    }

    // Check segment transition
    let segIdx = TOUR_SEGMENTS.length - 1;
    for (let i = 0; i < TOUR_SEGMENTS.length; i++) {
      if (this.elapsed >= TOUR_SEGMENTS[i].start && this.elapsed < TOUR_SEGMENTS[i].end) {
        segIdx = i;
        break;
      }
    }
    if (segIdx !== this.lastSegIdx) {
      this._triggerSegment(segIdx);
    }

    // Seatbelt sign glows during takeoff (0-20s) & landing (105-120s)
    if (this.seatbeltMesh) {
      const on = this.elapsed < 20 || this.elapsed > 105;
      this.seatbeltMesh.material.emissiveIntensity = on ? 1.3 : 0.15;
    }

    // Animate sliding lavatory door
    const targetDoor = this.lavDoorOpen ? 1 : 0;
    this.lavDoorAnim += (targetDoor - this.lavDoorAnim) * Math.min(1, dt * 6);
    if (this.lavDoor) {
      this.lavDoor.position.x = this.origin.x + this.lavDoorAnim * 1.15;
    }

    // Animate flight attendant walking the aisle & turning/pointing toward current window side
    const seg = TOUR_SEGMENTS[segIdx];
    if (this.attendant && seg) {
      const desiredZ = this.origin.z + seg.targetZ;
      const dz = desiredZ - this.attendant.root.position.z;
      const walking = Math.abs(dz) > 0.12;
      if (walking) {
        const step = Math.sign(dz) * Math.min(Math.abs(dz), dt * 1.65);
        this.attendant.root.position.z += step;
        this.attendant.root.rotation.y = step > 0 ? 0 : Math.PI;
        this.attendant.animate(dt, 1.8, false, false);
      } else {
        const targetYaw = seg.side === 'left' ? -Math.PI / 2 : seg.side === 'right' ? Math.PI / 2 : 0;
        this.attendant.root.rotation.y += (targetYaw - this.attendant.root.rotation.y) * Math.min(1, dt * 4);
        this.attendant.animate(dt, 0, false, false);
        // Pointing gesture with right arm
        if (this.attendant.rightArm && seg.side !== 'center') {
          this.attendant.rightArm.rotation.x = -1.25 + Math.sin(this.elapsed * 3.0) * 0.12;
        }
      }
    }

    for (const p of this.passengers) p.animate(dt, 0, false, false);

    // Move clouds smoothly past cabin windows
    for (const cl of this.windowClouds) {
      cl.position.z += dt * 18;
      if (cl.position.z > this.origin.z + 45) cl.position.z = this.origin.z - 45;
    }

    // Gentle cabin engine ambience
    this.game.sound.update(dt, {
      inVehicle: true,
      isAircraft: true,
      isAirborne: true,
      engineSound: 'boeing',
      speedKmh: 280,
      engineRpm: 0.42,
      rainIntensity: this.game.weather.rainIntensity,
      isIndoors: true,
      isUiOpen: Boolean(this.game.ui.isModalOpen)
    });

    if (this.elapsed >= this.duration) {
      this.finish();
    }
  }
}
