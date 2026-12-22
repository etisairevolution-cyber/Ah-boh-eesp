import * as THREE from 'three';
import { getTerrainHeight } from './world.js';
import { SEA_LEVEL } from './world_flora.js';

// Island Activities, 3 Checkpoint Races (#189), 20 Hidden Collectibles (#194),
// Dynamic Street Events (#193), Interactive Incoming Phone Calls (#196),
// and Lightweight Skippable Cutscene Controller (#199).

export const RACES_CATALOG = [
  {
    id: 'race_road',
    name: 'Gran Premio Viadotto A4',
    mode: 'auto',
    prize: 650,
    startX: 165, startZ: 0,
    checkpoints: [
      { x: 260, y: 1.5, z: 0 },
      { x: 430, y: 20, z: 0 },
      { x: 640, y: 20, z: 0 },
      { x: 860, y: 1.5, z: 0 },
      { x: 940, y: 1.5, z: 0 }
    ]
  },
  {
    id: 'race_boat',
    name: 'Regata Lido Valverde → Faro',
    mode: 'barca',
    prize: 550,
    startX: -46, startZ: -1052,
    checkpoints: [
      { x: 192, y: 0.2, z: -1189 },
      { x: 738, y: 0.2, z: -1107 },
      { x: 1277, y: 0.2, z: -687 },
      { x: 1491, y: 0.2, z: 146 },
      { x: 1023, y: 0.2, z: 775 }
    ]
  },
  {
    id: 'race_air',
    name: 'Slalom Aereo Metropoli',
    mode: 'aereo',
    prize: 850,
    startX: -140, startZ: 595,
    checkpoints: [
      { x: 180, y: 38, z: 595 },
      { x: 260, y: 65, z: 140 },
      { x: 0, y: 78, z: -90 },
      { x: -240, y: 62, z: 150 },
      { x: -160, y: 26, z: 595 }
    ]
  }
];

const COLLECTIBLE_COORDS = [
  { id: 'c01', x: -195, z: 478, yOff: 1.4, label: 'Hangar Principale' },
  { id: 'c02', x: 635, z: 525, yOff: 1.5, label: 'Faro Costiero' },
  { id: 'c03', x: -16, z: -992, yOff: 1.4, label: 'Lido Valverde' },
  { id: 'c04', x: -46, z: -1042, yOff: 1.6, label: 'Pontile Nautico' },
  { id: 'c05', x: 966, z: 0, yOff: 1.4, label: 'Belvedere Pietralta' },
  { id: 'c06', x: 0, z: -868, yOff: 1.4, label: 'Fontana Valverde' },
  { id: 'c07', x: 342, z: 14, yOff: 1.4, label: 'Dogana Metropoli A4' },
  { id: 'c08', x: 832, z: -14, yOff: 1.4, label: 'Dogana Pietralta' },
  { id: 'c09', x: 0, z: -782, yOff: 1.4, label: 'Dogana Valverde' },
  { id: 'c10', x: -210, z: -210, yOff: 1.4, label: 'Colline Nord-Ovest' },
  { id: 'c11', x: 240, z: -255, yOff: 1.4, label: 'Colline Nord-Est' },
  { id: 'c12', x: 132, z: 66, yOff: 1.4, label: 'Concessionaria Auto' },
  { id: 'c13', x: -168, z: 162, yOff: 1.4, label: 'Monolocale Periferia' },
  { id: 'c14', x: 58, z: -862, yOff: 1.4, label: 'Villa Valverde' },
  { id: 'c15', x: 966, z: -64, yOff: 1.4, label: 'Casa Pietralta' },
  { id: 'c16', x: -295, z: 210, yOff: 1.4, label: 'Strada Panoramica Ovest' },
  { id: 'c17', x: 480, z: 360, yOff: 1.4, label: 'Strada Costiera Est' },
  { id: 'c18', x: 15, z: 520, yOff: 1.4, label: 'Eliporto Aeroporto' },
  { id: 'c19', x: -66, z: -66, yOff: 1.4, label: 'Piazza Centrale' },
  { id: 'c20', x: 585, z: 0, yOff: 1.5, label: 'Centro Viadotto A4' }
];

