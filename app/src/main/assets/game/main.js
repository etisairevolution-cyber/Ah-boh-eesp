import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { SoundEngine } from './audio.js';
import { WeatherCalendarSystem } from './weather.js';
import { OpenWorld, getTerrainHeight, getZoneName } from './world.js';
import { VehicleManager, createHumanoidRig } from './vehicles.js';
import { InteriorSystem } from './interiors.js';
import { EconomyJobsController } from './economy_jobs.js';
import { MedicalController } from './medical.js';
import { SchoolController } from './school.js';
import { SmartphoneController } from './phone.js';
import { UiController } from './ui.js';

class NuovaVitaGame {
  constructor() {
    this.paused = false;
    this.workedToday = false;
    this.activeMission = null;
    this.autoSaveTimer = 0;
    this.fireCooldown = 0;

    // Load initial cloud state from AndroidBridge (Firestore)
    this.state = this._loadInitialState();
    this.currentWeaponId = this.state.ownedWeapons[0] || 'pistol';

    this._initRendererAndPostFX();
    this.sound = new SoundEngine();
    this.weather = new WeatherCalendarSystem(this.scene, this.sound, () => {
      this.economy.processDailyContractTick();
    });
    this.weather.calendarMinutes = this.state.calendarMinutes || 0;
    this.weather.setWeather(this.state.weatherState || 'SERENO');

    this.world = new OpenWorld(this.scene, this.weather);
    this.vehicles = new VehicleManager(this.scene, this.world, this.sound);
    this.interiors = new InteriorSystem(this.scene, this.world, this.sound);

    this.economy = new EconomyJobsController(this);
    this.medical = new MedicalController(this);
    this.school = new SchoolController(this);
    this.phone = new SmartphoneController(this);
    this.ui = new UiController(this);

    this._initPlayerAndNpcs();
    this._initBulletTracers();
    this._restorePositionFromState();
    this._wireAndroidHooks();

    // Snap camera immediately behind player on frame 0 so we never start inside origin
    this._camTarget = new THREE.Vector3();
    this._camDesired = new THREE.Vector3();
    this._snapCameraToPlayer();

    // Hide boot overlay once ready
    setTimeout(() => {
      document.getElementById('boot-screen')?.classList.add('hidden');
      this.ui.showToast(`Benvenuto in Nuova Vita: Metropoli! Data: ${this.weather.getDateParts().shortFormatted}`);
    }, 350);

    this.clock = new THREE.Clock();
    this._framesRendered = 0;
    this._renderSelfChecked = false;
    this._loop();
  }

  _loadInitialState() {
    const defaults = {
      calendarMinutes: 0,
      cashEur: 850,
      bankBalanceEur: 2500,
      reputation: 10,
      health: 100,
      armor: 50,
      wantedLevel: 0,
      weatherState: 'SERENO',
      zoneName: 'Metropoli Centro',
      posX: 0, posY: 0, posZ: 14,
      interiorId: '', elevatorFloor: 0,
      jobId: '', jobSpecialty: '', jobDaysLeft: 0, jobWarnings: 0, onLeaveDays: 0,
      patientsTreated: 0, teacherCertified: false, medicalCertified: false,
      studentCredits: 0, devGamesReleased: 0, devSalaryBonus: 0,
      ownedWeapons: ['pistol'],
      ammo: { pistol: 48, shotgun: 0, smg: 0 },
      transactions: ['+€2.500 Deposito Iniziale'],
      outfitColor: '#1E293B'
    };
    try {
      if (window.AndroidBridge?.getInitialStateJson) {
        const raw = window.AndroidBridge.getInitialStateJson();
        if (raw && raw.length > 2) {
          const parsed = JSON.parse(raw);
          return { ...defaults, ...parsed, ammo: { ...defaults.ammo, ...(parsed.ammo || {}) } };
        }
      }
    } catch (e) {
      console.warn('Fallback to default save state:', e);
    }
    return defaults;
  }

  _getSafeViewportSize() {
    const canvas = document.getElementById('game-canvas');
    const w = Math.max(2, Math.floor(window.innerWidth || canvas?.clientWidth || document.documentElement.clientWidth || 1280));
    const h = Math.max(2, Math.floor(window.innerHeight || canvas?.clientHeight || document.documentElement.clientHeight || 720));
    return { w, h };
  }

