import * as THREE from 'three';
import { createHumanoidRig } from './vehicles.js';
import { getSurfaceHeight } from './world.js';
import { SEA_LEVEL, LIDO_DOCK_POS } from './world_flora.js';
import { getLambertMaterial, getBasicMaterial } from './materials.js';
import { STORY_CHARACTERS, STORY_CHAPTERS, STORY_MISSIONS } from './story_missions_data.js';

export { STORY_CHARACTERS, STORY_CHAPTERS, STORY_MISSIONS };

// ============================================================================
// CAMPAGNA STORIA CRIMINALE (2026): "LA BANDA DI FARO — L'ISOLA D'ORO"
// 6 Capitoli × 15 Missioni (90 Missioni Giocabili) — Pure 10 Hz state machine,
// zero per-frame GC allocations, shared materials, 1-tap skip without reward.
// ============================================================================

export function createDefaultStoryState() {
  return {
    active: true,
    freeRoamPause: false,
    prologueCompleted: false,
    currentChapter: 1,
    currentMissionId: 'M1.1',
    currentStepIndex: 0,
    storyChoice: 'criminal',
    completedMissions: [],
    metCharacters: [],
    endingUnlocked: null,       // 'faro_legends' | null
    missionTimer: 0,
    introSeen: false,
    flightLicense: false
  };
}

export function sanitizeStoryState(raw, isExistingSave = false) {
  const def = createDefaultStoryState();
  if (!raw || typeof raw !== 'object') {
    if (isExistingSave) def.prologueCompleted = true;
    return def;
  }
  const completed = Array.isArray(raw.completedMissions)
    ? raw.completedMissions.filter(id => STORY_MISSIONS.some(m => m.id === id))
    : [];
  const met = Array.isArray(raw.metCharacters)
    ? raw.metCharacters.filter(id => STORY_CHARACTERS.some(c => c.id === id))
    : [];
  const ending = (raw.endingUnlocked === 'faro_legends' || raw.endingUnlocked === 'king_of_vault' || raw.endingUnlocked === 'hero_of_island')
    ? 'faro_legends'
    : null;
  const validMission = STORY_MISSIONS.some(m => m.id === raw.currentMissionId)
    ? raw.currentMissionId
    : (ending ? null : 'M1.1');
  const inferredPrologueDone = typeof raw.prologueCompleted === 'boolean'
    ? raw.prologueCompleted
    : Boolean(isExistingSave || raw.introSeen || completed.length > 0);
  return {
    active: ending ? false : (raw.active !== false),
    freeRoamPause: Boolean(raw.freeRoamPause),
    prologueCompleted: inferredPrologueDone,
    currentChapter: Math.max(1, Math.min(6, Number(raw.currentChapter) || 1)),
    currentMissionId: validMission,
    currentStepIndex: Math.max(0, Number(raw.currentStepIndex) || 0),
    storyChoice: 'criminal',
    completedMissions: completed,
    metCharacters: met,
    endingUnlocked: ending,
    missionTimer: Math.max(0, Number(raw.missionTimer) || 0),
    introSeen: Boolean(raw.introSeen),
    flightLicense: Boolean(raw.flightLicense)
  };
}

// ============================================================================
// STORY CAMPAIGN CONTROLLER (10 Hz Pure Logic + Reusable 3D Mission Pool)
// ============================================================================
export class StoryCampaignController {
  constructor(game) {
    this.game = game;
    this._accum = 0;
    this._subtitleTimer = 0;
    this._buoyIdx = 0;
    this._ringIdx = 0;
    this._convoyU = 0;
    this._raidersTarget = 0;
    this._raidersDown = 0;
    this._raiderFireCd = 0;
    this._vaultCracked = false;
    this._subPhase = 0; // Multi-stage tracker for buoys/seaplane/convoy
    this._lastHudKey = '';

    // Pre-allocated scratch vectors (zero per-frame GC allocations)
    this._v1 = new THREE.Vector3();

    this.game.state.story = sanitizeStoryState(this.game.state.story, !this.game._isFreshNewGame);

    this.group = new THREE.Group();
    if (this.game.scene) this.game.scene.add(this.group);

    this.castNpcs = [];
    this.missionEntities = {
      beacon: null,
      buoys: [],
      diveBuoy: null,
      briefcase: null,
      skyRings: [],
      decoderBuoy: null,
      convoyVan: null,
      raiders: []
    };

    // DOM elements (safe guards for headless simulation)
    this.hudBoxEl = typeof document !== 'undefined' ? document.getElementById('story-hud-box') : null;
    this.hudTitleEl = typeof document !== 'undefined' ? document.getElementById('story-hud-title') : null;
    this.hudStepEl = typeof document !== 'undefined' ? document.getElementById('story-hud-step') : null;
    this.hudTimerEl = typeof document !== 'undefined' ? document.getElementById('story-hud-timer') : null;
    this.hudGpsBtn = typeof document !== 'undefined' ? document.getElementById('story-hud-gps') : null;
    this.hudSkipBtn = typeof document !== 'undefined' ? document.getElementById('story-hud-skip') : null;
    this.subEl = typeof document !== 'undefined' ? document.getElementById('story-subtitles') : null;
    this.creditsEl = typeof document !== 'undefined' ? document.getElementById('story-credits-overlay') : null;
    this.creditsSkipBtn = typeof document !== 'undefined' ? document.getElementById('btn-skip-credits') : null;

    if (this.hudGpsBtn) {
      this.hudGpsBtn.addEventListener('click', () => this.setGpsToCurrentObjective(true));
    }
    if (this.hudSkipBtn) {
      this.hudSkipBtn.addEventListener('click', () => this.skipCurrentMission());
    }
    if (this.creditsSkipBtn) {
      this.creditsSkipBtn.addEventListener('click', () => this.hideCredits());
    }

    if (this.game.scene) {
      this._spawnCastNpcs();
      this._buildReusableMissionPool();
    }

    this._syncMissionObjects();
    this._refreshHud(true);
  }

