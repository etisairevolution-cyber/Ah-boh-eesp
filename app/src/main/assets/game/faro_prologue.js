import * as THREE from 'three';
import { buildFaroScene } from './faro_world.js';
import {
  enterDriveToBankPhase,
  updateDriveToBank,
  updateBankLobbyHeist,
  handleBankLobbyInteract,
  updateVaultBombLoot,
  handleVaultBombLootInteract,
  updateLootHud
} from './faro_heist_acts.js';
import {
  enterShipSplitCutscene,
  updateShipSplitCutscene,
  updateNightAssaultCutscene,
  updateNightArmadaEscape,
  setNightEscapeRole,
  handleNightEscapeFire,
  updateSpainKareCutscene,
  updateWakeUp2025Phase,
  skipCurrentCutscene,
  hidePostActOverlays
} from './faro_post_acts.js';

// ============================================================================
// PROLOGO GIOCABILE ESTESO: "IL COLPO DI NATALE A FARO (2016 → 2025)"
// ============================================================================

export class FaroPrologueController {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.isReplay = false;
    this.world = null;

    this.phase = 'idle';
    // Phases:
    // 'intro_card' -> 'tunnel_vault' -> 'shootout_viktor' -> 'car_chase'
    // -> 'heli_extract' -> 'aerial_chase' -> 'ship_landing' -> 'time_skip_2026'
    this.phaseTime = 0;
    this.subStage = 0;
    this.playerHp = 100;
    this.vehicleHp = 100;

    // On-foot player state inside Faro
    this.px = 0;
    this.py = 0;
    this.pz = -29;
    this.pyaw = 0;
    this.camYaw = Math.PI;
    this.camPitch = 0.14;

    // Vault & Bank state
    this.vaultBlown = false;
    this.vaultAngle = 0;
    this.blastTimer = 0;
    this.bagsCollected = 0;
    this.alarmActive = false;

    // Shootout & Viktor state
    this.viktorShot = false;
    this.viktorLoaded = false;
    this.copsDown = 0;

    // Car chase state (realistic ice corner steering + drift slip physics)
    this.carU = 0.0;
    this.carSpeed = 14;
    this.carDriftAngle = 0;
    this.carYaw = 0;
    this.carPos = new THREE.Vector3(0, 0, 22);
    this.cruisersDown = 0;

    // Helicopter extraction & aerial chase state
    this.grabReady = false;
    this.grabStarted = false;
    this.grabAnimT = 0;
    this.heliPos = new THREE.Vector3();
    this.heliYaw = 0;
    this.heliBank = 0;
    this.aerialT = 0;
    this.helisDown = 0;
    this.shipLandT = 0;
    this.shipStartPos = new THREE.Vector3();

    // Heavy Machine Gun state (combined drag + magnetic assist + AGGANCIA lock)
    this.gunYaw = 0;
    this.gunPitch = 0;
    this.gunFireCd = 0;
    this.lockedTarget = null;
    this.lockHoldTimer = 0;

    // Reusable scratch vectors (zero per-frame GC allocations)
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._v3 = new THREE.Vector3();
    this._v4 = new THREE.Vector3();
    this._camTarget = new THREE.Vector3();
    this._camDesired = new THREE.Vector3();