const INCOMING_CALLS = [
  {
    caller: 'Luca — Meccanico Corse',
    msg: 'Ehi! Stiamo preparando il Gran Premio sul Viadotto A4 (€650). Ti segno la partenza sul GPS?',
    onAccept: (g) => {
      g.setGpsTarget(165, 0, 'Partenza Gran Premio A4');
      g.ui.showToast('GPS impostato sulla partenza del Gran Premio A4!');
    }
  },
  {
    caller: 'Capitaneria Valverde',
    msg: 'Mare calmo al Lido Valverde! Oggi la Regata fino al Faro mette in palio €550.',
    onAccept: (g) => {
      g.setGpsTarget(-46, -1042, 'Partenza Regata Lido Valverde');
      g.ui.showToast('GPS impostato sul Pontile di Lido Valverde!');
    }
  },
  {
    caller: 'Centrale Corrieri Metropoli',
    msg: 'Consegna lampo disponibile! Porta un pacco urgente a Valverde per +€190 netti.',
    onAccept: (g) => {
      g.startActiveFieldMission({
        type: 'courier',
        title: 'Consegna Lampo: Valverde Piazza',
        x: 0, z: -865, reward: 190, rep: 4, timeLeft: 140
      });
    }
  },
  {
    caller: 'Banca Metropoli Alert',
    msg: 'Promemoria: il tuo conto è protetto e puoi depositare o prelevare a qualsiasi Bancomat ATM.',
    onAccept: (g) => g.ui.showToast('Grazie per aver scelto Banca Metropoli!')
  },
  {
    caller: 'Numero Sconosciuto',
    msg: 'Pronto? Offerta imperdibile su materassi gonfiabili per motoscafi... scherzo, buona esplorazione!',
    onAccept: (g) => g.ui.showToast('Chiamata spam chiusa!')
  }
];

export class ActivitiesController {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    this.game.scene.add(this.group);

    // 20 Collectibles meshes
    this.collectibleMeshes = [];
    this._buildCollectibles();

    // Active Race state
    this.activeRace = null;
    this.raceRingMesh = null;
    this.raceStartMarkers = [];
    this._buildRaceStartMarkers();

    // Dynamic Street Event state (#193)
    this.eventTimer = 55;
    this.activeEvent = null;
    this.eventMesh = null;

    // Incoming Call state (#196)
    this.callTimer = 85;
    this.pendingCall = null;
    this.callBanner = document.getElementById('incoming-call-banner');