  get st() {
    return this.game.state.story;
  }

  getCurrentMission() {
    if (!this.st.active || !this.st.currentMissionId) return null;
    return STORY_MISSIONS.find(m => m.id === this.st.currentMissionId) || null;
  }

  getProgressPercent() {
    if (this.st.endingUnlocked) return 100;
    return Math.min(100, Math.round((this.st.completedMissions.length / STORY_MISSIONS.length) * 100));
  }

  isPausedForFreeRoam() {
    return Boolean(this.st.freeRoamPause || !this.st.active || this.st.endingUnlocked);
  }

  toggleFreeRoam(forceVal = null) {
    this.st.freeRoamPause = forceVal !== null ? Boolean(forceVal) : !this.st.freeRoamPause;
    this._syncMissionObjects();
    this._refreshHud(true);
    this.game.syncCloudNow?.();
    this.game.ui?.showToast(
      this.st.freeRoamPause
        ? 'Esplorazione Libera attiva — Campagna Storia in pausa.'
        : 'Campagna Criminale ripresa!'
    );
  }

  startIntroIfNeeded() {
    if (this.game.faroPrologue?.active) return;
    if (this.st.introSeen || this.st.endingUnlocked || !this.st.active || this.st.freeRoamPause) return;
    this.st.introSeen = true;
    this.game.syncCloudNow?.();
    const m = this.getCurrentMission();
    if (m?.introLine) {
      this._showNarrative(m.introLine[0], m.introLine[1], '#f59e0b', 5.5);
    }
    this.setGpsToCurrentObjective(false);
  }

  _speakItalian(text) {
    if (this.game.ttsVoiceEnabled === false) return;
    if (typeof window === 'undefined' || !window.speechSynthesis || !text) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'it-IT';
      u.rate = 1.03;
      u.pitch = 1.0;
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }

  _showNarrative(speaker, text, accent = '#f59e0b', duration = 5.2) {
    this._subtitleTimer = duration;
    if (this.subEl) {
      this.subEl.innerHTML = `<span style="color:${accent};font-weight:800;">${speaker}:</span> ${text}`;
      this.subEl.style.display = 'block';
    }
    this._speakItalian(text);
  }

  _markMet(charId) {
    if (!this.st.metCharacters.includes(charId)) {
      this.st.metCharacters.push(charId);
    }
  }

  // ============================================================================
  // SPAWN CAST NPCs & REUSABLE 3D MISSION POOL (ZERO ALLOCATIONS IN LOOP)
  // ============================================================================
  _spawnCastNpcs() {
    for (const def of STORY_CHARACTERS) {
      if (!def.outdoorPos) continue;
      const rig = createHumanoidRig({
        shirtColor: def.shirtColor,
        pantsColor: def.pantsColor,
        hatColor: def.hatColor,
        role: def.id === 'isp_conti' ? 'police' : 'civilian'
      });
      if (def.id === 'isp_conti' || def.id === 'viktor_rinaldi') rig.setWeapon('pistol');
      const y = getSurfaceHeight(def.outdoorPos.x, def.outdoorPos.z);
      rig.root.position.set(def.outdoorPos.x, y, def.outdoorPos.z);
      this.group.add(rig.root);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.06, 6, 16),
        getBasicMaterial(def.accent)
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 2.35, 0);
      rig.root.add(ring);