  _supportsHalfFloatFbo() {
    try {
      const gl = this.renderer.getContext();
      const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
      const hasExt = isWebGL2
        ? Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
        : Boolean(gl.getExtension('OES_texture_half_float') && gl.getExtension('EXT_color_buffer_half_float'));
      if (!hasExt) return false;

      // Probe actual FBO completeness on this GPU/driver
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      const internalFormat = isWebGL2 ? gl.RGBA16F : gl.RGBA;
      const type = isWebGL2 ? gl.HALF_FLOAT : (gl.getExtension('OES_texture_half_float')?.HALF_FLOAT_OES || gl.UNSIGNED_BYTE);
      gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, 4, 4, 0, gl.RGBA, type, null);
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fb);
      gl.deleteTexture(tex);
      return status === gl.FRAMEBUFFER_COMPLETE;
    } catch (_) {
      return false;
    }
  }

  _initRendererAndPostFX() {
    const canvas = document.getElementById('game-canvas');
    const { w, h } = this._getSafeViewportSize();
    this._lastW = w;
    this._lastH = h;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(w, h, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      console.warn('WebGL context lost');
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x7cc0f0);

    const halfFloatOk = this._supportsHalfFloatFbo();

    // Realistic PBR reflections via RoomEnvironment (guarded for drivers without HalfFloat FBOs)
    if (halfFloatOk) {
      try {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();
      } catch (e) {
        console.warn('RoomEnvironment skipped:', e);
      }
    }

    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.25, 2200);

    // PBR + UnrealBloomPass + OutputPass with automatic HalfFloat/UnsignedByte compatibility
    this.useComposer = false;
    try {
      const rtType = halfFloatOk ? THREE.HalfFloatType : THREE.UnsignedByteType;
      const baseRt = new THREE.WebGLRenderTarget(w, h, {
        type: rtType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter
      });
      this.composer = new EffectComposer(this.renderer, baseRt);
      this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.composer.setSize(w, h);
      this.composer.addPass(new RenderPass(this.scene, this.camera));

      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(w, h),
        0.48, // strength
        0.38, // radius
        0.86  // threshold
      );
      if (!halfFloatOk) {
        // Convert internal bloom targets to UnsignedByteType so GLES drivers without HalfFloat still render Bloom
        const patchRt = (rt) => { if (rt && rt.texture) rt.texture.type = THREE.UnsignedByteType; };
        patchRt(this.bloomPass.renderTargetBright);
        (this.bloomPass.renderTargetsHorizontal || []).forEach(patchRt);
        (this.bloomPass.renderTargetsVertical || []).forEach(patchRt);
      }
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.useComposer = true;
    } catch (e) {
      console.warn('EffectComposer init failed, falling back to direct PBR render:', e);
      this.useComposer = false;
    }

    const handleResize = () => this._syncViewportSize(true);
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', () => setTimeout(handleResize, 120));
  }

  _syncViewportSize(force = false) {
    const { w, h } = this._getSafeViewportSize();
    if (!force && w === this._lastW && h === this._lastH) return;
    this._lastW = w;
    this._lastH = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
  }

  _snapCameraToPlayer() {
    const dist = this.interiors.isIndoors() ? 4.2 : 5.4;
    this._camTarget.set(this.player.x, this.player.y + 1.55, this.player.z);
    this._camDesired.set(
      this.player.x + Math.sin(this.cameraYaw) * dist * Math.cos(this.cameraPitch),
      this.player.y + 1.9 + Math.sin(this.cameraPitch) * dist,
      this.player.z + Math.cos(this.cameraYaw) * dist * Math.cos(this.cameraPitch)
    );
    this.camera.position.copy(this._camDesired);
    this.camera.lookAt(this._camTarget);
  }

  _initPlayerAndNpcs() {
    this.player = {
      x: this.state.posX || 0,
      y: this.state.posY || 0,
      z: this.state.posZ || 14,
      vy: 0,
      yaw: 0,
      onGround: true,
      speed: 0
    };
    this.cameraYaw = 0;
    this.cameraPitch = 0.24;
    this.playerVehicle = null;

    this.playerRig = createHumanoidRig({
      shirtColor: this.state.outfitColor || '#1E293B',
      pantsColor: 0x0f172a,
      role: 'player'
    });
    this.playerRig.setWeapon(this.currentWeaponId);
    this.scene.add(this.playerRig.root);

    // Outdoor AI Pedestrians & Police Officers
    this.npcs = [];
    const npcConfigs = [
      { x: 18, z: 22, shirt: 0x3b82f6, role: 'civilian' },
      { x: -18, z: -14, shirt: 0x10b981, role: 'civilian' },
      { x: 42, z: -12, shirt: 0xf43f5e, role: 'civilian' },
      { x: -45, z: 16, shirt: 0x8b5cf6, role: 'civilian' },
      { x: 20, z: -55, shirt: 0xf59e0b, role: 'civilian' },
      { x: -12, z: -545, shirt: 0x84cc16, role: 'civilian' },
      { x: 545, z: 14, shirt: 0xd97706, role: 'civilian' },
      { x: -24, z: 24, shirt: 0x0284c7, hat: 0x0c4a6e, role: 'police' },
      { x: 52, z: 18, shirt: 0x0284c7, hat: 0x0c4a6e, role: 'police' },
      { x: -20, z: -568, shirt: 0x0284c7, hat: 0x0c4a6e, role: 'police' },
      { x: 568, z: -20, shirt: 0x0284c7, hat: 0x0c4a6e, role: 'police' }
    ];
    for (const cfg of npcConfigs) {
      const rig = createHumanoidRig({
        shirtColor: cfg.shirt,
        pantsColor: cfg.role === 'police' ? 0x0f172a : 0x334155,
        hatColor: cfg.hat || null,
        role: cfg.role
      });
      if (cfg.role === 'police') rig.setWeapon('pistol');
      rig.root.position.set(cfg.x, getTerrainHeight(cfg.x, cfg.z), cfg.z);
      this.scene.add(rig.root);
      this.npcs.push({
        rig,
        x: cfg.x, z: cfg.z,
        homeX: cfg.x, homeZ: cfg.z,
        yaw: Math.random() * Math.PI * 2,
        role: cfg.role,
        hp: 100,
        fallen: false,
        respawnTimer: 0,
        shootCd: 1.5,
        wanderTimer: 2 + Math.random() * 4
      });
    }
  }

  _initBulletTracers() {
    this.tracers = [];
    const mat = new THREE.LineBasicMaterial({ color: 0xfef08a });
    for (let i = 0; i < 12; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      this.scene.add(line);
      this.tracers.push({ line, ttl: 0 });
    }
    this.tracerIdx = 0;
  }

  _spawnTracer(p1, p2) {
    const t = this.tracers[this.tracerIdx];
    this.tracerIdx = (this.tracerIdx + 1) % this.tracers.length;
    const pos = t.line.geometry.attributes.position;
    pos.setXYZ(0, p1.x, p1.y, p1.z);
    pos.setXYZ(1, p2.x, p2.y, p2.z);
    pos.needsUpdate = true;
    t.line.visible = true;
    t.ttl = 0.08;
  }

  _restorePositionFromState() {
    if (this.state.interiorId) {
      const b = this.world.buildings.find(x => x.id === this.state.interiorId);
      if (b) {
        const sp = this.interiors.enterBuilding(b, this.state.elevatorFloor || 0);
        this.player.x = sp.x; this.player.y = sp.y; this.player.z = sp.z;
        return;
      }
    }
    this.player.y = getTerrainHeight(this.player.x, this.player.z);
  }

  _wireAndroidHooks() {
    window.__METROPOLI_SET_PAUSED__ = (p) => { this.paused = Boolean(p); };
    window.__METROPOLI_TRIGGER_SAVE__ = () => { this.syncCloudNow(); };
    window.__METROPOLI_APPLY_STATE__ = (jsonStr) => {
      try {
        const parsed = JSON.parse(jsonStr);
        this.state = { ...this.state, ...parsed };
        this.weather.calendarMinutes = this.state.calendarMinutes || 0;
        this.weather.setWeather(this.state.weatherState || 'SERENO');
        this.interiors.clearInterior();
        this.playerVehicle = null;
        this.ui.setDrivingMode(false);
        this.player.x = this.state.posX || 0;
        this.player.z = this.state.posZ || 14;
        this.player.y = getTerrainHeight(this.player.x, this.player.z);
        this.playerRig.setShirtColor(this.state.outfitColor || '#1E293B');
        this.ui.showToast('Partita resettata al 01/01/2023 - 13:24!');
      } catch (e) { console.error(e); }
    };
  }

  // --- FINANCE HELPERS ---
  logTransaction(entry) {
    this.state.transactions.unshift(entry);
    if (this.state.transactions.length > 25) this.state.transactions.length = 25;
  }

  addCash(amount) {
    this.state.cashEur = Math.max(0, this.state.cashEur + amount);
    this.logTransaction(`+€${Math.round(amount)} Contanti`);
  }

  spendCash(amount) {
    if (this.state.cashEur < amount) return false;
    this.state.cashEur -= amount;
    this.logTransaction(`-€${Math.round(amount)} Pagamento contanti`);
    return true;
  }

  addBankMoney(amount, label = 'Accredito Bancario') {
    this.state.bankBalanceEur = Math.max(0, this.state.bankBalanceEur + amount);
    this.logTransaction(`+€${amount.toFixed(0)} ${label}`);
  }

  spendBank(amount, label = 'Addebito Bancario') {
    if (this.state.bankBalanceEur < amount) return false;
    this.state.bankBalanceEur -= amount;
    this.logTransaction(`-€${Math.round(amount)} ${label}`);
    return true;
  }

  syncCloudNow() {
    this.state.calendarMinutes = Math.floor(this.weather.calendarMinutes);
    this.state.weatherState = this.weather.weather;
    this.state.zoneName = this.interiors.isIndoors()
      ? this.interiors.activeBuilding.name
      : getZoneName(this.player.x, this.player.z);
    this.state.posX = Number(this.player.x.toFixed(2));
    this.state.posY = Number(this.player.y.toFixed(2));
    this.state.posZ = Number(this.player.z.toFixed(2));
    this.state.interiorId = this.interiors.activeBuilding ? this.interiors.activeBuilding.id : '';
    this.state.elevatorFloor = this.interiors.activeFloor || 0;

    if (window.AndroidBridge?.saveGameState) {
      window.AndroidBridge.saveGameState(JSON.stringify(this.state));
    }
  }

  // --- COMBAT & WEAPONS ---
  selectWeaponIndex(idx) {
    const order = ['pistol', 'shotgun', 'smg'];
    const target = order[idx];
    if (!target) return;
    if (!this.state.ownedWeapons.includes(target)) {
      this.ui.showToast('Arma non posseduta! Acquistala in Armeria.');
      return;
    }
    this.currentWeaponId = target;
    this.playerRig.setWeapon(target);
    this.sound.playPhoneClick();
  }

  reloadWeapon() {
    this.sound.playBeep(520, 0.08, 0.14, 'square');
    this.ui.showToast(`Ricarica ${this.currentWeaponId.toUpperCase()} pronta!`);
  }

  fireWeapon() {
    if (this.playerVehicle || this.fireCooldown > 0 || this.ui.isModalOpen || this.phone.isOpen) return;
    const w = this.currentWeaponId;
    if ((this.state.ammo[w] || 0) <= 0) {
      this.sound.playBeep(240, 0.05, 0.1, 'square');
      this.ui.showToast('Munizioni esaurite! Acquista colpi in Armeria.');
      return;
    }
    this.state.ammo[w] -= 1;
    this.fireCooldown = w === 'smg' ? 0.12 : w === 'shotgun' ? 0.65 : 0.28;
    this.playerRig.recoil = 0.26;
    this.sound.playGunshot(w);

    const origin = new THREE.Vector3(this.player.x, this.player.y + 1.48, this.player.z);
    const dir = new THREE.Vector3(
      -Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch),
      -Math.sin(this.cameraPitch),
      -Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch)
    ).normalize();

    const range = w === 'shotgun' ? 28 : 65;
    const end = origin.clone().addScaledVector(dir, range);
    this._spawnTracer(origin, end);

    // Check hit against outdoor NPCs
    if (!this.interiors.isIndoors()) {
      const dmg = w === 'shotgun' ? 75 : w === 'smg' ? 28 : 42;
      for (const npc of this.npcs) {
        if (npc.fallen) continue;
        const toNpc = new THREE.Vector3(npc.x - origin.x, (getTerrainHeight(npc.x, npc.z) + 1.1) - origin.y, npc.z - origin.z);
        const proj = toNpc.dot(dir);
        if (proj > 0 && proj < range) {
          const perpSq = toNpc.lengthSq() - proj * proj;
          if (perpSq < 1.35) {
            npc.hp -= dmg;
            if (npc.hp <= 0) {
              npc.fallen = true;
              npc.respawnTimer = 25;
              this.state.wantedLevel = Math.min(5, this.state.wantedLevel + (npc.role === 'police' ? 2 : 1));
              this.state.reputation = Math.max(-100, this.state.reputation - 5);
              this.ui.showToast(`Allerta Polizia! Stelle Wanted: ${this.state.wantedLevel} ★`);
            }
            break;
          }
        }
      }
    }
  }

  damagePlayer(dmg) {
    let rem = dmg;
    if (this.state.armor > 0) {
      const absorb = Math.min(this.state.armor, rem * 0.65);
      this.state.armor = Math.max(0, Math.round(this.state.armor - absorb));
      rem -= absorb;
    }
    this.state.health = Math.max(0, Math.round(this.state.health - rem));
    if (this.state.health <= 0) {
      this._respawnAtNearestER();
    }
  }

  _respawnAtNearestER() {
    const nearestER = this.world.findNearestER(this.player.x, this.player.z);
    this.playerVehicle = null;
    this.ui.setDrivingMode(false);
    const sp = this.interiors.enterBuilding(nearestER, 0);
    this.player.x = sp.x; this.player.y = sp.y; this.player.z = sp.z;
    this.state.health = 100;
    this.state.wantedLevel = 0;
    const fee = Math.min(this.state.cashEur, 150);
    this.state.cashEur -= fee;
    this.weather.advanceMinutes(180);
    this.sound.playBeep(980, 0.25, 0.2);
    this.ui.showToast(`Trasportato d'urgenza al ${nearestER.name}! Ticket: €${Math.round(fee)}`);
    this.syncCloudNow();
  }

  startActiveFieldMission(m) {
    this.activeMission = m;
    this.world.setGpsTarget({ name: m.title, x: m.x, z: m.z });
    this.ui.showToast(`Missione attiva: ${m.title}`);
  }

  // --- CONTEXTUAL [E] INTERACTION ---
  getContextPrompt() {
    if (this.playerVehicle) {
      return `Scendi da ${this.playerVehicle.spec.label}`;
    }
    if (this.interiors.isIndoors()) {
      const it = this.interiors.findNearestInteractable(this.player.x, this.player.z);
      return it ? it.label : null;
    }
    const b = this.world.findNearestBuilding(this.player.x, this.player.z, 5.2);
    if (b) return `Entra in ${b.name}`;
    const v = this.vehicles.findNearestVehicle(this.player.x, this.player.z, 5.2);
    if (v) return `Guida ${v.spec.label}`;
    return null;
  }

  handleInteract() {
    if (this.ui.isModalOpen || this.phone.isOpen) return;

    // Exit vehicle
    if (this.playerVehicle) {
      const v = this.playerVehicle;
      this.playerVehicle = null;
      this.player.x = v.x + Math.cos(v.heading) * 2.6;
      this.player.z = v.z - Math.sin(v.heading) * 2.6;
      this.player.y = getTerrainHeight(this.player.x, this.player.z);
      this.playerRig.root.visible = true;
      this.ui.setDrivingMode(false);
      return;
    }

    // Indoor interactions
    if (this.interiors.isIndoors()) {
      const it = this.interiors.findNearestInteractable(this.player.x, this.player.z);
      if (!it) return;
      const a = it.action;
      if (a.type === 'exit') {
        const out = this.interiors.exitBuilding();
        if (out) {
          this.player.x = out.x; this.player.y = out.y; this.player.z = out.z;
          this.syncCloudNow();
        }
      } else if (a.type === 'elevator') {
        this.ui.openElevatorModal(a.building);
      } else if (a.type === 'sleep') {
        this.weather.advanceMinutes(480); // +8 hours
        this.state.health = 100;
        this.ui.showToast('Hai dormito 8 ore nella Suite! Salute al 100% e nuovo orario.');
        this.syncCloudNow();
      } else if (a.type === 'er_cure') {
        this.medical.openErCureModal(a.building);
      } else if (a.type === 'medical_shift') {
        this.medical.openMedicalShiftHub(a.building);
      } else if (a.type === 'gunshop') {
        this.ui.openGunShopModal();
      } else if (a.type === 'clothing') {
        this.ui.openClothingModal();
      } else if (a.type === 'school') {
        this.school.openSchoolModal();
      } else if (a.type === 'job_center') {
        this.economy.openJobCenterModal();
      } else if (a.type === 'bank_counter') {
        this.economy.openBankCounterModal();
      } else if (a.type === 'bank_robbery') {
        this.economy.startBankVaultRobbery(a.building);
      } else if (a.type === 'market_counter') {
        this.economy.openMarketCounterModal(a.building);
      } else if (a.type === 'gamedev_work') {
        this.economy.openGameDevModal();
      } else if (a.type === 'field_work') {
        this.economy.openFieldWorkModal();
      }
      return;
    }

    // Enter building
    const b = this.world.findNearestBuilding(this.player.x, this.player.z, 5.2);
    if (b) {
      const sp = this.interiors.enterBuilding(b, 0);
      this.player.x = sp.x; this.player.y = sp.y; this.player.z = sp.z;
      this.syncCloudNow();
      return;
    }

    // Enter vehicle
    const v = this.vehicles.findNearestVehicle(this.player.x, this.player.z, 5.2);
    if (v) {
      this.playerVehicle = v;
      v.ai = false;
      this.playerRig.root.visible = false;
      this.ui.setDrivingMode(true);
      this.ui.showToast(`Alla guida: ${v.spec.label}`);
    }
  }

  _updatePlayerOnFoot(dt) {
    const inp = this.ui.input;
    const moveFwd = (inp.forward ? 1 : 0) - (inp.backward ? 1 : 0);
    const moveSide = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);

    const maxSpd = inp.sprint ? 10.5 : 5.4;
    let dx = 0, dz = 0;
    if (moveFwd !== 0 || moveSide !== 0) {
      const len = Math.hypot(moveFwd, moveSide);
      const nf = moveFwd / len;
      const ns = moveSide / len;
      const sinY = Math.sin(this.cameraYaw);
      const cosY = Math.cos(this.cameraYaw);
      dx = (-sinY * nf + cosY * ns) * maxSpd;
      dz = (-cosY * nf - sinY * ns) * maxSpd;
      this.player.yaw = Math.atan2(-dx, -dz);
      this.player.speed = maxSpd;
    } else {
      this.player.speed = 0;
    }

    let nx = this.player.x + dx * dt;
    let nz = this.player.z + dz * dt;

    if (this.interiors.isIndoors() && this.interiors.bounds) {
      const b = this.interiors.bounds;
      nx = THREE.MathUtils.clamp(nx, b.minX, b.maxX);
      nz = THREE.MathUtils.clamp(nz, b.minZ, b.maxZ);
      this.player.x = nx;
      this.player.z = nz;
      const groundY = b.y;
      if (inp.jump && this.player.onGround) { this.player.vy = 6.2; this.player.onGround = false; }
      this.player.vy -= 18 * dt;
      this.player.y += this.player.vy * dt;
      if (this.player.y <= groundY) { this.player.y = groundY; this.player.vy = 0; this.player.onGround = true; }
    } else {
      const res = this.world.resolveWallCollision(nx, nz, 0.65);
      this.player.x = res.x;
      this.player.z = res.z;
      const groundY = getTerrainHeight(this.player.x, this.player.z);
      if (inp.jump && this.player.onGround) { this.player.vy = 6.8; this.player.onGround = false; }
      this.player.vy -= 18 * dt;
      this.player.y += this.player.vy * dt;
      if (this.player.y <= groundY) { this.player.y = groundY; this.player.vy = 0; this.player.onGround = true; }
    }

    this.playerRig.root.position.set(this.player.x, this.player.y, this.player.z);
    this.playerRig.root.rotation.y = this.player.yaw;
    this.playerRig.animate(dt, this.player.speed, this.ui.input.fire || this.fireCooldown > 0, false);
  }

  _updateOutdoorNpcs(dt) {
    if (this.interiors.isIndoors()) return;
    for (const n of this.npcs) {
      if (n.fallen) {
        n.rig.animate(dt, 0, false, true);
        n.respawnTimer -= dt;
        if (n.respawnTimer <= 0) {
          n.fallen = false; n.hp = 100; n.x = n.homeX; n.z = n.homeZ;
        }
        continue;
      }

      const distP = Math.hypot(this.player.x - n.x, this.player.z - n.z);
      let spd = 2.1;
      let aiming = false;

      if (n.role === 'police' && this.state.wantedLevel > 0 && distP < 65) {
        n.yaw = Math.atan2(-(this.player.x - n.x), -(this.player.z - n.z));
        if (distP > 14) {
          spd = 5.2;
          n.x -= Math.sin(n.yaw) * spd * dt;
          n.z -= Math.cos(n.yaw) * spd * dt;
        } else {
          spd = 0;
          aiming = true;
          n.shootCd -= dt;
          if (n.shootCd <= 0) {
            n.shootCd = Math.max(0.7, 1.8 - this.state.wantedLevel * 0.18);
            this.sound.playGunshot('pistol');
            this._spawnTracer(
              new THREE.Vector3(n.x, getTerrainHeight(n.x, n.z) + 1.45, n.z),
              new THREE.Vector3(this.player.x, this.player.y + 1.2, this.player.z)
            );
            this.damagePlayer(6 + this.state.wantedLevel * 2);
          }
        }
      } else {
        n.wanderTimer -= dt;
        if (n.wanderTimer <= 0) {
          n.wanderTimer = 3 + Math.random() * 4;
          n.yaw = Math.random() * Math.PI * 2;
        }
        const nx = n.x - Math.sin(n.yaw) * spd * dt;
        const nz = n.z - Math.cos(n.yaw) * spd * dt;
        if (Math.hypot(nx - n.homeX, nz - n.homeZ) < 28) {
          const res = this.world.resolveWallCollision(nx, nz, 0.6);
          n.x = res.x; n.z = res.z;
        } else {
          n.yaw += Math.PI;
        }
      }

      n.rig.root.position.set(n.x, getTerrainHeight(n.x, n.z), n.z);
      n.rig.root.rotation.y = n.yaw;
      n.rig.animate(dt, spd, aiming, false);
    }
  }

  _updateMissionCheck() {
    if (!this.activeMission || this.interiors.isIndoors()) return;
    const m = this.activeMission;
    const dist = Math.hypot(this.player.x - m.x, this.player.z - m.z);
    if (dist < 9.5) {
      this.activeMission = null;
      this.world.setGpsTarget(null);
      if (m.type === 'crime') {
        this.addCash(m.reward);
        this.state.wantedLevel = Math.min(5, this.state.wantedLevel + (m.wantedBoost || 2));
        this.state.reputation = Math.max(-100, this.state.reputation + m.rep);
        this.sound.playBankAlarm();
        this.ui.showToast(`Contratto Crime completato: +€${m.reward}! Attenzione alla Polizia!`);
      } else {
        this.workedToday = true;
        this.addBankMoney(m.reward, m.title);
        this.state.reputation += (m.rep || 3);
        this.sound.playCashRegister();
        this.ui.showToast(`Lavoro completato: +€${m.reward} netti e +${m.rep} Reputazione!`);
      }
      this.syncCloudNow();
    }
  }

  _updateCamera(dt) {
    const { dx, dy } = this.ui.consumeCameraDelta();
    this.cameraYaw -= dx;
    this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy, -0.45, 0.85);

    if (this.playerVehicle) {
      const v = this.playerVehicle;
      // Gently align camera behind moving vehicle unless user is dragging look
      if (Math.abs(dx) < 0.0005 && Math.abs(v.speed) > 2) {
        let diff = v.heading - this.cameraYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.cameraYaw += diff * Math.min(1, dt * 3.5);
      }
      this._camTarget.set(v.x, v.y + 1.9, v.z);
      const dist = 8.4;
      this._camDesired.set(
        v.x + Math.sin(this.cameraYaw) * dist * Math.cos(this.cameraPitch),
        v.y + 2.5 + Math.sin(this.cameraPitch) * dist,
        v.z + Math.cos(this.cameraYaw) * dist * Math.cos(this.cameraPitch)
      );
    } else {
      const dist = this.interiors.isIndoors() ? 4.2 : 5.4;
      this._camTarget.set(this.player.x, this.player.y + 1.55, this.player.z);
      this._camDesired.set(
        this.player.x + Math.sin(this.cameraYaw) * dist * Math.cos(this.cameraPitch),
        this.player.y + 1.9 + Math.sin(this.cameraPitch) * dist,
        this.player.z + Math.cos(this.cameraYaw) * dist * Math.cos(this.cameraPitch)
      );
      if (!this.interiors.isIndoors()) {
        const minCamY = getTerrainHeight(this._camDesired.x, this._camDesired.z) + 0.7;
        if (this._camDesired.y < minCamY) this._camDesired.y = minCamY;
      }
    }

    this.camera.position.lerp(this._camDesired, Math.min(1, dt * 11));
    this.camera.lookAt(this._camTarget);
  }

  _loop() {
    requestAnimationFrame(() => this._loop());
    const dt = Math.min(0.05, this.clock.getDelta());
    if (this.paused) return;

    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.ui.input.fire && this.currentWeaponId === 'smg' && this.fireCooldown <= 0) {
      this.fireWeapon();
    }

    // Update player & vehicles
    if (this.playerVehicle) {
      this.player.x = this.playerVehicle.x;
      this.player.y = this.playerVehicle.y;
      this.player.z = this.playerVehicle.z;
    } else if (!this.ui.isModalOpen && !this.phone.isOpen) {
      this._updatePlayerOnFoot(dt);
    }

    const focusPos = this._camTarget.set(this.player.x, this.player.y, this.player.z);
    const { parts, meta, isNight } = this.weather.update(dt, focusPos, this.interiors.isIndoors());

    this.vehicles.update(dt, this.playerVehicle, this.ui.input, this.player, this.state.wantedLevel, isNight);
    this.world.updateDoors(dt, this.player);
    this.interiors.update(dt);
    this._updateOutdoorNpcs(dt);
    this._updateMissionCheck();
    this._updateCamera(dt);

    // Update tracers
    for (const t of this.tracers) {
      if (t.ttl > 0) {
        t.ttl -= dt;
        if (t.ttl <= 0) t.line.visible = false;
      }
    }

    // Procedural Web Audio update
    const inHosp = this.interiors.isIndoors() && (this.interiors.activeBuilding.type === 'hospital' || this.interiors.activeBuilding.type === 'er');
    const sirenOn = Boolean((this.playerVehicle && this.playerVehicle.sirenOn) || this.state.wantedLevel > 0);
    const sirenType = this.playerVehicle?.type === 'ambulanza' ? 'ambulance' : 'police';
    this.sound.update(dt, {
      inVehicle: Boolean(this.playerVehicle),
      speedKmh: this.playerVehicle ? Math.abs(this.playerVehicle.speed) * 3.6 : 0,
      rainIntensity: this.interiors.isIndoors() ? 0 : meta.rain,
      sirenOn,
      sirenType,
      inHospital: inHosp
    });

    // HUD & Minimap
    const zone = this.interiors.isIndoors()
      ? `${this.interiors.activeBuilding.name}${this.interiors.activeBuilding.type === 'tower' ? ` (${this.interiors.activeFloor === 30 ? 'T' : 'P' + this.interiors.activeFloor})` : ''}`
      : getZoneName(this.player.x, this.player.z);
    this.ui.updateHud(parts, this.weather.weather, zone, this.getContextPrompt());

    // Periodic cloud auto-save every 35s
    this.autoSaveTimer += dt;
    if (this.autoSaveTimer >= 35) {
      this.autoSaveTimer = 0;
      this.syncCloudNow();
    }

    // Keep canvas & camera synced with dynamic Android WebView layout
    this._syncViewportSize(false);

    // Render with PBR + UnrealBloomPass (with automatic black-frame safety fallback)
    this._renderScene();
  }

  _isBackbufferAllBlack() {
    try {
      const gl = this.renderer.getContext();
      const bw = gl.drawingBufferWidth;
      const bh = gl.drawingBufferHeight;
      if (bw < 4 || bh < 4) return false;
      const px = new Uint8Array(4);
      const samples = [
        [0.5, 0.5],
        [0.5, 0.85],
        [0.25, 0.5],
        [0.75, 0.5],
        [0.5, 0.2]
      ];
      for (const [fx, fy] of samples) {
        gl.readPixels(Math.floor(bw * fx), Math.floor(bh * fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        if (px[0] > 2 || px[1] > 2 || px[2] > 2) return false;
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  _renderScene() {
    try {
      if (this.useComposer && this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }

      // One-time visual self-check on early frames to guarantee WebGL never stays black on virtual GPUs
      this._framesRendered += 1;
      if (!this._renderSelfChecked && this._framesRendered === 4) {
        this._renderSelfChecked = true;
        if (this._isBackbufferAllBlack()) {
          if (this.useComposer) {
            console.warn('Composer produced black frame; switching to direct PBR renderer.');
            this.useComposer = false;
            this.renderer.render(this.scene, this.camera);
          }
          if (this._isBackbufferAllBlack()) {
            console.warn('Direct render still black; resetting environment/shadowMap for compatibility.');
            this.scene.environment = null;
            this.renderer.shadowMap.enabled = false;
            this.renderer.render(this.scene, this.camera);
          }
        }
      }
    } catch (e) {
      console.error('Render error, switching to direct renderer:', e);
      this.useComposer = false;
      try { this.renderer.render(this.scene, this.camera); } catch (_) {}
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__GAME__ = new NuovaVitaGame();
});
