import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { SoundEngine } from './audio.js';
import { WeatherCalendarSystem } from './weather.js';
import { OpenWorld, getTerrainHeight, getSurfaceHeight, getZoneName } from './world.js';
import { waterHeight, SEA_LEVEL, LIDO_DOCK_POS, LIDO_KIOSK_POS } from './world_flora.js';
import { VehicleManager, createHumanoidRig } from './vehicles.js';
import { InteriorSystem } from './interiors.js';
import { EconomyJobsController } from './economy_jobs.js';
import { MedicalController } from './medical.js';
import { SchoolController } from './school.js';
import { SmartphoneController } from './phone.js';
import { UiController } from './ui.js';
import { GraphicsSettingsManager } from './graphics_settings.js';
import { TourFlightController } from './tour_flight.js';
import { NpcDialogueAI } from './npc_ai.js';
import { ActivitiesController } from './activities.js';
import { StoryCampaignController, createDefaultStoryState, sanitizeStoryState } from './story.js';
import { FaroPrologueController } from './faro_prologue.js';

class NuovaVitaGame {
  constructor() {
    this.paused = false;
    this.workedToday = false;
    this.activeMission = null;
    this.autoSaveTimer = 0;
    this.fireCooldown = 0;
    this.reverseCamTimer = 0;
    this.camTransitionTimer = 0;
    this.arrestTimer = 0;
    this.driftRewardTimer = 0;
    this.driftRewardCd = 0;
    this.overtakeRewardCd = 0;
    this.visitedZones = new Set(['Metropoli', 'Metropoli Centro', 'Centro Nord']);
    this.maxNpcs = 22;
    this._crashLock = false;
    this._activeShakeDur = 0;
    this._activeShakeAmp = 0;
    this._rafId = null;
    this._elapsedSec = 0;

    // Swimming, Diving & Bubbles state (#117, #118, #184)
    this.isSwimming = false;
    this.isUnderwater = false;
    this.oxygen = 100;
    this._bubbleTimer = 0;
    this._bubbles = [];

    // Pre-allocated scratch vectors (zero per-frame GC #213)
    this._camTarget = new THREE.Vector3();
    this._camDesired = new THREE.Vector3();
    this._tmpOrigin = new THREE.Vector3();
    this._tmpDir = new THREE.Vector3();
    this._tmpEnd = new THREE.Vector3();
    this._tmpNpcVec = new THREE.Vector3();

    this.state = this._loadInitialState();
    this.currentWeaponId = this.state.ownedWeapons[0] || 'pistol';

    this._initRendererAndPostFX();
    this.sound = new SoundEngine();
    this.weather = new WeatherCalendarSystem(this.scene, this.sound, () => {
      this.economy.processDailyContractTick();
    });
    this.weather.calendarMinutes = this.state.calendarMinutes || 0;
    this.weather.setWeather(this.state.weatherState || 'SERENO', true);

    this.world = new OpenWorld(this.scene, this.weather);
    this.vehicles = new VehicleManager(
      this.scene,
      this.world,
      this.sound,
      (patrolCar) => this._spawnDismountedPoliceOfficers(patrolCar),
      (jet, hitPos) => this._handleJetHighSpeedCrash(jet, hitPos),
      (gate) => this._handleTollSmash(gate)
    );
    this.interiors = new InteriorSystem(this.scene, this.world, this.sound);

    this.economy = new EconomyJobsController(this);
    this.medical = new MedicalController(this);
    this.school = new SchoolController(this);
    this.phone = new SmartphoneController(this);
    this.ui = new UiController(this);
    this.graphics = new GraphicsSettingsManager();
    this.tourFlight = new TourFlightController(this);
    this.npcAI = new NpcDialogueAI(this);
    this.activities = new ActivitiesController(this);

    this._initPlayerAndNpcs();
    this.story = new StoryCampaignController(this);
    this.faroPrologue = new FaroPrologueController(this);
    this._initBulletTracers();
    this._initUnderwaterBubbles();
    this._restorePositionFromState();
    this._wireAndroidHooks();

    // Apply persisted Graphics & Audio Settings
    this.graphics.applyToGame(this);
    this.sound.setVolumes(this.graphics.volSfx ?? 0.85, this.graphics.volAmbient ?? 0.70);

    this._snapCameraToPlayer();

    window.__METROPOLI_BOOT_OK__ = true;
    setTimeout(() => {
      document.getElementById('boot-screen')?.classList.add('hidden');
      if (this._isFreshNewGame && !this.state.story?.prologueCompleted) {
        try {
          this.faroPrologue.start(false);
        } catch (err) {
          console.warn('Faro prologue fallback:', err);
          this.story.startIntroIfNeeded();
        }
      } else {
        this.ui.showToast(`Benvenuto in Nuova Vita: Metropoli • ${this.weather.getDateParts().shortFormatted}`);
        try { this.story.startIntroIfNeeded(); } catch (err) { console.warn('Story intro skip:', err); }
      }
    }, 320);

    this.clock = new THREE.Clock();
    this._framesRendered = 0;
    this._renderSelfChecked = false;
    this._startLoop();
  }

