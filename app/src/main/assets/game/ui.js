import { WEATHER_META, getWeatherDisplayIcon } from './weather.js';
import { sampleIslandCoastPolygon } from './world_flora.js';
import { CITY_DEFS, VIADUCT_SPLINES, CURVED_ROADS } from './road_network.js';

// Throttled 10Hz HUD + 15Hz Rounded-Clip Minimap (#206, #213),
// FIFO 2-item Toast Stack (#160, #205), Directional Damage Vignette (#161),
// Haptics (#158), Sensitivity & 1.6s Camera Recenter (#162, #163),
// Clean Italian Weapons + Ammo (#166, #202), Colored REP (#203), Radio buttons (#195).

const WEAPON_META = {
  pistol: { name: 'Pistola', mag: 12 },
  shotgun: { name: 'Fucile a Pompa', mag: 6 },
  smg: { name: 'Mitragliatrice SMG', mag: 30 }
};

export class UiController {
  constructor(game) {
    this.game = game;
    this.isModalOpen = false;
    this.onModalCloseCb = null;
    this.policeRadioTimer = null;
    this.cashDeltaTimer = null;
    this._islandPoly = sampleIslandCoastPolygon(96);

    // 10 Hz HUD & 15 Hz Minimap throttlers (#213)
    this._hudAcc = 1;
    this._mapAcc = 1;
    this._hudCache = {};

    // Camera recenter timestamp (#162) & anti-double-tap timestamp (#151)
    this.lastLookEndTime = 0;
    this._lastBuyTs = 0;

    // FIFO Toast queue (max 2 visible, 2.4s each #160, #205)
    this._toastQueue = [];
    this._activeToasts = 0;

    const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    if (isTouch) document.body.classList.add('is-touch');

    this.input = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      sprint: false,
      autoSprint: false,
      analogX: 0,
      analogY: 0,
      analogMag: 0,
      jump: false,
      climb: false,
      descend: false,
      fire: false,
      invertPitch: false
    };
    this.sprintToggle = false;
    this.inVehicleMode = false;
    this.cameraDragDelta = { x: 0, y: 0 };
    this._activeCleanups = [];

    // DOM refs
    this.clockEl = document.getElementById('clock-text');
    this.weatherEl = document.getElementById('weather-badge');
    this.zoneEl = document.getElementById('zone-badge');
    this.hpFill = document.getElementById('hp-fill');
    this.armorFill = document.getElementById('armor-fill');
    this.energyFill = document.getElementById('energy-fill');
    this.oxygenBox = document.getElementById('oxygen-box');
    this.oxygenFill = document.getElementById('oxygen-fill');
    this.cashEl = document.getElementById('cash-text');
    this.cashDeltaEl = document.getElementById('cash-delta');
    this.bankEl = document.getElementById('bank-text');
    this.repEl = document.getElementById('rep-text');
    this.wantedEl = document.getElementById('wanted-stars');
    this.weaponEl = document.getElementById('weapon-label');
    this.speedoEl = document.getElementById('speedo');
    this.crosshairEl = document.getElementById('crosshair');
    this.gpsBanner = document.getElementById('gps-banner');
    this.missionBanner = document.getElementById('mission-banner');
    this.policeRadioBar = document.getElementById('police-radio-bar');
    this.arrestBarWrap = document.getElementById('arrest-bar-wrap');
    this.arrestBarFill = document.getElementById('arrest-bar-fill');
    this.toastStack = document.getElementById('toast-stack');
    this.damageVignette = document.getElementById('damage-vignette');
    this.crashFadeEl = document.getElementById('crash-fade-overlay');
    this.crashFadeText = document.getElementById('crash-fade-text');
    this.npcDialogBox = document.getElementById('npc-dialogue-box');
    this.npcSpeakerEl = document.getElementById('npc-speaker');
    this.npcLineEl = document.getElementById('npc-line');
    this.promptBtn = document.getElementById('interact-prompt');
    this.promptLabel = document.getElementById('interact-label');

    this.analogStickEl = document.getElementById('analog-stick');
    this.analogKnobEl = document.getElementById('analog-knob');
    this.footActions = document.getElementById('foot-actions');
    this.carPedals = document.getElementById('car-pedals');
    this.aircraftPedals = document.getElementById('aircraft-pedals');
    this.sirenBtn = document.getElementById('btn-siren');
    this.driftBtn = document.getElementById('btn-drift');
    this.weaponBtns = Array.from(document.querySelectorAll('[data-weapon]'));

    this.modalOverlay = document.getElementById('modal-overlay');
    this.modalTitle = document.getElementById('modal-title');
    this.modalBody = document.getElementById('modal-body');

    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.minimapCtx = this.minimapCanvas.getContext('2d');