    this._cacheDom();
  }

  _cacheDom() {
    if (typeof document === 'undefined') return;
    this.hudEl = document.getElementById('prologue-hud');
    this.phaseLabelEl = document.getElementById('prologue-phase-label');
    this.objTextEl = document.getElementById('prologue-obj-text');
    this.hpFillEl = document.getElementById('prologue-hp-fill');
    this.vehWrapEl = document.getElementById('prologue-veh-wrap');
    this.vehLabelEl = document.getElementById('prologue-veh-label');
    this.vehFillEl = document.getElementById('prologue-veh-fill');
    this.titleCardEl = document.getElementById('prologue-title-card');
    this.titleMainEl = document.getElementById('prologue-title-main');
    this.titleSubEl = document.getElementById('prologue-title-sub');
    this.grabBtn = document.getElementById('btn-prologue-grab');
    this.lockBtn = document.getElementById('btn-prologue-lock');
    this.skipBtn = document.getElementById('btn-prologue-skip');
    this.reticleEl = document.getElementById('prologue-reticle');
    this.retryWrapEl = document.getElementById('prologue-retry-wrap');
    this.retryBtn = document.getElementById('btn-prologue-retry');

    if (this.grabBtn) {
      this.grabBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.triggerHeliGrab();
      });
    }
    if (this.lockBtn) {
      this.lockBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.lockNearestTarget();
      });
    }
    if (this.skipBtn) {
      this.skipBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.finishPrologue(true);
      });
    }
    if (this.retryBtn) {
      this.retryBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.retryCarChase();
      });
    }
    const sceneSkipBtn = document.getElementById('btn-prologue-scene-skip');
    if (sceneSkipBtn) {
      sceneSkipBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        skipCurrentCutscene(this);
      });
    }
    for (const role of ['pilot', 'sonia', 'victor']) {
      const rb = document.getElementById(`btn-role-${role}`);
      if (rb) {
        rb.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          setNightEscapeRole(this, role);
        });
      }
    }
    const bombBtn = document.getElementById('btn-prologue-bomb');
    if (bombBtn) {
      bombBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        handleNightEscapeFire(this);
      });
    }
  }

  start(isReplay = false) {
    if (this.active) return;
    this.isReplay = Boolean(isReplay);
    this.active = true;

    // Close open phone/modals from 2026 world
    this.game.phone?.close?.();
    this.game.ui?.closeModal?.();

    // Build separate 3D winter world of Faro
    this.world = buildFaroScene();

    // Reset all state cleanly
    this.phase = 'intro_card';
    this.phaseTime = 0;
    this.subStage = 0;
    this.playerHp = 100;
    this.vehicleHp = 100;
    this.px = 0; this.py = 0; this.pz = -29.5;
    this.pyaw = 0;
    this.camYaw = Math.PI;
    this.camPitch = 0.14;
    this.vaultBlown = false;
    this.vaultAngle = 0;
    this.blastTimer = 0;
    this.bagsCollected = 0;
    this.alarmActive = false;
    this.viktorShot = false;
    this.viktorLoaded = false;
    this.copsDown = 0;
    this.carU = 0;
    this.carSpeed = 14;
    this.carDriftAngle = 0;
    this.cruisersDown = 0;
    this.grabReady = false;
    this.grabStarted = false;
    this.grabAnimT = 0;
    this.aerialT = 0;
    this.helisDown = 0;
    this.shipLandT = 0;
    this.gunYaw = 0;
    this.gunPitch = 0;
    this.gunFireCd = 0;
    this.lockedTarget = null;
    this.totalLootEuro = 0;
    this.markedCash = 0;
    this.markedCollected = 0;
    this.stacksCollected = 0;
    this.lobbyStage = 'intimidate';
    this.activeRole = 'pilot';
    this.escapeProgress = 0;
    this._lootDeltaTimer = 0;

    // Hide standard Metropoli HUD during Prologue, show Faro Prologue HUD
    const mainHud = document.getElementById('hud');
    if (mainHud) mainHud.style.visibility = 'hidden';
    if (this.hudEl) this.hudEl.classList.add('active');
    if (this.grabBtn) this.grabBtn.style.display = 'none';
    if (this.lockBtn) this.lockBtn.style.display = 'none';
    if (this.reticleEl) this.reticleEl.style.display = 'none';
    if (this.vehWrapEl) this.vehWrapEl.style.display = 'none';
    if (this.retryWrapEl) this.retryWrapEl.classList.remove('active');
    hidePostActOverlays();
    updateLootHud(this);

    this._setControlsMode('cinematic');

    // Show cinematic opening title card
    this._showTitleCard(
      '23 DICEMBRE 2016 • CITTÀ DI FARO',
      'Prologo — Il Colpo di Natale • Guida verso la Banca di Faro nella bufera'
    );
    this._speakAndSub(
      'Narratore',
      '23 dicembre 2016, Città di Faro. Una bufera di neve paralizza le strade: sei al volante verso la Banca di Faro per il colpo più grande della vostra vita.',
      '#f59e0b',
      5.5
    );
    this._setObjective('ATTO 1 • AVVICINAMENTO ALLA BANCA', 'Preparati a guidare sulle strade innevate di Faro...');
  }

  _setControlsMode(mode) {
    // mode: 'foot' | 'drive' | 'heli_pilot' | 'gunner' | 'cinematic'
    const stick = document.getElementById('analog-stick');
    const footAct = document.getElementById('foot-actions');
    const carPed = document.getElementById('car-pedals');
    const airPed = document.getElementById('aircraft-pedals');
    const speedo = document.getElementById('speedo');
    const phoneRow = document.querySelector('.right-cluster .action-row');
    const btnInteract = document.getElementById('btn-interact');
    const btnFire = document.getElementById('btn-fire');
    const btnSprint = document.getElementById('btn-sprint-toggle');
    const btnReload = document.getElementById('btn-reload');
    const btnJump = document.querySelector('#foot-actions [data-key="Space"]');

    if (carPed) carPed.style.display = 'none';
    if (airPed) airPed.style.display = 'none';
    if (speedo) speedo.style.display = 'none';
    if (phoneRow) phoneRow.style.display = 'none';

    if (mode === 'foot') {
      if (stick) {
        stick.style.display = 'block';
        stick.classList.remove('vehicle-mode');
      }
      if (this.game.ui) this.game.ui.inVehicleMode = false;
      if (footAct) footAct.style.display = 'flex';
      if (btnInteract) btnInteract.style.display = 'flex';
      if (btnFire) btnFire.style.display = 'flex';
      if (btnSprint) btnSprint.style.display = 'flex';
      if (btnReload) btnReload.style.display = 'none';
      if (btnJump) btnJump.style.display = 'none';
      if (this.lockBtn) this.lockBtn.style.display = 'none';
      if (this.reticleEl) this.reticleEl.style.display = 'none';
    } else if (mode === 'drive') {
      if (stick) {
        stick.style.display = 'block';
        stick.classList.add('vehicle-mode');
      }
      if (this.game.ui) this.game.ui.inVehicleMode = true;
      if (footAct) footAct.style.display = 'none';
      if (carPed) {
        carPed.style.display = 'flex';
        for (const id of ['btn-radio', 'btn-siren', 'btn-car-exit', 'btn-drift']) {
          const b = document.getElementById(id);
          if (b) b.style.display = 'none';
        }
      }
      if (this.lockBtn) this.lockBtn.style.display = 'none';
      if (this.reticleEl) this.reticleEl.style.display = 'none';
    } else if (mode === 'heli_pilot') {
      if (stick) {
        stick.style.display = 'block';
        stick.classList.add('vehicle-mode');
      }
      if (this.game.ui) this.game.ui.inVehicleMode = true;
      if (footAct) footAct.style.display = 'none';
      if (airPed) {
        airPed.style.display = 'flex';
        for (const id of ['btn-air-radio', 'btn-jet-exit']) {
          const b = document.getElementById(id);
          if (b) b.style.display = 'none';
        }
      }
      if (this.lockBtn) this.lockBtn.style.display = 'none';
      if (this.reticleEl) this.reticleEl.style.display = 'none';
    } else if (mode === 'gunner') {
      if (stick) stick.style.display = 'none';
      this.game.ui?.releaseAllTouchInputs?.();
      if (footAct) footAct.style.display = 'flex';
      if (btnInteract) btnInteract.style.display = 'none';
      if (btnSprint) btnSprint.style.display = 'none';
      if (btnReload) btnReload.style.display = 'none';
      if (btnJump) btnJump.style.display = 'none';
      if (btnFire) btnFire.style.display = 'flex';
      if (this.lockBtn) this.lockBtn.style.display = 'inline-flex';
      if (this.reticleEl) this.reticleEl.style.display = 'block';
    } else {
      if (stick) stick.style.display = 'none';
      this.game.ui?.releaseAllTouchInputs?.();
      if (footAct) footAct.style.display = 'none';
      if (this.lockBtn) this.lockBtn.style.display = 'none';
      if (this.reticleEl) this.reticleEl.style.display = 'none';
    }
  }

  _showTitleCard(mainText, subText) {
    if (!this.titleCardEl) return;
    if (this.titleMainEl) this.titleMainEl.textContent = mainText;
    if (this.titleSubEl) this.titleSubEl.textContent = subText;
    this.titleCardEl.classList.add('active');
  }

  _hideTitleCard() {
    if (this.titleCardEl) this.titleCardEl.classList.remove('active');
  }

  _setObjective(phaseLbl, text) {
    if (this.phaseLabelEl) this.phaseLabelEl.textContent = phaseLbl;
    if (this.objTextEl) this.objTextEl.textContent = text;
  }

  _speakAndSub(speaker, text, accent = '#f59e0b', dur = 5.0) {
    if (this.game.story && typeof this.game.story._showNarrative === 'function') {
      this.game.story._showNarrative(speaker, text, accent, dur);
    }
    const sub = document.getElementById('prologue-subtitle');
    if (sub) {
      sub.innerHTML = `<span style="color:${accent};font-weight:800;">${speaker}:</span> ${text}`;
      sub.style.display = 'block';
      this._subTimer = dur;
    }
  }

  _spawnExplosion(pos, scale = 1.0) {
    if (!this.world) return;
    for (const ex of this.world.explosions) {
      if (ex.ttl <= 0) {
        ex.grp.position.copy(pos);
        ex.grp.scale.setScalar(0.35 * scale);
        ex.grp.visible = true;
        ex.ttl = ex.maxTtl;
        ex.baseScale = scale;
        this.game.sound?.playCrash?.(1.0);
        this.game.triggerCameraShake?.(0.55, 0.42);
        return;
      }
    }
  }

  _spawnTracer(fromPos, toPos, colorHex = 0xfef08a) {
    if (!this.world) return;
    for (const tr of this.world.tracers) {
      if (tr.ttl <= 0) {
        const attr = tr.line.geometry.attributes.position;
        attr.setXYZ(0, fromPos.x, fromPos.y, fromPos.z);
        attr.setXYZ(1, toPos.x, toPos.y, toPos.z);
        attr.needsUpdate = true;
        tr.line.material.color.setHex(colorHex);
        tr.line.visible = true;
        tr.ttl = 0.09;
        return;
      }
    }
  }

  // Handle USA / Interact tap during on-foot phases
  handleInteract() {
    if (!this.active || !this.world) return false;
    if (this.phase === 'bank_lobby_heist') {
      handleBankLobbyInteract(this, false);
      return true;
    }
    if (this.phase === 'vault_bomb_loot') {
      handleVaultBombLootInteract(this);
      return true;
    }
    if (this.phase === 'tunnel_vault') {
      if (!this.vaultBlown && Math.hypot(this.px, this.pz - (-9.5)) < 4.8) {
        this.vaultBlown = true;
        this.blastTimer = 0.55;
        this.world.blastFlash.visible = true;
        this.game.sound?.playCrash?.(0.95);
        this.game.triggerCameraShake?.(0.45, 0.35);
        this._speakAndSub('Dante', 'BUM! Portellone aperto! Raccogli subito i borsoni di contanti!', '#f59e0b', 4.5);
        return true;
      }
    } else if (this.phase === 'shootout_viktor') {
      if (this.viktorShot && !this.viktorLoaded && Math.hypot(this.px - this.world.viktorRig.root.position.x, this.pz - this.world.viktorRig.root.position.z) < 4.5) {
        this._loadViktorIntoCar();
        return true;
      }
    } else if (this.phase === 'heli_extract' && this.grabReady && !this.grabStarted) {
      this.triggerHeliGrab();
      return true;
    }
    return false;
  }

  _collectBag(bag) {
    bag.collected = true;
    bag.bagMesh.visible = false;
    bag.strapMesh.visible = false;
    this.bagsCollected++;
    this.game.sound?.playCollectible?.();
    if (this.bagsCollected >= 3) {
      this.alarmActive = true;
      this.world.alarmBeacon.visible = true;
      this.game.sound?.playBankAlarm?.();
      this._speakAndSub('Viktor', 'Allarme silenzioso scattato! Corriamo fuori verso l\'auto, sbrighiamoci!', '#38bdf8', 4.8);
      this._setObjective('FASE 2/7 • FUGA DALLA BANCA', 'Attraversa l\'atrio della Banca ed esci nella bufera!');
    } else {
      this._setObjective('FASE 2/7 • CAVEAU BANCA DI FARO', `Raccogli i borsoni di contanti (${this.bagsCollected}/3).`);
    }
  }

  _loadViktorIntoCar() {
    this.viktorLoaded = true;
    this.game.sound?.playCollectible?.();
    this._speakAndSub('Dante', 'Viktor è dietro! Salta sul sedile del passeggero e impugna la mitragliatrice pesante — PARTIAMO!', '#f59e0b', 5.0);
    this._enterCarChasePhase();
  }

  // Handle SPARA button tap/hold
  handleFire() {
    if (!this.active || !this.world || this.gunFireCd > 0) return false;
    if (this.phase === 'bank_lobby_heist') {
      this.gunFireCd = 0.28;
      this.game.sound?.playGunshot?.('pistol');
      handleBankLobbyInteract(this, true);
      return true;
    }
    if (this.phase === 'night_armada_escape') {
      handleNightEscapeFire(this);
      return true;
    }
    if (this.phase === 'shootout_viktor') {
      this.gunFireCd = 0.13;
      this.game.sound?.playGunshot?.('smg');
      const origin = this._v1.set(this.px, 1.45, this.pz);
      // Aim toward camera look direction with generous assist toward nearby live SWAT officers
      let bestCop = null;
      let bestScore = 999;
      const forwardX = -Math.sin(this.camYaw);
      const forwardZ = -Math.cos(this.camYaw);
      for (const cop of this.world.streetCops) {
        if (!cop.alive) continue;
        const dx = cop.x - this.px;
        const dz = cop.z - this.pz;
        const d = Math.hypot(dx, dz);
        if (d > 48) continue;
        const dot = (dx * forwardX + dz * forwardZ) / Math.max(0.01, d);
        if (dot > 0.72 && d < bestScore) {
          bestScore = d;
          bestCop = cop;
        }
      }
      if (bestCop) {
        const hitP = this._v2.set(bestCop.x, 1.25, bestCop.z);
        this._spawnTracer(origin, hitP, 0xfef08a);
        bestCop.hp -= 28;
        if (bestCop.hp <= 0) {
          bestCop.alive = false;
          bestCop.rig.root.rotation.x = Math.PI * 0.48;
          bestCop.rig.root.position.y = 0.25;
          this.copsDown++;
        }
      } else {
        const endP = this._v2.set(this.px + forwardX * 36, 1.35, this.pz + forwardZ * 36);
        this._spawnTracer(origin, endP, 0xfef08a);
      }
      return true;
    }

    if (this.phase === 'car_chase' || this.phase === 'aerial_chase') {
      this.gunFireCd = 0.085; // Rapid heavy machine gun bursts!
      this.game.sound?.playGunshot?.('smg');
      this.game.triggerCameraShake?.(0.05, 0.07);
      this._fireHeavyMachineGun();
      return true;
    }
    return false;
  }

  // Dedicated AGGANCIA button (Option 3 combined with Drag + Assist Option 1)
  lockNearestTarget() {
    if (!this.active || !this.world) return;
    const camPos = this.game.camera.position;
    let best = null;
    let bestDist = Infinity;

    if (this.phase === 'car_chase') {
      for (const cp of this.world.chasePolice) {
        if (!cp.active || cp.destroyed) continue;
        const d = camPos.distanceTo(cp.car.root.position);
        if (d < bestDist) { bestDist = d; best = cp; }
      }
    } else if (this.phase === 'aerial_chase') {
      for (const eh of this.world.enemyHelis) {
        if (!eh.active || eh.state === 'crashing' || eh.state === 'exploded') continue;
        const d = camPos.distanceTo(eh.heli.root.position);
        if (d < bestDist) { bestDist = d; best = eh; }
      }
    } else if (this.phase === 'night_armada_escape' && this.activeRole === 'sonia') {
      for (const nh of this.world.nightArmada.nightHelis) {
        if (nh.state !== 'pursuit') continue;
        const d = camPos.distanceTo(nh.heli.root.position);
        if (d < bestDist) { bestDist = d; best = nh; }
      }
      for (const fj of this.world.nightArmada.fighterJets) {
        if (fj.state !== 'swoop') continue;
        const d = camPos.distanceTo(fj.jet.root.position);
        if (d < bestDist) { bestDist = d; best = { heli: { root: fj.jet.root }, state: 'pursuit' }; }
      }
    }

    if (best) {
      this.lockedTarget = best;
      this.lockHoldTimer = 2.6;
      this.game.sound?.playBeep?.(940, 0.07, 0.14);
      if (this.reticleEl) this.reticleEl.classList.add('locked');
    }
  }

  _getTargetWorldPos(target, outVec) {
    if (!target) return null;
    if (target.car) {
      outVec.copy(target.car.root.position);
      outVec.y += 1.05;
      return outVec;
    }
    if (target.heli) {
      outVec.copy(target.heli.root.position);
      outVec.y += 1.6;
      return outVec;
    }
    return null;
  }

  _fireHeavyMachineGun() {
    const cam = this.game.camera;
    const muzzle = this._v1.copy(cam.position).addScaledVector(
      this._v3.set(0, -0.35, 0), 1
    );
    const aimDir = this._v2.set(0, 0, -1).applyQuaternion(cam.quaternion).normalize();

    if (this.phase === 'car_chase') {
      let hitTarget = null;
      let bestDot = 0.94; // Generous magnetic cone
      for (const cp of this.world.chasePolice) {
        if (!cp.active || cp.destroyed) continue;
        const tPos = this._getTargetWorldPos(cp, this._v4);
        const toT = this._v3.subVectors(tPos, cam.position);
        const d = toT.length();
        if (d > 110) continue;
        toT.divideScalar(Math.max(0.01, d));
        const dot = aimDir.dot(toT);
        if (cp === this.lockedTarget && dot > 0.85) {
          hitTarget = cp;
          break;
        }
        if (dot > bestDot) { bestDot = dot; hitTarget = cp; }
      }

      if (hitTarget) {
        const hitPos = this._getTargetWorldPos(hitTarget, this._v4);
        this._spawnTracer(muzzle, hitPos, 0xfacc15);
        hitTarget.hp -= 16;
        // Pushing back pursuer slightly when hit!
        hitTarget.uOffset = Math.max(-0.085, hitTarget.uOffset - 0.0042);
        if (hitTarget.hp <= hitTarget.maxHp * 0.55) hitTarget.smoke.visible = true;
        if (hitTarget.hp <= 0) {
          hitTarget.destroyed = true;
          hitTarget.fire.visible = true;
          hitTarget.spinVel = (Math.random() > 0.5 ? 1 : -1) * (hitTarget.isMoto ? 6.8 : 4.5);
          this.cruisersDown++;
          if (this.lockedTarget === hitTarget) this.lockedTarget = null;
          this._spawnExplosion(hitPos, hitTarget.isMoto ? 0.68 : 0.92);
          const total = this.world.chasePolice.length;
          this._setObjective(
            'FASE 4/7 • INSEGUIMENTO MULTI-VIA',
            `Respingi auto e moto della polizia alle spalle (${this.cruisersDown}/${total} fuori gioco)!`
          );
        }
      } else {
        const missPos = this._v4.copy(cam.position).addScaledVector(aimDir, 68);
        this._spawnTracer(muzzle, missPos, 0xfef08a);
      }
      return;
    }

    if (this.phase === 'aerial_chase') {
      let hitHeli = null;
      let bestDot = 0.935;
      for (const eh of this.world.enemyHelis) {
        if (!eh.active || eh.state === 'crashing' || eh.state === 'exploded') continue;
        const tPos = this._getTargetWorldPos(eh, this._v4);
        const toT = this._v3.subVectors(tPos, cam.position);
        const d = toT.length();
        if (d > 145) continue;
        toT.divideScalar(Math.max(0.01, d));
        const dot = aimDir.dot(toT);
        if (eh === this.lockedTarget && dot > 0.84) {
          hitHeli = eh;
          break;
        }
        if (dot > bestDot) { bestDot = dot; hitHeli = eh; }
      }

      if (hitHeli) {
        const hitPos = this._getTargetWorldPos(hitHeli, this._v4);
        this._spawnTracer(muzzle, hitPos, 0xfacc15);
        hitHeli.hp -= 13;
        // Realistic Stage 1 Damage: smoking & swerving / losing control!
        if (hitHeli.hp <= hitHeli.maxHp * 0.55 && hitHeli.state === 'pursuit') {
          hitHeli.state = 'smoking';
          hitHeli.heli.smokeBall.visible = true;
          this._speakAndSub('Sonia', 'Colpito il rotore! Sta perdendo quota e fuma nero — finiscilo!', '#38bdf8', 3.4);
        }
        // Realistic Stage 2 Damage: tail rotor on fire, spiraling crash & mid-air explosion!
        if (hitHeli.hp <= 0 && hitHeli.state !== 'crashing') {
          hitHeli.state = 'crashing';
          hitHeli.heli.fireBall.visible = true;
          hitHeli.heli.smokeBall.visible = true;
          hitHeli.spinRate = (hitHeli.sideSign) * 5.2;
          hitHeli.vy = -6.0;
          hitHeli.crashTimer = 1.65;
          if (this.lockedTarget === hitHeli) this.lockedTarget = null;
          this.helisDown++;
          this._setObjective(
            'FASE 6/7 • INSEGUIMENTO AEREO SU FARO',
            `Abbatti gli elicotteri della polizia nei cieli di Faro (${this.helisDown}/4 abbattuti)!`
          );
        }
      } else {
        const missPos = this._v4.copy(cam.position).addScaledVector(aimDir, 85);
        this._spawnTracer(muzzle, missPos, 0xfef08a);
      }
    }
  }

  _enterShootoutPhase() {
    this.phase = 'shootout_viktor';
    this.phaseTime = 0;
    this.viktorShot = false;
    this.viktorLoaded = false;
    this.world.bankPoliceL.root.visible = true;
    this.world.bankPoliceR.root.visible = true;
    for (const cop of this.world.streetCops) {
      cop.rig.root.visible = true;
      cop.alive = true;
      cop.hp = 55;
    }
    this.world.danteRig.root.position.set(-2.2, 0, 17.8);
    this.world.viktorRig.root.position.set(2.4, 0, 16.5);
    this.world.getawayCar.root.position.set(0, 0, 22);
    this.game.sound?.playGunshot?.('smg');
    this._speakAndSub('Polizia di Faro', 'SQUADRE SPECIALI IN POSIZIONE! FUOCO A VISTA!', '#38bdf8', 4.0);
    this._setObjective('FASE 3/7 • SPARATORIA NELLA NEVE', 'Copri la squadra! La polizia di Faro spara a vista!');
  }

  _enterCarChasePhase() {
    this.phase = 'car_chase';
    this.phaseTime = 0;
    this.carU = 0.015;
    this.carSpeed = 18;
    this.carDriftAngle = 0;
    this.vehicleHp = 100;
    this.cruisersDown = 0;
    this.lockedTarget = null;
    if (this.retryWrapEl) this.retryWrapEl.classList.remove('active');

    // Reset glass crash site cleanly
    if (this.world.glassCrashSite) {
      const gcs = this.world.glassCrashSite;
      gcs.group.visible = false;
      gcs.intactGlassWall.visible = true;
      gcs.gasCylinder.visible = true;
      gcs.wreckFire.visible = false;
      gcs.wreckSmoke.visible = false;
      for (const sh of gcs.glassShards) sh.mesh.visible = false;
      for (const ic of gcs.investCars) ic.root.visible = false;
      for (const inv of gcs.investigators) inv.rig.root.visible = false;
    }

    this._setControlsMode('gunner');
    if (this.vehWrapEl) this.vehWrapEl.style.display = 'flex';
    if (this.vehLabelEl) this.vehLabelEl.textContent = 'AUTO FUGA';
    if (this.vehFillEl) this.vehFillEl.style.width = '100%';

    // Hide on-foot actors (now inside getaway car!)
    this.world.playerRig.root.visible = false;
    this.world.danteRig.root.visible = false;
    this.world.viktorRig.root.visible = false;
    this.world.objectiveBeacon.visible = false;
    this.world.getawayCar.root.visible = true;
    this.world.getawayCar.root.rotation.set(0, 0, 0);

    // Activate 3 pursuing police cruisers + 3 agile police motorcycles behind getaway car
    this.world.chasePolice.forEach((cp, idx) => {
      cp.active = true;
      cp.destroyed = false;
      cp.hp = cp.maxHp || (cp.isMoto ? 44 : 78);
      cp.uOffset = cp.initUOffset ?? (-0.022 - idx * 0.012);
      cp.smoke.visible = false;
      cp.fire.visible = false;
      cp.car.root.visible = true;
      cp.car.root.rotation.set(0, 0, 0);
      cp.fireCd = 1.2 + idx * 0.35;
    });

    // Camera starts looking straight BEHIND toward approaching cruisers & motorcycles!
    this.gunYaw = 0;
    this.gunPitch = -0.05;
    this._setObjective(
      'FASE 4/7 • INSEGUIMENTO MULTI-VIA',
      'Trascina ovunque per mirare indietro o premi 🎯 AGGANCIA + SPARA: respingi volanti e moto prima che vi distruggano!'
    );
  }

  retryCarChase() {
    if (!this.active || !this.world) return;
    this._enterCarChasePhase();
    this._speakAndSub(
      'Dante',
      'Riproviamoci! Tienili lontani dal paraurti mentre taglio per le vie del centro!',
      '#f59e0b',
      4.0
    );
  }

  _enterCarCrashGlassPhase() {
    this.phase = 'car_crash_glass';
    this.phaseTime = 0;
    this.crashStage = 0; // 0: skid into glass building -> 1: glass smash -> 2: gas cylinder explosion -> 3: police investigation + retry
    this.lockedTarget = null;
    this._setControlsMode('cinematic');
    if (this.vehFillEl) this.vehFillEl.style.width = '0%';

    // Place the All-Glass Building ("Palazzo di Vetro") + Gas Cylinder right ahead-side of the skidding car!
    const spline = this.world.chaseSpline;
    const uCrash = Math.min(0.92, this.carU);
    const pt = spline.getPointAt(uCrash);
    const tan = spline.getTangentAt(uCrash).normalize();
    const roadYaw = Math.atan2(tan.x, tan.z);
    const sideX = -tan.z;
    const sideZ = tan.x;

    // Orient building front (+Z local) facing back toward the incoming skidding car
    const gcs = this.world.glassCrashSite;
    const siteX = pt.x + tan.x * 22 + sideX * 14;
    const siteZ = pt.z + tan.z * 22 + sideZ * 14;
    const siteYaw = Math.atan2(pt.x - siteX, pt.z - siteZ);
    gcs.group.position.set(siteX, 0, siteZ);
    gcs.group.rotation.set(0, siteYaw, 0);
    gcs.group.updateMatrixWorld(true);
    gcs.group.visible = true;
    gcs.intactGlassWall.visible = true;
    gcs.gasCylinder.visible = true;
    gcs.wreckFire.visible = false;
    gcs.wreckSmoke.visible = false;
    for (const sh of gcs.glassShards) sh.mesh.visible = false;
    for (const ic of gcs.investCars) ic.root.visible = false;
    for (const inv of gcs.investigators) inv.rig.root.visible = false;

    this._crashStartPos = new THREE.Vector3(this.carPos.x, 0, this.carPos.z);
    // World position of front glass wall (local z=6.8) and gas cylinder (local z=2.4)
    this._crashGlassPos = new THREE.Vector3(0, 0, 6.8).applyMatrix4(gcs.group.matrixWorld);
    this._crashGasPos = new THREE.Vector3(0, 0, 2.4).applyMatrix4(gcs.group.matrixWorld);
    this._crashSiteYaw = siteYaw;
    this._crashCarStartYaw = this.carYaw;

    // Hide roaming chase units so the investigation cruisers take center stage
    for (const cp of this.world.chasePolice) cp.car.root.visible = false;

    this._speakAndSub(
      'Dante',
      'NO! CI HANNO BUCATO LE GOMME E IL MOTORE! NON REGGE SUL GHIACCIO — STIAMO ANDANDO CONTRO QUEL PALAZZO DI VETRO!',
      '#ef4444',
      4.5
    );
    this._setObjective('💥 PERDITA DI CONTROLLO', 'L\'auto crivellata sbanda verso il palazzo di vetro...');
  }

  _enterHeliExtractPhase() {
    this.phase = 'heli_extract';
    this.phaseTime = 0;
    this.grabReady = false;
    this.grabStarted = false;
    this.grabAnimT = 0;
    this.lockedTarget = null;
    this._setControlsMode('cinematic');

    // Position Sonia's Extraction Helicopter descending ahead/above the speeding car
    const curPt = this.world.chaseSpline.getPointAt(Math.min(0.95, this.carU));
    this.heliPos.set(curPt.x, 32, curPt.z);
    this.world.alliedHeli.root.position.copy(this.heliPos);
    this.world.alliedHeli.root.visible = true;

    this._speakAndSub(
      'Sonia "Falco"',
      'Blocco stradale davanti a voi! Scendo a bassa quota sopra l\'auto: preparati ad AGGRAPPARTI al pattino!',
      '#f59e0b',
      5.2
    );
    this._setObjective('FASE 5/7 • PIANO B — ESTRAZIONE', 'L\'elicottero di Sonia sta scendendo sopra l\'auto in corsa...');
  }

  triggerHeliGrab() {
    if (this.phase !== 'heli_extract' || !this.grabReady || this.grabStarted) return;
    this.grabStarted = true;
    this.grabAnimT = 0;
    if (this.grabBtn) this.grabBtn.style.display = 'none';
    this.game.sound?.playCollectible?.();

    // Show player, Dante & Viktor climbing from car roof onto chopper skid!
    this.world.playerRig.root.visible = true;
    this.world.danteRig.root.visible = true;
    this.world.viktorRig.root.visible = true;

    this._speakAndSub(
      'Dante',
      'TIENIMI LA MANO! Su Viktor, ce la facciamo — siamo a bordo! Sonia, PORTACI SU!',
      '#f59e0b',
      4.5
    );
    this._setObjective('FASE 5/7 • SALITA A BORDO', 'Ti aggrappi al pattino e tiri su Dante e Viktor mentre l\'auto sbanda nella neve!');
  }

  _enterAerialChasePhase() {
    this.phase = 'aerial_chase';
    this.phaseTime = 0;
    this.aerialT = 0;
    this.helisDown = 0;
    this.vehicleHp = 100;
    this.lockedTarget = null;
    this.world.playerRig.root.visible = false;
    this.world.danteRig.root.visible = false;
    this.world.viktorRig.root.visible = false;

    this._setControlsMode('gunner');
    if (this.vehWrapEl) this.vehWrapEl.style.display = 'flex';
    if (this.vehLabelEl) this.vehLabelEl.textContent = 'ELICOTTERO';
    if (this.vehFillEl) this.vehFillEl.style.width = '100%';

    // Spawn 4 pursuing Police Helicopters over the snowy skyline of Faro
    this.world.enemyHelis.forEach((eh, idx) => {
      eh.active = true;
      eh.state = 'pursuit';
      eh.hp = 92;
      eh.maxHp = 92;
      eh.heli.smokeBall.visible = false;
      eh.heli.fireBall.visible = false;
      eh.heli.root.visible = true;
      eh.orbitAngle = idx * 1.55;
      eh.sideSign = idx % 2 === 0 ? 1 : -1;
      eh.dist = 32 + idx * 8;
      eh.altOffset = 2 + (idx % 3) * 4;
      eh.vy = 0;
      eh.spinRate = 0;
      eh.crashTimer = 0;
    });

    this._speakAndSub(
      'Sonia "Falco"',
      'Elicotteri della polizia in coda sopra Faro! Imbraccia la mitragliatrice dal portellone e buttali giù!',
      '#38bdf8',
      5.2
    );
    this._setObjective('FASE 6/7 • INSEGUIMENTO AEREO SU FARO', 'Abbatti gli elicotteri della polizia dal portellone (0/4)!');
  }

  _enterShipLandingPhase() {
    this.phase = 'ship_landing';
    this.phaseTime = 0;
    this.shipLandT = 0;
    this.shipStartPos.copy(this.heliPos);
    this._setControlsMode('cinematic');
    if (this.vehWrapEl) this.vehWrapEl.style.display = 'none';
    this._speakAndSub(
      'Sonia "Falco"',
      'Cieli liberi! Punta verso il mare aperto — vedo le luci del ponte della nostra nave di supporto!',
      '#22c55e',
      5.5
    );
    this._setObjective('FASE 7/7 • VERSO LA NAVE DI SUPPORTO', 'Atterraggio di precisione sul ponte in mare aperto...');
  }

  _enterTimeSkipPhase() {
    this.phase = 'time_skip_2026';
    this.phaseTime = 0;
    this._setControlsMode('cinematic');
    this._showTitleCard(
      '10 ANNI DOPO — 2026',
      '23 Dicembre 2016, Faro: è lì che è nata la tua leggenda. Ora arrivi da solo sull\'Isola di Metropoli.'
    );
    this._speakAndSub(
      'Narratore',
      'La taglia sulle vostre teste era troppo alta. Vi siete divisi per sparire. Dieci anni dopo, nel 2026, metti piede a Metropoli...',
      '#f59e0b',
      6.0
    );
  }

  finishPrologue(skipped = false) {
    if (!this.active) return;
    this.active = false;
    this._hideTitleCard();

    if (this.hudEl) this.hudEl.classList.remove('active');
    if (this.grabBtn) this.grabBtn.style.display = 'none';
    if (this.lockBtn) this.lockBtn.style.display = 'none';
    if (this.reticleEl) this.reticleEl.style.display = 'none';
    if (this.retryWrapEl) this.retryWrapEl.classList.remove('active');
    hidePostActOverlays();
    const lootPill = document.getElementById('prologue-loot-pill');
    if (lootPill) lootPill.style.display = 'none';
    const sub = document.getElementById('prologue-subtitle');
    if (sub) sub.style.display = 'none';
    const hint = document.getElementById('prologue-interact-hint');
    if (hint) hint.style.display = 'none';

    // Completely dispose separate 3D winter world of Faro (zero residual GPU memory!)
    if (this.world) {
      this.world.dispose();
      this.world = null;
    }

    // Restore Metropoli 2025 HUD & Controls cleanly
    const mainHud = document.getElementById('hud');
    if (mainHud) mainHud.style.visibility = 'visible';
    const clearIds = [
      'analog-stick', 'foot-actions', 'car-pedals', 'aircraft-pedals', 'speedo',
      'btn-interact', 'btn-fire', 'btn-sprint-toggle', 'btn-reload',
      'btn-radio', 'btn-siren', 'btn-car-exit', 'btn-drift', 'btn-air-radio', 'btn-jet-exit'
    ];
    for (const id of clearIds) {
      const el = document.getElementById(id);
      if (el) el.style.display = '';
    }
    const phoneRow = document.querySelector('.right-cluster .action-row');
    if (phoneRow) phoneRow.style.display = '';
    const btnJump = document.querySelector('#foot-actions [data-key="Space"]');
    if (btnJump) btnJump.style.display = '';
    this.game.ui?.releaseAllTouchInputs?.();
    this.game.ui?.setDrivingMode?.(
      Boolean(this.game.playerVehicle),
      Boolean(this.game.playerVehicle?.spec?.isAircraft)
    );

    // Mark prologue completed and persist
    if (this.game.state?.story) {
      this.game.state.story.prologueCompleted = true;
      this.game.state.story.introSeen = true;
      if (!this.isReplay) {
        this.game.state.story.storyChoice = 'criminal';
      }
    }
    this.game.syncCloudNow?.();
    this.game._snapCameraToPlayer?.();
    this.game.story?._refreshHud?.(true);
    this.game.story?.setGpsToCurrentObjective?.(false);

    this.game.ui?.showToast(
      skipped
        ? 'Prologo di Faro saltato → Benvenuto a Metropoli (2025)!'
        : (this.isReplay
          ? 'Replay del Colpo di Natale a Faro (2016) completato!'
          : '2025 • Ti sei svegliato a Metropoli — Capitolo 1 avviato!')
    );
  }

  // ============================================================================
  // MAIN FRAME UPDATE & RENDER (REPLACES METROPOLI LOOP WHILE ACTIVE -> 120 FPS)
  // ============================================================================
  update(dt) {
    if (!this.active || !this.world) return;
    this.phaseTime += dt;
    this.gunFireCd = Math.max(0, this.gunFireCd - dt);

    if (this._subTimer > 0) {
      this._subTimer -= dt;
      if (this._subTimer <= 0) {
        const sub = document.getElementById('prologue-subtitle');
        if (sub) sub.style.display = 'none';
      }
    }

    // Rotate coastal Faro lighthouse beam & gently rock support ship
    this.world.lighthouseBeam.rotation.y += dt * 0.85;
    this.world.shipGroup.rotation.z = Math.sin(this.phaseTime * 1.1) * 0.032;
    this.world.shipGroup.rotation.x = Math.cos(this.phaseTime * 0.85) * 0.022;

    // Spin active rotors
    if (this.world.alliedHeli.root.visible) {
      this.world.alliedHeli.mainRotor.rotation.y += dt * 28;
      this.world.alliedHeli.tailRotor.rotation.x += dt * 36;
    }
    for (const eh of this.world.enemyHelis) {
      if (eh.heli.root.visible) {
        eh.heli.mainRotor.rotation.y += dt * (eh.state === 'crashing' ? 9 : 26);
        eh.heli.tailRotor.rotation.x += dt * 32;
      }
    }

    // Update tracer lifetimes
    for (const tr of this.world.tracers) {
      if (tr.ttl > 0) {
        tr.ttl -= dt;
        if (tr.ttl <= 0) tr.line.visible = false;
      }
    }

    // Update explosion fireballs
    for (const ex of this.world.explosions) {
      if (ex.ttl > 0) {
        ex.ttl -= dt;
        const p = 1 - ex.ttl / ex.maxTtl;
        const s = (0.4 + p * 3.2) * (ex.baseScale || 1);
        ex.grp.scale.setScalar(s);
        if (ex.ttl <= 0) ex.grp.visible = false;
      }
    }

    // Continuous fire when holding SPARA
    if (this.game.ui?.input?.fire && this.gunFireCd <= 0) {
      this.handleFire();
    }

    // Phase-specific logic
    if (this.phase === 'intro_card') {
      this._updateIntroCard(dt);
    } else if (this.phase === 'drive_to_bank') {
      updateDriveToBank(this, dt);
    } else if (this.phase === 'bank_lobby_heist') {
      updateBankLobbyHeist(this, dt);
    } else if (this.phase === 'vault_bomb_loot') {
      updateVaultBombLoot(this, dt);
    } else if (this.phase === 'tunnel_vault') {
      this._updateTunnelVault(dt);
    } else if (this.phase === 'shootout_viktor') {
      this._updateShootoutViktor(dt);
    } else if (this.phase === 'car_chase') {
      this._updateCarChase(dt);
    } else if (this.phase === 'car_crash_glass') {
      this._updateCarCrashGlass(dt);
    } else if (this.phase === 'heli_extract') {
      this._updateHeliExtract(dt);
    } else if (this.phase === 'aerial_chase') {
      this._updateAerialChase(dt);
    } else if (this.phase === 'ship_landing') {
      this._updateShipLanding(dt);
    } else if (this.phase === 'ship_split_cutscene') {
      updateShipSplitCutscene(this, dt);
    } else if (this.phase === 'night_assault_cutscene') {
      updateNightAssaultCutscene(this, dt);
    } else if (this.phase === 'night_armada_escape') {
      updateNightArmadaEscape(this, dt);
    } else if (this.phase === 'spain_kare_cutscene') {
      updateSpainKareCutscene(this, dt);
    } else if (this.phase === 'wakeup_2025') {
      updateWakeUp2025Phase(this, dt);
    } else if (this.phase === 'time_skip_2026') {
      if (this.phaseTime >= 4.2) {
        this.finishPrologue(false);
        return;
      }
    }

    // Update blizzard snowfall only during winter Faro & ocean phases (never in Spain or 2025 Bedroom!)
    if (this.phase !== 'spain_kare_cutscene' && this.phase !== 'wakeup_2025') {
      this.world.updateSnow(dt, this.game.camera.position);
    }

    // Update Prologue HUD health bar
    if (this.hpFillEl) this.hpFillEl.style.width = `${Math.max(0, Math.min(100, Math.round(this.playerHp)))}%`;

    // Render ONLY the separate Faro 3D scene!
    this.game.renderer.render(this.world.scene, this.game.camera);
  }

  _updateIntroCard(dt) {
    // Sweeping establishing shot over snowy Corso di Natale toward Banca di Faro
    this.game.camera.position.set(58 + Math.sin(this.phaseTime * 0.4) * 6, 9.5 - this.phaseTime * 0.8, 126 - this.phaseTime * 3.5);
    this.game.camera.lookAt(0, 3.0, 20);
    if (this.phaseTime >= 3.0) {
      this._hideTitleCard();
      enterDriveToBankPhase(this);
    }
  }

  _moveOnFoot(dt) {
    const inp = this.game.ui.input;
    const { dx, dy } = this.game.ui.consumeCameraDelta();
    this.camYaw -= dx;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy, -0.35, 0.55);

    const keyX = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const keyZ = (inp.forward ? 1 : 0) - (inp.backward ? 1 : 0);
    const mx = Math.abs(inp.analogX || 0) > 0.01 ? inp.analogX : keyX;
    const mz = Math.abs(inp.analogY || 0) > 0.01 ? inp.analogY : keyZ;
    const mag = Math.hypot(mx, mz);
    const isSprinting = Boolean(inp.sprint || inp.autoSprint);

    let speed = 0;
    if (mag > 0.01) {
      const fx = -Math.sin(this.camYaw);
      const fz = -Math.cos(this.camYaw);
      const rx = Math.cos(this.camYaw);
      const rz = -Math.sin(this.camYaw);
      let vx = fx * mz + rx * mx;
      let vz = fz * mz + rz * mx;
      const len = Math.hypot(vx, vz) || 1;
      vx /= len; vz /= len;
      const throttle = Math.min(1, mag);
      speed = isSprinting ? 7.6 : (5.0 * Math.max(0.35, throttle));
      const nx = this.px + vx * speed * dt;
      const nz = this.pz + vz * speed * dt;

      // Clean anti-clipping bounds inside tunnel -> vault -> security corridor -> bank atrium -> snowy street
      if (nz < -16.8) {
        this.px = THREE.MathUtils.clamp(nx, -2.0, 2.0);
        this.pz = THREE.MathUtils.clamp(nz, -32.2, -16.6);
      } else if (nz < 11.2) {
        this.px = THREE.MathUtils.clamp(nx, -7.1, 7.1);
        let nextZ = nz;
        // Basement security door at z = -3.4 blocks going deeper until opened (and wall sides x > 1.65)
        if (!this.world.vaultAccessDoor.open && this.pz > -3.4 && nextZ < -2.95) {
          nextZ = -2.95;
        } else if (Math.abs(nextZ - (-3.4)) < 0.55 && Math.abs(this.px) > 1.65) {
          nextZ = this.pz;
        }
        // Heavy Circular Vault Door at z = -8.0 blocks passage from BOTH sides until blown open!
        if (!this.vaultBlown && this.pz > -8.0 && nextZ < -7.45) {
          nextZ = -7.45;
        } else if (!this.vaultBlown && this.pz < -8.0 && nextZ > -8.55) {
          nextZ = -8.55;
        } else if (Math.abs(nextZ - (-8.0)) < 0.65 && Math.abs(this.px) > 1.75) {
          nextZ = this.pz;
        }
        // Keep inside bank until 100+ vault stacks are collected
        if ((this.phase === 'bank_lobby_heist' || (this.phase === 'vault_bomb_loot' && this.stacksCollected < 100)) && nextZ > 10.2) {
          nextZ = 10.2;
        }
        this.pz = nextZ;
      } else {
        this.px = THREE.MathUtils.clamp(nx, -22, 22);
        this.pz = THREE.MathUtils.clamp(nz, 11.0, 34);
      }
      this.pyaw = Math.atan2(vx, vz);
    }

    this.world.playerRig.root.position.set(this.px, 0, this.pz);
    this.world.playerRig.root.rotation.y = this.pyaw;
    this.world.playerRig.animate(dt, speed, false, false, false);

    // Smooth anti-clipping 3rd-person camera
    const camDist = this.pz < 11.0 ? 3.2 : 4.6;
    this._camTarget.set(this.px, 1.55, this.pz);
    this._camDesired.set(
      this.px + Math.sin(this.camYaw) * camDist,
      1.95 + Math.sin(this.camPitch) * camDist,
      this.pz + Math.cos(this.camYaw) * camDist
    );
    if (this.pz < -16.8) {
      this._camDesired.x = THREE.MathUtils.clamp(this._camDesired.x, -2.1, 2.1);
      this._camDesired.y = THREE.MathUtils.clamp(this._camDesired.y, 1.2, 3.1);
    } else if (this.pz < 11.0) {
      this._camDesired.x = THREE.MathUtils.clamp(this._camDesired.x, -7.2, 7.2);
      this._camDesired.y = THREE.MathUtils.clamp(this._camDesired.y, 1.2, 4.6);
    }
    this.game.camera.position.lerp(this._camDesired, Math.min(1, dt * 12));
    this.game.camera.lookAt(this._camTarget);
  }

  _updateTunnelVault(dt) {
    this._moveOnFoot(dt);

    // Animate vault door swinging open after blast
    if (this.vaultBlown && this.vaultAngle < Math.PI * 0.62) {
      this.vaultAngle = Math.min(Math.PI * 0.62, this.vaultAngle + dt * 2.1);
      this.world.vaultDoorPivot.rotation.y = -this.vaultAngle;
    }
    if (this.blastTimer > 0) {
      this.blastTimer -= dt;
      this.world.blastFlash.scale.setScalar(1 + (0.55 - this.blastTimer) * 3.5);
      if (this.blastTimer <= 0) this.world.blastFlash.visible = false;
    }
    if (this.alarmActive) {
      this.world.alarmBeacon.visible = Math.sin(this.phaseTime * 14) > 0;
    }

    // Teammates follow near the vault / exit
    const targetZ = this.bagsCollected >= 3 ? 8.5 : (this.vaultBlown ? -11.5 : -15.5);
    this.world.danteRig.root.position.z = THREE.MathUtils.lerp(this.world.danteRig.root.position.z, targetZ, dt * 1.6);
    this.world.viktorRig.root.position.z = THREE.MathUtils.lerp(this.world.viktorRig.root.position.z, targetZ - 1.2, dt * 1.5);

    // Auto-collect cash bags on close walk-up as well as via USA button
    if (this.vaultBlown && this.bagsCollected < 3) {
      for (const b of this.world.cashBags) {
        if (!b.collected && Math.hypot(this.px - b.x, this.pz - b.z) < 2.2) {
          this._collectBag(b);
        }
      }
    }

    // Guide beacon + interact prompt
    let prompt = '';
    if (!this.vaultBlown) {
      this.world.objectiveBeacon.position.set(0, 5, -9.2);
      this.world.objectiveBeacon.visible = true;
      if (Math.hypot(this.px, this.pz - (-9.5)) < 4.8) {
        prompt = 'USA — Fai saltare il portellone del Caveau';
      }
    } else if (this.bagsCollected < 3) {
      const nextBag = this.world.cashBags.find(b => !b.collected);
      if (nextBag) {
        this.world.objectiveBeacon.position.set(nextBag.x, 5, nextBag.z);
        this.world.objectiveBeacon.visible = true;
        if (Math.hypot(this.px - nextBag.x, this.pz - nextBag.z) < 3.4) {
          prompt = `USA — Raccogli Borsone Contanti (${this.bagsCollected}/3)`;
        }
      }
    } else {
      this.world.objectiveBeacon.position.set(0, 5, 11.5);
      this.world.objectiveBeacon.visible = true;
      if (this.pz >= 10.6) {
        this._enterShootoutPhase();
        return;
      }
    }
    this._setProloguePrompt(prompt);
  }

  _updateShootoutViktor(dt) {
    this._moveOnFoot(dt);

    // Flash police lightbars
    const flash = Math.sin(this.phaseTime * 16) > 0;
    if (this.world.bankPoliceL.lightL) {
      this.world.bankPoliceL.lightL.visible = flash;
      this.world.bankPoliceL.lightR.visible = !flash;
      this.world.bankPoliceR.lightL.visible = !flash;
      this.world.bankPoliceR.lightR.visible = flash;
    }

    // Scripted dramatic hit on Viktor at t = 1.6s outside the bank!
    if (!this.viktorShot && this.phaseTime > 1.6) {
      this.viktorShot = true;
      const shooter = this.world.streetCops[2];
      if (shooter) {
        this._spawnTracer(
          this._v1.set(shooter.x, 1.35, shooter.z),
          this._v2.set(this.world.viktorRig.root.position.x, 1.25, this.world.viktorRig.root.position.z),
          0xef4444
        );
      }
      this.game.sound?.playGunshot?.('pistol');
      // Viktor falls into the snow clutching his chest!
      this.world.viktorRig.root.rotation.x = -Math.PI * 0.45;
      this.world.viktorRig.root.position.y = 0.25;
      this._speakAndSub(
        'Dante',
        'MALEDIZIONE! Hanno colpito Viktor al petto! Abbatti gli agenti vicini, poi corri da lui e caricalo in auto!',
        '#ef4444',
        5.5
      );
      this._setObjective('FASE 3/7 • COMPAGNO FERITO', 'Rispondi al fuoco e premi USA vicino a Viktor nella neve per caricarlo in auto!');
    }

    // Police officers fire on sight
    for (const cop of this.world.streetCops) {
      if (!cop.alive) continue;
      cop.fireCd -= dt;
      if (cop.fireCd <= 0) {
        cop.fireCd = 1.65 + Math.random() * 0.9;
        this._spawnTracer(
          this._v1.set(cop.x, 1.35, cop.z),
          this._v2.set(this.px + (Math.random() - 0.5) * 1.4, 1.2, this.pz + (Math.random() - 0.5) * 1.4),
          0xf87171
        );
        this.game.sound?.playGunshot?.('pistol');
        if (Math.random() < 0.35) {
          this.playerHp = Math.max(25, this.playerHp - 4); // Keep player alive through cinematic tension
        }
      }
    }

    // Highlight Viktor in snow once hit
    let prompt = '';
    if (this.viktorShot && !this.viktorLoaded) {
      const vx = this.world.viktorRig.root.position.x;
      const vz = this.world.viktorRig.root.position.z;
      this.world.objectiveBeacon.position.set(vx, 5, vz);
      this.world.objectiveBeacon.visible = true;
      if (Math.hypot(this.px - vx, this.pz - vz) < 4.5) {
        prompt = 'USA — Carica Viktor ferito sui sedili posteriori';
      }
    }
    this._setProloguePrompt(prompt);
  }

  _updateCarChase(dt) {
    this._setProloguePrompt('');
    const spline = this.world.chaseSpline;

    // Realistic icy winter cornering physics:
    // Measure upcoming road curvature to brake before sharp bends, drift on ice, & accelerate on straights
    const uNow = Math.min(0.96, this.carU);
    const uAhead = Math.min(0.99, uNow + 0.045);
    const tNow = spline.getTangentAt(uNow).normalize();
    const tAhead = spline.getTangentAt(uAhead).normalize();
    const cross = tNow.x * tAhead.z - tNow.z * tAhead.x; // Signed curve sharpness!
    const curv = Math.abs(cross);

    const targetSpeed = curv > 0.22 ? 15.5 : (curv > 0.1 ? 21.5 : 28.5);
    this.carSpeed = THREE.MathUtils.lerp(this.carSpeed, targetSpeed, Math.min(1, dt * 2.4));

    const splineLen = spline.getLength();
    this.carU += (this.carSpeed / splineLen) * dt;

    const p = spline.getPointAt(Math.min(0.97, this.carU));
    this.carPos.copy(p);

    // Progressive steering + realistic rear-end ice drift slip angle
    const targetDrift = THREE.MathUtils.clamp(-cross * 1.45, -0.44, 0.44);
    this.carDriftAngle = THREE.MathUtils.lerp(this.carDriftAngle, targetDrift, Math.min(1, dt * 4.5));
    const roadYaw = Math.atan2(tNow.x, tNow.z);
    this.carYaw = roadYaw + this.carDriftAngle;

    this.world.getawayCar.root.position.set(p.x, 0, p.z);
    this.world.getawayCar.root.rotation.y = this.carYaw;
    this.world.getawayCar.root.rotation.z = -this.carDriftAngle * 0.22; // Body roll on ice drift!
    for (const w of this.world.getawayCar.wheels) w.rotation.x += this.carSpeed * dt * 2.5;

    // Update pursuing police cruisers AND fast motorcycles along the multi-street spline
    const flash = Math.sin(this.phaseTime * 18) > 0;
    for (const cp of this.world.chasePolice) {
      if (!cp.active) continue;
      if (cp.car.lightL) {
        cp.car.lightL.visible = flash;
        cp.car.lightR.visible = !flash;
      }
      if (cp.destroyed) {
        cp.car.root.rotation.y += cp.spinVel * dt;
        if (cp.isMoto) cp.car.root.rotation.z = THREE.MathUtils.lerp(cp.car.root.rotation.z, 1.35, dt * 4.5);
        cp.spinVel *= Math.max(0, 1 - dt * 1.6);
        cp.car.root.position.x += Math.sin(cp.car.root.rotation.y) * 5 * dt;
        cp.car.root.position.z += Math.cos(cp.car.root.rotation.y) * 5 * dt;
        continue;
      }

      // Dynamic closing-in pursuit: pursuers accelerate to catch up to our bumper if NOT shot!
      cp.uOffset = Math.min(-0.0042, cp.uOffset + (cp.closeSpeed || 0.0075) * dt);
      const cu = THREE.MathUtils.clamp(this.carU + cp.uOffset, 0.002, 0.96);
      const cPt = spline.getPointAt(cu);
      const cTan = spline.getTangentAt(cu).normalize();
      const nx = -cTan.z, nz = cTan.x;
      const swayFreq = cp.isMoto ? 3.2 : 1.9;
      const swayAmp = cp.isMoto ? 2.1 : 1.25;
      const sway = Math.sin(this.phaseTime * swayFreq + cp.laneOffset) * swayAmp;
      cp.car.root.position.set(cPt.x + nx * (cp.laneOffset + sway), 0, cPt.z + nz * (cp.laneOffset + sway));
      cp.car.root.rotation.y = Math.atan2(cTan.x, cTan.z);
      if (cp.isMoto) {
        // Lean police motorcycle realistically into weaves & icy corners!
        cp.car.root.rotation.z = THREE.MathUtils.clamp(-Math.cos(this.phaseTime * swayFreq + cp.laneOffset) * 0.32, -0.38, 0.38);
      }
      for (const w of cp.car.wheels) w.rotation.x += this.carSpeed * dt * 2.6;

      // Police fire rapidly once they close in behind/beside our car!
      const isClose = cp.uOffset > -0.022;
      cp.fireCd -= dt;
      if (cp.fireCd <= 0) {
        cp.fireCd = (isClose ? 0.85 : (cp.fireRate || 1.65)) + Math.random() * 0.55;
        this._spawnTracer(
          this._v1.copy(cp.car.root.position).setY(cp.isMoto ? 1.35 : 1.5),
          this._v2.copy(this.carPos).setY(1.35),
          0xf87171
        );
        this.game.sound?.playGunshot?.('pistol');
        const hitDmg = isClose ? (cp.isMoto ? 7.5 : 9.5) : 3.2;
        this.vehicleHp = Math.max(0, this.vehicleHp - hitDmg);
        if (this.vehFillEl) this.vehFillEl.style.width = `${Math.round(this.vehicleHp)}%`;
        if (isClose) this.game.triggerCameraShake?.(0.08, 0.08);
      }
    }

    // If player failed to fend off cruisers & motorcycles -> trigger Glass Building + Gas Cylinder Crash!
    if (this.vehicleHp <= 0) {
      this._enterCarCrashGlassPhase();
      return;
    }

    // UNLOCKED REAR-FACING Heavy Machine Gun camera (looks straight BEHIND at approaching cars & motos!)
    const { dx, dy } = this.game.ui.consumeCameraDelta();
    this.gunYaw = THREE.MathUtils.clamp(this.gunYaw - dx * 1.15, -2.55, 2.55);
    this.gunPitch = THREE.MathUtils.clamp(this.gunPitch - dy * 0.95, -0.52, 0.52);

    // Note: lookAt uses (-sin(yaw), -cos(yaw)), so camBaseYaw = roadYaw looks along (-tNow.x, -tNow.z) = STRAIGHT BEHIND!
    const camBaseYaw = roadYaw;
    const rightX = Math.cos(roadYaw);
    const rightZ = -Math.sin(roadYaw);
    this.game.camera.position.set(
      p.x + rightX * 1.35 - tNow.x * 0.9,
      2.05,
      p.z + rightZ * 1.35 - tNow.z * 0.9
    );

    // Combined Aim Assist (gentle, never locks thumb!) + Active Lock-On button (🎯 AGGANCIA)
    this._applyCombinedGunnerAim(dt, camBaseYaw, this.world.chasePolice, Math.abs(dx) + Math.abs(dy));

    // Transition to Helicopter Extraction when nearing end of city circuit OR all pursuers neutralized!
    const totalPursuers = this.world.chasePolice.length;
    if (this.carU >= 0.86 || (this.cruisersDown >= totalPursuers && this.phaseTime > 12)) {
      this._enterHeliExtractPhase();
    }
  }

  _updateCarCrashGlass(dt) {
    const gcs = this.world.glassCrashSite;
    const t = this.phaseTime;
    const carRoot = this.world.getawayCar.root;

    // Stage 0 (0.0s -> 1.45s): Skid sideways off icy street directly into the Glass Building front wall
    if (t < 1.45) {
      const k = Math.min(1, t / 1.45);
      const ease = k * k;
      carRoot.position.lerpVectors(this._crashStartPos, this._crashGlassPos, ease);
      carRoot.rotation.y = this._crashCarStartYaw + k * 0.65;
      carRoot.rotation.z = Math.sin(k * Math.PI) * 0.18;
      for (const w of this.world.getawayCar.wheels) w.rotation.x += 18 * dt;

      // Dramatic side-tracking crash camera watching car hurtle toward the Glass Building
      this.game.camera.position.set(
        this._crashGlassPos.x + Math.sin(this._crashSiteYaw + 0.62) * 16,
        4.2,
        this._crashGlassPos.z + Math.cos(this._crashSiteYaw + 0.62) * 16
      );
      this.game.camera.lookAt(carRoot.position.x, 1.5, carRoot.position.z);
      return;
    }

    // Trigger Stage 1 at 1.45s: SHATTER THE GLASS WALL!
    if (this.crashStage < 1) {
      this.crashStage = 1;
      gcs.intactGlassWall.visible = false;
      this.game.sound?.playCrash?.(1.0);
      this.game.triggerCameraShake?.(0.45, 0.35);
      for (const sh of gcs.glassShards) {
        sh.mesh.visible = true;
        sh.mesh.position.set((Math.random() - 0.5) * 9.5, 0.8 + Math.random() * 4.2, 6.6);
        sh.vx = (Math.random() - 0.5) * 12;
        sh.vy = 2.5 + Math.random() * 6.5;
        sh.vz = -4 - Math.random() * 11;
        sh.rx = (Math.random() - 0.5) * 9;
        sh.ry = (Math.random() - 0.5) * 9;
      }
    }

    // Update flying 3D glass shards physics
    for (const sh of gcs.glassShards) {
      if (!sh.mesh.visible) continue;
      if (sh.mesh.position.y > 0.18) {
        sh.vy -= 14.5 * dt;
        sh.mesh.position.x += sh.vx * dt;
        sh.mesh.position.y = Math.max(0.16, sh.mesh.position.y + sh.vy * dt);
        sh.mesh.position.z += sh.vz * dt;
        sh.mesh.rotation.x += sh.rx * dt;
        sh.mesh.rotation.y += sh.ry * dt;
      }
    }

    // Stage 1 (1.45s -> 1.95s): Car plows through shattered glass straight into the Gas Cylinder!
    if (t < 1.95) {
      const k2 = (t - 1.45) / 0.50;
      carRoot.position.lerpVectors(this._crashGlassPos, this._crashGasPos, k2);
      carRoot.rotation.y += dt * 1.4;
      this.game.camera.position.set(
        this._crashGasPos.x + Math.sin(this._crashSiteYaw + 0.45) * 14,
        3.6,
        this._crashGasPos.z + Math.cos(this._crashSiteYaw + 0.45) * 14
      );
      this.game.camera.lookAt(this._crashGasPos.x, 1.5, this._crashGasPos.z);
      return;
    }

    // Trigger Stage 2 at 1.95s: SLAM INTO GAS CYLINDER -> MASSIVE EXPLOSION!
    if (this.crashStage < 2) {
      this.crashStage = 2;
      gcs.gasCylinder.visible = false;
      gcs.wreckFire.visible = true;
      gcs.wreckSmoke.visible = true;
      carRoot.position.copy(this._crashGasPos);
      carRoot.rotation.z = 0.24;
      this._spawnExplosion(this._crashGasPos, 2.2);
      this._spawnExplosion(this._v1.copy(this._crashGasPos).setY(3.2), 1.6);
      this.game.sound?.playCrash?.(1.0);
      this.game.triggerCameraShake?.(0.75, 0.55);
      this._speakAndSub(
        'Narratore',
        'L\'auto sfonda il palazzo di vetro e centra la bombola del gas: un\'esplosione devasta l\'atrio...',
        '#ef4444',
        4.2
      );
    }

    // Animate burning wreck flames & smoke plume
    gcs.wreckFire.scale.setScalar(0.92 + Math.sin(t * 14) * 0.16);
    gcs.wreckSmoke.scale.setScalar(1.0 + Math.sin(t * 4) * 0.12);
    gcs.wreckSmoke.position.y = 4.2 + Math.sin(t * 2.5) * 0.35;

    // Trigger Stage 3 at 3.2s: POLICE INVESTIGATION ANIMATION + RETRY BUTTON!
    if (t >= 3.2 && this.crashStage < 3) {
      this.crashStage = 3;
      for (const ic of gcs.investCars) ic.root.visible = true;
      for (const inv of gcs.investigators) inv.rig.root.visible = true;
      if (this.retryWrapEl) this.retryWrapEl.classList.add('active');
      this._speakAndSub(
        'Ispettore di Faro',
        'Squadra Scientifica sul posto! Esaminare il relitto nel palazzo di vetro: targhe false e borsoni della Banca di Faro...',
        '#38bdf8',
        6.0
      );
      this._setObjective(
        '🚔 INDAGINE POLIZIA DI FARO',
        'I poliziotti stanno esaminando il relitto. Premi RIPROVA per ritentare la fuga!'
      );
    }

    // Animate police lights + investigating officers inspecting the smoking wreck
    const flash = Math.sin(t * 14) > 0;
    for (const ic of gcs.investCars) {
      if (ic.lightL) { ic.lightL.visible = flash; ic.lightR.visible = !flash; }
    }
    for (const inv of gcs.investigators) {
      if (!inv.rig.root.visible) continue;
      inv.rig.root.rotation.y = inv.baseYaw + Math.sin(t * 1.4 + inv.phase) * 0.42;
      inv.rig.root.position.y = Math.abs(Math.sin(t * 1.1 + inv.phase)) * 0.08;
      inv.rig.animate(dt, 0.35, false, false, false);
    }

    // Smooth cinematic orbit around the shattered Glass Building & Police Investigation scene
    const orbitAngle = this._crashSiteYaw + Math.sin(Math.max(0, t - 2.0) * 0.32) * 0.85;
    const orbitDist = t < 3.2 ? 15.5 : 18.5;
    this.game.camera.position.set(
      this._crashGasPos.x + Math.sin(orbitAngle) * orbitDist,
      5.2 + Math.sin(t * 0.5) * 0.6,
      this._crashGasPos.z + Math.cos(orbitAngle) * orbitDist
    );
    this.game.camera.lookAt(this._crashGasPos.x, 1.8, this._crashGasPos.z + 2.5);
  }

  _applyCombinedGunnerAim(dt, baseYaw, targetList, manualDragMag = 0) {
    let targetYaw = baseYaw + this.gunYaw;
    let targetPitch = this.gunPitch;

    if (this.lockHoldTimer > 0) this.lockHoldTimer -= dt;
    // Cancel active lock-on immediately if player manually drags strongly to look elsewhere!
    if (manualDragMag > 0.045) {
      this.lockedTarget = null;
      this.lockHoldTimer = 0;
    }
    if (this.lockedTarget && (this.lockedTarget.destroyed || this.lockedTarget.state === 'crashing' || this.lockedTarget.state === 'exploded' || this.lockHoldTimer <= 0)) {
      this.lockedTarget = null;
    }

    // Strong tracking ONLY when AGGANCIA is locked; ultra-gentle assist when not dragging
    let assistTarget = this.lockedTarget;
    let assistStrength = this.lockedTarget ? 8.5 : (manualDragMag > 0.008 ? 0.0 : 1.35);

    if (!assistTarget && assistStrength > 0) {
      let bestAng = 0.22;
      for (const t of targetList) {
        if (!t.active || t.destroyed || t.state === 'crashing' || t.state === 'exploded') continue;
        const pos = this._getTargetWorldPos(t, this._v4);
        if (!pos) continue;
        const dx = pos.x - this.game.camera.position.x;
        const dz = pos.z - this.game.camera.position.z;
        const ty = Math.atan2(-dx, -dz);
        let diff = ty - targetYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) < bestAng) {
          bestAng = Math.abs(diff);
          assistTarget = t;
        }
      }
    }

    if (assistTarget && assistStrength > 0) {
      const pos = this._getTargetWorldPos(assistTarget, this._v4);
      if (pos) {
        const dx = pos.x - this.game.camera.position.x;
        const dy = pos.y - this.game.camera.position.y;
        const dz = pos.z - this.game.camera.position.z;
        const horiz = Math.hypot(dx, dz) || 1;
        const desiredYaw = Math.atan2(-dx, -dz);
        const desiredPitch = Math.atan2(dy, horiz);
        let dyaw = desiredYaw - targetYaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        this.gunYaw = THREE.MathUtils.clamp(this.gunYaw + dyaw * Math.min(1, dt * assistStrength), -2.55, 2.55);
        this.gunPitch = THREE.MathUtils.clamp(THREE.MathUtils.lerp(this.gunPitch, desiredPitch, Math.min(1, dt * assistStrength)), -0.55, 0.55);
        targetYaw = baseYaw + this.gunYaw;
        targetPitch = this.gunPitch;
      }
    }

    if (this.reticleEl) {
      this.reticleEl.classList.toggle('locked', Boolean(assistTarget));
    }

    const lookDist = 40;
    this._camTarget.set(
      this.game.camera.position.x - Math.sin(targetYaw) * Math.cos(targetPitch) * lookDist,
      this.game.camera.position.y + Math.sin(targetPitch) * lookDist,
      this.game.camera.position.z - Math.cos(targetYaw) * Math.cos(targetPitch) * lookDist
    );
    this.game.camera.lookAt(this._camTarget);
  }

  _updateHeliExtract(dt) {
    const spline = this.world.chaseSpline;
    // Keep getaway car rolling slowly toward roadblock until team grabs helicopter
    if (!this.grabStarted) {
      this.carU = Math.min(0.955, this.carU + dt * 0.015);
      const p = spline.getPointAt(this.carU);
      const tan = spline.getTangentAt(this.carU).normalize();
      this.carPos.copy(p);
      this.carYaw = Math.atan2(tan.x, tan.z);
      this.world.getawayCar.root.position.set(p.x, 0, p.z);
      this.world.getawayCar.root.rotation.y = this.carYaw;

      // Extraction Helicopter descends progressively right above the speeding car!
      const targetAlt = Math.max(4.4, 24 - this.phaseTime * 6.5);
      this.heliPos.set(p.x, THREE.MathUtils.lerp(this.heliPos.y, targetAlt, Math.min(1, dt * 3.5)), p.z);
      this.heliYaw = this.carYaw;
      this.world.alliedHeli.root.position.copy(this.heliPos);
      this.world.alliedHeli.root.rotation.y = this.heliYaw;

      // Dramatic side camera showing helicopter lowering over car in the snowstorm
      const nx = -tan.z, nz = tan.x;
      this.game.camera.position.set(p.x + nx * 13.5, 5.2, p.z + nz * 13.5);
      this.game.camera.lookAt(p.x, 3.2, p.z);

      if (!this.grabReady && this.heliPos.y <= 5.6) {
        this.grabReady = true;
        if (this.grabBtn) this.grabBtn.style.display = 'inline-flex';
        this._setObjective('FASE 5/7 • ESTRAZIONE IN CORSO', 'PREMI "✋ AGGRAPPATI" PER AFFERRARE IL PATTINO E SALIRE CON I COMPAGNI!');
      }
      return;
    }

    // 3D EXTRACTION ANIMATION: Player grabs skid -> pulls Dante & wounded Viktor hand-in-hand -> car skids away into snow!
    this.grabAnimT += dt;
    const prog = Math.min(1, this.grabAnimT / 3.4);

    // Helicopter climbs smoothly away into the stormy night sky
    this.heliPos.y = THREE.MathUtils.lerp(4.6, 38, prog * prog);
    this.heliPos.x += dt * 9.5;
    this.world.alliedHeli.root.position.copy(this.heliPos);
    this.world.alliedHeli.root.rotation.y = this.heliYaw;
    this.world.alliedHeli.root.rotation.x = 0.14 * prog;

    // Empty getaway car fishtails and spins off into a snowbank below!
    this.world.getawayCar.root.position.x += Math.sin(this.carYaw + 0.5) * 9 * dt * (1 - prog * 0.7);
    this.world.getawayCar.root.position.z += Math.cos(this.carYaw + 0.5) * 9 * dt * (1 - prog * 0.7);
    this.world.getawayCar.root.rotation.y += dt * 2.8 * (1 - prog * 0.5);

    // Animate Player grabbing the right skid, pulling Dante & Viktor up hand-in-hand into the cabin!
    const climbOff = THREE.MathUtils.lerp(-1.8, 0.9, Math.min(1, prog * 1.45));
    this.world.playerRig.root.position.set(this.heliPos.x + 1.25, this.heliPos.y + climbOff, this.heliPos.z + 0.3);
    this.world.danteRig.root.position.set(this.heliPos.x + 1.35, this.heliPos.y + climbOff - 1.15 * (1 - prog), this.heliPos.z - 0.5);
    this.world.viktorRig.root.position.set(this.heliPos.x + 1.35, this.heliPos.y + climbOff - 1.55 * (1 - prog), this.heliPos.z + 1.0);
    this.world.viktorRig.root.rotation.x = 0;

    this.game.camera.position.set(this.heliPos.x + 11.5, this.heliPos.y + 1.2, this.heliPos.z + 9.5);
    this.game.camera.lookAt(this.heliPos.x, this.heliPos.y + 0.6, this.heliPos.z);

    if (this.grabAnimT >= 3.5) {
      this._enterAerialChasePhase();
    }
  }

  _updateAerialChase(dt) {
    this.aerialT += dt;
    // Allied helicopter flies in a sweeping cinematic arc over the snowy roofs & Lighthouse of Faro
    const ang = this.aerialT * 0.16;
    const rad = 165;
    this.heliPos.set(Math.sin(ang) * rad, 54 + Math.sin(this.aerialT * 0.7) * 5, 110 + Math.cos(ang) * rad);
    const nextX = Math.sin(ang + 0.05) * rad;
    const nextZ = 110 + Math.cos(ang + 0.05) * rad;
    this.heliYaw = Math.atan2(nextX - this.heliPos.x, nextZ - this.heliPos.z);
    this.world.alliedHeli.root.position.copy(this.heliPos);
    this.world.alliedHeli.root.rotation.y = this.heliYaw;
    this.world.alliedHeli.root.rotation.z = -0.18;

    // Update 4 pursuing Police Helicopters with realistic damage stages
    for (const eh of this.world.enemyHelis) {
      if (!eh.active || eh.state === 'exploded') continue;

      if (eh.state === 'crashing') {
        // Spiraling downward out of control -> mid-air explosion!
        eh.crashTimer -= dt;
        eh.vy -= 14 * dt;
        eh.heli.root.position.y += eh.vy * dt;
        eh.heli.root.rotation.y += eh.spinRate * dt;
        eh.heli.root.rotation.z += dt * 2.4;
        eh.heli.root.rotation.x += dt * 1.4;
        if (eh.crashTimer <= 0 || eh.heli.root.position.y <= 5) {
          eh.state = 'exploded';
          eh.heli.root.visible = false;
          this._spawnExplosion(eh.heli.root.position, 1.45);
        }
        continue;
      }

      // Orbit alongside/behind our open side door so player always has clean sightlines
      eh.orbitAngle += dt * (eh.state === 'smoking' ? 0.55 : 0.32);
      const swerve = eh.state === 'smoking' ? Math.sin(this.aerialT * 6.5 + eh.swervePhase) * 9.5 : Math.sin(this.aerialT * 1.2 + eh.swervePhase) * 3.5;
      const rightX = Math.cos(this.heliYaw);
      const rightZ = -Math.sin(this.heliYaw);
      const backX = -Math.sin(this.heliYaw);
      const backZ = -Math.cos(this.heliYaw);

      const sideD = eh.dist + swerve;
      const backD = -10 + Math.sin(eh.orbitAngle) * 18;
      eh.heli.root.position.set(
        this.heliPos.x + rightX * sideD + backX * backD,
        this.heliPos.y + eh.altOffset + (eh.state === 'smoking' ? Math.sin(this.aerialT * 5) * 4.5 - 3.5 : Math.cos(eh.orbitAngle) * 3.5),
        this.heliPos.z + rightZ * sideD + backZ * backD
      );
      eh.heli.root.lookAt(this.heliPos);
      if (eh.state === 'smoking') {
        eh.heli.root.rotation.z += Math.sin(this.aerialT * 8.0) * 0.45;
      }

      // Enemy chopper fires tracers at our extraction chopper
      eh.fireCd -= dt;
      if (eh.fireCd <= 0) {
        eh.fireCd = eh.state === 'smoking' ? 2.6 : 1.7 + Math.random() * 0.9;
        this._spawnTracer(eh.heli.root.position, this.heliPos, 0xf87171);
        this.vehicleHp = Math.max(25, this.vehicleHp - 2.2);
        if (this.vehFillEl) this.vehFillEl.style.width = `${Math.round(this.vehicleHp)}%`;
      }
    }

    // Open side-door gunner camera (looking out starboard door toward pursuing police helicopters)
    const { dx, dy } = this.game.ui.consumeCameraDelta();
    this.gunYaw = THREE.MathUtils.clamp(this.gunYaw - dx * 1.15, -2.2, 2.2);
    this.gunPitch = THREE.MathUtils.clamp(this.gunPitch - dy * 0.9, -0.58, 0.58);

    const doorBaseYaw = this.heliYaw - Math.PI * 0.5;
    const rx = Math.cos(this.heliYaw);
    const rz = -Math.sin(this.heliYaw);
    this.game.camera.position.set(this.heliPos.x + rx * 1.9, this.heliPos.y + 1.4, this.heliPos.z + rz * 1.9);

    this._applyCombinedGunnerAim(dt, doorBaseYaw, this.world.enemyHelis, Math.abs(dx) + Math.abs(dy));

    // All 4 police helicopters destroyed -> head out over stormy sea to the Support Ship!
    const remaining = this.world.enemyHelis.filter(e => e.state !== 'exploded').length;
    if (remaining === 0) {
      this._enterShipLandingPhase();
    }
  }

  _updateShipLanding(dt) {
    this.shipLandT += dt;
    const p = Math.min(1, this.shipLandT / 5.2);
    const smooth = p * p * (3 - 2 * p);

    const targetDeck = this._v1.set(this.world.shipPos.x, this.world.shipPos.y + 6.4, this.world.shipPos.z + 10);
    this.heliPos.lerpVectors(this.shipStartPos, targetDeck, smooth);
    this.heliPos.y += Math.sin(smooth * Math.PI) * 14; // Smooth descending approach arc
    this.world.alliedHeli.root.position.copy(this.heliPos);
    this.world.alliedHeli.root.lookAt(targetDeck.x, this.heliPos.y, targetDeck.z + 20);
    this.world.alliedHeli.root.rotation.z = 0;

    // Heroic exterior camera framing the helicopter descending onto the support ship helipad in the storm
    this.game.camera.position.set(
      this.world.shipPos.x - 28 + smooth * 8,
      this.world.shipPos.y + 16,
      this.world.shipPos.z + 34 - smooth * 8
    );
    this.game.camera.lookAt(this.heliPos.x, this.heliPos.y + 1.2, this.heliPos.z);

    if (this.shipLandT >= 5.6) {
      enterShipSplitCutscene(this);
    }
  }

  _setProloguePrompt(text) {
    const el = document.getElementById('prologue-interact-hint');
    if (!el) return;
    if (text) {
      el.textContent = text;
      el.style.display = 'block';
    } else {
      el.style.display = 'none';
    }
  }
}