      this.castNpcs.push({
        id: def.id,
        def,
        rig,
        ring,
        x: def.outdoorPos.x,
        z: def.outdoorPos.z,
        y
      });
    }
  }

  _repositionCastByChapter() {
    const ch = this.st.currentChapter || 1;
    for (const c of this.castNpcs) {
      let pos = c.def.outdoorPos;
      // Chapters 5-6: Full Faro crew reunites together in Lingotto!
      if (ch >= 5 && c.def.lingottoPos) pos = c.def.lingottoPos;
      else if (c.id === 'isp_conti' && ch === 3 && c.def.pietraltaPos) pos = c.def.pietraltaPos;
      if (!pos) continue;
      c.x = pos.x;
      c.z = pos.z;
      c.y = getSurfaceHeight(pos.x, pos.z);
      c.rig.root.position.set(c.x, c.y, c.z);
    }
  }

  _buildReusableMissionPool() {
    // 1. Golden vertical mission beacon
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.4, 24, 12, 1, true),
      getBasicMaterial('#facc15', { transparent: true, opacity: 0.22, side: THREE.DoubleSide })
    );
    beacon.visible = false;
    this.group.add(beacon);
    this.missionEntities.beacon = beacon;

    // 2. 5 Luminous open-sea buoys (strictly verified sd +95..+155 off Valverde)
    const buoyCoords = [
      { x: 40, z: -1131 },
      { x: 256, z: -1206 },
      { x: 494, z: -1200 },
      { x: 300, z: -1258 },
      { x: -24, z: -1178 }
    ];
    const buoyGeo = new THREE.CylinderGeometry(1.4, 1.8, 3.6, 10);
    const buoyMat = getBasicMaterial('#38bdf8');
    const ringGeo = new THREE.TorusGeometry(4.2, 0.25, 6, 18);
    const ringMat = getBasicMaterial('#facc15');
    for (const bc of buoyCoords) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(buoyGeo, buoyMat);
      body.position.y = 1.6;
      const halo = new THREE.Mesh(ringGeo, ringMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.6;
      g.add(body, halo);
      g.position.set(bc.x, SEA_LEVEL, bc.z);
      g.visible = false;
      this.group.add(g);
      this.missionEntities.buoys.push({ x: bc.x, z: bc.z, mesh: g, hit: false });
    }

    // 3. Submerged Faro Crate & Yellow Dive Buoy (verified open sea sd +95)
    const diveBuoy = new THREE.Mesh(new THREE.SphereGeometry(1.5, 10, 8), getBasicMaterial('#facc15'));
    diveBuoy.position.set(-253, SEA_LEVEL + 0.6, -1132);
    diveBuoy.visible = false;
    this.group.add(diveBuoy);
    this.missionEntities.diveBuoy = diveBuoy;

    const briefcase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.75, 0.55), getLambertMaterial('#f59e0b'));
    briefcase.position.set(-253, SEA_LEVEL - 2.9, -1132);
    briefcase.visible = false;
    this.group.add(briefcase);
    this.missionEntities.briefcase = briefcase;

    // 4. 4 Panoramic Sky Rings over all 4 cities
    const skyCoords = [
      { x: 0, y: 85, z: 0, city: 'Metropoli' },
      { x: 0, y: 78, z: -880, city: 'Valverde' },
      { x: 940, y: 82, z: 0, city: 'Pietralta' },
      { x: -860, y: 82, z: 264, city: 'Lingotto' }
    ];
    const skyGeo = new THREE.TorusGeometry(15, 0.9, 8, 24);
    const skyMat = getBasicMaterial('#38bdf8');
    for (const sc of skyCoords) {
      const m = new THREE.Mesh(skyGeo, skyMat);
      m.position.set(sc.x, sc.y, sc.z);
      m.visible = false;
      this.group.add(m);
      this.missionEntities.skyRings.push({ ...sc, mesh: m, hit: false });
    }

    // 5. Offshore Seaplane Drop Buoy (strictly open sea sd +120)
    const decBuoy = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 4.0, 10), getBasicMaterial('#ef4444'));
    decBuoy.position.set(234, SEA_LEVEL + 1.0, -1210);
    decBuoy.visible = false;
    this.group.add(decBuoy);
    this.missionEntities.decoderBuoy = decBuoy;

    // 6. Armored Convoy Van
    const van = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.1, 6.2), getLambertMaterial('#1e3a5f'));
    hull.position.y = 1.45;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.35, 6.24), getBasicMaterial('#facc15'));
    stripe.position.y = 1.3;
    const roofBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 0.35), getBasicMaterial('#38bdf8'));
    roofBeacon.position.set(0, 2.65, 1.4);
    van.add(hull, stripe, roofBeacon);
    van.visible = false;
    this.group.add(van);
    this.missionEntities.convoyVan = { mesh: van, x: 760, y: 0, z: -4, startX: 760, endX: 115, zLine: -4 };

    // 7. 6 Reusable Armed Raiders / SWAT Pool
    for (let i = 0; i < 6; i++) {
      const rig = createHumanoidRig({
        shirtColor: 0x0c4a6e,
        pantsColor: 0x18181b,
        hatColor: 0x09090b,
        role: 'police'
      });
      rig.setWeapon('pistol');
      rig.root.visible = false;
      this.group.add(rig.root);
      this.missionEntities.raiders.push({ rig, active: false, hp: 65, x: 0, y: 0, z: 0 });
    }
  }

  _hideAllMissionEntities() {
    const me = this.missionEntities;
    if (me.beacon) me.beacon.visible = false;
    for (const b of me.buoys) { b.mesh.visible = false; b.hit = false; }
    if (me.diveBuoy) me.diveBuoy.visible = false;
    if (me.briefcase) me.briefcase.visible = false;
    for (const r of me.skyRings) { r.mesh.visible = false; r.hit = false; }
    if (me.decoderBuoy) me.decoderBuoy.visible = false;
    if (me.convoyVan) me.convoyVan.mesh.visible = false;
    for (const e of me.raiders) { e.active = false; e.rig.root.visible = false; }
  }

  _syncMissionObjects() {
    this._hideAllMissionEntities();
    this._repositionCastByChapter();
    if (this.isPausedForFreeRoam()) return;

    const m = this.getCurrentMission();
    if (!m) return;
    const me = this.missionEntities;
    const t = m.target || {};
    this._subPhase = 0;
    this._buoyIdx = 0;
    this._ringIdx = 0;
    this._convoyU = 0;
    this._raidersDown = 0;
    this._raidersTarget = 0;
    this._vaultCracked = false;

    if (m.kind === 'buoys') {
      this.st.missionTimer = t.timeLimit || 90;
      me.buoys.forEach((b, idx) => { b.hit = false; b.mesh.visible = idx === 0; });
    } else if (m.kind === 'dive') {
      if (me.diveBuoy) me.diveBuoy.visible = true;
      if (me.briefcase) me.briefcase.visible = true;
    } else if (m.kind === 'sky_rings') {
      me.skyRings.forEach((r, idx) => { r.hit = false; r.mesh.visible = idx === 0; });
    } else if (m.kind === 'seaplane_drop') {
      if (me.decoderBuoy) me.decoderBuoy.visible = true;
    } else if (m.kind === 'convoy' && me.convoyVan) {
      const onSouth = t.x < 0;
      me.convoyVan.startX = onSouth ? -640 : 760;
      me.convoyVan.endX = onSouth ? -140 : 115;
      me.convoyVan.zLine = onSouth ? 264 : -4;
      me.convoyVan.x = me.convoyVan.startX;
      me.convoyVan.z = me.convoyVan.zLine;
      me.convoyVan.y = getSurfaceHeight(me.convoyVan.x, me.convoyVan.z);
      me.convoyVan.mesh.position.set(me.convoyVan.x, me.convoyVan.y, me.convoyVan.z);
      me.convoyVan.mesh.visible = true;
    } else if (m.kind === 'ambush') {
      const count = Math.min(6, Math.max(3, t.enemies || 4));
      this._raidersTarget = count;
      for (let i = 0; i < count; i++) {
        const e = me.raiders[i];
        if (!e) continue;
        const ang = (i / count) * Math.PI * 2;
        const rx = t.x + Math.cos(ang) * 7.5;
        const rz = t.z + Math.sin(ang) * 7.5;
        e.active = true;
        e.hp = 64;
        e.x = rx;
        e.z = rz;
        e.y = getSurfaceHeight(rx, rz);
        e.rig.root.position.set(rx, e.y, rz);
        e.rig.root.visible = true;
      }
    } else if (m.kind === 'wanted_escape') {
      this.game.state.wantedLevel = Math.max(t.wanted || 2, this.game.state.wantedLevel || 0);
    } else if (m.kind === 'finale_escape') {
      this.game.state.wantedLevel = 5;
    }

    this._syncBeaconToActiveGps();
  }

  _syncBeaconToActiveGps() {
    const beacon = this.missionEntities.beacon;
    if (!beacon) return;
    if (this.isPausedForFreeRoam() || this.game.interiors?.isIndoors?.()) {
      beacon.visible = false;
      return;
    }
    const gps = this.getActiveStepGps();
    if (!gps) {
      beacon.visible = false;
      return;
    }
    const by = Math.max(SEA_LEVEL, getSurfaceHeight(gps.x, gps.z));
    beacon.position.set(gps.x, by + 12, gps.z);
    beacon.visible = true;
  }

  getActiveStepGps() {
    const m = this.getCurrentMission();
    if (!m) return null;
    const t = m.target || {};
    if (m.kind === 'buoys') {
      if (this._subPhase === 0) {
        const b = this.missionEntities.buoys[this._buoyIdx];
        if (b) return { x: b.x, z: b.z, name: `Boa ${this._buoyIdx + 1}/5 — Mare Valverde` };
      }
      return { x: LIDO_DOCK_POS.x, z: LIDO_DOCK_POS.z, name: 'Rientro Pontile Lido Valverde' };
    }
    if (m.kind === 'sky_rings') {
      const r = this.missionEntities.skyRings[this._ringIdx];
      if (r) return { x: r.x, z: r.z, name: `Anello Aereo ${this._ringIdx + 1}/4 (${r.city})` };
    }
    if (m.kind === 'convoy' && this.missionEntities.convoyVan) {
      return { x: this.missionEntities.convoyVan.x, z: this.missionEntities.convoyVan.z, name: t.name || 'Furgone Blindato' };
    }
    if (m.kind === 'seaplane_drop' && this._subPhase === 1) {
      return { x: -60, z: 520, name: 'Pista Aeroporto (Rientro)' };
    }
    return { x: t.x || 0, z: t.z || 0, name: t.name || m.title };
  }

  setGpsToCurrentObjective(notifyToast = true) {
    const gps = this.getActiveStepGps();
    if (!gps) return;
    if (typeof this.game.setGpsTarget === 'function') {
      this.game.setGpsTarget(gps.x, gps.z, gps.name);
    } else if (this.game.world?.setGpsTarget) {
      this.game.world.setGpsTarget({ x: gps.x, z: gps.z, name: gps.name });
    }
    if (notifyToast) this.game.ui?.showToast(`📍 GPS Storia: ${gps.name}`);
  }

  retryCurrentMission() {
    const m = this.getCurrentMission();
    if (!m) return;
    this.st.currentStepIndex = 0;
    this.st.missionTimer = m.target?.timeLimit || 0;
    this._syncMissionObjects();
    this._refreshHud(true);
    this.setGpsToCurrentObjective(false);
    this.game.ui?.showToast(`Checkpoint ricaricato: ${m.id} — ${m.title}`);
    this.game.syncCloudNow?.();
  }

  // 1-Tap Instant Skip without cash/REP reward
  skipCurrentMission() {
    if (this.isPausedForFreeRoam()) return false;
    const m = this.getCurrentMission();
    if (!m) return false;

    if (!this.st.completedMissions.includes(m.id)) {
      this.st.completedMissions.push(m.id);
    }
    if (m.grantsFlightLicense) this.st.flightLicense = true;
    if (m.unlockChapter) this.st.currentChapter = Math.max(this.st.currentChapter, m.unlockChapter);
    this.st.missionTimer = 0;
    if (m.kind === 'wanted_escape' || m.kind === 'convoy' || m.kind === 'finale_escape') {
      this.game.state.wantedLevel = 0;
    }

    this.game.sound?.playPhoneClick?.();

    if (m.isFinale) {
      this._triggerEnding(true);
      return true;
    }

    this.st.currentMissionId = m.nextMission;
    this.st.currentStepIndex = 0;
    const nextM = this.getCurrentMission();
    if (nextM) {
      this.st.currentChapter = nextM.chapter;
      this.st.missionTimer = nextM.target?.timeLimit || 0;
    }

    this._syncMissionObjects();
    this.setGpsToCurrentObjective(false);
    this._refreshHud(true);
    this.game.syncCloudNow?.();
    this.game.ui?.showToast(
      nextM ? `Missione ${m.id} saltata → ${nextM.id}: ${nextM.title}` : `Missione ${m.id} saltata!`
    );
    return true;
  }

  // ============================================================================
  // INTERACTIONS WITH STORY CHARACTERS
  // ============================================================================
  findNearbyStoryNpc(px, pz, maxDist = 4.8) {
    if (this.game.playerVehicle || this.game.tourFlight?.active || this.game.faroPrologue?.active) return null;

    if (this.game.interiors?.isIndoors?.()) {
      const bType = this.game.interiors.activeBuilding?.type;
      if (bType === 'zecca') return STORY_CHARACTERS.find(c => c.id === 'clara_desantis');
      return null;
    }

    let best = null, bestD = maxDist;
    for (const c of this.castNpcs) {
      const d = Math.hypot(c.x - px, c.z - pz);
      if (d < bestD) { bestD = d; best = c.def; }
    }
    return best;
  }

  interactWithCharacter(charDef) {
    if (!charDef) return false;
    this._markMet(charDef.id);
    this.game.syncCloudNow?.();

    const m = this.getCurrentMission();
    if (m && m.kind === 'talk' && m.target?.charId === charDef.id) {
      const line = m.introLine
        ? m.introLine[1]
        : `Perfetto, sei arrivato in tempo per "${m.title}". Passiamo subito al prossimo passo del piano!`;
      this._showNarrative(charDef.name, line, charDef.accent, 5.8);
      this._completeMission(m);
      return true;
    }

    this._showNarrative(charDef.name, charDef.bio, charDef.accent, 4.8);
    return true;
  }

  // Vault code modal for M6.10 ("Forzatura del Caveau")
  openVaultCodeSequenceModal() {
    if (this._vaultCracked) return;
    const targetCode = ['7', '4', '9', '2'];
    let entered = [];
    const html = `
      <div class="ui-card" style="border-color:rgba(239,68,68,0.65)">
        <h4>M6.10 — Forzatura del Caveau Blindato (Zecca di Stato)</h4>
        <p>Inserisci la sequenza intercettata dalla banda di Faro: <strong style="color:#facc15;font-size:15px">7 - 4 - 9 - 2</strong></p>
        <div id="vault-code-display" class="mono" style="margin:10px 0;padding:10px;border-radius:10px;background:#0b1220;font-size:20px;text-align:center;letter-spacing:8px;color:#38bdf8;">_ _ _ _</div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">
          ${[1,2,3,4,5,6,7,8,9].map(n => `<button class="ui-btn secondary" data-vkey="${n}" style="min-height:48px;font-size:16px">${n}</button>`).join('')}
        </div>
      </div>
    `;
    this.game.ui.openModal('Caveau Blindato — Sequenza Codici', html, (body) => {
      const disp = body.querySelector('#vault-code-display');
      const renderDisp = () => { disp.textContent = [0,1,2,3].map(i => entered[i] || '_').join(' '); };
      body.querySelectorAll('[data-vkey]').forEach(btn => {
        btn.onclick = () => {
          const digit = btn.getAttribute('data-vkey');
          if (digit === targetCode[entered.length]) {
            entered.push(digit);
            this.game.sound?.playBeep?.(680 + entered.length * 110, 0.08, 0.16);
            renderDisp();
            if (entered.length === targetCode.length) {
              this._vaultCracked = true;
              this.game.sound?.playBankAlarm?.();
              this.game.state.wantedLevel = 5;
              this.game.ui.closeModal();
              this._showNarrative('Viktor "Ferro"', 'CAVEAU SFONDATO! Riempiamo i borsoni — proprio come a Faro nel 2016!', '#f59e0b', 5.5);
              const m = this.getCurrentMission();
              if (m && m.kind === 'vault_code') this._completeMission(m);
            }
          } else {
            entered = [];
            this.game.sound?.playBeep?.(220, 0.14, 0.18, 'sawtooth');
            renderDisp();
          }
        };
      });
    });
  }

  handlePlayerShot(origin, dir, range, dmg) {
    if (this.isPausedForFreeRoam()) return false;
    const m = this.getCurrentMission();
    if (!m || m.kind !== 'ambush') return false;

    for (const r of this.missionEntities.raiders) {
      if (!r.active) continue;
      this._v1.set(r.x - origin.x, (r.y + 1.1) - origin.y, r.z - origin.z);
      const proj = this._v1.dot(dir);
      if (proj > 0 && proj < range) {
        const perpSq = this._v1.lengthSq() - proj * proj;
        if (perpSq < 1.95) {
          r.hp -= dmg;
          if (r.hp <= 0) {
            r.active = false;
            r.rig.root.visible = false;
            this._raidersDown++;
            this.game.ui?.showToast(`Bersaglio neutralizzato (${this._raidersDown}/${this._raidersTarget})!`);
            if (this._raidersDown >= this._raidersTarget) {
              this._completeMission(m);
            }
          }
          return true;
        }
      }
    }
    return false;
  }

  // ============================================================================
  // EVENT HOOKS FROM GAMEPLAY SYSTEMS
  // ============================================================================
  notifyEvent(eventId, payload = null) {
    if (this.isPausedForFreeRoam()) return false;
    const m = this.getCurrentMission();
    if (!m) return false;

    if (eventId === 'zecca_vault_interact' && m.kind === 'vault_code') {
      this.openVaultCodeSequenceModal();
      return true;
    }

    if (m.kind !== 'event') return false;
    const want = m.target?.eventId;
    if (want !== eventId) return false;

    if (eventId === 'toll_paid' && m.target?.city) {
      const city = String(payload?.city || '').toLowerCase();
      if (!city.includes(m.target.city)) return false;
    }
    if (eventId === 'bank_deposit' && (payload?.amount || 0) < 100) return false;
    if (eventId === 'entered_building' && m.target?.buildingType && payload?.type !== m.target.buildingType) return false;

    this._completeMission(m);
    return true;
  }

  _completeMission(m) {
    const cash = m.rewardCash || 0;
    const rep = m.rewardRep || 0;

    if (!this.st.completedMissions.includes(m.id)) {
      this.st.completedMissions.push(m.id);
    }
    if (cash > 0) this.game.addCash?.(cash);
    if (rep !== 0) {
      this.game.state.reputation = THREE.MathUtils.clamp((this.game.state.reputation || 0) + rep, -100, 100);
    }
    if (m.grantsFlightLicense) this.st.flightLicense = true;
    if (m.unlockChapter) this.st.currentChapter = Math.max(this.st.currentChapter, m.unlockChapter);

    this.game.sound?.playCashRegister?.();
    const repLabel = rep > 0 ? `, +${rep} REP` : (rep < 0 ? `, ${rep} REP` : '');
    this.game.ui?.showToast(`Missione ${m.id} "${m.title}" completata! +€${cash}${repLabel}`);

    if (m.isFinale) {
      this._triggerEnding(false);
      return;
    }

    this.st.currentMissionId = m.nextMission;
    this.st.currentStepIndex = 0;
    const nextM = this.getCurrentMission();
    if (nextM) {
      this.st.currentChapter = nextM.chapter;
      this.st.missionTimer = nextM.target?.timeLimit || 0;
      if (nextM.introLine) {
        this._showNarrative(nextM.introLine[0], nextM.introLine[1], '#f59e0b', 5.4);
      }
    }

    this._syncMissionObjects();
    this.setGpsToCurrentObjective(false);
    this._refreshHud(true);
    this.game.syncCloudNow?.();
  }

  _triggerEnding(skipped = false) {
    const s = this.game.state;
    this.st.endingUnlocked = 'faro_legends';
    this.st.active = false;
    this.st.currentMissionId = null;
    this.st.currentStepIndex = 0;
    this.st.missionTimer = 0;
    this._hideAllMissionEntities();

    if (!skipped) {
      if (!Array.isArray(s.ownedProperties)) s.ownedProperties = ['starter_studio_periferia'];
      if (!s.ownedProperties.includes('tower_p20')) s.ownedProperties.push('tower_p20');
      if (!Array.isArray(s.garageVehicles)) s.garageVehicles = [];
      if (!s.garageVehicles.some(v => v.type === 'jet')) {
        s.garageVehicles.push({ type: 'jet', name: 'Jet Privato Coastal (Banda di Faro)', color: 0xfacc15 });
      }
    }
    s.wantedLevel = 0;

    this._refreshHud(true);
    this.game.syncCloudNow?.();

    const title = 'FINALE — "Leggende di Faro & Metropoli"';
    const sub = skipped
      ? 'Epilogo sbloccato: la banda di Faro ha chiuso il cerchio sull\'Isola d\'Oro! Modalità Libera Post-Storia attiva.'
      : 'Dieci anni dopo Faro (2016), Dante, Viktor, Sonia e tu siete di nuovo leggenda! CH 1 Metropoli News 24: "Colpo storico alla Zecca di Stato!" — Attico P20 e Jet Privato sbloccati!';

    this._showNarrative('Epilogo — La Banda di Faro', sub, '#f59e0b', 7.0);

    const showCreditsNow = () => this.showCredits(title, sub);
    if (this.game.activities && typeof this.game.activities.playCutscene === 'function') {
      this.game.activities.playCutscene([
        { fromPos: new THREE.Vector3(-840, 42, 340), toPos: new THREE.Vector3(-920, 72, 160), lookAt: new THREE.Vector3(-893, 16, 231), dur: 2.0 },
        { fromPos: new THREE.Vector3(-300, 120, 260), toPos: new THREE.Vector3(120, 135, -180), lookAt: new THREE.Vector3(0, 18, 0), dur: 2.0 }
      ], title, showCreditsNow);
    } else {
      showCreditsNow();
    }
  }

  showCredits(title, subtitle) {
    if (!this.creditsEl) return;
    const tEl = this.creditsEl.querySelector('#credits-ending-title');
    const sEl = this.creditsEl.querySelector('#credits-ending-sub');
    if (tEl) tEl.textContent = title;
    if (sEl) sEl.textContent = subtitle;
    this.creditsEl.classList.add('active');
  }

  hideCredits() {
    if (this.creditsEl) this.creditsEl.classList.remove('active');
    this.game.ui?.showToast('Modalità Libera Post-Storia attiva — Buon divertimento sull\'Isola d\'Oro!');
  }

  // ============================================================================
  // DYNAMIC TV CH 1 • METROPOLI NEWS 24 HEADLINES (ALL 6 CHAPTERS + ENDING)
  // ============================================================================
  getTvHeadline() {
    if (this.st.endingUnlocked) {
      return {
        alert: 'COLPO STORICO ALLA ZECCA!',
        ticker: '  EDIZIONE STRAORDINARIA: COLPO STORICO ALLA ZECCA DI STATO! LA BANDA DI FARO 2016 COLPISCE ANCORA  •  CACCIA AL JET SUL MEDITERRANEO  '
      };
    }
    const ch = this.st.currentChapter || 1;
    const byChapter = {
      1: { alert: 'DOSSIER FARO 2016 RIAPERTO', ticker: '  METROPOLI NEWS 24: DIECI ANNI DAL COLPO DI NATALE A FARO  •  ISPETTORE CONTI INDAGA SU NUOVI ARRIVI IN PERIFERIA  ' },
      2: { alert: 'MOVIMENTI AL LIDO VALVERDE', ticker: '  VALVERDE: SEGNALATI MOTOSCAFI SOSPETTI AL LARGO  •  AVVISTATO EX-PILOTA LEGATO AL CASO FARO 2016  ' },
      3: { alert: 'ASSALTI SULLA A4 PIETRALTA', ticker: '  PIETRALTA: FURGONI BLINDATI PRESI DI MIRA SUL VIADOTTO A4  •  TASK FORCE DI CONTI IN ALLERTA  ' },
      4: { alert: 'VOLI CLANDESTINI IN AEROPORTO', ticker: '  AEROPORTO COSTIERO: HANGAR SOTTO OSSERVAZIONE  •  IDROVOLANTI ED ELICOTTERI NON IDENTIFICATI SULL\'ISOLA  ' },
      5: { alert: 'ASSEDIO FINANZIARIO A LINGOTTO', ticker: '  LINGOTTO: LA BANDA DI FARO DI NUOVO RIUNITA?  •  SICUREZZA MASSIMA ATTORNO ALLA ZECCA DI STATO  ' },
      6: { alert: 'ALLARME ROSSO ALLA ZECCA!', ticker: '  ULTIM\'ORA: ASSALTO IN CORSO ALLA ZECCA DI STATO DI LINGOTTO!  •  SQUADRE SPECIALI E ISPETTORE CONTI SUL POSTO  ' }
    };
    return byChapter[ch] || byChapter[1];
  }

  // ============================================================================
  // 10 Hz FIXED-STEP UPDATE (ALL 90 MISSIONS PLAYABLE, ZERO ALLOCATIONS)
  // ============================================================================
  update(dt) {
    if (this._subtitleTimer > 0) {
      this._subtitleTimer -= dt;
      if (this._subtitleTimer <= 0 && this.subEl) this.subEl.style.display = 'none';
    }

    for (let i = 0; i < this.castNpcs.length; i++) {
      this.castNpcs[i].ring.rotation.z += dt * 1.6;
    }

    this._accum += dt;
    if (this._accum < 0.1) return;
    const stepDt = this._accum;
    this._accum = 0;

    if (this.isPausedForFreeRoam()) {
      this._refreshHud(false);
      return;
    }

    const m = this.getCurrentMission();
    if (!m) return;

    const pv = this.game.playerVehicle;
    const px = pv ? pv.x : this.game.player.x;
    const py = pv ? pv.y : this.game.player.y;
    const pz = pv ? pv.z : this.game.player.z;
    const t = m.target || {};

    // Mission timer check (e.g. open-sea buoy courses)
    if (this.st.missionTimer > 0) {
      this.st.missionTimer = Math.max(0, this.st.missionTimer - stepDt);
      if (this.st.missionTimer <= 0) {
        this.game.ui?.showToast('Tempo scaduto! Checkpoint ricaricato.');
        this.retryCurrentMission();
        return;
      }
    }

    if (m.kind === 'reach') {
      if (Math.hypot(px - t.x, pz - t.z) < (t.radius || 22)) {
        this._completeMission(m);
      }
    } else if (m.kind === 'buoys') {
      if (pv && pv.type === 'boat') {
        if (this._subPhase === 0) {
          const curBuoy = this.missionEntities.buoys[this._buoyIdx];
          if (curBuoy && Math.hypot(px - curBuoy.x, pz - curBuoy.z) < 16) {
            curBuoy.hit = true;
            curBuoy.mesh.visible = false;
            this._buoyIdx++;
            this.game.sound?.playCollectible?.();
            if (this._buoyIdx >= this.missionEntities.buoys.length) {
              this._subPhase = 1;
              this.st.missionTimer = 0;
              this.game.ui?.showToast('Tutte le 5 boe prese! Rientra al Pontile di Lido Valverde.');
            } else {
              this.missionEntities.buoys[this._buoyIdx].mesh.visible = true;
            }
            this._syncBeaconToActiveGps();
            this.setGpsToCurrentObjective(false);
          }
        } else {
          if (Math.hypot(px - LIDO_DOCK_POS.x, pz - LIDO_DOCK_POS.z) < 18) {
            this._completeMission(m);
          }
        }
      }
    } else if (m.kind === 'dive') {
      const depth = SEA_LEVEL - py;
      if (Math.hypot(px - t.x, pz - t.z) < 15 && (this.game.isUnderwater || depth > 2.0)) {
        this._completeMission(m);
      }
    } else if (m.kind === 'sky_rings') {
      if (pv && pv.spec?.isAircraft) {
        const ring = this.missionEntities.skyRings[this._ringIdx];
        if (ring && Math.hypot(px - ring.x, pz - ring.z) < 36 && Math.abs(py - ring.y) < 36) {
          ring.hit = true;
          ring.mesh.visible = false;
          this._ringIdx++;
          this.game.sound?.playCollectible?.();
          if (this._ringIdx >= this.missionEntities.skyRings.length) {
            this._completeMission(m);
          } else {
            this.missionEntities.skyRings[this._ringIdx].mesh.visible = true;
            this._syncBeaconToActiveGps();
            this.setGpsToCurrentObjective(false);
          }
        }
      }
    } else if (m.kind === 'seaplane_drop') {
      if (pv && (pv.type === 'seaplane' || pv.spec?.isAircraft)) {
        if (this._subPhase === 0) {
          if (Math.hypot(px - 234, pz - (-1210)) < 32 && py < SEA_LEVEL + 6) {
            this._subPhase = 1;
            this.game.sound?.playCollectible?.();
            this.game.ui?.showToast('Carico recuperato in mare! Rientra in pista all\'Aeroporto.');
            this._syncBeaconToActiveGps();
            this.setGpsToCurrentObjective(false);
          }
        } else {
          const onRunway = px >= -322 && px <= 232 && pz >= 446 && pz <= 634;
          if (onRunway && !pv.airborne) this._completeMission(m);
        }
      }
    } else if (m.kind === 'heli_drop') {
      if (pv && (pv.type === 'helicopter' || pv.spec?.isAircraft)) {
        if (Math.hypot(px - t.x, pz - t.z) < 28 && py > (t.alt || 85)) {
          this._completeMission(m);
        }
      }
    } else if (m.kind === 'convoy') {
      const van = this.missionEntities.convoyVan;
      if (van) {
        this._convoyU = Math.min(1, this._convoyU + stepDt * 0.015);
        van.x = THREE.MathUtils.lerp(van.startX, van.endX, this._convoyU);
        van.z = van.zLine;
        van.y = getSurfaceHeight(van.x, van.z);
        van.mesh.position.set(van.x, van.y, van.z);
        if (Math.hypot(px - van.x, pz - van.z) < 26) {
          this.game.state.wantedLevel = Math.max(2, this.game.state.wantedLevel || 0);
          this._completeMission(m);
        }
      }
    } else if (m.kind === 'ambush') {
      this._raiderFireCd = Math.max(0, this._raiderFireCd - stepDt);
      if (this._raiderFireCd <= 0) {
        for (const r of this.missionEntities.raiders) {
          if (r.active && Math.hypot(px - r.x, pz - r.z) < 32) {
            this._raiderFireCd = 2.0;
            this.game.sound?.playGunshot?.('pistol');
            this.game.damagePlayer?.(5);
            break;
          }
        }
      }
    } else if (m.kind === 'wanted_escape') {
      if (Math.hypot(px - t.x, pz - t.z) < (t.radius || 32)) {
        this.game.state.wantedLevel = 0;
        this._completeMission(m);
      }
    } else if (m.kind === 'finale_escape') {
      const airborneJet = pv && (pv.type === 'jet' || pv.spec?.isAircraft) && (pv.airborne || py > 18);
      const offshoreBoat = pv && pv.type === 'boat' && Math.hypot(px, pz) > 950;
      if (airborneJet || offshoreBoat) {
        this._completeMission(m);
      }
    }

    this._refreshHud(false);
  }

  _refreshHud(force = false) {
    if (!this.hudBoxEl) return;
    if (this.isPausedForFreeRoam() || this.game.faroPrologue?.active) {
      if (this._lastHudKey !== 'hidden' || force) {
        this._lastHudKey = 'hidden';
        this.hudBoxEl.style.display = 'none';
      }
      return;
    }
    const m = this.getCurrentMission();
    if (!m) {
      this.hudBoxEl.style.display = 'none';
      return;
    }
    const tStr = this.st.missionTimer > 0 ? `⏱ ${Math.ceil(this.st.missionTimer)}s` : '';
    const extra = m.kind === 'ambush' ? ` (${this._raidersDown}/${this._raidersTarget})` : '';
    const key = `${m.id}|${tStr}|${extra}`;
    if (!force && key === this._lastHudKey) return;
    this._lastHudKey = key;

    this.hudBoxEl.style.display = 'flex';
    if (this.hudTitleEl) this.hudTitleEl.textContent = `CAP.${m.chapter}/6 • ${m.id} ${m.title}`;
    if (this.hudStepEl) this.hudStepEl.textContent = `${m.summary}${extra}`;
    if (this.hudTimerEl) {
      this.hudTimerEl.textContent = tStr;
      this.hudTimerEl.style.display = tStr ? 'inline-block' : 'none';
    }
  }
}