    // Cutscene Controller (#199)
    this.cutscene = null;
    this.cutOverlay = document.getElementById('cutscene-overlay');
    const skipBtn = document.getElementById('btn-skip-cutscene');
    if (skipBtn) skipBtn.onclick = () => this.skipCutscene();
  }

  _buildCollectibles() {
    const foundSet = new Set(this.game.state.collectiblesFound || []);
    const geo = new THREE.OctahedronGeometry(0.65, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.7
    });

    for (const c of COLLECTIBLE_COORDS) {
      const y = this.game.world.getSurfaceHeight(c.x, c.z) + c.yOff;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(c.x, y, c.z);
      mesh.visible = !foundSet.has(c.id);
      this.group.add(mesh);
      this.collectibleMeshes.push({ ...c, y, mesh, collected: foundSet.has(c.id) });
    }
  }

  _buildRaceStartMarkers() {
    const ringGeo = new THREE.TorusGeometry(3.2, 0.22, 8, 24);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (const r of RACES_CATALOG) {
      const baseH = r.mode === 'barca'
        ? Math.max(SEA_LEVEL, this.game.world.getSurfaceHeight(r.startX, r.startZ))
        : this.game.world.getSurfaceHeight(r.startX, r.startZ);
      const y = baseH + 2.2;
      const m = new THREE.Mesh(ringGeo, ringMat);
      m.position.set(r.startX, y, r.startZ);
      this.group.add(m);
      this.raceStartMarkers.push({ race: r, mesh: m, y });
    }
  }

  startRace(raceId) {
    const race = RACES_CATALOG.find(r => r.id === raceId);
    if (!race) return;
    if (this.raceRingMesh) {
      this.group.remove(this.raceRingMesh);
      this.raceRingMesh = null;
    }
    this.activeRace = {
      race,
      cpIdx: 0,
      elapsed: 0
    };
    const cp = race.checkpoints[0];
    this.raceRingMesh = new THREE.Mesh(
      new THREE.TorusGeometry(race.mode === 'aereo' ? 9.5 : 5.2, 0.45, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    const cy = race.mode === 'aereo'
      ? cp.y
      : (race.mode === 'barca'
        ? Math.max(SEA_LEVEL, this.game.world.getSurfaceHeight(cp.x, cp.z)) + 2.6
        : this.game.world.getSurfaceHeight(cp.x, cp.z) + 2.8);
    this.raceRingMesh.position.set(cp.x, cy, cp.z);
    this.group.add(this.raceRingMesh);

    this.game.setGpsTarget(cp.x, cp.z, `${race.name} (CP 1/${race.checkpoints.length})`);
    this.game.sound.playBeep(880, 0.12, 0.16);
    this.game.ui.showToast(`GARA AVVIATA: ${race.name}! Attraversa gli anelli gialli!`);
  }

  _advanceRaceCheckpoint() {
    if (!this.activeRace) return;
    const ar = this.activeRace;
    ar.cpIdx++;
    this.game.sound.playCollectible();

    if (ar.cpIdx >= ar.race.checkpoints.length) {
      // Finished race!
      const timeSec = Number(ar.elapsed.toFixed(1));
      const s = this.game.state;
      if (!s.raceRecords) s.raceRecords = {};
      const prev = s.raceRecords[ar.race.id];
      const isNewBest = !prev || timeSec < prev;
      if (isNewBest) s.raceRecords[ar.race.id] = timeSec;

      this.game.addBankMoney(ar.race.prize, `Premio Gara: ${ar.race.name}`);
      s.reputation += 6;
      this.game.ui.showToast(`TRAGUARDO! ${ar.race.name} in ${timeSec}s${isNewBest ? ' (NUOVO RECORD!)' : ''} • +€${ar.race.prize}`);
      if (this.raceRingMesh) {
        this.group.remove(this.raceRingMesh);
        this.raceRingMesh = null;
      }
      this.activeRace = null;
      this.game.world.setGpsTarget(null);
      this.game.syncCloudNow();
      return;
    }

    const cp = ar.race.checkpoints[ar.cpIdx];
    const cy = ar.race.mode === 'aereo'
      ? cp.y
      : (ar.race.mode === 'barca'
        ? Math.max(SEA_LEVEL, this.game.world.getSurfaceHeight(cp.x, cp.z)) + 2.6
        : this.game.world.getSurfaceHeight(cp.x, cp.z) + 2.8);
    this.raceRingMesh.position.set(cp.x, cy, cp.z);
    this.game.setGpsTarget(cp.x, cp.z, `${ar.race.name} (CP ${ar.cpIdx + 1}/${ar.race.checkpoints.length})`);
    this.game.ui.showToast(`Checkpoint ${ar.cpIdx}/${ar.race.checkpoints.length}!`);
  }

  // Lightweight skippable camera cutscene (2.5-3.5s, #199)
  playCutscene(shots, caption, onDone = null) {
    if (!shots || shots.length === 0) { if (onDone) onDone(); return; }
    this.cutscene = {
      shots,
      idx: 0,
      t: 0,
      caption,
      onDone
    };
    if (this.cutOverlay) {
      this.cutOverlay.classList.add('active');
      const capEl = this.cutOverlay.querySelector('#cutscene-caption');
      if (capEl) capEl.textContent = caption || '';
    }
  }

  skipCutscene() {
    if (!this.cutscene) return;
    const cb = this.cutscene.onDone;
    this.cutscene = null;
    if (this.cutOverlay) this.cutOverlay.classList.remove('active');
    if (cb) cb();
  }

  isCutsceneActive() {
    return this.cutscene !== null;
  }

  _triggerIncomingCall() {
    if (this.pendingCall || this.game.ui.isModalOpen || this.game.phone.isOpen || this.game.tourFlight?.active) return;
    const call = INCOMING_CALLS[Math.floor(Math.random() * INCOMING_CALLS.length)];
    this.pendingCall = { call, ttl: 14 };
    this.game.sound.playPhoneClick();
    setTimeout(() => this.game.sound.playPhoneClick(), 180);

    if (!this.callBanner) return;
    this.callBanner.innerHTML = `
      <div style="font-weight:700;color:#38bdf8;font-size:12px">📞 Chiamata in arrivo: ${call.caller}</div>
      <div style="font-size:11px;color:#e2e8f0;margin:3px 0 6px">${call.msg}</div>
      <div style="display:flex;gap:8px">
        <button class="ui-btn success" id="call-acc" style="padding:5px 10px;min-height:36px;font-size:11px">Rispondi</button>
        <button class="ui-btn danger" id="call-rej" style="padding:5px 10px;min-height:36px;font-size:11px">Rifiuta</button>
      </div>
    `;
    this.callBanner.classList.add('show');
    this.callBanner.querySelector('#call-acc').onclick = () => {
      this.pendingCall = null;
      this.callBanner.classList.remove('show');
      call.onAccept(this.game);
    };
    this.callBanner.querySelector('#call-rej').onclick = () => {
      this.pendingCall = null;
      this.callBanner.classList.remove('show');
      this.game.ui.showToast('Chiamata rifiutata.');
    };
  }

  _spawnStreetEvent() {
    if (this.activeEvent || this.game.interiors.isIndoors() || this.game.tourFlight?.active) return;
    const events = [
      { type: 'breakdown', x: 460, z: 6, label: 'Auto in panna sul Viadotto A4 — Fermati per aiutare (+€200, +5 REP)', reward: 200, rep: 5 },
      { type: 'breakdown', x: 0, z: -610, label: 'Automobilista in difficoltà su A1 Valverde — Aiuta (+€200, +5 REP)', reward: 200, rep: 5 },
      { type: 'armored', x: 132, z: -132, label: 'Furgone Portavalori scortato in transito (+€350 scorta sicura)', reward: 350, rep: 6 }
    ];
    const ev = events[Math.floor(Math.random() * events.length)];
    const y = this.game.world.getSurfaceHeight(ev.x, ev.z);
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 1.6, 14, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.25, side: THREE.DoubleSide })
    );
    beacon.position.set(ev.x, y + 7, ev.z);
    this.group.add(beacon);
    this.activeEvent = { ...ev, y, ttl: 90 };
    this.eventMesh = beacon;
    this.game.ui.showToast(`Evento dinamico: ${ev.label}`);
  }

  findNearbyRaceStart(px, pz) {
    if (this.activeRace) return null;
    for (const m of this.raceStartMarkers) {
      if (Math.hypot(px - m.race.startX, pz - m.race.startZ) < 7.0) return m.race;
    }
    return null;
  }

  update(dt) {
    const g = this.game;

    // 1. Cutscene camera playback
    if (this.cutscene) {
      const cs = this.cutscene;
      const shot = cs.shots[cs.idx];
      cs.t += dt;
      const frac = Math.min(1, cs.t / (shot.dur || 1.6));
      g.camera.position.lerpVectors(shot.fromPos, shot.toPos, frac);
      g.camera.lookAt(shot.lookAt);
      if (cs.t >= (shot.dur || 1.6)) {
        cs.idx++;
        cs.t = 0;
        if (cs.idx >= cs.shots.length) {
          this.skipCutscene();
        }
      }
      return;
    }

    if (g.interiors.isIndoors() || g.tourFlight?.active) return;

    const px = g.playerVehicle ? g.playerVehicle.x : g.player.x;
    const py = g.playerVehicle ? g.playerVehicle.y : g.player.y;
    const pz = g.playerVehicle ? g.playerVehicle.z : g.player.z;

    // 2. Spin & collect the 20 Hidden Collectibles (#194)
    for (let i = 0; i < this.collectibleMeshes.length; i++) {
      const c = this.collectibleMeshes[i];
      if (c.collected) continue;
      c.mesh.rotation.y += dt * 2.2;
      const d = Math.hypot(px - c.x, pz - c.z);
      if (d < 3.4 && Math.abs(py - c.y) < 4.5) {
        c.collected = true;
        c.mesh.visible = false;
        if (!Array.isArray(g.state.collectiblesFound)) g.state.collectiblesFound = [];
        if (!g.state.collectiblesFound.includes(c.id)) g.state.collectiblesFound.push(c.id);
        const total = g.state.collectiblesFound.length;
        let reward = 150;
        if (total === 5 || total === 10 || total === 20) reward += 500;
        g.addCash(reward);
        g.state.reputation += 2;
        g.sound.playCollectible();
        g.ui.showToast(`Collezionabile ${total}/20 trovato (${c.label})! +€${reward}`);
        g.syncCloudNow();
      }
    }

    // 3. Spin race markers & check active race checkpoints (#189)
    for (const rm of this.raceStartMarkers) rm.mesh.rotation.y += dt * 1.4;
    if (this.activeRace && this.raceRingMesh) {
      this.activeRace.elapsed += dt;
      this.raceRingMesh.rotation.y += dt * 1.8;
      const cp = this.activeRace.race.checkpoints[this.activeRace.cpIdx];
      const hitRad = this.activeRace.race.mode === 'aereo' ? 14 : 9.5;
      const d2 = Math.hypot(px - cp.x, pz - cp.z);
      const dyOk = this.activeRace.race.mode !== 'aereo' || Math.abs(py - cp.y) < 16;
      if (d2 < hitRad && dyOk) {
        this._advanceRaceCheckpoint();
      }
    }

    // 4. Dynamic Street Events (#193)
    if (this.activeEvent) {
      this.activeEvent.ttl -= dt;
      if (Math.hypot(px - this.activeEvent.x, pz - this.activeEvent.z) < 9.5) {
        g.addBankMoney(this.activeEvent.reward, 'Bonus Evento Stradale');
        g.state.reputation += this.activeEvent.rep;
        g.sound.playCashRegister();
        g.ui.showToast(`Evento completato! +€${this.activeEvent.reward} e +${this.activeEvent.rep} REP!`);
        if (this.eventMesh) { this.group.remove(this.eventMesh); this.eventMesh = null; }
        this.activeEvent = null;
        this.eventTimer = 85;
        g.syncCloudNow();
      } else if (this.activeEvent.ttl <= 0) {
        if (this.eventMesh) { this.group.remove(this.eventMesh); this.eventMesh = null; }
        this.activeEvent = null;
        this.eventTimer = 75;
      }
    } else {
      this.eventTimer -= dt;
      if (this.eventTimer <= 0) this._spawnStreetEvent();
    }

    // 5. Interactive Incoming Calls (#196)
    if (this.pendingCall) {
      this.pendingCall.ttl -= dt;
      if (this.pendingCall.ttl <= 0) {
        this.pendingCall = null;
        if (this.callBanner) this.callBanner.classList.remove('show');
      }
    } else {
      this.callTimer -= dt;
      if (this.callTimer <= 0) {
        this.callTimer = 95 + Math.random() * 45;
        this._triggerIncomingCall();
      }
    }
  }
}