  _startLoop() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    const step = () => {
      this._rafId = requestAnimationFrame(step);
      this._loop();
    };
    this._rafId = requestAnimationFrame(step);
  }

  _loadInitialState() {
    const defaults = {
      calendarMinutes: 0,
      cashEur: 850,
      bankBalanceEur: 2500,
      reputation: 10,
      health: 100,
      armor: 50,
      energy: 100,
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
      outfitColor: '#1E293B',
      outfitId: 'noir',
      ownedProperties: ['starter_studio_periferia'],
      garageVehicles: [],
      collectiblesFound: [],
      raceRecords: {},
      stats: { kmPercorsi: 0, velMax: 0, rapine: 0, lavoriCompletati: 0 },
      story: createDefaultStoryState()
    };
    this._isFreshNewGame = true;
    try {
      if (window.AndroidBridge?.getInitialStateJson) {
        const raw = window.AndroidBridge.getInitialStateJson();
        if (raw && raw.length > 2) {
          const parsed = JSON.parse(raw);
          const rawStory = parsed.story && typeof parsed.story === 'object' ? parsed.story : null;
          const hasPriorProgress = Boolean(
            (parsed.calendarMinutes || 0) > 0 ||
            rawStory?.introSeen === true ||
            (Array.isArray(rawStory?.completedMissions) && rawStory.completedMissions.length > 0) ||
            (parsed.stats?.kmPercorsi || 0) > 0
          );
          const explicitPrologueFlag = rawStory && typeof rawStory.prologueCompleted === 'boolean'
            ? rawStory.prologueCompleted
            : null;
          const isExistingPlayedSave = explicitPrologueFlag === true || (explicitPrologueFlag === null && hasPriorProgress);
          this._isFreshNewGame = !isExistingPlayedSave;
          return {
            ...defaults,
            ...parsed,
            ammo: { ...defaults.ammo, ...(parsed.ammo || {}) },
            stats: { ...defaults.stats, ...(parsed.stats || {}) },
            ownedProperties: Array.isArray(parsed.ownedProperties) && parsed.ownedProperties.length > 0
              ? parsed.ownedProperties
              : defaults.ownedProperties,
            garageVehicles: Array.isArray(parsed.garageVehicles) ? parsed.garageVehicles : [],
            collectiblesFound: Array.isArray(parsed.collectiblesFound) ? parsed.collectiblesFound : [],
            raceRecords: parsed.raceRecords || {},
            story: sanitizeStoryState(parsed.story, isExistingPlayedSave)
          };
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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.0));
    this.renderer.setSize(w, h, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = false;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      console.warn('WebGL context lost');
    });
    canvas.addEventListener('webglcontextrestored', () => {
      console.info('WebGL context restored');
      this._syncViewportSize(true);
    });
    document.addEventListener('visibilitychange', () => {
      if (this.sound && this.sound.ctx) {
        try {
          if (document.hidden) this.sound.ctx.suspend();
          else if (!this.paused) this.sound.ctx.resume();
        } catch (_) {}
      }
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x7cc0f0);

    const halfFloatOk = this._supportsHalfFloatFbo();
    if (halfFloatOk) {
      try {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();
      } catch (e) {
        console.warn('RoomEnvironment skipped:', e);
      }
    }

    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.25, 3400);

    this.useComposer = false;
    try {
      const rtType = halfFloatOk ? THREE.HalfFloatType : THREE.UnsignedByteType;
      const baseRt = new THREE.WebGLRenderTarget(w, h, {
        type: rtType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter
      });
      this.composer = new EffectComposer(this.renderer, baseRt);
      this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.0));
      this.composer.setSize(w, h);
      this.composer.addPass(new RenderPass(this.scene, this.camera));

      // Half-res Bloom (disabled on Low/Medium presets; threshold >= 0.92 for 120 FPS!)
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(2, Math.floor(w * 0.5)), Math.max(2, Math.floor(h * 0.5))),
        0.24,
        0.34,
        0.93
      );
      this.bloomPass.enabled = false;
      if (!halfFloatOk) {
        const patchRt = (rt) => { if (rt && rt.texture) rt.texture.type = THREE.UnsignedByteType; };
        patchRt(this.bloomPass.renderTargetBright);
        (this.bloomPass.renderTargetsHorizontal || []).forEach(patchRt);
        (this.bloomPass.renderTargetsVertical || []).forEach(patchRt);
      }
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.useComposer = true;
    } catch (e) {
      console.warn('EffectComposer init failed, falling back to direct render:', e);
      this.useComposer = false;
    }

    let resizeTimer = null;
    const handleResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => this._syncViewportSize(true), 120);
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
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

  _clampCameraInsideBounds(vec, bounds) {
    if (!bounds) return;
    const m = 0.45;
    vec.x = THREE.MathUtils.clamp(vec.x, bounds.minX + m, bounds.maxX - m);
    vec.z = THREE.MathUtils.clamp(vec.z, bounds.minZ + m, bounds.maxZ - m);
    const minY = (bounds.floorY ?? bounds.y ?? 0) + 0.95;
    const maxY = (bounds.ceilY ?? (minY + 4.0)) - 0.42;
    vec.y = THREE.MathUtils.clamp(vec.y, minY, Math.max(minY + 0.3, maxY));
  }

  _snapCameraToPlayer() {
    const activeBounds = this.tourFlight?.active ? this.tourFlight.bounds : (this.interiors.isIndoors() ? this.interiors.bounds : null);
    const dist = this.tourFlight?.active ? 2.4 : (activeBounds ? 3.8 : 5.4);
    this._camTarget.set(this.player.x, this.player.y + 1.55, this.player.z);
    this._camDesired.set(
      this.player.x + Math.sin(this.cameraYaw) * dist * Math.cos(this.cameraPitch),
      this.player.y + (activeBounds ? 1.7 : 1.9) + Math.sin(this.cameraPitch) * dist,
      this.player.z + Math.cos(this.cameraYaw) * dist * Math.cos(this.cameraPitch)
    );
    if (activeBounds) this._clampCameraInsideBounds(this._camDesired, activeBounds);
    this.camera.position.copy(this._camDesired);
    this.camera.lookAt(this._camTarget);
  }

  _initUnderwaterBubbles() {
    const geo = new THREE.SphereGeometry(0.11, 6, 6);
    const mat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.78 });
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      this.scene.add(m);
      this._bubbles.push({ mesh: m, ttl: 0, vy: 1.5 });
    }
  }

  _spawnUnderwaterBubble(x, y, z) {
    for (const b of this._bubbles) {
      if (b.ttl <= 0) {
        b.mesh.position.set(x + (Math.random() - 0.5) * 0.28, y, z + (Math.random() - 0.5) * 0.28);
        b.mesh.visible = true;
        b.ttl = 1.4;
        b.vy = 1.2 + Math.random() * 0.6;
        return;
      }
    }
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

    this.cameraShake = 0;
    this.npcs = [];
    let npcUid = 1;

    const names = [
      'Marco', 'Giulia', 'Sofia', 'Luca', 'Elena', 'Davide', 'Chiara', 'Matteo', 'Sara', 'Alessandro',
      'Francesca', 'Lorenzo', 'Beatrice', 'Federico', 'Martina', 'Gabriele', 'Alice', 'Riccardo', 'Giorgia', 'Simone',
      'Tommaso', 'Vittoria', 'Edoardo', 'Camilla', 'Filippo', 'Noemi', 'Andrea', 'Greta', 'Diego', 'Bianca',
      'Pietro', 'Marta', 'Antonio', 'Valentina', 'Nicola', 'Elisa', 'Stefano', 'Serena', 'Paolo', 'Federica'
    ];
    const jobs = [
      'Pendolare', 'Studentessa', 'Commerciante', 'Sviluppatore', 'Infermiera', 'Architetto', 'Turista',
      'Impiegato', 'Designer', 'Avvocato', 'Ingegnere', 'Giornalista', 'Barista', 'Pilota', 'Artigiano'
    ];
    const shirts = [0x3b82f6, 0x10b981, 0xf43f5e, 0x8b5cf6, 0xf59e0b, 0x06b6d4, 0xec4899, 0x84cc16, 0x14b8a6, 0xd97706, 0x6366f1, 0xe11d48, 0x0284c7, 0x334155];

    const addNpc = (cfg) => {
      const rig = createHumanoidRig({
        shirtColor: cfg.shirt,
        pantsColor: cfg.role === 'police' ? 0x0f172a : 0x334155,
        hatColor: cfg.hat || null,
        role: cfg.role,
        hasBackpack: cfg.role === 'civilian' && Math.random() < 0.32
      });
      if (cfg.role === 'police') rig.setWeapon('pistol');
      const sy = getSurfaceHeight(cfg.x, cfg.z);
      rig.root.position.set(cfg.x, sy, cfg.z);
      this.scene.add(rig.root);
      const npcObj = {
        id: `npc_${npcUid++}`,
        rig,
        name: cfg.name,
        jobTitle: cfg.jobTitle,
        zoneTag: cfg.zoneTag || 'metropoli',
        x: cfg.x, z: cfg.z,
        homeX: cfg.x, homeZ: cfg.z,
        yaw: cfg.yaw ?? (Math.random() * Math.PI * 2),
        walkAxis: cfg.walkAxis || null,
        walkDir: cfg.walkDir || 1,
        role: cfg.role,
        patrolCar: cfg.patrolCar || null,
        hp: 100,
        fallen: false,
        respawnTimer: 0,
        shootCd: 1.4,
        wanderTimer: 3 + Math.random() * 5,
        state: 'stroll',
        talkTimer: 0,
        fleeTimer: 0,
        hitCooldown: 0,
        knockVx: 0,
        knockVz: 0,
        warnedOnce: false,
        greetedOnce: false
      };
      this.npcs.push(npcObj);
      return npcObj;
    };
    this._addOutdoorNpc = addNpc;

    // 32 Metropoli sidewalk citizens
    let nIdx = 0;
    const avenues = [-264, -198, -132, -66, 0, 66, 132, 198, 264];
    for (let i = 0; i < 32; i++) {
      const isNS = i % 2 === 0;
      const ave = avenues[i % avenues.length];
      const side = (i % 4 < 2) ? 9.1 : -9.1;
      const along = -240 + ((i * 53) % 480);
      const x = isNS ? (ave + side) : along;
      const z = isNS ? along : (ave + side);
      const dir = (i % 3 === 0) ? -1 : 1;
      addNpc({
        x, z,
        shirt: shirts[i % shirts.length],
        role: 'civilian',
        zoneTag: 'metropoli',
        name: names[nIdx % names.length],
        jobTitle: jobs[nIdx % jobs.length],
        walkAxis: isNS ? 'ns' : 'ew',
        walkDir: dir,
        yaw: isNS ? (dir > 0 ? Math.PI : 0) : (dir > 0 ? -Math.PI / 2 : Math.PI / 2)
      });
      nIdx++;
    }

    // 4 Coastal Airport citizens
    for (const [ax, az, job] of [[-128, 492, 'Viaggiatore'], [-96, 488, 'Hostess'], [-180, 495, 'Tecnico Hangar'], [18, 535, 'Pilota']]) {
      addNpc({ x: ax, z: az, shirt: shirts[nIdx % shirts.length], role: 'civilian', zoneTag: 'airport', name: names[nIdx % names.length], jobTitle: job });
      nIdx++;
    }

    // 11 Valverde & Lido Valverde citizens (#218 guarantee >= 10!)
    const valverdePts = [
      [-12, -856, 'Agricoltore di Valverde'], [14, -892, 'Fornaia di Valverde'], [-54, -880, 'Viticoltore'], [54, -880, 'Insegnante'],
      [-22, -965, 'Bagnante Lido'], [12, -975, 'Bagnino Lido'], [-40, -1010, 'Skipper Motoscafo'], [28, -940, 'Turista Mare'],
      [-64, -845, 'Negoziante Nautica'], [42, -845, 'Architetto Costiero'], [0, -915, 'Barista Valverde']
    ];
    for (const [vx, vz, job] of valverdePts) {
      addNpc({ x: vx, z: vz, shirt: shirts[nIdx % shirts.length], role: 'civilian', zoneTag: 'valverde', name: names[nIdx % names.length], jobTitle: job });
      nIdx++;
    }

    // 11 Pietralta citizens (#218 guarantee >= 10!)
    const pietraltaPts = [
      [922, 14, 'Artigiano di Pietralta'], [952, -16, 'Albergatrice'], [940, 56, 'Guida Montana'], [940, -56, 'Commerciante'],
      [895, 22, 'Escursionista'], [960, 26, 'Fotografa Canyon'], [910, -34, 'Restauratore'], [972, -40, 'Sommelier'],
      [882, -18, 'Operaio Viadotto'], [935, 0, 'Sindaco Locale'], [958, 48, 'Studentessa']
    ];
    for (const [px, pz, job] of pietraltaPts) {
      addNpc({ x: px, z: pz, shirt: shirts[nIdx % shirts.length], role: 'civilian', zoneTag: 'pietralta', name: names[nIdx % names.length], jobTitle: job });
      nIdx++;
    }

    // 12 Lingotto Financial District & Zecca di Stato citizens (guarantee >= 10 active!)
    const lingottoPts = [
      [-860, 250, 'Analista Finanziario'], [-846, 278, 'Direttrice Banca'], [-893, 252, 'Tecnico Zecca'],
      [-880, 212, 'Operatore Stampa'], [-828, 224, 'Broker Lingotto'], [-812, 298, 'Avvocato Societario'],
      [-908, 298, 'Ingegnere Sicurezza'], [-860, 314, 'Giornalista Economica'], [-840, 198, 'Architetto Torri'],
      [-922, 240, 'Consulente Fiscale'], [-802, 254, 'Impiegato Lingotto'], [-872, 274, 'Curatore Piazza Moneta']
    ];
    for (const [lx, lz, job] of lingottoPts) {
      addNpc({ x: lx, z: lz, shirt: shirts[nIdx % shirts.length], role: 'civilian', zoneTag: 'lingotto', name: names[nIdx % names.length], jobTitle: job });
      nIdx++;
    }

    // 7 Dedicated Foot-Patrol Police Officers across all 4 cities & Airport
    const policeStarts = [
      { x: -10, z: 24, name: 'Agente Rossi', jobTitle: 'Polizia Locale' },
      { x: 56, z: 18, name: 'Agente Conti', jobTitle: 'Polizia di Stato' },
      { x: -76, z: -48, name: 'Agente Ferri', jobTitle: 'Squadra Mobile' },
      { x: -52, z: 446, name: 'Agente Marino', jobTitle: 'Polizia Aeroportuale' },
      { x: -14, z: -872, name: 'Agente Greco', jobTitle: 'Pattuglia Valverde' },
      { x: 928, z: -14, name: 'Agente Moretti', jobTitle: 'Pattuglia Pietralta' },
      { x: -876, z: 256, name: 'Agente Lombardi', jobTitle: 'Pattuglia Zecca Lingotto' }
    ];
    for (const p of policeStarts) {
      addNpc({ x: p.x, z: p.z, shirt: 0x0284c7, hat: 0x0c4a6e, role: 'police', name: p.name, jobTitle: p.jobTitle });
    }
  }

  _handleTollSmash(gate) {
    this.state.wantedLevel = Math.min(5, (this.state.wantedLevel || 0) + 1);
    this.state.reputation = Math.max(-100, this.state.reputation - 3);
    this.ui.showPoliceRadio(`Sbarra ${gate.label} forzata senza pedaggio! +1 ★ Wanted!`);
    this.ui.vibrate?.(45);
  }

  _spawnDismountedPoliceOfficers(patrolCar) {
    if (!patrolCar || this.interiors.isIndoors()) return;
    this._despawnPatrolCarOfficers(patrolCar);

    const sides = [-1, 1];
    const italianSurnames = ['Bianchi', 'Esposito', 'Romano', 'Gallo', 'Costa', 'Fontana', 'Rinaldi', 'Leone', 'De Luca', 'Mancini'];
    const baseIdx = Math.floor(Math.random() * italianSurnames.length);
    const officerNames = [
      `Agente ${italianSurnames[baseIdx % italianSurnames.length]}`,
      `Agente ${italianSurnames[(baseIdx + 3) % italianSurnames.length]}`
    ];
    patrolCar.dismountedOfficers = [];

    sides.forEach((side, idx) => {
      const offDist = patrolCar.spec.width * 0.5 + 1.15;
      let sx = patrolCar.x + Math.cos(patrolCar.heading) * (side * offDist);
      let sz = patrolCar.z - Math.sin(patrolCar.heading) * (side * offDist);
      const wRes = this.world.resolveWallCollision(sx, sz, 0.55);
      sx = wRes.x; sz = wRes.z;
      const officer = this._addOutdoorNpc({
        x: sx, z: sz,
        shirt: 0x0284c7, hat: 0x0c4a6e,
        role: 'police',
        name: officerNames[idx],
        jobTitle: 'Polizia di Stato',
        patrolCar
      });
      officer.state = 'police_chase';
      patrolCar.dismountedOfficers.push(officer);
    });

    const dToP = Math.hypot(patrolCar.x - this.player.x, patrolCar.z - this.player.z);
    if (dToP <= 35) {
      this.sound.playBeep(880, 0.14, 0.22, 'sawtooth');
      this.ui.showPoliceRadio(`${officerNames[0]}: ALT! POLIZIA! Fermati subito!`);
    }
  }

  _handleJetHighSpeedCrash(jet, _impactPoint) {
    if (this._crashLock) return;
    this._crashLock = true;
    this.playerVehicle = null;
    this.ui.setDrivingMode(false, false);

    this.ui.triggerCrashFade(
      "Ricovero d'urgenza • Ospedale Metropoli",
      () => {
        this.interiors.clearInterior();
        this.player.x = -33;
        this.player.z = -11.5;
        this.player.y = getSurfaceHeight(-33, -11.5);
        this.player.vy = 0;
        this.player.speed = 0;
        this.player.yaw = Math.PI;
        this.cameraYaw = Math.PI;
        this.cameraPitch = 0.22;
        this.playerRig.root.visible = true;
        this.playerRig.root.position.set(this.player.x, this.player.y, this.player.z);
        this.playerRig.root.rotation.y = this.player.yaw;
        this._snapCameraToPlayer();

        this.state.health = 100;
        this.state.energy = 100;
        this.state.wantedLevel = Math.max(0, (this.state.wantedLevel || 0) - 1);
        const ticket = Math.min(this.state.cashEur, 150);
        if (ticket > 0) {
          this.state.cashEur -= ticket;
          this.logTransaction(`-€${Math.round(ticket)} Ticket Pronto Soccorso`);
          this.ui.showCashDelta(-ticket);
        }
        this.syncCloudNow();
      },
      () => {
        this._crashLock = false;
        this.ui.showToast('Dimesso da Ospedale Metropoli • Velivolo in riparazione in Aeroporto (15s)');
      }
    );
  }

  _despawnPatrolCarOfficers(patrolCar) {
    if (!patrolCar.dismountedOfficers || patrolCar.dismountedOfficers.length === 0) return;
    for (const off of patrolCar.dismountedOfficers) {
      this.scene.remove(off.rig.root);
      const idx = this.npcs.indexOf(off);
      if (idx !== -1) this.npcs.splice(idx, 1);
    }
    patrolCar.dismountedOfficers = [];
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
    this.player.y = getSurfaceHeight(this.player.x, this.player.z);
  }

  setGpsTarget(x, z, name) {
    this.world.setGpsTarget({ name, x, z });
    this.ui.showToast(`GPS impostato: ${name}`);
  }

  summonGarageVehicle(entry) {
    if (this.interiors.isIndoors()) {
      const out = this.interiors.exitBuilding();
      if (out) { this.player.x = out.x; this.player.y = out.y; this.player.z = out.z; }
    }
    const mapType = {
      scooter: 'scooter',
      sedan: 'berlina',
      suv: 'suv',
      sport: 'sportiva',
      boat: 'boat',
      seaplane: 'seaplane',
      touring_plane: 'touring_plane',
      helicopter: 'helicopter',
      jet: 'jet'
    };
    const vType = mapType[entry.type] || 'sportiva';
    let sx = this.player.x + 6;
    let sz = this.player.z + 6;
    if (vType === 'boat' || vType === 'seaplane') {
      sx = LIDO_DOCK_POS.x + 8;
      sz = LIDO_DOCK_POS.z - 6;
      this.setGpsTarget(sx, sz, `${entry.name} al Pontile Lido`);
      this.ui.showToast(`${entry.name} ormeggiato al Pontile Lido Valverde!`);
    } else if (vType === 'touring_plane' || vType === 'helicopter' || vType === 'jet') {
      sx = vType === 'helicopter' ? 15 : -175;
      sz = vType === 'helicopter' ? 520 : 512;
      this.setGpsTarget(sx, sz, `${entry.name} in Aeroporto`);
      this.ui.showToast(`${entry.name} pronto al piazzale dell'Aeroporto!`);
    } else {
      this.ui.showToast(`${entry.name} consegnato vicino a te!`);
    }
    this.vehicles.spawnVehicle(vType, sx, sz, this.player.yaw, false, entry.color || 0x0284c7);
    this._snapCameraToPlayer();
  }

  getCurrentZoneLabel() {
    if (this.tourFlight?.active) return 'Volo Tour Isola';
    if (this.interiors.isIndoors()) {
      const b = this.interiors.activeBuilding;
      return `${b.name}${b.type === 'tower' ? ` (${this.interiors.activeFloor === 30 ? 'T' : 'P' + this.interiors.activeFloor})` : ''}`;
    }
    return getZoneName(this.player.x, this.player.z);
  }

  _wireAndroidHooks() {
    window.__METROPOLI_SET_PAUSED__ = (p) => { this.paused = Boolean(p); };
    window.__METROPOLI_TRIGGER_SAVE__ = () => { this.syncCloudNow(); };
    window.__METROPOLI_IS_INDOORS__ = () => Boolean(this.interiors.isIndoors() || this.tourFlight?.active);

    // Quick exit interior hook for Android Pause menu (#148)
    window.__METROPOLI_EXIT_INTERIOR__ = () => {
      if (this.tourFlight?.active) {
        this.tourFlight.finish();
        return true;
      }
      if (this.interiors.isIndoors()) {
        const out = this.interiors.exitBuilding();
        if (out) {
          this.player.x = out.x; this.player.y = out.y; this.player.z = out.z;
          this._snapCameraToPlayer();
          this.syncCloudNow();
          this.ui.showToast('Uscito all\'aperto!');
          return true;
        }
      }
      return false;
    };

    // Diagnostics log hook (#182)
    window.__METROPOLI_GET_DIAGNOSTICS__ = () => {
      const info = this.renderer?.info?.render || {};
      const fps = Math.round(this.graphics?.fpsAvg || 60);
      const preset = this.graphics?.preset || 'auto';
      const zone = this.getCurrentZoneLabel();
      return `FPS:${fps} | calls:${info.calls || 0} | tris:${info.triangles || 0} | preset:${preset} | weather:${this.weather.weather} | zone:${zone} | pos:(${Math.round(this.player.x)},${Math.round(this.player.y)},${Math.round(this.player.z)})`;
    };

    window.__METROPOLI_OPEN_GRAPHICS__ = () => {
      this.paused = true;
      this.graphics.openModal(this, () => {
        this.paused = false;
        this.sound.setVolumes(this.graphics.volSfx ?? 0.85, this.graphics.volAmbient ?? 0.70);
        if (window.AndroidBridge?.onGraphicsClosed) {
          window.AndroidBridge.onGraphicsClosed();
        }
      });
    };

    window.__METROPOLI_APPLY_STATE__ = (jsonStr) => {
      try {
        const parsed = JSON.parse(jsonStr);
        this._isFreshNewGame = true;
        this.state = { ...this.state, ...parsed, story: createDefaultStoryState() };
        this.weather.calendarMinutes = this.state.calendarMinutes || 0;
        this.weather.setWeather(this.state.weatherState || 'SERENO', true);
        this.interiors.clearInterior();
        if (this.tourFlight?.active) this.tourFlight.finish();
        if (this.faroPrologue?.active) this.faroPrologue.finishPrologue(true);
        this.playerVehicle = null;
        this.ui.setDrivingMode(false, false);
        this.player.x = this.state.posX || 0;
        this.player.z = this.state.posZ || 14;
        this.player.y = getSurfaceHeight(this.player.x, this.player.z);
        this.playerRig.setShirtColor(this.state.outfitColor || '#1E293B');
        this._snapCameraToPlayer();
        if (this.story) {
          this.story._syncMissionObjects();
          this.story._refreshHud(true);
        }
        if (this.faroPrologue) {
          this.faroPrologue.start(false);
        } else {
          this.story?.startIntroIfNeeded();
          this.ui.showToast(`Nuova partita avviata (${this.weather.getDateParts().shortFormatted})!`);
        }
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
    this.ui?.showCashDelta(amount);
  }

  spendCash(amount) {
    if (this.state.cashEur < amount) return false;
    this.state.cashEur -= amount;
    this.logTransaction(`-€${Math.round(amount)} Pagamento contanti`);
    this.ui?.showCashDelta(-amount);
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
    this.state.zoneName = this.getCurrentZoneLabel();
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
      this.ui.showToast('Arma bloccata! Acquistala in Armeria.');
      return;
    }
    this.currentWeaponId = target;
    this.playerRig.setWeapon(target);
    this.sound.playPhoneClick();
  }

  reloadWeapon() {
    const names = { pistol: 'Pistola', shotgun: 'Fucile a Pompa', smg: 'Mitragliatrice SMG' };
    this.sound.playBeep(520, 0.08, 0.14, 'square');
    this.ui.showToast(`Ricarica ${names[this.currentWeaponId] || 'arma'} pronta!`);
  }

  fireWeapon() {
    if (this.faroPrologue?.active) {
      this.faroPrologue.handleFire();
      return;
    }
    if (this.playerVehicle || this.fireCooldown > 0 || this.ui.isModalOpen || this.phone.isOpen || this.isSwimming || this.tourFlight?.active) return;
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
    this.ui.vibrate?.(16);

    this._tmpOrigin.set(this.player.x, this.player.y + 1.48, this.player.z);
    this._tmpDir.set(
      -Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch),
      -Math.sin(this.cameraPitch),
      -Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch)
    ).normalize();

    const range = w === 'shotgun' ? 28 : 65;
    this._tmpEnd.copy(this._tmpOrigin).addScaledVector(this._tmpDir, range);
    this._spawnTracer(this._tmpOrigin, this._tmpEnd);

    this._triggerCivilianPanic(this.player.x, this.player.z, 34);

    const dmg = w === 'shotgun' ? 75 : w === 'smg' ? 28 : 42;
    this.story?.handlePlayerShot(this._tmpOrigin, this._tmpDir, range, dmg);

    if (!this.interiors.isIndoors()) {
      for (const npc of this.npcs) {
        if (npc.fallen) continue;
        this._tmpNpcVec.set(npc.x - this._tmpOrigin.x, (getSurfaceHeight(npc.x, npc.z) + 1.1) - this._tmpOrigin.y, npc.z - this._tmpOrigin.z);
        const proj = this._tmpNpcVec.dot(this._tmpDir);
        if (proj > 0 && proj < range) {
          const perpSq = this._tmpNpcVec.lengthSq() - proj * proj;
          if (perpSq < 1.35) {
            npc.hp -= dmg;
            if (npc.hp <= 0) {
              npc.fallen = true;
              npc.respawnTimer = 8.0; // Stay on ground 8s (#116)
              this._pushNpcClearOfRoad(npc);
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

  _pushNpcClearOfRoad(npc) {
    // Gently shift fallen NPCs off the road centerline so cars don't run over them repeatedly (#116)
    const modX = Math.abs(npc.x - Math.round(npc.x / 66) * 66);
    if (modX < 6.5) npc.x += (npc.x >= Math.round(npc.x / 66) * 66 ? 1 : -1) * (7.2 - modX);
  }

  _triggerCivilianPanic(ox, oz, radius = 26) {
    if (this.interiors.isIndoors()) return;
    for (const n of this.npcs) {
      if (n.fallen || n.role === 'police') continue;
      const d = Math.hypot(n.x - ox, n.z - oz);
      if (d < radius) {
        n.state = 'flee';
        n.fleeTimer = 6.5 + Math.random() * 4;
        n.yaw = Math.atan2(-(n.x - ox), -(n.z - oz)) + (Math.random() - 0.5) * 0.5;
      }
    }
  }

  _findNearestTalkableNpc(maxDist = 4.0) {
    if (this.interiors.isIndoors() || this.playerVehicle || this.tourFlight?.active) return null;
    let best = null, bestD = maxDist;
    for (const n of this.npcs) {
      if (n.fallen || n.state === 'flee') continue;
      if (n.role === 'police' && this.state.wantedLevel > 0) continue;
      const d = Math.hypot(n.x - this.player.x, n.z - this.player.z);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  damagePlayer(dmg) {
    let rem = dmg;
    if (this.state.armor > 0) {
      const absorb = Math.min(this.state.armor, rem * 0.65);
      this.state.armor = Math.max(0, Math.round(this.state.armor - absorb));
      rem -= absorb;
    }
    this.state.health = Math.max(0, Math.round(this.state.health - rem));
    this.ui.flashDamageVignette?.();
    this.ui.vibrate?.(35);
    if (this.state.health <= 0) {
      this._respawnAtNearestER();
    }
  }

  _respawnAtNearestER() {
    const nearestER = this.world.findNearestER(this.player.x, this.player.z);
    this.playerVehicle = null;
    this.isSwimming = false;
    this.isUnderwater = false;
    this.oxygen = 100;
    this.ui.setDrivingMode(false, false);
    const sp = this.interiors.enterBuilding(nearestER, 0);
    this.player.x = sp.x; this.player.y = sp.y; this.player.z = sp.z;
    this._snapCameraToPlayer();
    this.state.health = 100;
    this.state.energy = 100;
    this.state.wantedLevel = 0;
    const fee = Math.min(this.state.cashEur, 150);
    this.state.cashEur -= fee;
    this.weather.advanceMinutes(120);
    this.sound.playBeep(980, 0.25, 0.2);
    this.ui.showToast(`Trasportato d'urgenza al ${nearestER.name}! Ticket: €${Math.round(fee)}`);
    const curStoryM = this.story?.getCurrentMission?.();
    if (curStoryM && (curStoryM.kind === 'ambush' || curStoryM.kind === 'convoy')) {
      this.story.retryCurrentMission();
    }
    this.syncCloudNow();
  }

  startActiveFieldMission(m) {
    this.activeMission = m;
    this.world.setGpsTarget({ name: m.title, x: m.x, z: m.z });
    this.ui.showToast(`Missione attiva: ${m.title}`);
  }

  _findNearbyTollGate(maxDist = 14) {
    if (!this.world.tollGates) return null;
    const px = this.playerVehicle ? this.playerVehicle.x : this.player.x;
    const pz = this.playerVehicle ? this.playerVehicle.z : this.player.z;
    const nowSec = performance.now() * 0.001;
    for (const g of this.world.tollGates) {
      if (g.paidUntil && nowSec < g.paidUntil) continue;
      if (Math.hypot(px - g.x, pz - g.z) < maxDist) return g;
    }
    return null;
  }

  // --- CONTEXTUAL [E] INTERACTION ---
  getContextPrompt() {
    if (this.tourFlight?.active) {
      const it = this.tourFlight.findNearestInteractable(this.player.x, this.player.z);
      return it ? it.label : null;
    }
    if (this.playerVehicle) {
      const pv = this.playerVehicle;
      if (pv.type === 'boat' && pv.nearDock) return 'Scendi sul molo (Lido Valverde)';
      const gate = this._findNearbyTollGate(13.5);
      if (gate && Math.abs(pv.speed) * 3.6 < 35) return `Paga Pedaggio — ${gate.label}`;
      const race = this.activities.findNearbyRaceStart(pv.x, pv.z);
      if (race) return `Avvia Gara: ${race.name} (+€${race.prize})`;
      return null;
    }
    if (this.interiors.isIndoors()) {
      const it = this.interiors.findNearestInteractable(this.player.x, this.player.z);
      const curStoryM = this.story?.getCurrentMission?.();
      if (it?.action?.type === 'zecca_print' && curStoryM && curStoryM.id === 'M6.10') {
        return 'Forza il Caveau Blindato della Zecca (Storia)';
      }
      if (it) return it.label;
      const indoorStoryNpc = this.story?.findNearbyStoryNpc(this.player.x, this.player.z);
      if (indoorStoryNpc) return `Parla con ${indoorStoryNpc.name}`;
      return null;
    }
    // Outdoor on foot
    const storyNpc = this.story?.findNearbyStoryNpc(this.player.x, this.player.z);
    if (storyNpc) return `Parla con ${storyNpc.name} (Storia)`;
    if (Math.hypot(this.player.x - LIDO_KIOSK_POS.x, this.player.z - LIDO_KIOSK_POS.z) < 4.5) {
      return 'Chiosco Lido Valverde — Caffè & Acqua (€5, +35 Energia)';
    }
    const atm = this.world.findNearestATM ? this.world.findNearestATM(this.player.x, this.player.z, 3.6) : null;
    if (atm) return `${atm.label} — Deposita / Preleva`;
    const b = this.world.findNearestBuilding(this.player.x, this.player.z, 5.2);
    if (b) return `Entra in ${b.name}`;
    const v = this.vehicles.findNearestVehicle(this.player.x, this.player.z, 6.2);
    if (v) return `Guida ${v.spec.label}`;
    const race = this.activities.findNearbyRaceStart(this.player.x, this.player.z);
    if (race) return `Avvia Gara: ${race.name} (+€${race.prize})`;
    const npc = this._findNearestTalkableNpc(4.0);
    if (npc) return `Parla con ${npc.name} (${npc.jobTitle})`;
    return null;
  }

  handleInteract() {
    if (this.faroPrologue?.active) {
      this.faroPrologue.handleInteract();
      return;
    }
    if (this.ui.isModalOpen || this.phone.isOpen || this._crashLock) return;

    // 1. Tour Flight Cabin interactions
    if (this.tourFlight?.active) {
      const it = this.tourFlight.findNearestInteractable(this.player.x, this.player.z);
      if (it) this.tourFlight.handleAction(it.action);
      return;
    }

    // 2. While driving/piloting
    if (this.playerVehicle) {
      const v = this.playerVehicle;
      // Check toll gate or race start first if prompted, otherwise exit vehicle
      const gate = this._findNearbyTollGate(13.5);
      if (gate && Math.abs(v.speed) * 3.6 < 35) {
        this.economy.openTollGateModal(gate);
        return;
      }
      const race = this.activities.findNearbyRaceStart(v.x, v.z);
      if (race) {
        this.activities.startRace(race.id);
        return;
      }
      this._tryExitVehicle();
      return;
    }

    // 3. Indoor interactions
    if (this.interiors.isIndoors()) {
      const it = this.interiors.findNearestInteractable(this.player.x, this.player.z);
      if (!it) {
        const indoorStoryNpc = this.story?.findNearbyStoryNpc(this.player.x, this.player.z);
        if (indoorStoryNpc) this.story.interactWithCharacter(indoorStoryNpc);
        return;
      }
      const a = it.action;
      if (a.type === 'exit') {
        const out = this.interiors.exitBuilding();
        if (out) {
          this.player.x = out.x; this.player.y = out.y; this.player.z = out.z;
          this._snapCameraToPlayer();
          this.syncCloudNow();
        }
      } else if (a.type === 'elevator') {
        this.ui.openElevatorModal(a.building);
      } else if (a.type === 'sleep') {
        this.weather.advanceMinutes(480);
        this.weather.updateWeatherAndSky(0, this._camTarget.set(this.player.x, this.player.y, this.player.z), true);
        this.state.health = 100;
        this.state.energy = 100;
        this.ui.showToast('Hai dormito 8 ore! Salute ed Energia al 100%.');
        this.syncCloudNow();
      } else if (a.type === 'home_tv') {
        this._openTvRemoteModal();
      } else if (a.type === 'home_kitchen') {
        this.state.energy = Math.min(100, (this.state.energy ?? 100) + 25);
        this.state.health = Math.min(100, this.state.health + 15);
        this.sound.playCashRegister();
        this.ui.showToast('Caffè & spuntino a casa: +25 Energia, +15 Salute!');
      } else if (a.type === 'bath_sink') {
        this.state.energy = Math.min(100, (this.state.energy ?? 100) + 10);
        this.sound.playWaterSplash();
        this.ui.showToast('Lavandino: +10 Energia.');
      } else if (a.type === 'bath_shower') {
        this.interiors.triggerShowerSpray();
        this.state.health = Math.min(100, this.state.health + 20);
        this.state.energy = Math.min(100, (this.state.energy ?? 100) + 20);
        this.ui.showToast('Doccia calda rilassante: +20 Salute, +20 Energia!');
      } else if (a.type === 'bath_wc') {
        this.sound.playWcFlush();
        this.ui.showToast('WC utilizzato e sciacquato.');
      } else if (a.type === 'roof_binoculars') {
        const bx = this.player.x, by = this.player.y + 4, bz = this.player.z;
        this.activities.playCutscene([
          { fromPos: new THREE.Vector3(bx, by, bz + 8), toPos: new THREE.Vector3(bx + 26, by + 12, bz + 26), lookAt: new THREE.Vector3(0, 14, -400), dur: 1.6 },
          { fromPos: new THREE.Vector3(bx + 26, by + 12, bz + 26), toPos: new THREE.Vector3(bx - 24, by + 14, bz + 20), lookAt: new THREE.Vector3(580, 18, 0), dur: 1.6 }
        ], 'Vista Panoramica 360° — Metropoli, Valverde e Viadotto A4');
      } else if (a.type === 'start_tour_flight') {
        this.tourFlight.canAffordAndStart();
      } else if (a.type === 'dealership') {
        this.economy.openDealershipModal();
      } else if (a.type === 'nautical_shop') {
        this.economy.openNauticalModal();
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
      } else if (a.type === 'zecca_print') {
        if (this.story?.getCurrentStep()?.id === 'talk_clara') {
          const clara = this.story.findNearbyStoryNpc(this.player.x, this.player.z);
          if (clara) { this.story.interactWithCharacter(clara); return; }
        }
        this.economy.openZeccaPrintShiftModal(a.building);
      } else if (a.type === 'zecca_vault') {
        if (this.story?.notifyEvent('zecca_vault_interact', a.building)) return;
        this.economy.openZeccaVaultHeistModal(a.building);
      } else if (a.type === 'bar_gelateria') {
        this.economy.openBarGelateriaModal(a.building);
      } else if (a.type === 'officina_repair') {
        this.economy.openOfficinaModal(a.building);
      }
      return;
    }

    // 4. Outdoor on-foot interactions
    const storyNpc = this.story?.findNearbyStoryNpc(this.player.x, this.player.z);
    if (storyNpc) {
      this.story.interactWithCharacter(storyNpc);
      return;
    }
    if (Math.hypot(this.player.x - LIDO_KIOSK_POS.x, this.player.z - LIDO_KIOSK_POS.z) < 4.5) {
      const res = this.economy.payFlexible(5, 'Chiosco Lido Valverde');
      if (res.ok) {
        this.state.energy = Math.min(100, (this.state.energy ?? 100) + 35);
        this.state.health = Math.min(100, this.state.health + 15);
        this.sound.playCashRegister();
        this.ui.showToast(`Caffè & acqua fresca al Lido (-€5 • ${res.via}): +35 Energia!`);
      } else this.ui.showToast('Servono €5 per il chiosco.');
      return;
    }

    const atm = this.world.findNearestATM ? this.world.findNearestATM(this.player.x, this.player.z, 3.6) : null;
    if (atm) {
      this.economy.openAtmModal(atm.label);
      return;
    }

    const b = this.world.findNearestBuilding(this.player.x, this.player.z, 5.2);
    if (b) {
      // Property ownership check for buyable villas/houses (starter studio is always owned!)
      if ((b.type === 'home_villa' || b.type === 'home_rustic') && !(this.state.ownedProperties || []).includes(b.id)) {
        this.economy.openRealEstateModal();
        this.ui.showToast(`Acquista o affitta "${b.name}" per entrare!`);
        return;
      }
      const sp = this.interiors.enterBuilding(b, 0);
      this.player.x = sp.x; this.player.y = sp.y; this.player.z = sp.z;
      this._snapCameraToPlayer();
      this.story?.notifyEvent('entered_building', b);
      this.syncCloudNow();
      return;
    }

    const v = this.vehicles.findNearestVehicle(this.player.x, this.player.z, 6.2);
    if (v && v.state !== 'crashing') {
      this.playerVehicle = v;
      this.isSwimming = false;
      this.isUnderwater = false;
      v.ai = false;
      this.playerRig.root.visible = false;
      this.camTransitionTimer = 0.35;
      this.ui.setDrivingMode(true, Boolean(v.spec.isAircraft));
      this.ui.showToast(
        v.spec.isAircraft
          ? `✈ Ai comandi: ${v.spec.label} (GAS + ▲ SALI)`
          : v.type === 'boat'
            ? `🚤 Alla guida: ${v.spec.label} (Avvicinati al pontile per attraccare)`
            : `Alla guida: ${v.spec.label}`
      );
      return;
    }

    const race = this.activities.findNearbyRaceStart(this.player.x, this.player.z);
    if (race) {
      this.activities.startRace(race.id);
      return;
    }

    const npc = this._findNearestTalkableNpc(4.0);
    if (npc) {
      this.npcAI.openDialogue(npc, false);
    }
  }

  _tryExitVehicle() {
    const v = this.playerVehicle;
    if (!v) return;
    if (v.spec.isAircraft && (v.airborne || (v.altitude || 0) > 2)) {
      this.ui.showToast('Atterra completamente prima di scendere dal velivolo!');
      return;
    }
    if (Math.abs(v.speed) * 3.6 > 25) {
      this.ui.showToast('Rallenta sotto i 25 km/h per scendere dal veicolo!');
      return;
    }
    this.playerVehicle = null;
    if (v.type === 'boat' && v.nearDock) {
      // Assisted berthing onto Lido Valverde wooden pier (#102)
      this.player.x = LIDO_DOCK_POS.x;
      this.player.z = LIDO_DOCK_POS.z + 1.5;
      this.player.y = getSurfaceHeight(this.player.x, this.player.z) + 0.6;
      this.ui.showToast('Ormeggiato al Pontile di Lido Valverde!');
    } else {
      const sideOff = v.spec.width * 0.5 + 1.35;
      let ex = v.x + Math.cos(v.heading) * sideOff;
      let ez = v.z - Math.sin(v.heading) * sideOff;
      const wallRes = this.world.resolveWallCollision(ex, ez, 0.65);
      ex = wallRes.x; ez = wallRes.z;
      this.player.x = ex;
      this.player.z = ez;
      this.player.y = Math.max(SEA_LEVEL - 0.5, getSurfaceHeight(this.player.x, this.player.z));
    }
    this.playerRig.root.visible = true;
    this.camTransitionTimer = 0.35;
    this.ui.setDrivingMode(false, false);
  }

  _openTvRemoteModal() {
    const on = this.interiors.tvOn;
    const ch = this.interiors.tvChannel;
    const chNames = { 1: 'CH 1 • Metropoli News 24 (Live)', 2: 'CH 2 • Isola Toons (Cartone)', 3: 'CH 3 • Cinema 21:9 (Film)' };
    const html = `
      <div class="ui-card">
        <h4>Telecomando TV Soggiorno</h4>
        <p>Stato: <strong>${on ? chNames[ch] : 'Spenta'}</strong></p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="ui-btn ${on ? 'danger' : 'success'}" id="tv-power">${on ? 'Spegni TV' : 'Accendi TV'}</button>
          <button class="ui-btn" id="tv-ch1">CH 1 Notizie</button>
          <button class="ui-btn" id="tv-ch2">CH 2 Cartone</button>
          <button class="ui-btn" id="tv-ch3">CH 3 Film</button>
        </div>
      </div>
    `;
    this.ui.openModal('TV Soggiorno', html, (body) => {
      body.querySelector('#tv-power').onclick = () => {
        this.interiors.toggleTv();
        if (this.interiors.tvOn && this.interiors.tvChannel === 1) this.story?.notifyEvent('tv_ch1_on');
        this._openTvRemoteModal();
      };
      body.querySelector('#tv-ch1').onclick = () => {
        this.interiors.tvOn = true; this.interiors.tvChannel = 1; this.sound.playTvClick();
        this.story?.notifyEvent('tv_ch1_on');
        this._openTvRemoteModal();
      };
      body.querySelector('#tv-ch2').onclick = () => { this.interiors.tvOn = true; this.interiors.tvChannel = 2; this.sound.playTvClick(); this._openTvRemoteModal(); };
      body.querySelector('#tv-ch3').onclick = () => { this.interiors.tvOn = true; this.interiors.tvChannel = 3; this.sound.playTvClick(); this._openTvRemoteModal(); };
    });
  }

  _updatePlayerOnFoot(dt) {
    const inp = this.ui.input;
    const keyFwd = (inp.forward ? 1 : 0) - (inp.backward ? 1 : 0);
    const keySide = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const moveFwd = Math.abs(inp.analogY || 0) > 0.01 ? inp.analogY : keyFwd;
    const moveSide = Math.abs(inp.analogX || 0) > 0.01 ? inp.analogX : keySide;
    const rawMag = Math.hypot(moveFwd, moveSide);
    const throttle = Math.min(1, rawMag);
    const isSprinting = Boolean(inp.sprint || inp.autoSprint);

    // Energy management (#187)
    if (this.state.energy === undefined) this.state.energy = 100;
    const moving = throttle > 0.01;
    if (moving && isSprinting && !this.isSwimming) {
      this.state.energy = Math.max(0, this.state.energy - dt * 1.35);
    } else if (moving && this.isSwimming) {
      this.state.energy = Math.max(0, this.state.energy - dt * 0.95);
    } else if (!moving) {
      this.state.energy = Math.min(100, this.state.energy + dt * 0.6);
    }

    const tiredFactor = this.state.energy < 15 ? 0.72 : 1.0;
    const maxSpd = this.isSwimming
      ? (this.isUnderwater ? 4.2 : 5.0)
      : (isSprinting ? 10.5 * tiredFactor : 5.4);

    let dx = 0, dz = 0;
    if (moving && !(this.tourFlight?.active && this.tourFlight.seated)) {
      const nf = moveFwd / rawMag;
      const ns = moveSide / rawMag;
      const curSpd = maxSpd * (isSprinting ? 1.0 : Math.max(0.32, throttle));
      const sinY = Math.sin(this.cameraYaw);
      const cosY = Math.cos(this.cameraYaw);
      dx = (-sinY * nf + cosY * ns) * curSpd;
      dz = (-cosY * nf - sinY * ns) * curSpd;
      this.player.yaw = Math.atan2(-dx, -dz);
      this.player.speed = curSpd;
    } else {
      this.player.speed = 0;
    }

    let nx = this.player.x + dx * dt;
    let nz = this.player.z + dz * dt;
    const prevX = this.player.x;
    const prevZ = this.player.z;
    let groundY = 0;

    if (this.tourFlight?.active) {
      if (!this.tourFlight.seated) {
        const res = this.tourFlight.resolveCollision(nx, nz, 0.42);
        this.player.x = res.x;
        this.player.z = res.z;
        this.player.y = this.tourFlight.origin.y;
      }
      groundY = this.tourFlight.origin.y;
      this.isSwimming = false;
      this.isUnderwater = false;
    } else if (this.interiors.isIndoors() && this.interiors.bounds) {
      const res = this.interiors.resolveInteriorCollision(nx, nz, 0.52);
      this.player.x = res.x;
      this.player.z = res.z;
      groundY = this.interiors.bounds.y;
      if (inp.jump && this.player.onGround) { this.player.vy = 6.2; this.player.onGround = false; }
      this.player.vy -= 18 * dt;
      this.player.y += this.player.vy * dt;
      if (this.player.y <= groundY) { this.player.y = groundY; this.player.vy = 0; this.player.onGround = true; }
      this.isSwimming = false;
      this.isUnderwater = false;
    } else {
      const wRes = this.world.resolveWallCollision(nx, nz, 0.6);
      const vRes = this.vehicles.resolveEntityAgainstVehicles(wRes.x, wRes.z, 0.56);
      let px = vRes.x, pz = vRes.z;
      for (const n of this.npcs) {
        if (n.fallen || !n.rig.root.visible) continue;
        const ndx = px - n.x, ndz = pz - n.z;
        const dSq = ndx * ndx + ndz * ndz;
        const minD = 0.85;
        if (dSq < minD * minD) {
          const d = Math.sqrt(dSq) || 0.01;
          px += (ndx / d) * (minD - d);
          pz += (ndz / d) * (minD - d);
        }
      }
      const finalRes = this.world.resolveWallCollision(px, pz, 0.58);
      this.player.x = finalRes.x;
      this.player.z = finalRes.z;

      if (vRes.hitVehicle && vRes.impactSpeed > 9.5) {
        this.damagePlayer(Math.min(28, Math.round(vRes.impactSpeed * 1.1)));
        this.sound.playCrash(0.5);
      }

      groundY = getSurfaceHeight(this.player.x, this.player.z);

      // Swimming & Diving (#117, #118, #184)
      const wY = waterHeight(this.player.x, this.player.z, this._elapsedSec);
      const wasSwimming = this.isSwimming;
      this.isSwimming = (groundY < SEA_LEVEL - 0.55);

      if (this.isSwimming) {
        if (!wasSwimming) {
          this.sound.playWaterSplash();
          this.ui.showToast('Nuoto nel Mar Mediterraneo • Tieni SCATTO per immergerti!');
        }
        if (inp.sprint || inp.descend) {
          this.player.y = Math.max(groundY + 0.5, this.player.y - 3.0 * dt);
        } else if (inp.jump || inp.climb) {
          this.player.y = Math.min(wY - 0.85, this.player.y + 3.4 * dt);
        } else {
          // Gentle buoyancy toward surface
          const surfaceY = wY - 0.92;
          this.player.y += (surfaceY - this.player.y) * Math.min(1, dt * 3.5);
        }
        this.player.vy = 0;
        this.player.onGround = false;

        const headY = this.player.y + 1.45;
        this.isUnderwater = headY < wY - 0.08;
        if (this.isUnderwater) {
          this.oxygen = Math.max(0, this.oxygen - 8.5 * dt);
          this._bubbleTimer += dt;
          if (this._bubbleTimer >= 0.35) { // 1 bubble every 0.35s (#118)
            this._bubbleTimer = 0;
            this._spawnUnderwaterBubble(this.player.x, headY, this.player.z);
          }
          if (this.oxygen <= 0) {
            this.damagePlayer(6 * dt);
          }
        } else {
          this.oxygen = Math.min(100, this.oxygen + 26 * dt);
        }
      } else {
        this.isUnderwater = false;
        this.oxygen = Math.min(100, this.oxygen + 35 * dt);
        if (inp.jump && this.player.onGround) { this.player.vy = 6.8; this.player.onGround = false; }
        this.player.vy -= 18 * dt;
        this.player.y += this.player.vy * dt;
        if (this.player.y <= groundY) { this.player.y = groundY; this.player.vy = 0; this.player.onGround = true; }
      }
    }

    const stepDist = Math.hypot(this.player.x - prevX, this.player.z - prevZ);
    if (this.state.stats && !this.interiors.isIndoors()) {
      this.state.stats.kmPercorsi = (this.state.stats.kmPercorsi || 0) + stepDist / 1000;
    }

    const actualSpeed = dt > 0.0005 ? stepDist / dt : 0;
    this.player.speed = actualSpeed;

    this.playerRig.root.position.set(this.player.x, this.player.y, this.player.z);
    this.playerRig.root.rotation.y = this.player.yaw;
    if (this.playerRig.contactShadow) {
      this.playerRig.contactShadow.visible = !this.isSwimming;
      this.playerRig.contactShadow.position.y = (groundY - this.player.y) / 0.91 + 0.035;
    }
    this.playerRig.animate(dt, actualSpeed, this.ui.input.fire || this.fireCooldown > 0, false, false, this.isSwimming, this.isUnderwater);
  }

  _updateOutdoorNpcs(dt) {
    if (this.interiors.isIndoors() || this.tourFlight?.active) return;

    for (const v of this.vehicles.vehicles) {
      if (v.type === 'polizia' && v.policeState !== 'dismounted' && v.dismountedOfficers && v.dismountedOfficers.length > 0) {
        this._despawnPatrolCarOfficers(v);
      }
    }

    const nearValverde = Math.hypot(this.player.x - 0, this.player.z - (-880)) < 195;
    const nearPietralta = Math.hypot(this.player.x - 940, this.player.z - 0) < 195;
    const nearLingotto = Math.hypot(this.player.x - (-860), this.player.z - 264) < 195;

    // Circular pool recycling: if player is in a city and an out-of-frustum civilian is >185u away, gently recycle near active sidewalks (60..140u)
    const camFwdX = -Math.sin(this.cameraYaw);
    const camFwdZ = -Math.cos(this.cameraYaw);

    const civList = [];
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (n.role !== 'police') {
        civList.push({ n, dSq: (n.x - this.player.x) ** 2 + (n.z - this.player.z) ** 2 });
      }
    }
    civList.sort((a, b) => a.dSq - b.dSq);
    const activeCivSet = new Set();
    const cap = Math.max((nearValverde || nearPietralta || nearLingotto) ? 12 : 10, this.maxNpcs || 20);
    for (let i = 0; i < Math.min(cap, civList.length); i++) {
      activeCivSet.add(civList[i].n);
    }

    let nearestOfficerDist = Infinity;

    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (n.hitCooldown > 0) n.hitCooldown = Math.max(0, n.hitCooldown - dt);
      if (n.fallen) {
        if (Math.abs(n.knockVx) > 0.08 || Math.abs(n.knockVz) > 0.08) {
          const wSlide = this.world.resolveWallCollision(n.x + n.knockVx * dt, n.z + n.knockVz * dt, 0.5);
          n.x = wSlide.x;
          n.z = wSlide.z;
          const decay = Math.exp(-5.5 * dt);
          n.knockVx *= decay;
          n.knockVz *= decay;
          n.rig.root.position.set(n.x, getSurfaceHeight(n.x, n.z), n.z);
        }
        n.rig.animate(dt, 0, false, true);
        n.respawnTimer -= dt;
        if (n.respawnTimer <= 0) {
          if (n.patrolCar) {
            this.scene.remove(n.rig.root);
            this.npcs.splice(i, 1);
            i--;
            continue;
          }
          n.fallen = false; n.hp = 100; n.knockVx = 0; n.knockVz = 0; n.x = n.homeX; n.z = n.homeZ; n.state = 'stroll';
        }
        continue;
      }

      const distP = Math.hypot(this.player.x - n.x, this.player.z - n.z);
      if (n.role === 'police') nearestOfficerDist = Math.min(nearestOfficerDist, distP);

      const zoneForced = (nearValverde && n.zoneTag === 'valverde') || (nearPietralta && n.zoneTag === 'pietralta') || (nearLingotto && n.zoneTag === 'lingotto');
      if (n.role !== 'police' && !zoneForced && (!activeCivSet.has(n) || distP > 185)) {
        // Recycle far out-of-frustum Metropoli NPCs back to home when >185u away
        if (distP > 185) {
          const dotCam = ((n.x - this.player.x) * camFwdX + (n.z - this.player.z) * camFwdZ) / (distP || 1);
          if (dotCam < 0.25 && n.walkAxis) {
            n.x = n.homeX;
            n.z = n.homeZ;
          }
        }
        n.rig.root.visible = false;
        continue;
      }
      n.rig.root.visible = true;

      const prevNpcX = n.x;
      const prevNpcZ = n.z;
      let spd = 2.05;
      let aiming = false;
      let talking = false;

      if (n.role === 'police' && this.state.wantedLevel > 0 && distP < 82) {
        n.state = 'police_chase';
        n.yaw = Math.atan2(-(this.player.x - n.x), -(this.player.z - n.z));
        if (!n.warnedOnce && distP <= 35) {
          n.warnedOnce = true;
          this.ui.showPoliceRadio(`${n.name}: Fermo! Polizia! Resta immobile per il controllo.`);
        }
        if (distP > 6.5) {
          spd = 6.2;
          n.x -= Math.sin(n.yaw) * spd * dt;
          n.z -= Math.cos(n.yaw) * spd * dt;
        } else {
          spd = 0;
          aiming = true;
          const surrendering = !this.playerVehicle && this.player.speed < 0.5;
          if (!surrendering) {
            n.shootCd -= dt;
            if (n.shootCd <= 0) {
              n.shootCd = Math.max(0.75, 1.85 - this.state.wantedLevel * 0.18);
              this.sound.playGunshot('pistol');
              this._tmpOrigin.set(n.x, getSurfaceHeight(n.x, n.z) + 1.48, n.z);
              this._tmpEnd.set(this.player.x, this.player.y + 1.2, this.player.z);
              this._spawnTracer(this._tmpOrigin, this._tmpEnd);
              this.damagePlayer(6 + this.state.wantedLevel * 2);
            }
          }
        }
      } else if (n.state === 'talking') {
        spd = 0;
        talking = true;
        n.talkTimer -= dt;
        n.yaw = Math.atan2(-(this.player.x - n.x), -(this.player.z - n.z));
        if (n.talkTimer <= 0 || distP > 8.5) n.state = 'stroll';
      } else if (n.state === 'flee') {
        spd = 6.8;
        n.fleeTimer -= dt;
        n.x -= Math.sin(n.yaw) * spd * dt;
        n.z -= Math.cos(n.yaw) * spd * dt;
        if (n.fleeTimer <= 0) n.state = 'stroll';
      } else {
        let dodged = false;
        if (this.playerVehicle && !this.playerVehicle.airborne && Math.abs(this.playerVehicle.speed) > 6 && distP < 12) {
          n.yaw = Math.atan2(-(n.x - this.playerVehicle.x), -(n.z - this.playerVehicle.z));
          spd = 5.4;
          n.x -= Math.sin(n.yaw) * spd * dt;
          n.z -= Math.cos(n.yaw) * spd * dt;
          dodged = true;
        }

        if (!dodged && n.walkAxis) {
          const nx = n.walkAxis === 'ns' ? n.x : n.x + n.walkDir * spd * dt;
          const nz = n.walkAxis === 'ns' ? n.z + n.walkDir * spd * dt : n.z;
          const nextCoord = n.walkAxis === 'ns' ? nz : nx;
          const nearCross = Math.round(nextCoord / 66) * 66;
          const distToRoadCenter = Math.abs(nextCoord - nearCross);
          const curCoord = n.walkAxis === 'ns' ? n.z : n.x;
          const approachingCrosswalk = Math.abs(curCoord - nearCross) >= 8.2 && distToRoadCenter < 8.4;
          if (approachingCrosswalk && this.world.trafficLights && !this.world.trafficLights.isCrosswalkSafeForPedestrian(n.x, n.z, n.walkAxis)) {
            n.state = 'wait_light';
            spd = 0;
          } else {
            n.state = 'stroll';
            n.x = nx;
            n.z = nz;
            n.yaw = n.walkAxis === 'ns' ? (n.walkDir > 0 ? Math.PI : 0) : (n.walkDir > 0 ? -Math.PI / 2 : Math.PI / 2);
            if (Math.abs(nextCoord) > 295) n.walkDir *= -1;
          }
        } else if (!dodged) {
          n.wanderTimer -= dt;
          if (n.wanderTimer <= 0) {
            if (n.state === 'pause') {
              n.state = 'stroll';
              n.wanderTimer = 3.5 + Math.random() * 4.5;
              n.yaw = Math.random() * Math.PI * 2;
            } else if (Math.random() < 0.35) {
              n.state = 'pause';
              n.wanderTimer = 2.0 + Math.random() * 3.0;
            } else {
              n.wanderTimer = 3.0 + Math.random() * 4.0;
              n.yaw += (Math.random() - 0.5) * 1.4;
            }
          }
          if (n.state === 'pause') {
            spd = 0;
          } else {
            const nx = n.x - Math.sin(n.yaw) * spd * dt;
            const nz = n.z - Math.cos(n.yaw) * spd * dt;
            if (Math.hypot(nx - n.homeX, nz - n.homeZ) < 28 && getSurfaceHeight(nx, nz) > SEA_LEVEL + 0.1) {
              n.x = nx; n.z = nz;
            } else {
              n.yaw = Math.atan2(-(n.homeX - n.x), -(n.homeZ - n.z));
            }
          }
        }
      }

      const wRes = this.world.resolveWallCollision(n.x, n.z, 0.55);
      if (wRes.hit) {
        n.yaw += Math.PI * 0.75;
        if (n.walkAxis) n.walkDir *= -1;
      }
      const vRes = this.vehicles.resolveEntityAgainstVehicles(wRes.x, wRes.z, 0.52);
      n.x = vRes.x;
      n.z = vRes.z;

      if (vRes.hitVehicle && vRes.impactSpeed > 6.5 && n.hitCooldown <= 0) {
        const hitV = vRes.hitVehicle;
        n.hitCooldown = 2.0;
        n.fallen = true;
        n.hp = 0;
        n.respawnTimer = 8.0; // Stay 8s clear of road (#116)
        n.knockVx = (hitV.vx || 0) * 0.62;
        n.knockVz = (hitV.vz || 0) * 0.62;
        this._pushNpcClearOfRoad(n);
        hitV.vx *= 0.85;
        hitV.vz *= 0.85;
        hitV.speed *= 0.85;
        this.sound.playCrash(0.5);
        this._triggerCivilianPanic(n.x, n.z, 26);
        if (hitV === this.playerVehicle) {
          const starDelta = n.role === 'police' ? 2 : 1;
          this.state.wantedLevel = Math.min(5, this.state.wantedLevel + starDelta);
          this.state.reputation = Math.max(-100, this.state.reputation - (n.role === 'police' ? 6 : 4));
          this.ui.showToast(`Investito: ${n.name} • Wanted: ${this.state.wantedLevel}/5 ★`);
        }
        continue;
      }

      const baseY = getSurfaceHeight(n.x, n.z);
      n.rig.root.position.set(n.x, baseY, n.z);
      n.rig.root.rotation.y = n.yaw;
      if (n.rig.contactShadow) {
        n.rig.contactShadow.position.y = 0.035;
      }
      const actualNpcSpd = dt > 0.0005 ? Math.hypot(n.x - prevNpcX, n.z - prevNpcZ) / dt : 0;
      n.rig.animate(dt, actualNpcSpd, aiming, false, talking);
    }

    // 3.0s Police Arrest on foot within 8m
    if (this.state.wantedLevel > 0 && !this.playerVehicle && nearestOfficerDist <= 8.0 && this.player.speed < 0.5) {
      this.arrestTimer += dt;
      this.ui.updateArrestProgress(this.arrestTimer / 3.0);
      if (this.arrestTimer >= 3.0) {
        const fine = Math.min(this.state.cashEur, 120 * this.state.wantedLevel);
        this.state.cashEur -= fine;
        this.state.wantedLevel = 0;
        this.arrestTimer = 0;
        this.ui.updateArrestProgress(0);
        if (fine > 0) {
          this.logTransaction(`-€${Math.round(fine)} Multa Polizia sul posto`);
          this.ui.showCashDelta(-fine);
        }
        for (const v of this.vehicles.vehicles) {
          if (v.type === 'polizia') this._despawnPatrolCarOfficers(v);
        }
        for (const npc of this.npcs) {
          if (npc.role === 'police') npc.warnedOnce = false;
        }
        this.sound.playCashRegister();
        this.ui.showToast(`Fermato dalla Polizia! Multa €${Math.round(fine)} • Wanted azzerato`);
        this.syncCloudNow();
      }
    } else {
      this.arrestTimer = Math.max(0, this.arrestTimer - dt * 2.0);
      this.ui.updateArrestProgress(this.arrestTimer / 3.0);
    }
  }

  _updateDynamicRewards(dt, zoneName) {
    this.driftRewardCd = Math.max(0, this.driftRewardCd - dt);
    this.overtakeRewardCd = Math.max(0, this.overtakeRewardCd - dt);

    if (!this.interiors.isIndoors() && !this.tourFlight?.active) {
      const majorZones = ['Valverde', 'Pietralta', 'Lingotto', 'Zecca di Stato', 'Aeroporto', 'Viadotto A4', 'Viadotto A4 Sud', 'Viadotto A1', 'Costa Sud'];
      if (majorZones.includes(zoneName) && !this.visitedZones.has(zoneName)) {
        this.visitedZones.add(zoneName);
        this.addCash(120);
        this.sound.playCashRegister();
        this.ui.showToast(`Nuova zona scoperta: ${zoneName}! +€120`);
      }
    }

    const pv = this.playerVehicle;
    if (!pv) {
      this.driftRewardTimer = 0;
      return;
    }
    const kmh = Math.abs(pv.speed) * 3.6;
    if (this.state.stats) {
      this.state.stats.kmPercorsi = (this.state.stats.kmPercorsi || 0) + (Math.abs(pv.speed) * dt) / 1000;
      if (kmh > (this.state.stats.velMax || 0)) this.state.stats.velMax = Math.round(kmh);
    }

    if (pv.spec.isAircraft || pv.type === 'boat') {
      this.driftRewardTimer = 0;
      return;
    }

    if (pv.isDrifting && kmh > 40 && this.driftRewardCd <= 0) {
      this.driftRewardTimer += dt;
      if (this.driftRewardTimer >= 1.4) {
        this.driftRewardTimer = 0;
        this.driftRewardCd = 8.0;
        this.addCash(35);
        this.sound.playCashRegister();
        this.ui.showToast('Derapata pulita! +€35');
      }
    } else {
      this.driftRewardTimer = Math.max(0, this.driftRewardTimer - dt * 2.0);
    }

    if (kmh > 80 && this.overtakeRewardCd <= 0 && this.vehicles.lastImpactIntensity < 0.05) {
      for (const other of this.vehicles.vehicles) {
        if (other === pv || !other.ai || !other.lodActive || other.airborne) continue;
        const d = Math.hypot(other.x - pv.x, other.z - pv.z);
        if (d > 2.2 && d < 4.6 && Math.abs(other.y - pv.y) < 2.2) {
          this.overtakeRewardCd = 6.0;
          this.addCash(45);
          this.sound.playCashRegister();
          this.ui.showToast('Sorpasso ad alta velocità! +€45');
          break;
        }
      }
    }
  }

  _updateMissionCheck(dt) {
    if (this.interiors.isIndoors() || this.tourFlight?.active) return;

    if (this.world.gpsTarget && !this.activeMission && !this.activities.activeRace) {
      const wp = this.world.gpsTarget;
      const wpDist = Math.hypot(this.player.x - wp.x, this.player.z - wp.z);
      if (wpDist < 26) {
        this.world.setGpsTarget(null);
        this.sound.playNpcGreet();
        this.ui.showToast(`📍 Arrivato a destinazione: ${wp.name}`);
      }
    }

    if (!this.activeMission) return;
    const m = this.activeMission;
    if (m.timeLeft !== undefined) {
      m.timeLeft -= dt;
      if (m.timeLeft <= 0) {
        this.activeMission = null;
        this.world.setGpsTarget(null);
        this.ui.showToast('Tempo scaduto! Missione annullata.');
        return;
      }
    }

    const dist = Math.hypot(this.player.x - m.x, this.player.z - m.z);
    if (dist < 12.5) {
      if (m.type === 'multi_stop' && m.stops && m.stopIdx + 1 < m.stops.length) {
        m.stopIdx += 1;
        const nxt = m.stops[m.stopIdx];
        m.x = nxt.x; m.z = nxt.z;
        m.title = `Tappa ${m.stopIdx + 1}/${m.stops.length}: ${nxt.label}`;
        this.world.setGpsTarget({ name: m.title, x: m.x, z: m.z });
        this.sound.playCollectible();
        this.ui.showToast(`Tappa completata! Prossima: ${nxt.label}`);
        return;
      }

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
        this.state.reputation += (m.rep || 4);
        if (this.state.stats) this.state.stats.lavoriCompletati = (this.state.stats.lavoriCompletati || 0) + 1;
        this.sound.playCashRegister();
        this.ui.showToast(`Stipendio netto +€${m.reward} • Tasse -10% (+${m.rep || 4} REP)`);
      }
      this.syncCloudNow();
    }
  }

  _updateCamera(dt) {
    if (this.activities.isCutsceneActive()) return;

    const { dx, dy } = this.ui.consumeCameraDelta();
    this.cameraYaw -= dx;
    this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy, -0.45, 0.85);

    const activeBounds = this.tourFlight?.active ? this.tourFlight.bounds : (this.interiors.isIndoors() ? this.interiors.bounds : null);
    let targetFov = 62;

    if (this.playerVehicle) {
      const v = this.playerVehicle;
      if (v.speed < -2.22) this.reverseCamTimer += dt; else this.reverseCamTimer = 0;

      // Auto-recenter behind vehicle 1.6s after user releases right-side look drag (#162)
      const sinceLook = (performance.now() - (this.ui.lastLookEndTime || 0)) / 1000;
      if (Math.abs(dx) < 0.0005 && Math.abs(v.speed) > 1.0 && sinceLook > 1.6) {
        const targetYaw = v.heading + (this.reverseCamTimer >= 0.6 ? Math.PI : 0);
        let diff = targetYaw - this.cameraYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.cameraYaw += diff * (1 - Math.exp(-4.5 * dt));
      }

      const camH = v.spec.camH || 2.8;
      const dist = v.spec.camDist || 8.4;
      const pitchSlope = v.surfacePitch || 0;
      const uphillLift = pitchSlope > 0.08 ? THREE.MathUtils.clamp((pitchSlope - 0.08) * 6.5, 0, 1.35) : 0;

      this._camTarget.set(v.x, v.y + camH * 0.62 + uphillLift * 0.35, v.z);
      this._camDesired.set(
        v.x + Math.sin(this.cameraYaw) * dist * Math.cos(this.cameraPitch),
        v.y + camH + uphillLift + Math.sin(this.cameraPitch) * dist,
        v.z + Math.cos(this.cameraYaw) * dist * Math.cos(this.cameraPitch)
      );
      const minCamY = getSurfaceHeight(this._camDesired.x, this._camDesired.z) + 2.2;
      if (this._camDesired.y < minCamY) this._camDesired.y = minCamY;
      targetFov = 62 + Math.min(9.5, Math.abs(v.speed) * 0.2);
    } else {
      this.reverseCamTimer = 0;
      // Gentle auto-recenter behind walking player 1.6s after look release (#162)
      const sinceLook = (performance.now() - (this.ui.lastLookEndTime || 0)) / 1000;
      if (!activeBounds && this.player.speed > 1.2 && Math.abs(dx) < 0.0005 && sinceLook > 1.6) {
        let diff = (this.player.yaw + Math.PI) - this.cameraYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.cameraYaw += diff * (1 - Math.exp(-1.8 * dt));
      }

      const dist = this.tourFlight?.active ? 2.4 : (activeBounds ? 3.8 : 5.4);
      this._camTarget.set(this.player.x, this.player.y + 1.55, this.player.z);
      this._camDesired.set(
        this.player.x + Math.sin(this.cameraYaw) * dist * Math.cos(this.cameraPitch),
        this.player.y + (activeBounds ? 1.7 : 1.9) + Math.sin(this.cameraPitch) * dist,
        this.player.z + Math.cos(this.cameraYaw) * dist * Math.cos(this.cameraPitch)
      );
      if (activeBounds) {
        this._clampCameraInsideBounds(this._camDesired, activeBounds);
      } else {
        // Wall-collision pullback on foot so camera NEVER clips through buildings or hills
        for (let step = 1; step <= 6; step++) {
          const t = step / 6;
          const sx = this._camTarget.x + (this._camDesired.x - this._camTarget.x) * t;
          const sz = this._camTarget.z + (this._camDesired.z - this._camTarget.z) * t;
          const hitTest = this.world.resolveWallCollision(sx, sz, 0.38);
          if (hitTest.hit) {
            const safeT = Math.max(0.22, (step - 1) / 6);
            this._camDesired.x = this._camTarget.x + (this._camDesired.x - this._camTarget.x) * safeT;
            this._camDesired.z = this._camTarget.z + (this._camDesired.z - this._camTarget.z) * safeT;
            break;
          }
        }
        const minCamY = Math.max(SEA_LEVEL - 2.5, getSurfaceHeight(this._camDesired.x, this._camDesired.z) + 0.9);
        if (!this.isUnderwater && this._camDesired.y < minCamY) this._camDesired.y = minCamY;
      }
    }

    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 5));
      this.camera.updateProjectionMatrix();
    }

    if (this.camTransitionTimer > 0) this.camTransitionTimer = Math.max(0, this.camTransitionTimer - dt);
    const lerpRate = activeBounds ? 14.0 : (this.camTransitionTimer > 0 ? 6.5 : 11.0);
    this.camera.position.lerp(this._camDesired, Math.min(1, dt * lerpRate));
    if (activeBounds) this._clampCameraInsideBounds(this.camera.position, activeBounds);

    if (this._activeShakeDur > 0) {
      this._activeShakeDur = Math.max(0, this._activeShakeDur - dt);
      const a = this._activeShakeAmp;
      this.camera.position.x += (Math.random() - 0.5) * a * 1.4;
      this.camera.position.y += (Math.random() - 0.5) * a * 1.1;
    } else if (this.cameraShake > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake * 0.65;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake * 0.45;
      this.cameraShake = Math.max(0, this.cameraShake - dt * 2.8);
    }

    this.camera.lookAt(this._camTarget);
  }

  _loop() {
    const dt = Math.min(0.05, this.clock.getDelta());
    if (this.paused) return;
    this._elapsedSec += dt;

    this.graphics.tickFps(dt, this);
    this.ui.input.invertPitch = Boolean(this.graphics.invertFlightPitch);

    if (this.faroPrologue?.active) {
      this.faroPrologue.update(dt);
      return;
    }

    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.ui.input.fire && this.currentWeaponId === 'smg' && this.fireCooldown <= 0) {
      this.fireWeapon();
    }

    if (this.playerVehicle) {
      this.player.x = this.playerVehicle.x;
      this.player.y = this.playerVehicle.y;
      this.player.z = this.playerVehicle.z;
    } else if (!this.ui.isModalOpen && !this.phone.isOpen && !this._crashLock && !this.activities.isCutsceneActive()) {
      this._updatePlayerOnFoot(dt);
    }

    // Update rising underwater bubbles
    for (const b of this._bubbles) {
      if (b.ttl > 0) {
        b.ttl -= dt;
        b.mesh.position.y += b.vy * dt;
        if (b.ttl <= 0 || b.mesh.position.y >= SEA_LEVEL) b.mesh.visible = false;
      }
    }

    const focusPos = this._camTarget.set(this.player.x, this.player.y, this.player.z);
    const inAnyInterior = this.interiors.isIndoors() || this.tourFlight?.active;
    const { parts, meta, isNight, isDark } = this.weather.update(dt, focusPos, inAnyInterior);

    if (this.bloomPass) {
      this.bloomPass.strength = inAnyInterior ? 0.14 : 0.24;
    }

    if (!this.tourFlight?.active) {
      this.vehicles.update(
        dt,
        this.playerVehicle,
        this.ui.input,
        this.player,
        this.state.wantedLevel,
        Boolean(this.weather.isEveningOrNight || isDark || isNight),
        this.weather.weather,
        this.weather.wetness,
        this.npcs
      );
    } else {
      this.tourFlight.update(dt);
    }

    if (this.vehicles.cameraShakeRequest) {
      this._activeShakeAmp = this.vehicles.cameraShakeRequest.amp;
      this._activeShakeDur = this.vehicles.cameraShakeRequest.dur;
      this.vehicles.cameraShakeRequest = null;
    }

    if (this.vehicles.lastImpactIntensity > 0.22) {
      this.cameraShake = Math.max(this.cameraShake, this.vehicles.lastImpactIntensity * 0.6);
      this.ui.vibrate?.(Math.min(55, Math.round(this.vehicles.lastImpactIntensity * 60)));
      if (this.vehicles.lastImpactIntensity > 0.45) {
        this._triggerCivilianPanic(this.player.x, this.player.z, 22);
      }
    }

    this.world.updateDoors(dt, this.player);
    this.interiors.update(dt, {
      weatherLabel: meta.label,
      wantedLevel: this.state.wantedLevel,
      timeStr: `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`,
      storyHeadline: this.story?.getTvHeadline?.() || null
    });
    this._updateOutdoorNpcs(dt);
    this.npcAI.update();
    this.activities.update(dt);
    this.story?.update(dt);
    this._updateMissionCheck(dt);
    this._updateCamera(dt);

    for (const t of this.tracers) {
      if (t.ttl > 0) {
        t.ttl -= dt;
        if (t.ttl <= 0) t.line.visible = false;
      }
    }

    // Audio update (unless tourFlight handles cabin engine audio)
    if (!this.tourFlight?.active) {
      const isIndoors = this.interiors.isIndoors();
      const isUiOpen = this.ui.isModalOpen || this.phone.isOpen || this.graphics.isOpen;
      const inHosp = isIndoors && (this.interiors.activeBuilding.type === 'hospital' || this.interiors.activeBuilding.type === 'er');
      const sirenInfo = this.vehicles.getNearestActiveSirenInfo(this.player.x, this.player.z, this.playerVehicle, this.state.wantedLevel);
      const pv = this.playerVehicle;
      this.sound.update(dt, {
        inVehicle: Boolean(pv),
        isAircraft: Boolean(pv && pv.spec.isAircraft),
        isAirborne: Boolean(pv && pv.airborne),
        engineSound: pv ? (pv.spec.engineSound || (pv.spec.isAircraft ? 'jet' : pv.type === 'boat' ? 'boat' : 'car')) : 'car',
        speedKmh: pv ? Math.abs(pv.speed) * 3.6 : 0,
        engineRpm: pv ? pv.rpm : 0.2,
        gear: pv ? pv.gear : 1,
        throttle: pv && this.ui.input.forward ? 1 : 0,
        isDrifting: Boolean(pv && pv.isDrifting),
        isBraking: Boolean(pv && pv.braking),
        slipAngle: pv ? (pv.slipAngle || 0) : 0,
        rainIntensity: meta.rain,
        sirenVolume: sirenInfo.volume,
        sirenType: sirenInfo.type,
        inHospital: inHosp,
        isIndoors,
        isUiOpen
      });
    }

    const zone = this.getCurrentZoneLabel();
    this._updateDynamicRewards(dt, zone);
    this.ui.updateHud(dt, parts, this.weather.weather, zone, this.getContextPrompt());
    this.phone.tickLiveRefresh(dt);

    this.autoSaveTimer += dt;
    if (this.autoSaveTimer >= 35) {
      this.autoSaveTimer = 0;
      this.syncCloudNow();
    }

    this._syncViewportSize(false);
    this._renderScene();
  }

  _isBackbufferAllBlack() {
    try {
      const gl = this.renderer.getContext();
      const bw = gl.drawingBufferWidth;
      const bh = gl.drawingBufferHeight;
      if (bw < 4 || bh < 4) return false;
      const px = new Uint8Array(4);
      for (const [fx, fy] of [[0.5, 0.5], [0.5, 0.85], [0.25, 0.5], [0.75, 0.5], [0.5, 0.2]]) {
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
      if (this.useComposer && this.composer && this.bloomPass && this.bloomPass.enabled) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }

      this._framesRendered += 1;
      if (!this._renderSelfChecked && this._framesRendered === 4) {
        this._renderSelfChecked = true;
        if (this._isBackbufferAllBlack()) {
          if (this.useComposer) {
            this.useComposer = false;
            this.renderer.render(this.scene, this.camera);
          }
          if (this._isBackbufferAllBlack()) {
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

function bootNuovaVitaGame() {
  if (window.__GAME__) return;
  try {
    window.__GAME__ = new NuovaVitaGame();
  } catch (err) {
    console.error('NuovaVitaGame boot failure:', err);
    if (typeof window.__METROPOLI_BOOT_FAIL__ === 'function') {
      window.__METROPOLI_BOOT_FAIL__(err && err.message ? err.message : String(err));
    }
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootNuovaVitaGame, { once: true });
} else {
  bootNuovaVitaGame();
}
