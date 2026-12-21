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
import { GraphicsSettingsManager } from './graphics_settings.js';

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
    this.maxNpcs = 20;
    this._crashLock = false;
    this._activeShakeDur = 0;
    this._activeShakeAmp = 0;

    // Load initial save state from AndroidBridge (Room SQLite)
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
      (jet, hitPos) => this._handleJetHighSpeedCrash(jet, hitPos)
    );
    this.interiors = new InteriorSystem(this.scene, this.world, this.sound);

    this.economy = new EconomyJobsController(this);
    this.medical = new MedicalController(this);
    this.school = new SchoolController(this);
    this.phone = new SmartphoneController(this);
    this.ui = new UiController(this);
    this.graphics = new GraphicsSettingsManager();

    this._initPlayerAndNpcs();
    this._initBulletTracers();
    this._restorePositionFromState();
    this._wireAndroidHooks();

    // Apply persisted Graphics Settings (default: Media + Auto-Quality)
    this.graphics.applyToGame(this);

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
    this.renderer.toneMappingExposure = 1.06;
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

    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.25, 3400);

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
        0.25, // controlled strength so high-speed headlights/strobes never white-out car
        0.35, // tight radius
        0.93  // high luminance threshold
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

    this.cameraShake = 0;

    // Dense, Lively Outdoor AI Citizens (48+ pedestrians on raised sidewalks, airport, towns) + Police Officers
    this.npcs = [];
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
      const sy = getTerrainHeight(cfg.x, cfg.z) + (Math.abs(cfg.x) <= 340 && Math.abs(cfg.z) <= 340 ? 0.22 : 0);
      rig.root.position.set(cfg.x, sy, cfg.z);
      this.scene.add(rig.root);
      const npcObj = {
        rig,
        name: cfg.name,
        jobTitle: cfg.jobTitle,
        x: cfg.x, z: cfg.z,
        homeX: cfg.x, homeZ: cfg.z,
        yaw: cfg.yaw ?? (Math.random() * Math.PI * 2),
        walkAxis: cfg.walkAxis || null, // 'ns' | 'ew' sidewalk patrol axis
        walkDir: cfg.walkDir || 1,
        role: cfg.role,
        patrolCar: cfg.patrolCar || null,
        hp: 100,
        fallen: false,
        respawnTimer: 0,
        shootCd: 1.4,
        wanderTimer: 3 + Math.random() * 5,
        state: 'stroll', // stroll | pause | wait_light | talking | flee | police_chase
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

    // 36 lively Metropoli sidewalk citizens walking along downtown, mid-ring & suburban curbs!
    let nIdx = 0;
    const avenues = [-264, -198, -132, -66, 0, 66, 132, 198, 264];
    for (let i = 0; i < 36; i++) {
      const isNS = i % 2 === 0;
      const ave = avenues[i % avenues.length];
      const side = (i % 4 < 2) ? 9.1 : -9.1; // centered cleanly on top of the raised sidewalk curb!
      const along = -240 + ((i * 53) % 480);
      const x = isNS ? (ave + side) : along;
      const z = isNS ? along : (ave + side);
      const dir = (i % 3 === 0) ? -1 : 1;
      addNpc({
        x, z,
        shirt: shirts[i % shirts.length],
        role: 'civilian',
        name: names[nIdx % names.length],
        jobTitle: jobs[nIdx % jobs.length],
        walkAxis: isNS ? 'ns' : 'ew',
        walkDir: dir,
        yaw: isNS ? (dir > 0 ? Math.PI : 0) : (dir > 0 ? -Math.PI / 2 : Math.PI / 2)
      });
      nIdx++;
    }

    // 4 Coastal Airport & Beach Promenade citizens
    for (const [ax, az, job] of [[-86, 444, 'Viaggiatore'], [-46, 444, 'Hostess'], [-110, 642, 'Turista Costa'], [18, 642, 'Fotografo']]) {
      addNpc({ x: ax, z: az, shirt: shirts[nIdx % shirts.length], role: 'civilian', name: names[nIdx % names.length], jobTitle: job });
      nIdx++;
    }

    // 4 Valverde (North) & 4 Pietralta (East) countryside citizens
    for (const [vx, vz, job] of [[-12, -856, 'Agricoltore di Valverde'], [14, -892, 'Fornaia di Valverde'], [-54, -880, 'Viticoltore'], [54, -880, 'Insegnante']]) {
      addNpc({ x: vx, z: vz, shirt: shirts[nIdx % shirts.length], role: 'civilian', name: names[nIdx % names.length], jobTitle: job });
      nIdx++;
    }
    for (const [px, pz, job] of [[922, 14, 'Artigiano di Pietralta'], [952, -16, 'Albergatrice'], [940, 56, 'Guida Montana'], [940, -56, 'Commerciante']]) {
      addNpc({ x: px, z: pz, shirt: shirts[nIdx % shirts.length], role: 'civilian', name: names[nIdx % names.length], jobTitle: job });
      nIdx++;
    }

    // 6 Dedicated Foot-Patrol Police Officers across Metropoli, Airport, Valverde & Pietralta
    const policeStarts = [
      { x: -10, z: 24, name: 'Agente Rossi', jobTitle: 'Polizia Locale' },
      { x: 56, z: 18, name: 'Agente Conti', jobTitle: 'Polizia di Stato' },
      { x: -76, z: -48, name: 'Agente Ferri', jobTitle: 'Squadra Mobile' },
      { x: -52, z: 446, name: 'Agente Marino', jobTitle: 'Polizia Aeroportuale' },
      { x: -14, z: -872, name: 'Agente Greco', jobTitle: 'Pattuglia Valverde' },
      { x: 928, z: -14, name: 'Agente Moretti', jobTitle: 'Pattuglia Pietralta' }
    ];
    for (const p of policeStarts) {
      addNpc({ x: p.x, z: p.z, shirt: 0x0284c7, hat: 0x0c4a6e, role: 'police', name: p.name, jobTitle: p.jobTitle });
    }
  }

  // Called by VehicleManager when a Police Patrol Car brakes to a stop / blocks and real officers step out!
  _spawnDismountedPoliceOfficers(patrolCar) {
    if (!patrolCar || this.interiors.isIndoors()) return;
    // Remove any stale officers previously linked to this car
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
        x: sx,
        z: sz,
        shirt: 0x0284c7,
        hat: 0x0c4a6e,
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

  // Exact Zone 3 High-Speed Jet Crash -> 1.5s Hospital Emergency Fade & Respawn (#40)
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
        this.player.y = getTerrainHeight(-33, -11.5);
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
        this.ui.showToast('Dimesso da Ospedale Metropoli • Jet in riparazione in Aeroporto (15s)');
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
    this.player.y = getTerrainHeight(this.player.x, this.player.z);
  }

  _wireAndroidHooks() {
    window.__METROPOLI_SET_PAUSED__ = (p) => { this.paused = Boolean(p); };
    window.__METROPOLI_TRIGGER_SAVE__ = () => { this.syncCloudNow(); };
    window.__METROPOLI_OPEN_GRAPHICS__ = () => {
      this.paused = true;
      this.graphics.openModal(this, () => {
        this.paused = false;
        if (window.AndroidBridge?.onGraphicsClosed) {
          window.AndroidBridge.onGraphicsClosed();
        }
      });
    };
    window.__METROPOLI_APPLY_STATE__ = (jsonStr) => {
      try {
        const parsed = JSON.parse(jsonStr);
        this.state = { ...this.state, ...parsed };
        this.weather.calendarMinutes = this.state.calendarMinutes || 0;
        this.weather.setWeather(this.state.weatherState || 'SERENO', true);
        this.interiors.clearInterior();
        this.playerVehicle = null;
        this.ui.setDrivingMode(false, false);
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

    // Alert nearby civilians into panic flee on gunshot!
    this._triggerCivilianPanic(this.player.x, this.player.z, 34);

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

  _findNearestTalkableNpc(maxDist = 3.8) {
    if (this.interiors.isIndoors() || this.playerVehicle) return null;
    let best = null, bestD = maxDist;
    for (const n of this.npcs) {
      if (n.fallen || n.state === 'flee') continue;
      if (n.role === 'police' && this.state.wantedLevel > 0) continue;
      const d = Math.hypot(n.x - this.player.x, n.z - this.player.z);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  _talkToNpc(npc) {
    npc.state = 'talking';
    npc.talkTimer = 4.6;
    npc.yaw = Math.atan2(-(this.player.x - npc.x), -(this.player.z - npc.z));
    this.sound.playNpcGreet();

    const w = this.weather.weather;
    const parts = this.weather.getDateParts();
    const s = this.state;
    const zone = getZoneName(npc.x, npc.z);

    let line = '';
    if (npc.role === 'police') {
      if (s.reputation >= 20) {
        line = 'Buongiorno cittadino modello! Con la tua ottima reputazione qui a Metropoli sei sempre il benvenuto.';
      } else if (s.reputation < 0) {
        line = 'Ti teniamo d’occhio. Rispetta i limiti e lascia stare le casse dei negozi.';
      } else {
        line = 'Tutto tranquillo in zona. Se cerchi un lavoro onesto, passa al centro Trova Lavoro qui vicino.';
      }
    } else if (w === 'TEMPORALE' || w === 'PIOGGIA') {
      line = 'Che acquazzone oggi! Attento in auto, l’asfalto bagnato fa slittare le gomme in curva.';
    } else if (w === 'NEBBIA') {
      line = 'Con questa nebbia fitta conviene tenere i fari accesi e guidare piano sulle autostrade A1 e A4.';
    } else if (parts.hour >= 21 || parts.hour < 6) {
      line = 'Di notte Metropoli è spettacolare con tutti i neon accesi! Hai già visto la vista dall’attico P20 dell’Albergo Horizon?';
    } else if (s.jobId) {
      const pool = [
        `Complimenti per il tuo lavoro! Lavorare sodo ripaga sempre con lo stipendio netto in banca.`,
        `Qui a ${zone} si dice che sei uno in gamba. Buona giornata!`,
        `Se vuoi cambiare aria, prova a fare un giro sulle colline panoramiche verso Valverde o Pietralta.`
      ];
      line = pool[Math.floor(Math.random() * pool.length)];
    } else {
      const pool = [
        `Ciao! Se cerchi un impiego ben pagato, vai a Trova Lavoro o fai l’esame per insegnante all’Università.`,
        `Benvenuto a ${zone}! Al Supermercato EuroFresh assumono cassieri, e in Ospedale cercano sempre medici.`,
        `Con lo Smartphone puoi impostare il GPS verso qualsiasi edificio o chiamare subito un’auto sportiva!`
      ];
      line = pool[Math.floor(Math.random() * pool.length)];
    }

    if (!npc.greetedOnce && npc.role === 'civilian') {
      npc.greetedOnce = true;
      s.reputation += 1;
    }
    this.ui.showNpcDialogue(`${npc.name} • ${npc.jobTitle}`, line);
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
    // Clean driving view: do NOT show center [E] Scendi banner while driving (dedicated ESCI button is always visible)
    if (this.playerVehicle) {
      return null;
    }
    if (this.interiors.isIndoors()) {
      const it = this.interiors.findNearestInteractable(this.player.x, this.player.z);
      return it ? it.label : null;
    }
    const b = this.world.findNearestBuilding(this.player.x, this.player.z, 5.2);
    if (b) return `Entra in ${b.name}`;
    const v = this.vehicles.findNearestVehicle(this.player.x, this.player.z, 5.2);
    if (v) return `Guida ${v.spec.label}`;
    const npc = this._findNearestTalkableNpc(3.8);
    if (npc) return `Parla con ${npc.name} (${npc.jobTitle})`;
    return null;
  }

  handleInteract() {
    if (this.ui.isModalOpen || this.phone.isOpen || this._crashLock) return;

    // Exit vehicle: require safe speed <= 25 km/h AND landed jet (#28, #54)
    if (this.playerVehicle) {
      const v = this.playerVehicle;
      if (v.spec.isAircraft && (v.airborne || (v.altitude || 0) > 2)) {
        this.ui.showToast('Atterra completamente prima di scendere dal Jet!');
        return;
      }
      if (Math.abs(v.speed) * 3.6 > 25) {
        this.ui.showToast('Rallenta sotto i 25 km/h per scendere dal veicolo!');
        return;
      }
      this.playerVehicle = null;
      const sideOff = v.spec.width * 0.5 + 1.35;
      let ex = v.x + Math.cos(v.heading) * sideOff;
      let ez = v.z - Math.sin(v.heading) * sideOff;
      const wallRes = this.world.resolveWallCollision(ex, ez, 0.65);
      ex = wallRes.x; ez = wallRes.z;
      this.player.x = ex;
      this.player.z = ez;
      this.player.y = getTerrainHeight(this.player.x, this.player.z);
      this.playerRig.root.visible = true;
      this.camTransitionTimer = 0.35;
      this.ui.setDrivingMode(false, false);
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
        this.weather.advanceMinutes(480);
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

    // Enter vehicle / board Coastal Jet
    const v = this.vehicles.findNearestVehicle(this.player.x, this.player.z, 5.8);
    if (v && v.state !== 'crashing') {
      this.playerVehicle = v;
      v.ai = false;
      this.playerRig.root.visible = false;
      this.camTransitionTimer = 0.35;
      this.ui.setDrivingMode(true, Boolean(v.spec.isAircraft));
      this.ui.showToast(
        v.spec.isAircraft
          ? `✈ Ai comandi: ${v.spec.label} (GAS + ▲ SALI per decollare)`
          : `Alla guida: ${v.spec.label}`
      );
      return;
    }

    // Talk to nearby AI NPC
    const npc = this._findNearestTalkableNpc(3.8);
    if (npc) {
      this._talkToNpc(npc);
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

    const prevX = this.player.x;
    const prevZ = this.player.z;
    let groundY = 0;
    if (this.interiors.isIndoors() && this.interiors.bounds) {
      // Solid interior collision against walls AND all desks/shelves/beds/sofas/NPCs
      const res = this.interiors.resolveInteriorCollision(nx, nz, 0.52);
      this.player.x = res.x;
      this.player.z = res.z;
      groundY = this.interiors.bounds.y;
      if (inp.jump && this.player.onGround) { this.player.vy = 6.2; this.player.onGround = false; }
      this.player.vy -= 18 * dt;
      this.player.y += this.player.vy * dt;
      if (this.player.y <= groundY) { this.player.y = groundY; this.player.vy = 0; this.player.onGround = true; }
    } else {
      // Solid outdoor collision against buildings, trees, rocks, guardrails, fences, streetlamps...
      const wRes = this.world.resolveWallCollision(nx, nz, 0.6);
      // ...AND solid collision against ALL parked & moving vehicles!
      const vRes = this.vehicles.resolveEntityAgainstVehicles(wRes.x, wRes.z, 0.56);
      let px = vRes.x, pz = vRes.z;
      // ...AND solid separation against outdoor NPCs so you never clip through people!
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
      // Re-clamp against walls in case a vehicle pushed player toward a wall
      const finalRes = this.world.resolveWallCollision(px, pz, 0.58);
      this.player.x = finalRes.x;
      this.player.z = finalRes.z;

      if (vRes.hitVehicle && vRes.impactSpeed > 9.5) {
        this.damagePlayer(Math.min(28, Math.round(vRes.impactSpeed * 1.1)));
        this.sound.playCrash(0.5);
      }

      const onSidewalk = Math.abs(this.player.x) <= 338 && Math.abs(this.player.z) <= 338 &&
        Math.abs(this.player.x - Math.round(this.player.x / 66) * 66) > 7.2 &&
        Math.abs(this.player.z - Math.round(this.player.z / 66) * 66) > 7.2;
      groundY = getTerrainHeight(this.player.x, this.player.z) + (onSidewalk ? 0.22 : 0);
      if (inp.jump && this.player.onGround) { this.player.vy = 6.8; this.player.onGround = false; }
      this.player.vy -= 18 * dt;
      this.player.y += this.player.vy * dt;
      if (this.player.y <= groundY) { this.player.y = groundY; this.player.vy = 0; this.player.onGround = true; }
    }

    // Actual planar speed eliminates foot sliding against walls or when stationary (#52)
    const actualSpeed = dt > 0.0005 ? Math.hypot(this.player.x - prevX, this.player.z - prevZ) / dt : 0;
    this.player.speed = actualSpeed;

    this.playerRig.root.position.set(this.player.x, this.player.y, this.player.z);
    this.playerRig.root.rotation.y = this.player.yaw;
    if (this.playerRig.contactShadow) {
      this.playerRig.contactShadow.position.y = (groundY - this.player.y) / 0.91 + 0.035;
    }
    this.playerRig.animate(dt, actualSpeed, this.ui.input.fire || this.fireCooldown > 0, false);
  }

  _updateOutdoorNpcs(dt) {
    if (this.interiors.isIndoors()) return;

    // Cleanly re-board dismounted patrol officers if their car resumed driving or wanted cleared
    for (const v of this.vehicles.vehicles) {
      if (v.type === 'polizia' && v.policeState !== 'dismounted' && v.dismountedOfficers && v.dismountedOfficers.length > 0) {
        this._despawnPatrolCarOfficers(v);
      }
    }

    // Dynamic NPC Density LOD (respects Graphics Settings maxNpcs cap!)
    const civList = [];
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (n.role !== 'police') {
        civList.push({ n, dSq: (n.x - this.player.x) ** 2 + (n.z - this.player.z) ** 2 });
      }
    }
    civList.sort((a, b) => a.dSq - b.dSq);
    const activeCivSet = new Set();
    for (let i = 0; i < Math.min(this.maxNpcs || 20, civList.length); i++) {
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
          n.rig.root.position.set(n.x, getTerrainHeight(n.x, n.z), n.z);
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

      // Mobile GPU/CPU LOD + Graphics Settings maxNpcs cap
      if (n.role !== 'police' && (!activeCivSet.has(n) || distP > 125)) {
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
          spd = 6.2; // Sprint pursuit on foot close enough for 8m arrest!
          n.x -= Math.sin(n.yaw) * spd * dt;
          n.z -= Math.cos(n.yaw) * spd * dt;
        } else {
          spd = 0;
          aiming = true;
          // Hold fire while player is standing still surrendering for arrest!
          const surrendering = !this.playerVehicle && this.player.speed < 0.5;
          if (!surrendering) {
            n.shootCd -= dt;
            if (n.shootCd <= 0) {
              n.shootCd = Math.max(0.75, 1.85 - this.state.wantedLevel * 0.18);
              this.sound.playGunshot('pistol');
              this._spawnTracer(
                new THREE.Vector3(n.x, getTerrainHeight(n.x, n.z) + 1.48, n.z),
                new THREE.Vector3(this.player.x, this.player.y + 1.2, this.player.z)
              );
              this.damagePlayer(6 + this.state.wantedLevel * 2);
            }
          }
        }
      } else if (n.state === 'talking') {
        spd = 0;
        talking = true;
        n.talkTimer -= dt;
        n.yaw = Math.atan2(-(this.player.x - n.x), -(this.player.z - n.z));
        if (n.talkTimer <= 0 || distP > 8.5) {
          n.state = 'stroll';
        }
      } else if (n.state === 'flee') {
        spd = 6.8;
        n.fleeTimer -= dt;
        n.x -= Math.sin(n.yaw) * spd * dt;
        n.z -= Math.cos(n.yaw) * spd * dt;
        if (n.fleeTimer <= 0) n.state = 'stroll';
      } else {
        // Reactively dodge fast approaching vehicles!
        let dodged = false;
        if (this.playerVehicle && !this.playerVehicle.airborne && Math.abs(this.playerVehicle.speed) > 6 && distP < 12) {
          const awayYaw = Math.atan2(-(n.x - this.playerVehicle.x), -(n.z - this.playerVehicle.z));
          n.yaw = awayYaw;
          spd = 5.4;
          n.x -= Math.sin(n.yaw) * spd * dt;
          n.z -= Math.cos(n.yaw) * spd * dt;
          dodged = true;
        }

        if (!dodged && n.walkAxis) {
          // SIDEWALK & TRAFFIC-LIGHT-COMPLIANT PEDESTRIAN WALKING!
          const nx = n.walkAxis === 'ns' ? n.x : n.x + n.walkDir * spd * dt;
          const nz = n.walkAxis === 'ns' ? n.z + n.walkDir * spd * dt : n.z;
          const nextCoord = n.walkAxis === 'ns' ? nz : nx;
          const nearCross = Math.round(nextCoord / 66) * 66;
          const distToRoadCenter = Math.abs(nextCoord - nearCross);

          // About to step off raised sidewalk curb onto a zebra crosswalk -> check Traffic Light!
          const curCoord = n.walkAxis === 'ns' ? n.z : n.x;
          const approachingCrosswalk = Math.abs(curCoord - nearCross) >= 8.2 && distToRoadCenter < 8.4;
          if (approachingCrosswalk && this.world.trafficLights && !this.world.trafficLights.isCrosswalkSafeForPedestrian(n.x, n.z, n.walkAxis)) {
            n.state = 'wait_light';
            spd = 0; // Respect red crosswalk light right on the sidewalk curb!
          } else {
            n.state = 'stroll';
            n.x = nx;
            n.z = nz;
            n.yaw = n.walkAxis === 'ns'
              ? (n.walkDir > 0 ? Math.PI : 0)
              : (n.walkDir > 0 ? -Math.PI / 2 : Math.PI / 2);
            if (Math.abs(nextCoord) > 295) {
              n.walkDir *= -1;
            }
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
            if (Math.hypot(nx - n.homeX, nz - n.homeZ) < 28) {
              n.x = nx; n.z = nz;
            } else {
              n.yaw = Math.atan2(-(n.homeX - n.x), -(n.homeZ - n.z));
            }
          }
        }
      }

      // Solid collision for every NPC against buildings/props AND vehicles!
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
        n.respawnTimer = 24;
        // Visible knockback impulse along hitting vehicle motion + noticeable vehicle slowdown
        n.knockVx = (hitV.vx || 0) * 0.62;
        n.knockVz = (hitV.vz || 0) * 0.62;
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

      // Elevate foot position cleanly onto raised Metropoli sidewalks (+22cm) when off asphalt
      const onSidewalk = Math.abs(n.x) <= 338 && Math.abs(n.z) <= 338 &&
        Math.abs(n.x - Math.round(n.x / 66) * 66) > 7.4 &&
        Math.abs(n.z - Math.round(n.z / 66) * 66) > 7.4;
      const baseY = getTerrainHeight(n.x, n.z) + (onSidewalk ? 0.22 : 0);
      n.rig.root.position.set(n.x, baseY, n.z);
      n.rig.root.rotation.y = n.yaw;
      const actualNpcSpd = dt > 0.0005 ? Math.hypot(n.x - prevNpcX, n.z - prevNpcZ) / dt : 0;
      n.rig.animate(dt, actualNpcSpd, aiming, false, talking);
    }

    // 3.0s Police Arrest on foot when standing still within 8m -> Instant On-Spot Fine + Wanted 0 (#46)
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
        this.ui.showToast(`Fermato dalla Polizia! Multa sul posto €${Math.round(fine)} • Wanted azzerato`);
        this.syncCloudNow();
      }
    } else {
      this.arrestTimer = Math.max(0, this.arrestTimer - dt * 2.0);
      this.ui.updateArrestProgress(this.arrestTimer / 3.0);
    }
  }

  // Dynamic Open-World Cash Rewards: sustained drift (+€35), clean high-speed overtake (+€45), new district (+€120) (#33)
  _updateDynamicRewards(dt, zoneName) {
    this.driftRewardCd = Math.max(0, this.driftRewardCd - dt);
    this.overtakeRewardCd = Math.max(0, this.overtakeRewardCd - dt);

    if (!this.interiors.isIndoors()) {
      const majorZones = ['Valverde', 'Pietralta', 'Aeroporto', 'Viadotto A4', 'Viadotto A1', 'Costa Sud'];
      if (majorZones.includes(zoneName) && !this.visitedZones.has(zoneName)) {
        this.visitedZones.add(zoneName);
        this.addCash(120);
        this.sound.playCashRegister();
        this.ui.showToast(`Nuova zona scoperta: ${zoneName}! +€120`);
      }
    }

    const pv = this.playerVehicle;
    if (!pv || pv.spec.isAircraft) {
      this.driftRewardTimer = 0;
      return;
    }
    const kmh = Math.abs(pv.speed) * 3.6;

    // 1. Sustained drift > 1.4s at > 40 km/h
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

    // 2. Clean high-speed overtake (> 80 km/h passing AI traffic within 4.6m without impact)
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

  _updateMissionCheck() {
    if (this.interiors.isIndoors()) return;

    // Free GPS waypoint completion using planar distance (works smoothly on elevated viaducts too!)
    if (this.world.gpsTarget && !this.activeMission) {
      const wp = this.world.gpsTarget;
      const wpDist = Math.hypot(this.player.x - wp.x, this.player.z - wp.z);
      if (wpDist < 28) {
        this.world.setGpsTarget(null);
        this.sound.playNpcGreet();
        this.ui.showToast(`📍 Arrivato a destinazione: ${wp.name}`);
      }
    }

    if (!this.activeMission) return;
    const m = this.activeMission;
    const dist = Math.hypot(this.player.x - m.x, this.player.z - m.z);
    if (dist < 11.5) {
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

    let targetFov = 62;
    if (this.playerVehicle) {
      const v = this.playerVehicle;
      // Only flip chase camera to rear-view after reversing continuously > 0.6s at > 8 km/h
      if (v.speed < -2.22) {
        this.reverseCamTimer += dt;
      } else {
        this.reverseCamTimer = 0;
      }

      if (Math.abs(dx) < 0.0005 && Math.abs(v.speed) > 1.0) {
        const targetYaw = v.heading + (this.reverseCamTimer >= 0.6 ? Math.PI : 0);
        let diff = targetYaw - this.cameraYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.cameraYaw += diff * (1 - Math.exp(-4.5 * dt));
      }

      const camH = v.spec.camH || 2.8;
      const dist = v.spec.camDist || 8.4;
      // Raise camera pivot smoothly on uphill ramps/hills so road crest never blocks the vehicle!
      const pitchSlope = v.surfacePitch || 0;
      const uphillLift = pitchSlope > 0.08
        ? THREE.MathUtils.clamp((pitchSlope - 0.08) * 6.5, 0, 1.35)
        : 0;

      this._camTarget.set(v.x, v.y + camH * 0.62 + uphillLift * 0.35, v.z);
      this._camDesired.set(
        v.x + Math.sin(this.cameraYaw) * dist * Math.cos(this.cameraPitch),
        v.y + camH + uphillLift + Math.sin(this.cameraPitch) * dist,
        v.z + Math.cos(this.cameraYaw) * dist * Math.cos(this.cameraPitch)
      );
      // Anti-clipping clearance above ramp/hill geometry
      const minCamY = getTerrainHeight(this._camDesired.x, this._camDesired.z) + 2.2;
      if (this._camDesired.y < minCamY) this._camDesired.y = minCamY;
      targetFov = 62 + Math.min(9.5, Math.abs(v.speed) * 0.2);
    } else {
      this.reverseCamTimer = 0;
      const dist = this.interiors.isIndoors() ? 4.2 : 5.4;
      this._camTarget.set(this.player.x, this.player.y + 1.55, this.player.z);
      this._camDesired.set(
        this.player.x + Math.sin(this.cameraYaw) * dist * Math.cos(this.cameraPitch),
        this.player.y + 1.9 + Math.sin(this.cameraPitch) * dist,
        this.player.z + Math.cos(this.cameraYaw) * dist * Math.cos(this.cameraPitch)
      );
      if (!this.interiors.isIndoors()) {
        const minCamY = getTerrainHeight(this._camDesired.x, this._camDesired.z) + 0.9;
        if (this._camDesired.y < minCamY) this._camDesired.y = minCamY;
      }
    }

    // Smooth dynamic FOV for speed sensation
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 5));
      this.camera.updateProjectionMatrix();
    }

    // Smooth 0.35s camera transition when entering/exiting vehicles (#54)
    if (this.camTransitionTimer > 0) this.camTransitionTimer = Math.max(0, this.camTransitionTimer - dt);
    const lerpRate = this.camTransitionTimer > 0 ? 6.5 : 11.0;
    this.camera.position.lerp(this._camDesired, Math.min(1, dt * lerpRate));

    // Timed camera shake (Zone 2 & Zone 3 Jet impacts) + general car crash shake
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
    requestAnimationFrame(() => this._loop());
    const dt = Math.min(0.05, this.clock.getDelta());
    if (this.paused) return;

    this.graphics.tickFps(dt, this);

    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.ui.input.fire && this.currentWeaponId === 'smg' && this.fireCooldown <= 0) {
      this.fireWeapon();
    }

    // Update player & vehicles
    if (this.playerVehicle) {
      this.player.x = this.playerVehicle.x;
      this.player.y = this.playerVehicle.y;
      this.player.z = this.playerVehicle.z;
    } else if (!this.ui.isModalOpen && !this.phone.isOpen && !this._crashLock) {
      this._updatePlayerOnFoot(dt);
    }

    const focusPos = this._camTarget.set(this.player.x, this.player.y, this.player.z);
    const { parts, meta, isNight, isDark } = this.weather.update(dt, focusPos, this.interiors.isIndoors());

    // Controlled bloom so vehicles, ramps, and lights remain crisp
    if (this.bloomPass) {
      this.bloomPass.strength = this.interiors.isIndoors() ? 0.16 : 0.25;
    }

    this.vehicles.update(
      dt,
      this.playerVehicle,
      this.ui.input,
      this.player,
      this.state.wantedLevel,
      isDark || isNight,
      this.weather.weather,
      this.weather.wetness,
      this.npcs
    );

    if (this.vehicles.cameraShakeRequest) {
      this._activeShakeAmp = this.vehicles.cameraShakeRequest.amp;
      this._activeShakeDur = this.vehicles.cameraShakeRequest.dur;
      this.vehicles.cameraShakeRequest = null;
    }

    if (this.vehicles.lastImpactIntensity > 0.22) {
      this.cameraShake = Math.max(this.cameraShake, this.vehicles.lastImpactIntensity * 0.6);
      if (this.vehicles.lastImpactIntensity > 0.45) {
        this._triggerCivilianPanic(this.player.x, this.player.z, 22);
      }
    }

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

    // Procedural Web Audio update (Jet turbine vs 5-speed RPM engine + tire screech + balanced sirens)
    const isIndoors = this.interiors.isIndoors();
    const isUiOpen = this.ui.isModalOpen || this.phone.isOpen || this.graphics.isOpen;
    const inHosp = isIndoors && (this.interiors.activeBuilding.type === 'hospital' || this.interiors.activeBuilding.type === 'er');
    const sirenInfo = this.vehicles.getNearestActiveSirenInfo(this.player.x, this.player.z, this.playerVehicle, this.state.wantedLevel);
    this.sound.update(dt, {
      inVehicle: Boolean(this.playerVehicle),
      isAircraft: Boolean(this.playerVehicle && this.playerVehicle.spec.isAircraft),
      isAirborne: Boolean(this.playerVehicle && this.playerVehicle.airborne),
      speedKmh: this.playerVehicle ? Math.abs(this.playerVehicle.speed) * 3.6 : 0,
      engineRpm: this.playerVehicle ? this.playerVehicle.rpm : 0.2,
      gear: this.playerVehicle ? this.playerVehicle.gear : 1,
      throttle: this.playerVehicle && this.ui.input.forward ? 1 : 0,
      isDrifting: Boolean(this.playerVehicle && this.playerVehicle.isDrifting),
      isBraking: Boolean(this.playerVehicle && this.playerVehicle.braking),
      slipAngle: this.playerVehicle ? (this.playerVehicle.slipAngle || 0) : 0,
      rainIntensity: meta.rain,
      sirenVolume: sirenInfo.volume,
      sirenType: sirenInfo.type,
      inHospital: inHosp,
      isIndoors,
      isUiOpen
    });

    // HUD & Minimap + Dynamic Cash Rewards
    const zone = this.interiors.isIndoors()
      ? `${this.interiors.activeBuilding.name}${this.interiors.activeBuilding.type === 'tower' ? ` (${this.interiors.activeFloor === 30 ? 'T' : 'P' + this.interiors.activeFloor})` : ''}`
      : getZoneName(this.player.x, this.player.z);
    this._updateDynamicRewards(dt, zone);
    this.ui.updateHud(parts, this.weather.weather, zone, this.getContextPrompt());

    // Periodic local auto-save every 35s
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