    this._bindKeyboardAndPointerLock();
    this._bindNonJoystickTouchControls();
    this._bindModalAndPrompt();
  }

  vibrate(ms = 20) {
    if (this.game.graphics && !this.game.graphics.hapticsEnabled) return;
    try { navigator.vibrate?.(ms); } catch (_) {}
  }

  flashDamageVignette() {
    if (!this.damageVignette) return;
    this.damageVignette.classList.add('flash');
    clearTimeout(this._vigTimer);
    this._vigTimer = setTimeout(() => this.damageVignette?.classList.remove('flash'), 340);
  }

  releaseAllTouchInputs() {
    for (const fn of this._activeCleanups) fn();
    this.input.fire = false;
    this.input.analogX = 0;
    this.input.analogY = 0;
    this.input.analogMag = 0;
    this.input.autoSprint = false;
  }

  _bindModalAndPrompt() {
    document.getElementById('btn-close-modal').addEventListener('click', () => this.closeModal());
    this.promptBtn.addEventListener('click', () => {
      this.game.sound.unlock();
      this.vibrate(14);
      this.game.handleInteract();
    });
  }

  _bindKeyboardAndPointerLock() {
    const mapKey = (code, down) => {
      if (code === 'KeyW' || code === 'ArrowUp') this.input.forward = down;
      if (code === 'KeyS' || code === 'ArrowDown') this.input.backward = down;
      if (code === 'KeyA' || code === 'ArrowLeft') this.input.left = down;
      if (code === 'KeyD' || code === 'ArrowRight') this.input.right = down;
      if (code === 'ShiftLeft' || code === 'ShiftRight') this.input.sprint = down;
      if (code === 'Space') this.input.jump = down;
      if (code === 'KeyQ' || code === 'PageUp') this.input.climb = down;
      if (code === 'KeyZ' || code === 'PageDown') this.input.descend = down;
    };

    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      this.game.sound.unlock();
      if (e.code === 'Tab' || e.code === 'KeyP') {
        e.preventDefault();
        if (this.isModalOpen) this.closeModal();
        this.game.phone.toggle();
        return;
      }
      if (e.code === 'Escape') {
        if (this.isModalOpen) { this.closeModal(); return; }
        if (this.game.phone.isOpen) { this.game.phone.close(); return; }
        if (window.AndroidBridge?.openPauseMenu) window.AndroidBridge.openPauseMenu();
        return;
      }
      if (this.isModalOpen || this.game.phone.isOpen) return;

      mapKey(e.code, true);
      if (e.code === 'KeyE') this.game.handleInteract();
      if (e.code === 'KeyR') this.game.reloadWeapon();
      if (e.code === 'KeyN') this._cycleRadio();
      if (e.code === 'Digit1') this.game.selectWeaponIndex(0);
      if (e.code === 'Digit2') this.game.selectWeaponIndex(1);
      if (e.code === 'Digit3') this.game.selectWeaponIndex(2);
    });

    window.addEventListener('keyup', (e) => mapKey(e.code, false));

    const canvas = document.getElementById('game-canvas');
    canvas.addEventListener('mousedown', (e) => {
      this.game.sound.unlock();
      if (this.isModalOpen || this.game.phone.isOpen) return;
      if (e.button === 0) {
        if (!document.pointerLockElement && canvas.requestPointerLock) {
          canvas.requestPointerLock();
        } else {
          this.game.fireWeapon();
        }
      }
    });
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === canvas && !this.isModalOpen && !this.game.phone.isOpen) {
        const sens = this.game.graphics?.camSensitivity ?? 1.0;
        this.cameraDragDelta.x += e.movementX * 0.0028 * sens;
        this.cameraDragDelta.y += e.movementY * 0.0022 * sens;
      }
    });
  }

  _cycleRadio() {
    const st = this.game.sound.cycleRadioStation();
    this.showToast(`📻 ${st.name}`);
  }

  _bindNonJoystickTouchControls() {
    const bindHoldKey = (el, keyCode) => {
      const activeIds = new Set();
      const applyKey = (down) => {
        if (down) el.classList.add('active'); else el.classList.remove('active');
        if (keyCode === 'KeyW') this.input.forward = down;
        if (keyCode === 'KeyS') this.input.backward = down;
        if (keyCode === 'KeyA') this.input.left = down;
        if (keyCode === 'KeyD') this.input.right = down;
        if (keyCode === 'Space') this.input.jump = down;
        if (keyCode === 'Climb') this.input.climb = down;
        if (keyCode === 'Descend') this.input.descend = down;
      };
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.game.sound.unlock();
        activeIds.add(e.pointerId);
        try { el.setPointerCapture?.(e.pointerId); } catch (_) {}
        applyKey(true);
      });
      const releasePtr = (e) => {
        if (activeIds.has(e.pointerId)) {
          activeIds.delete(e.pointerId);
          if (activeIds.size === 0) applyKey(false);
        }
      };
      el.addEventListener('pointerup', releasePtr);
      el.addEventListener('pointercancel', releasePtr);
      el.addEventListener('lostpointercapture', releasePtr);
      this._activeCleanups.push(() => { activeIds.clear(); applyKey(false); });
    };

    window.addEventListener('blur', () => this.releaseAllTouchInputs());
    document.querySelectorAll('[data-key]').forEach(el => bindHoldKey(el, el.getAttribute('data-key')));

    // Fixed Bottom-Left Analog Stick (multi-touch isolated via pointerId)
    if (this.analogStickEl && this.analogKnobEl) {
      let stickPointerId = null;
      let wasAutoSprint = false;
      const maxRadius = 46;
      const deadzone = 0.12;
      const sprintEdge = 0.85;

      const resetStick = () => {
        stickPointerId = null;
        wasAutoSprint = false;
        this.input.analogX = 0;
        this.input.analogY = 0;
        this.input.analogMag = 0;
        this.input.autoSprint = false;
        this.analogKnobEl.style.transform = 'translate3d(0px, 0px, 0px)';
        this.analogStickEl.classList.remove('active', 'sprinting');
      };

      const updateStickFromEvent = (e) => {
        const rect = this.analogStickEl.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        let dx = e.clientX - cx;
        let dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxRadius) {
          const s = maxRadius / dist;
          dx *= s;
          dy *= s;
        }
        this.analogKnobEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px)`;

        const rawMag = Math.min(1, dist / maxRadius);
        if (rawMag <= deadzone) {
          this.input.analogX = 0;
          this.input.analogY = 0;
          this.input.analogMag = 0;
          this.input.autoSprint = false;
          wasAutoSprint = false;
          this.analogStickEl.classList.remove('sprinting');
          return;
        }
        const scaledMag = (rawMag - deadzone) / (1 - deadzone);
        const dirX = dx / (Math.min(dist, maxRadius) || 1);
        const dirY = -dy / (Math.min(dist, maxRadius) || 1); // Up = +1
        this.input.analogX = dirX * scaledMag;
        this.input.analogY = dirY * scaledMag;
        this.input.analogMag = scaledMag;

        const shouldAutoSprint = !this.inVehicleMode && rawMag >= sprintEdge;
        this.input.autoSprint = shouldAutoSprint;
        this.analogStickEl.classList.toggle('sprinting', shouldAutoSprint);
        if (shouldAutoSprint && !wasAutoSprint) {
          this.vibrate(10);
        }
        wasAutoSprint = shouldAutoSprint;
      };

      this.analogStickEl.addEventListener('pointerdown', (e) => {
        if (stickPointerId !== null) return;
        e.preventDefault();
        e.stopPropagation();
        this.game.sound.unlock();
        stickPointerId = e.pointerId;
        try { this.analogStickEl.setPointerCapture?.(e.pointerId); } catch (_) {}
        this.analogStickEl.classList.add('active');
        updateStickFromEvent(e);
      });
      this.analogStickEl.addEventListener('pointermove', (e) => {
        if (e.pointerId !== stickPointerId) return;
        e.preventDefault();
        updateStickFromEvent(e);
      });
      const endStick = (e) => {
        if (e.pointerId === stickPointerId) resetStick();
      };
      this.analogStickEl.addEventListener('pointerup', endStick);
      this.analogStickEl.addEventListener('pointercancel', endStick);
      this.analogStickEl.addEventListener('lostpointercapture', endStick);
      this._activeCleanups.push(resetStick);
    }

    const sprintBtn = document.getElementById('btn-sprint-toggle');
    sprintBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.game.sound.unlock();
      this.sprintToggle = !this.sprintToggle;
      this.input.sprint = this.sprintToggle;
      sprintBtn.classList.toggle('active', this.sprintToggle);
    });

    document.getElementById('btn-phone').addEventListener('click', () => {
      this.game.sound.unlock();
      this.vibrate(14);
      if (this.isModalOpen) this.closeModal();
      this.game.phone.toggle();
    });

    document.querySelectorAll('[data-weapon]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.game.sound.unlock();
        this.vibrate(12);
        this.game.selectWeaponIndex(Number(btn.getAttribute('data-weapon')));
      });
    });

    document.getElementById('btn-reload').addEventListener('click', () => {
      this.game.sound.unlock();
      this.game.reloadWeapon();
    });

    document.getElementById('btn-interact').addEventListener('click', () => {
      this.game.sound.unlock();
      this.vibrate(14);
      this.game.handleInteract();
    });

    document.getElementById('btn-car-exit').addEventListener('click', () => {
      this.game.sound.unlock();
      this.game._tryExitVehicle();
    });

    const jetExitBtn = document.getElementById('btn-jet-exit');
    if (jetExitBtn) {
      jetExitBtn.addEventListener('click', () => {
        this.game.sound.unlock();
        this.game._tryExitVehicle();
      });
    }

    // In-vehicle Radio toggle buttons (#195)
    for (const id of ['btn-radio', 'btn-air-radio']) {
      const rBtn = document.getElementById(id);
      if (rBtn) {
        rBtn.addEventListener('click', () => {
          this.game.sound.unlock();
          this.vibrate(12);
          this._cycleRadio();
        });
      }
    }

    document.getElementById('btn-siren').addEventListener('click', () => {
      this.game.sound.unlock();
      if (this.game.playerVehicle && this.game.playerVehicle.spec.emergency) {
        this.game.playerVehicle.sirenOn = !this.game.playerVehicle.sirenOn;
        this.showToast(this.game.playerVehicle.sirenOn ? 'Sirena / Lampeggianti ATTIVI' : 'Sirena spenta');
      }
    });

    const fireBtn = document.getElementById('btn-fire');
    fireBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.game.sound.unlock();
      this.input.fire = true;
      fireBtn.classList.add('active');
      this.game.fireWeapon();
    });
    const stopFire = () => { this.input.fire = false; fireBtn.classList.remove('active'); };
    fireBtn.addEventListener('pointerup', stopFire);
    fireBtn.addEventListener('pointercancel', stopFire);
    fireBtn.addEventListener('lostpointercapture', stopFire);

    // Right-half touch-drag camera look zone with sensitivity & auto-recenter tracking (#162, #163, #204)
    const lookZone = document.getElementById('camera-look-zone');
    let activeLookId = null;
    let lastX = 0, lastY = 0;
    lookZone.addEventListener('pointerdown', (e) => {
      if (activeLookId !== null) return;
      this.game.sound.unlock();
      activeLookId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      try { lookZone.setPointerCapture?.(e.pointerId); } catch (_) {}
    });
    lookZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activeLookId) return;
      const sens = this.game.graphics?.camSensitivity ?? 1.0;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      this.cameraDragDelta.x += dx * 0.0058 * sens;
      this.cameraDragDelta.y += dy * 0.0044 * sens;
    });
    const endLook = (e) => {
      if (e.pointerId === activeLookId) {
        activeLookId = null;
        this.lastLookEndTime = performance.now();
      }
    };
    lookZone.addEventListener('pointerup', endLook);
    lookZone.addEventListener('pointercancel', endLook);
    lookZone.addEventListener('lostpointercapture', endLook);
    this._activeCleanups.push(() => { activeLookId = null; });
  }

  consumeCameraDelta() {
    const dx = this.cameraDragDelta.x;
    const dy = this.cameraDragDelta.y;
    this.cameraDragDelta.x = 0;
    this.cameraDragDelta.y = 0;
    return { dx, dy };
  }

  consumeLookDelta() {
    return this.consumeCameraDelta();
  }

  setDrivingMode(inCar, isAircraft = false) {
    this.inVehicleMode = Boolean(inCar);
    if (this.analogStickEl) {
      this.analogStickEl.style.display = 'block';
      this.analogStickEl.classList.toggle('vehicle-mode', this.inVehicleMode);
      if (this.inVehicleMode) {
        this.analogStickEl.classList.remove('sprinting');
        this.input.autoSprint = false;
      }
    }
    this.footActions.style.display = inCar ? 'none' : 'flex';
    this.carPedals.style.display = (inCar && !isAircraft) ? 'flex' : 'none';
    if (this.aircraftPedals) this.aircraftPedals.style.display = (inCar && isAircraft) ? 'flex' : 'none';
    this.speedoEl.style.display = inCar ? 'flex' : 'none';
    if (this.crosshairEl) this.crosshairEl.style.display = inCar ? 'none' : 'block';
    if (inCar) this.promptBtn.style.display = 'none';
  }

  openModal(title, html, onMount = null, onClose = null) {
    this.releaseAllTouchInputs();
    this.isModalOpen = true;
    this.onModalCloseCb = onClose;
    this.modalTitle.textContent = title;
    this.modalBody.innerHTML = html;
    this.modalOverlay.classList.add('open');
    if (document.pointerLockElement) document.exitPointerLock?.();
    if (onMount) onMount(this.modalBody);
  }

  closeModal() {
    if (this.onModalCloseCb) {
      try { this.onModalCloseCb(); } catch (_) {}
      this.onModalCloseCb = null;
    }
    this.isModalOpen = false;
    this.modalOverlay.classList.remove('open');
  }

  // FIFO Toast Stack (max 2 visible, 2.4s each #160, #205)
  showToast(msg) {
    if (!this.toastStack || !msg) return;
    if (this._toastQueue.length >= 4) this._toastQueue.shift();
    this._toastQueue.push(msg);
    this._pumpToastQueue();
  }

  _pumpToastQueue() {
    if (!this.toastStack) return;
    while (this._activeToasts < 2 && this._toastQueue.length > 0) {
      const msg = this._toastQueue.shift();
      this._activeToasts++;
      const el = document.createElement('div');
      el.className = 'toast-item';
      el.textContent = msg;
      this.toastStack.appendChild(el);
      requestAnimationFrame(() => el.classList.add('show'));
      setTimeout(() => {
        el.classList.remove('show');
        setTimeout(() => {
          el.remove();
          this._activeToasts = Math.max(0, this._activeToasts - 1);
          this._pumpToastQueue();
        }, 240);
      }, 2400);
    }
  }

  showPoliceRadio(msg) {
    if (!this.policeRadioBar) return;
    this.policeRadioBar.textContent = `🚨 ${msg}`;
    this.policeRadioBar.style.display = 'block';
    clearTimeout(this.policeRadioTimer);
    this.policeRadioTimer = setTimeout(() => {
      if (this.policeRadioBar) this.policeRadioBar.style.display = 'none';
    }, 3400);
  }

  updateArrestProgress(ratio) {
    if (!this.arrestBarWrap || !this.arrestBarFill) return;
    if (ratio > 0.02) {
      this.arrestBarWrap.style.display = 'flex';
      this.arrestBarFill.style.width = `${Math.min(100, Math.round(ratio * 100))}%`;
    } else {
      this.arrestBarWrap.style.display = 'none';
      this.arrestBarFill.style.width = '0%';
    }
  }

  showCashDelta(amount) {
    if (!this.cashDeltaEl || !amount) return;
    const rounded = Math.round(amount);
    if (rounded === 0) return;
    this.cashDeltaEl.textContent = rounded > 0 ? `+€${rounded}` : `-€${Math.abs(rounded)}`;
    this.cashDeltaEl.classList.remove('pos', 'neg', 'show');
    this.cashDeltaEl.classList.add(rounded > 0 ? 'pos' : 'neg', 'show');
    clearTimeout(this.cashDeltaTimer);
    this.cashDeltaTimer = setTimeout(() => this.cashDeltaEl?.classList.remove('show'), 2200);
  }

  triggerCrashFade(label, onBlackMidpoint, onComplete) {
    if (!this.crashFadeEl) {
      if (onBlackMidpoint) onBlackMidpoint();
      if (onComplete) onComplete();
      return;
    }
    if (this.crashFadeText) this.crashFadeText.textContent = label || "Ricovero d'urgenza • Ospedale Metropoli";
    this.crashFadeEl.classList.add('active');
    setTimeout(() => {
      if (onBlackMidpoint) onBlackMidpoint();
      setTimeout(() => {
        this.crashFadeEl.classList.remove('active');
        setTimeout(() => { if (onComplete) onComplete(); }, 400);
      }, 700);
    }, 400);
  }

  // --- GUNSHOP MODAL (#149-#151, #165: unaffordable disabled, armor disabled at 100%, 350ms anti-double-tap, REP price modifier) ---
  openGunShopModal() {
    const s = this.game.state;
    const totalFunds = (s.cashEur || 0) + (s.bankBalanceEur || 0);
    const items = [
      { id: 'pistol', name: 'Pistola Semiautomatica 9mm', price: 220, ammoPrice: 45, ammoAdd: 36 },
      { id: 'shotgun', name: 'Fucile a Pompa Tattico', price: 680, ammoPrice: 70, ammoAdd: 16 },
      { id: 'smg', name: 'Mitragliatrice Compatta SMG', price: 1150, ammoPrice: 95, ammoAdd: 60 }
    ];
    const armorPrice = this.game.economy.getRepAdjustedPrice(240);
    const armorFull = s.armor >= 100;
    const canArmor = !armorFull && totalFunds >= armorPrice;

    const html = `
      <div class="ui-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
          <h4>Armeria — Equipaggiamento & Munizioni</h4>
          ${this.game.economy.getRepPriceBadge()}
        </div>
      </div>
      <div class="ui-grid">
        ${items.map(w => {
          const owned = s.ownedWeapons.includes(w.id);
          const p = this.game.economy.getRepAdjustedPrice(owned ? w.ammoPrice : w.price);
          const canBuy = totalFunds >= p;
          return `
            <div class="ui-card">
              <h4>${w.name}</h4>
              <p class="mono">Munizioni: ${s.ammo[w.id] || 0}</p>
              ${!owned
                ? `<button class="ui-btn" data-buy-w="${w.id}" data-price="${p}" ${canBuy ? '' : 'disabled'}>${canBuy ? `Acquista Arma — €${p}` : `Fondi insufficienti (€${p})`}</button>`
                : `<button class="ui-btn secondary" data-buy-ammo="${w.id}" data-price="${p}" data-amt="${w.ammoAdd}" ${canBuy ? '' : 'disabled'}>${canBuy ? `Ricarica +${w.ammoAdd} colpi — €${p}` : `Fondi insufficienti (€${p})`}</button>`
              }
            </div>
          `;
        }).join('')}
        <div class="ui-card">
          <h4>Giubbotto Antiproiettile</h4>
          <p>Armatura attuale: <strong>${s.armor}%</strong>.</p>
          <button class="ui-btn success" id="buy-armor" ${canArmor ? '' : 'disabled'}>${armorFull ? 'Armatura già al 100%' : `Acquista Giubbotto — €${armorPrice}`}</button>
        </div>
      </div>
    `;
    this.openModal('Armeria — Armi, Munizioni & Giubbotto', html, (body) => {
      const guard = () => {
        const now = performance.now();
        if (now - this._lastBuyTs < 350) return false;
        this._lastBuyTs = now;
        return true;
      };
      body.querySelectorAll('[data-buy-w]').forEach(btn => {
        btn.onclick = () => {
          if (!guard()) return;
          const id = btn.getAttribute('data-buy-w');
          const price = Number(btn.getAttribute('data-price'));
          const res = this.game.economy.payFlexible(price, `Armeria ${WEAPON_META[id]?.name || id}`);
          if (res.ok) {
            if (!s.ownedWeapons.includes(id)) s.ownedWeapons.push(id);
            s.ammo[id] = (s.ammo[id] || 0) + 32;
            this.game.sound.playCashRegister();
            this.showToast(`Acquistata: ${WEAPON_META[id]?.name || id} (${res.via})!`);
            this.game.story?.notifyEvent('gunshop_purchase');
            this.game.syncCloudNow();
            this.openGunShopModal();
          } else this.showToast('Fondi insufficienti.');
        };
      });
      body.querySelectorAll('[data-buy-ammo]').forEach(btn => {
        btn.onclick = () => {
          if (!guard()) return;
          const id = btn.getAttribute('data-buy-ammo');
          const price = Number(btn.getAttribute('data-price'));
          const amt = Number(btn.getAttribute('data-amt'));
          const res = this.game.economy.payFlexible(price, `Munizioni ${WEAPON_META[id]?.name || id}`);
          if (res.ok) {
            s.ammo[id] = (s.ammo[id] || 0) + amt;
            this.game.sound.playCashRegister();
            this.showToast(`+${amt} colpi per ${WEAPON_META[id]?.name || id} (${res.via})!`);
            this.game.syncCloudNow();
            this.openGunShopModal();
          } else this.showToast('Fondi insufficienti.');
        };
      });
      body.querySelector('#buy-armor').onclick = () => {
        if (!guard() || s.armor >= 100) return;
        const res = this.game.economy.payFlexible(armorPrice, 'Giubbotto Antiproiettile');
        if (res.ok) {
          s.armor = 100;
          this.game.sound.playCashRegister();
          this.showToast(`Giubbotto al 100% (${res.via})!`);
          this.game.story?.notifyEvent('gunshop_purchase');
          this.game.syncCloudNow();
          this.openGunShopModal();
        } else this.showToast('Fondi insufficienti.');
      };
    });
  }

  // --- CLOTHING MODAL (#144, #145: swatches, Carta Banca fallback, persist outfitId) ---
  openClothingModal() {
    const curId = this.game.state.outfitId || 'noir';
    const outfits = [
      { id: 'noir', name: 'Completo Noir Metropoli', hex: '#1E293B', price: 80 },
      { id: 'rosso', name: 'Giacca Rosso Corsa', hex: '#DC2626', price: 110 },
      { id: 'medico', name: 'Camice Medico Bianco', hex: '#F8FAFC', price: 90 },
      { id: 'exec', name: 'Abito Blu Executive', hex: '#1D4ED8', price: 140 },
      { id: 'ambra', name: 'Giacca Ambra Street', hex: '#D97706', price: 95 },
      { id: 'colline', name: 'Verde Militare Colline', hex: '#3F6212', price: 85 }
    ];
    const html = `
      <div class="ui-grid">
        ${outfits.map(o => {
          const active = o.id === curId;
          const p = this.game.economy.getRepAdjustedPrice(o.price);
          return `
            <div class="ui-card">
              <div style="display:flex;align-items:center;gap:10px">
                <span class="swatch ${active ? 'active' : ''}" style="background:${o.hex}"></span>
                <h4>${o.name}</h4>
              </div>
              <button class="ui-btn ${active ? 'secondary' : ''}" data-outfit-id="${o.id}" data-outfit="${o.hex}" data-price="${p}" ${active ? 'disabled' : ''}>
                ${active ? 'Indossato' : `Indossa — €${p}`}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;
    this.openModal('Negozio Abbigliamento — Mall Galleria', html, (body) => {
      body.querySelectorAll('[data-outfit]').forEach(btn => {
        btn.onclick = () => {
          const id = btn.getAttribute('data-outfit-id');
          const hex = btn.getAttribute('data-outfit');
          const price = Number(btn.getAttribute('data-price'));
          const res = this.game.economy.payFlexible(price, 'Abbigliamento Mall');
          if (res.ok) {
            this.game.state.outfitId = id;
            this.game.state.outfitColor = hex;
            this.game.playerRig.setShirtColor(hex);
            this.game.sound.playCashRegister();
            this.showToast(`Nuovo look applicato (${res.via})!`);
            this.game.syncCloudNow();
            this.closeModal();
          } else this.showToast('Fondi insufficienti.');
        };
      });
    });
  }

  // --- CLEAN ELEVATOR MODAL (#207) ---
  openElevatorModal(building) {
    const cur = this.game.interiors.activeFloor;
    const floors = [
      { f: 0, code: 'P0', title: 'Hall Principale', sub: 'Reception e uscita su strada' },
      { f: 10, code: 'P10', title: 'Suite Panoramica', sub: 'Soggiorno TV, letto (+8h) e bagno' },
      { f: 20, code: 'P20', title: 'Attico Executive', sub: 'Vetrate 360°, TV e soggiorno di lusso' },
      { f: 30, code: 'T', title: 'Tetto & Eliporto', sub: 'Binocolo panoramico e pista elicotteri' }
    ];
    const html = `
      <div class="ui-card">
        <h4>Ascensore — ${building.name}</h4>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">
          ${floors.map(fl => {
            const isCur = fl.f === cur;
            return `
              <button class="elev-row ${isCur ? 'current' : ''}" data-floor="${fl.f}" ${isCur ? 'disabled' : ''}>
                <div style="text-align:left">
                  <div style="font-weight:700;font-size:13px;color:#f8fafc">[${fl.code}] ${fl.title}</div>
                  <div style="font-size:11px;color:#94a3b8">${fl.sub}</div>
                </div>
                ${isCur ? '<span class="pill green">ATTUALE</span>' : '<span class="pill cyan">VAI →</span>'}
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;
    this.openModal('Pulsantiera Ascensore', html, (body) => {
      body.querySelectorAll('[data-floor]').forEach(btn => {
        btn.onclick = () => {
          const fl = Number(btn.getAttribute('data-floor'));
          const sp = this.game.interiors.enterBuilding(building, fl);
          this.game.player.x = sp.x;
          this.game.player.y = sp.y;
          this.game.player.z = sp.z;
          this.game.state.elevatorFloor = fl;
          this.game._snapCameraToPlayer();
          this.showToast(`Ascensore arrivato al piano ${fl === 30 ? 'T (Tetto)' : 'P' + fl}`);
          this.closeModal();
          this.game.syncCloudNow();
        };
      });
    });
  }

  _setTextDirty(key, el, val) {
    if (!el || this._hudCache[key] === val) return;
    this._hudCache[key] = val;
    el.textContent = val;
  }

  updateHud(dt, dateParts, weatherKey, zoneName, promptText) {
    // 10 Hz throttled HUD DOM updates (#213)
    this._hudAcc += dt;
    if (this._hudAcc >= 0.1) {
      this._hudAcc = 0;
      const s = this.game.state;
      const wMeta = WEATHER_META[weatherKey] || WEATHER_META.SERENO;
      const weatherIcon = getWeatherDisplayIcon(weatherKey, dateParts.hour);

      this._setTextDirty('clock', this.clockEl, dateParts.formatted);
      this._setTextDirty('weather', this.weatherEl, `${weatherIcon} ${wMeta.label}`);
      this._setTextDirty('zone', this.zoneEl, zoneName);

      const hpPct = `${Math.max(0, Math.min(100, Math.round(s.health)))}%`;
      if (this._hudCache.hp !== hpPct) { this._hudCache.hp = hpPct; this.hpFill.style.width = hpPct; }
      const armPct = `${Math.max(0, Math.min(100, Math.round(s.armor)))}%`;
      if (this._hudCache.arm !== armPct) { this._hudCache.arm = armPct; this.armorFill.style.width = armPct; }
      if (this.energyFill) {
        const enPct = `${Math.max(0, Math.min(100, Math.round(s.energy ?? 100)))}%`;
        if (this._hudCache.en !== enPct) { this._hudCache.en = enPct; this.energyFill.style.width = enPct; }
      }
      if (this.oxygenBox && this.oxygenFill) {
        const showOx = this.game.isSwimming || this.game.oxygen < 99;
        this.oxygenBox.style.display = showOx ? 'flex' : 'none';
        if (showOx) this.oxygenFill.style.width = `${Math.max(0, Math.min(100, Math.round(this.game.oxygen)))}%`;
      }

      this._setTextDirty('cash', this.cashEl, `€${Math.floor(s.cashEur).toLocaleString('it-IT')}`);
      this._setTextDirty('bank', this.bankEl, `Banca €${Math.floor(s.bankBalanceEur).toLocaleString('it-IT')}`);

      const repTxt = `REP ${s.reputation >= 0 ? '+' : ''}${s.reputation}`;
      if (this._hudCache.rep !== repTxt) {
        this._hudCache.rep = repTxt;
        this.repEl.textContent = repTxt;
        this.repEl.classList.toggle('rep-pos', s.reputation >= 0);
        this.repEl.classList.toggle('rep-neg', s.reputation < 0);
      }

      this._setTextDirty('wanted', this.wantedEl, '★'.repeat(s.wantedLevel) + '☆'.repeat(5 - s.wantedLevel));

      // Italian weapon names + magazine / reserve ammo (#166)
      const wId = this.game.currentWeaponId;
      const meta = WEAPON_META[wId] || { name: wId, mag: 12 };
      const totalAmmo = s.ammo[wId] || 0;
      const inMag = Math.min(meta.mag, totalAmmo);
      const reserve = Math.max(0, totalAmmo - inMag);
      this._setTextDirty('weapon', this.weaponEl, `${meta.name} ${inMag} / ${reserve}`);

      const wOrder = ['pistol', 'shotgun', 'smg'];
      for (let i = 0; i < this.weaponBtns.length; i++) {
        const btn = this.weaponBtns[i];
        const slotId = wOrder[i];
        const owned = s.ownedWeapons.includes(slotId);
        btn.classList.toggle('is-active', owned && wId === slotId);
        btn.classList.toggle('unowned', !owned);
        const wantLbl = owned ? String(i + 1) : `🔒${i + 1}`;
        if (btn.textContent !== wantLbl) btn.textContent = wantLbl;
      }

      const pv = this.game.playerVehicle;
      if (this.crosshairEl) {
        const showCrosshair = !pv && !this.isModalOpen && !this.game.phone.isOpen && !this.game.isSwimming && !this.game.tourFlight?.active && Boolean(this.game.currentWeaponId);
        this.crosshairEl.style.display = showCrosshair ? 'block' : 'none';
      }

      if (pv) {
        const kmh = Math.round(Math.abs(pv.speed) * 3.6);
        let speedHtml = '';
        if (pv.spec.isAircraft) {
          const alt = pv.altitude || 0;
          const mode = pv.surfaceMode || (pv.airborne ? `VOLO • ALT ${alt}m` : 'PISTA');
          const hpHtml = (pv.hp !== undefined && pv.hp < 100) ? `<span class="speedo-hp">HP ${Math.max(0, Math.round(pv.hp))}%</span>` : '';
          speedHtml = `<span class="speedo-val">✈ ${kmh}</span><span class="speedo-unit">km/h</span><span class="speedo-gear">${pv.airborne ? `ALT ${alt}m` : mode}</span>${hpHtml}`;
        } else if (pv.type === 'boat') {
          speedHtml = `<span class="speedo-val">🚤 ${kmh}</span><span class="speedo-unit">km/h</span><span class="speedo-gear">${pv.nearDock ? 'MOLO' : 'MARE'}</span>`;
        } else {
          const gearLbl = pv.gear === 'R' ? 'R' : `M${pv.gear || 1}`;
          speedHtml = `<span class="speedo-val">${kmh}</span><span class="speedo-unit">km/h</span><span class="speedo-gear">${gearLbl}</span>`;
        }
        if (this._hudCache.speedHtml !== speedHtml) {
          this._hudCache.speedHtml = speedHtml;
          this.speedoEl.innerHTML = speedHtml;
        }
        if (this.sirenBtn) {
          this.sirenBtn.style.display = pv.spec.emergency ? 'flex' : 'none';
          this.sirenBtn.classList.toggle('is-active', Boolean(pv.sirenOn));
        }
        if (this.driftBtn) this.driftBtn.classList.toggle('is-active', Boolean(this.input.jump || pv.isDrifting));
      } else {
        if (this.sirenBtn) { this.sirenBtn.style.display = 'none'; this.sirenBtn.classList.remove('is-active'); }
        if (this.driftBtn) this.driftBtn.classList.remove('is-active');
      }

      if (this.game.world.gpsTarget) {
        const d = Math.round(Math.hypot(this.game.world.gpsTarget.x - this.game.player.x, this.game.world.gpsTarget.z - this.game.player.z));
        this.gpsBanner.style.display = 'block';
        this._setTextDirty('gps', this.gpsBanner, `📍 GPS: ${this.game.world.gpsTarget.name} (${d}m)`);
      } else {
        this.gpsBanner.style.display = 'none';
      }

      if (this.game.activeMission) {
        const m = this.game.activeMission;
        const d = Math.round(Math.hypot(m.x - this.game.player.x, m.z - this.game.player.z));
        const tStr = m.timeLeft !== undefined ? ` • ${Math.max(0, Math.ceil(m.timeLeft))}s` : '';
        this.missionBanner.style.display = 'block';
        this._setTextDirty('mis', this.missionBanner, `🎯 ${m.title} (${d}m${tStr})`);
      } else if (this.game.activities?.activeRace) {
        const ar = this.game.activities.activeRace;
        this.missionBanner.style.display = 'block';
        this._setTextDirty('mis', this.missionBanner, `🏁 ${ar.race.name} • CP ${ar.cpIdx + 1}/${ar.race.checkpoints.length} • ${ar.elapsed.toFixed(1)}s`);
      } else {
        this.missionBanner.style.display = 'none';
      }

      if (promptText && !this.isModalOpen && !this.game.phone.isOpen) {
        this.promptBtn.style.display = 'flex';
        this._setTextDirty('prompt', this.promptLabel, promptText);
      } else {
        this.promptBtn.style.display = 'none';
      }
    }

    // 15 Hz throttled Minimap with rounded-rect clipping (#206, #213)
    this._mapAcc += dt;
    if (this._mapAcc >= 0.066) {
      this._mapAcc = 0;
      this._drawRotatingMinimap();
    }
  }

  _drawRotatingMinimap() {
    const ctx = this.minimapCtx;
    const W = this.minimapCanvas.width;
    const H = this.minimapCanvas.height;
    const cx = W / 2, cy = H / 2;
    const scale = 0.27;

    const px = this.game.player.x;
    const pz = this.game.player.z;
    const yaw = this.game.playerVehicle ? this.game.playerVehicle.heading : this.game.cameraYaw;

    ctx.save();
    // Rounded-rect clipping path (#206)
    const r = 14;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(W - r, 0); ctx.quadraticCurveTo(W, 0, W, r);
    ctx.lineTo(W, H - r); ctx.quadraticCurveTo(W, H, W - r, H);
    ctx.lineTo(r, H); ctx.quadraticCurveTo(0, H, 0, H - r);
    ctx.lineTo(0, r); ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();
    ctx.clip();

    ctx.fillStyle = '#0d3b52';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(yaw);

    if (this._islandPoly && this._islandPoly.length > 2) {
      ctx.beginPath();
      for (let i = 0; i < this._islandPoly.length; i++) {
        const pt = this._islandPoly[i];
        const mx = (pt.x - px) * scale;
        const mz = (pt.z - pz) * scale;
        if (i === 0) ctx.moveTo(mx, mz); else ctx.lineTo(mx, mz);
      }
      ctx.closePath();
      ctx.fillStyle = '#1f2f24';
      ctx.fill();
      ctx.strokeStyle = '#d9c396';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    ctx.fillStyle = '#475569';
    ctx.fillRect((-260 - px) * scale, (580 - pz) * scale, 440 * scale, 38 * scale);

    // All 4 Cities urban grids (Metropoli, Valverde, Pietralta, Lingotto)
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.2;
    for (const c of Object.values(CITY_DEFS)) {
      if (!c || !Array.isArray(c.gridIndices) || c.gridIndices.length === 0) continue;
      const step = c.spacing || 66;
      const halfSpan = c.gridIndices[c.gridIndices.length - 1] * step;
      const minX = c.centerX - halfSpan, maxX = c.centerX + halfSpan;
      const minZ = c.centerZ - halfSpan, maxZ = c.centerZ + halfSpan;
      for (const gi of c.gridIndices) {
        const ax = c.centerX + gi * step;
        ctx.beginPath();
        ctx.moveTo((ax - px) * scale, (minZ - pz) * scale);
        ctx.lineTo((ax - px) * scale, (maxZ - pz) * scale);
        ctx.stroke();

        const az = c.centerZ + gi * step;
        ctx.beginPath();
        ctx.moveTo((minX - px) * scale, (az - pz) * scale);
        ctx.lineTo((maxX - px) * scale, (az - pz) * scale);
        ctx.stroke();
      }
    }

    // Curved scenic roads (Strada Panoramica, Costiera Est, Anello Lingotto)
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2.0;
    for (const cr of CURVED_ROADS) {
      if (!cr.samples || cr.samples.length < 2) continue;
      ctx.beginPath();
      for (let i = 0; i < cr.samples.length; i += 2) {
        const pt = cr.samples[i];
        const mx = (pt.x - px) * scale, mz = (pt.z - pz) * scale;
        if (i === 0) ctx.moveTo(mx, mz); else ctx.lineTo(mx, mz);
      }
      ctx.stroke();
    }

    // All 4 Spline Viaducts (A4 Pietralta, A1 Valverde, A4 Sud Lingotto, Anello Aeroporto)
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3.4;
    for (const vsp of VIADUCT_SPLINES) {
      if (!vsp.samples || vsp.samples.length < 2) continue;
      ctx.beginPath();
      for (let i = 0; i < vsp.samples.length; i += 2) {
        const pt = vsp.samples[i];
        const mx = (pt.x - px) * scale, mz = (pt.z - pz) * scale;
        if (i === 0) ctx.moveTo(mx, mz); else ctx.lineTo(mx, mz);
      }
      ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo((-66 - px) * scale, (330 - pz) * scale); ctx.lineTo((-66 - px) * scale, (545 - pz) * scale); ctx.stroke();

    for (const b of this.game.world.buildings) {
      const rx = (b.entryX - px) * scale;
      const rz = (b.entryZ - pz) * scale;
      if (rx * rx + rz * rz > 9500) continue;
      ctx.fillStyle = b.neonColor || '#38bdf8';
      ctx.fillRect(rx - 2.3, rz - 2.3, 4.6, 4.6);
    }

    for (const v of this.game.vehicles.vehicles) {
      if (v.type !== 'polizia') continue;
      const rx = (v.x - px) * scale;
      const rz = (v.z - pz) * scale;
      ctx.fillStyle = this.game.state.wantedLevel > 0 ? '#ef4444' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(rx, rz, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.game.world.gpsTarget) {
      const tx = (this.game.world.gpsTarget.x - px) * scale;
      const tz = (this.game.world.gpsTarget.z - pz) * scale;
      const dist = Math.hypot(tx, tz);
      const ang = Math.atan2(tz, tx);
      if (dist > 52) {
        ctx.save();
        ctx.translate(Math.cos(ang) * 52, Math.sin(ang) * 52);
        ctx.rotate(ang);
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(7.2, 0); ctx.lineTo(-4.4, -4.8); ctx.lineTo(-2.0, 0); ctx.lineTo(-4.4, 4.8);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(tx, tz, 4.6, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
    }

    ctx.restore();

    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7);
    ctx.lineTo(cx - 5, cy + 5);
    ctx.lineTo(cx + 5, cy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
