import { WEATHER_META, getWeatherDisplayIcon } from './weather.js';
import { sampleIslandCoastPolygon } from './world_flora.js';

export class UiController {
  constructor(game) {
    this.game = game;
    this.isModalOpen = false;
    this.onModalCloseCb = null;
    this.toastTimer = null;
    this.policeRadioTimer = null;
    this.cashDeltaTimer = null;
    this._islandPoly = sampleIslandCoastPolygon(96);

    // Detect touch devices so desktop keyboard badges ([E], [R], [TAB]) stay hidden on Android touchscreens
    const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    if (isTouch) document.body.classList.add('is-touch');

    this.input = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      sprint: false,
      jump: false,
      climb: false,
      descend: false,
      fire: false
    };
    this.sprintToggle = false;
    this.cameraDragDelta = { x: 0, y: 0 };

    // DOM refs
    this.clockEl = document.getElementById('clock-text');
    this.weatherEl = document.getElementById('weather-badge');
    this.zoneEl = document.getElementById('zone-badge');
    this.hpFill = document.getElementById('hp-fill');
    this.armorFill = document.getElementById('armor-fill');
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
    this.toastBox = document.getElementById('toast-box');
    this.crashFadeEl = document.getElementById('crash-fade-overlay');
    this.crashFadeText = document.getElementById('crash-fade-text');
    this.npcDialogBox = document.getElementById('npc-dialogue-box');
    this.npcSpeakerEl = document.getElementById('npc-speaker');
    this.npcLineEl = document.getElementById('npc-line');
    this.npcDialogTimer = null;
    this.promptBtn = document.getElementById('interact-prompt');
    this.promptLabel = document.getElementById('interact-label');

    this.dpadFoot = document.getElementById('dpad-foot');
    this.steerCar = document.getElementById('steer-car');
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

  _bindModalAndPrompt() {
    document.getElementById('btn-close-modal').addEventListener('click', () => this.closeModal());
    this.promptBtn.addEventListener('click', () => {
      this.game.sound.unlock();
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
      if (e.code === 'Digit1') this.game.selectWeaponIndex(0);
      if (e.code === 'Digit2') this.game.selectWeaponIndex(1);
      if (e.code === 'Digit3') this.game.selectWeaponIndex(2);
    });

    window.addEventListener('keyup', (e) => mapKey(e.code, false));

    // Pointer Lock API on canvas click (desktop/tablet mouse support)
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
        this.cameraDragDelta.x += e.movementX * 0.0028;
        this.cameraDragDelta.y += e.movementY * 0.0022;
      }
    });
  }

  _bindNonJoystickTouchControls() {
    // Bind discrete D-pad / Steering Arrows / Pedals with per-pointerId tracking (reliable multi-touch!)
    const activeCleanups = [];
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
      activeCleanups.push(() => { activeIds.clear(); applyKey(false); });
    };

    window.addEventListener('blur', () => {
      for (const fn of activeCleanups) fn();
    });

    document.querySelectorAll('[data-key]').forEach(el => {
      bindHoldKey(el, el.getAttribute('data-key'));
    });

    // Sprint toggle button in center of D-Pad
    const sprintBtn = document.getElementById('btn-sprint-toggle');
    sprintBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.game.sound.unlock();
      this.sprintToggle = !this.sprintToggle;
      this.input.sprint = this.sprintToggle;
      sprintBtn.classList.toggle('active', this.sprintToggle);
    });

    // Dedicated tactile action buttons
    document.getElementById('btn-phone').addEventListener('click', () => {
      this.game.sound.unlock();
      if (this.isModalOpen) this.closeModal();
      this.game.phone.toggle();
    });

    document.querySelectorAll('[data-weapon]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.game.sound.unlock();
        this.game.selectWeaponIndex(Number(btn.getAttribute('data-weapon')));
      });
    });

    document.getElementById('btn-reload').addEventListener('click', () => {
      this.game.sound.unlock();
      this.game.reloadWeapon();
    });

    document.getElementById('btn-interact').addEventListener('click', () => {
      this.game.sound.unlock();
      this.game.handleInteract();
    });

    document.getElementById('btn-car-exit').addEventListener('click', () => {
      this.game.sound.unlock();
      this.game.handleInteract();
    });

    const jetExitBtn = document.getElementById('btn-jet-exit');
    if (jetExitBtn) {
      jetExitBtn.addEventListener('click', () => {
        this.game.sound.unlock();
        this.game.handleInteract();
      });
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

    // Right-half touch-drag camera look zone (no joystick!)
    const lookZone = document.getElementById('camera-look-zone');
    let activeLookId = null;
    let lastX = 0, lastY = 0;
    lookZone.addEventListener('pointerdown', (e) => {
      if (activeLookId !== null) return;
      this.game.sound.unlock();
      activeLookId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      lookZone.setPointerCapture?.(e.pointerId);
    });
    lookZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activeLookId) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      this.cameraDragDelta.x += dx * 0.0058;
      this.cameraDragDelta.y += dy * 0.0044;
    });
    const endLook = (e) => { if (e.pointerId === activeLookId) activeLookId = null; };
    lookZone.addEventListener('pointerup', endLook);
    lookZone.addEventListener('pointercancel', endLook);
  }

  consumeCameraDelta() {
    const dx = this.cameraDragDelta.x;
    const dy = this.cameraDragDelta.y;
    this.cameraDragDelta.x = 0;
    this.cameraDragDelta.y = 0;
    return { dx, dy };
  }

  setDrivingMode(inCar, isAircraft = false) {
    this.dpadFoot.style.display = inCar ? 'none' : 'grid';
    this.steerCar.style.display = inCar ? 'flex' : 'none';
    this.footActions.style.display = inCar ? 'none' : 'flex';
    this.carPedals.style.display = (inCar && !isAircraft) ? 'flex' : 'none';
    if (this.aircraftPedals) this.aircraftPedals.style.display = (inCar && isAircraft) ? 'flex' : 'none';
    this.speedoEl.style.display = inCar ? 'flex' : 'none';
    if (this.crosshairEl) this.crosshairEl.style.display = inCar ? 'none' : 'block';
    if (inCar) this.promptBtn.style.display = 'none';
  }

  openModal(title, html, onMount = null, onClose = null) {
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

  showToast(msg) {
    this.toastBox.textContent = msg;
    this.toastBox.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastBox.classList.remove('show'), 4200);
  }

  showPoliceRadio(msg) {
    if (!this.policeRadioBar) return;
    this.policeRadioBar.textContent = `🚨 ${msg}`;
    this.policeRadioBar.style.display = 'block';
    clearTimeout(this.policeRadioTimer);
    this.policeRadioTimer = setTimeout(() => {
      if (this.policeRadioBar) this.policeRadioBar.style.display = 'none';
    }, 3600);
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

  // Exact 1.5s Hospital Crash Fade (0.4s fade-out, 0.7s black hold, 0.4s fade-in)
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
        setTimeout(() => {
          if (onComplete) onComplete();
        }, 400);
      }, 700);
    }, 400);
  }

  showNpcDialogue(speaker, line) {
    if (!this.npcDialogBox) {
      this.showToast(`${speaker}: "${line}"`);
      return;
    }
    this.npcSpeakerEl.textContent = speaker;
    this.npcLineEl.textContent = `"${line}"`;
    this.npcDialogBox.classList.add('show');
    clearTimeout(this.npcDialogTimer);
    this.npcDialogTimer = setTimeout(() => this.npcDialogBox.classList.remove('show'), 5200);
  }

  // --- SHOP & ELEVATOR MODALS ---
  openGunShopModal() {
    const s = this.game.state;
    const items = [
      { id: 'pistol', name: 'Pistola Semiautomatica 9mm', price: 220, ammoPrice: 45, ammoAdd: 36 },
      { id: 'shotgun', name: 'Fucile a Pompa Tattico', price: 680, ammoPrice: 70, ammoAdd: 16 },
      { id: 'smg', name: 'Mitraglietta Compatta SMG', price: 1150, ammoPrice: 95, ammoAdd: 60 }
    ];
    const html = `
      <div class="ui-grid">
        ${items.map(w => {
          const owned = s.ownedWeapons.includes(w.id);
          return `
            <div class="ui-card">
              <h4>${w.name}</h4>
              <p class="mono">Munizioni possedute: ${s.ammo[w.id] || 0}</p>
              ${!owned
                ? `<button class="ui-btn" data-buy-w="${w.id}" data-price="${w.price}">Acquista Arma — €${w.price}</button>`
                : `<button class="ui-btn secondary" data-buy-ammo="${w.id}" data-price="${w.ammoPrice}" data-amt="${w.ammoAdd}">Ricarica +${w.ammoAdd} colpi — €${w.ammoPrice}</button>`
              }
            </div>
          `;
        }).join('')}
        <div class="ui-card">
          <h4>Giubbotto Antiproiettile</h4>
          <p>Ripristina l'Armatura al 100% (attuale: ${s.armor}%).</p>
          <button class="ui-btn success" id="buy-armor">Acquista Giubbotto — €240</button>
        </div>
      </div>
    `;
    this.openModal('Armeria — Armi, Munizioni & Giubbotto', html, (body) => {
      body.querySelectorAll('[data-buy-w]').forEach(btn => {
        btn.onclick = () => {
          const id = btn.getAttribute('data-buy-w');
          const price = Number(btn.getAttribute('data-price'));
          if (this.game.spendCash(price) || this.game.spendBank(price, `Armeria ${id}`)) {
            if (!s.ownedWeapons.includes(id)) s.ownedWeapons.push(id);
            s.ammo[id] = (s.ammo[id] || 0) + 32;
            this.game.sound.playCashRegister();
            this.showToast(`Acquistata arma: ${id.toUpperCase()}!`);
            this.game.syncCloudNow();
            this.openGunShopModal();
          } else this.showToast('Fondi insufficienti.');
        };
      });
      body.querySelectorAll('[data-buy-ammo]').forEach(btn => {
        btn.onclick = () => {
          const id = btn.getAttribute('data-buy-ammo');
          const price = Number(btn.getAttribute('data-price'));
          const amt = Number(btn.getAttribute('data-amt'));
          if (this.game.spendCash(price) || this.game.spendBank(price, `Munizioni ${id}`)) {
            s.ammo[id] = (s.ammo[id] || 0) + amt;
            this.game.sound.playCashRegister();
            this.showToast(`+${amt} munizioni per ${id.toUpperCase()}!`);
            this.game.syncCloudNow();
            this.openGunShopModal();
          } else this.showToast('Fondi insufficienti.');
        };
      });
      body.querySelector('#buy-armor').onclick = () => {
        if (this.game.spendCash(240) || this.game.spendBank(240, 'Giubbotto Antiproiettile')) {
          s.armor = 100;
          this.game.sound.playCashRegister();
          this.showToast('Giubbotto Antiproiettile equipaggiato (100%)!');
          this.game.syncCloudNow();
          this.openGunShopModal();
        } else this.showToast('Servono €240.');
      };
    });
  }

  openClothingModal() {
    const outfits = [
      { name: 'Completo Noir Metropoli', hex: '#1E293B', price: 80 },
      { name: 'Giacca Rosso Corsa', hex: '#DC2626', price: 110 },
      { name: 'Camice Medico Bianco', hex: '#F8FAFC', price: 90 },
      { name: 'Abito Blu Executive', hex: '#1D4ED8', price: 140 },
      { name: 'Giacca Ambra Street', hex: '#D97706', price: 95 },
      { name: 'Verde Militare Colline', hex: '#3F6212', price: 85 }
    ];
    const html = `
      <div class="ui-grid">
        ${outfits.map(o => `
          <div class="ui-card">
            <div style="height:22px;border-radius:6px;background:${o.hex};border:1px solid rgba(255,255,255,0.2)"></div>
            <h4>${o.name}</h4>
            <button class="ui-btn" data-outfit="${o.hex}" data-price="${o.price}">Indossa — €${o.price}</button>
          </div>
        `).join('')}
      </div>
    `;
    this.openModal('Negozio Abbigliamento — Mall Galleria', html, (body) => {
      body.querySelectorAll('[data-outfit]').forEach(btn => {
        btn.onclick = () => {
          const hex = btn.getAttribute('data-outfit');
          const price = Number(btn.getAttribute('data-price'));
          if (this.game.spendCash(price) || this.game.spendBank(price, 'Abbigliamento Mall')) {
            this.game.state.outfitColor = hex;
            this.game.playerRig.setShirtColor(hex);
            this.game.sound.playCashRegister();
            this.showToast('Nuovo look applicato!');
            this.game.syncCloudNow();
            this.closeModal();
          } else this.showToast('Fondi insufficienti.');
        };
      });
    });
  }

  openElevatorModal(building) {
    const cur = this.game.interiors.activeFloor;
    const floors = [
      { f: 0, code: 'P0', label: 'Hall / Uscita su Strada' },
      { f: 10, code: 'P10', label: 'Appartamento / Suite (Letto per dormire +8h)' },
      { f: 20, code: 'P20', label: 'Attico Panoramico (Vetrate reali su città e meteo)' },
      { f: 30, code: 'T', label: 'Tetto Panoramico & Eliporto' }
    ];
    const html = `
      <div class="ui-card">
        <h4>Ascensore 3D — ${building.name}</h4>
        <p>Seleziona il piano di destinazione sulla pulsantiera:</p>
        <div class="ui-grid">
          ${floors.map(fl => `
            <button class="ui-btn ${fl.f === cur ? 'secondary' : ''}" data-floor="${fl.f}" ${fl.f === cur ? 'disabled' : ''}>
              [${fl.code}] ${fl.label}
            </button>
          `).join('')}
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
          this.showToast(`Ascensore arrivato al piano ${fl === 30 ? 'T (Tetto)' : 'P' + fl}`);
          this.closeModal();
          this.game.syncCloudNow();
        };
      });
    });
  }

  updateHud(dateParts, weatherKey, zoneName, promptText) {
    const s = this.game.state;
    const wMeta = WEATHER_META[weatherKey] || WEATHER_META.SERENO;
    const weatherIcon = getWeatherDisplayIcon(weatherKey, dateParts.hour);

    this.clockEl.textContent = dateParts.formatted;
    this.weatherEl.textContent = `${weatherIcon} ${wMeta.label}`;
    this.zoneEl.textContent = zoneName;
    this.hpFill.style.width = `${Math.max(0, Math.min(100, s.health))}%`;
    this.armorFill.style.width = `${Math.max(0, Math.min(100, s.armor))}%`;
    this.cashEl.textContent = `€${Math.floor(s.cashEur).toLocaleString('it-IT')}`;
    this.bankEl.textContent = `Banca €${Math.floor(s.bankBalanceEur).toLocaleString('it-IT')}`;
    this.repEl.textContent = `REP ${s.reputation}`;
    this.wantedEl.textContent = '★'.repeat(s.wantedLevel) + '☆'.repeat(5 - s.wantedLevel);

    const wId = this.game.currentWeaponId;
    const wNames = { pistol: 'Pistola', shotgun: 'Fucile Pompa', smg: 'SMG' };
    this.weaponEl.textContent = `${wNames[wId] || wId} ${s.ammo[wId] || 0}`;

    // Visible active & unowned states on weapon slots [1, 2, 3]
    const wOrder = ['pistol', 'shotgun', 'smg'];
    for (let i = 0; i < this.weaponBtns.length; i++) {
      const btn = this.weaponBtns[i];
      const slotId = wOrder[i];
      const owned = s.ownedWeapons.includes(slotId);
      btn.classList.toggle('is-active', owned && wId === slotId);
      btn.classList.toggle('unowned', !owned);
    }

    const pv = this.game.playerVehicle;
    if (this.crosshairEl) {
      const showCrosshair = !pv && !this.isModalOpen && !this.game.phone.isOpen && Boolean(this.game.currentWeaponId);
      this.crosshairEl.style.display = showCrosshair ? 'block' : 'none';
    }

    if (pv) {
      const kmh = Math.round(Math.abs(pv.speed) * 3.6);
      if (pv.spec.isAircraft) {
        const alt = pv.altitude || 0;
        const onRunway = pv.z >= 565 && pv.z <= 634 && pv.x >= -295 && pv.x <= 215;
        const mode = pv.airborne ? `VOLO • ALT ${alt}m` : (onRunway ? 'PISTA' : 'STRADA');
        const hpHtml = (pv.hp !== undefined && pv.hp < 100) ? `<span class="speedo-hp">HP ${Math.max(0, Math.round(pv.hp))}%</span>` : '';
        this.speedoEl.innerHTML = `<span class="speedo-val">✈ ${kmh}</span><span class="speedo-unit">km/h</span><span class="speedo-gear">${mode}</span>${hpHtml}`;
      } else {
        const gearLbl = pv.gear === 'R' ? 'R' : `M${pv.gear || 1}`;
        this.speedoEl.innerHTML = `<span class="speedo-val">${kmh}</span><span class="speedo-unit">km/h</span><span class="speedo-gear">${gearLbl}</span>`;
      }
      if (this.sirenBtn) {
        this.sirenBtn.style.display = pv.spec.emergency ? 'flex' : 'none';
        this.sirenBtn.classList.toggle('is-active', Boolean(pv.sirenOn));
      }
      if (this.driftBtn) this.driftBtn.classList.toggle('is-active', Boolean(this.input.jump || pv.isDrifting));
    } else {
      if (this.sirenBtn) {
        this.sirenBtn.style.display = 'none';
        this.sirenBtn.classList.remove('is-active');
      }
      if (this.driftBtn) this.driftBtn.classList.remove('is-active');
    }

    if (this.game.world.gpsTarget) {
      const d = Math.round(Math.hypot(this.game.world.gpsTarget.x - this.game.player.x, this.game.world.gpsTarget.z - this.game.player.z));
      this.gpsBanner.style.display = 'block';
      this.gpsBanner.textContent = `📍 GPS: ${this.game.world.gpsTarget.name} (${d}m)`;
    } else {
      this.gpsBanner.style.display = 'none';
    }

    if (this.game.activeMission) {
      const m = this.game.activeMission;
      const d = Math.round(Math.hypot(m.x - this.game.player.x, m.z - this.game.player.z));
      this.missionBanner.style.display = 'block';
      this.missionBanner.textContent = `🎯 ${m.title} (${d}m)`;
    } else {
      this.missionBanner.style.display = 'none';
    }

    if (promptText && !this.game.playerVehicle && !this.isModalOpen && !this.game.phone.isOpen) {
      this.promptBtn.style.display = 'flex';
      this.promptLabel.textContent = promptText;
    } else {
      this.promptBtn.style.display = 'none';
    }

    this._drawRotatingMinimap();
  }

  _drawRotatingMinimap() {
    const ctx = this.minimapCtx;
    const W = this.minimapCanvas.width;
    const H = this.minimapCanvas.height;
    const cx = W / 2, cy = H / 2;
    const scale = 0.28; // world meters -> pixels

    const px = this.game.player.x;
    const pz = this.game.player.z;
    // Heading-up rotation aligned with vehicle heading while driving, camera yaw on foot
    const yaw = this.game.playerVehicle ? this.game.playerVehicle.heading : this.game.cameraYaw;

    // 360° Mediterranean Ocean background
    ctx.fillStyle = '#0d3b52';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(yaw);

    // Draw exact organic Mediterranean Island landmass polygon with warm sand shoreline
    if (this._islandPoly && this._islandPoly.length > 2) {
      ctx.beginPath();
      for (let i = 0; i < this._islandPoly.length; i++) {
        const pt = this._islandPoly[i];
        const mx = (pt.x - px) * scale;
        const mz = (pt.z - pz) * scale;
        if (i === 0) ctx.moveTo(mx, mz);
        else ctx.lineTo(mx, mz);
      }
      ctx.closePath();
      ctx.fillStyle = '#1f2f24';
      ctx.fill();
      ctx.strokeStyle = '#d9c396';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    // Draw Coastal Airport Runway
    ctx.fillStyle = '#475569';
    ctx.fillRect((-260 - px) * scale, (580 - pz) * scale, 440 * scale, 38 * scale);

    // Draw Expanded Metropoli 10x10 grid
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.6;
    for (let i = -5; i <= 5; i++) {
      const p = i * 66;
      ctx.beginPath();
      ctx.moveTo((p - px) * scale, (-335 - pz) * scale);
      ctx.lineTo((p - px) * scale, (335 - pz) * scale);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo((-335 - px) * scale, (p - pz) * scale);
      ctx.lineTo((335 - px) * scale, (p - pz) * scale);
      ctx.stroke();
    }
    // High Mountain Viaducts & Airport Highway in amber
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo((0 - px) * scale, (-335 - pz) * scale);
    ctx.lineTo((0 - px) * scale, (-880 - pz) * scale);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo((335 - px) * scale, (0 - pz) * scale);
    ctx.lineTo((940 - px) * scale, (0 - pz) * scale);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo((-66 - px) * scale, (335 - pz) * scale);
    ctx.lineTo((-66 - px) * scale, (545 - pz) * scale);
    ctx.stroke();

    // Enterable landmark dots
    for (const b of this.game.world.buildings) {
      const rx = (b.entryX - px) * scale;
      const rz = (b.entryZ - pz) * scale;
      if (rx * rx + rz * rz > 9500) continue;
      ctx.fillStyle = b.neonColor || '#38bdf8';
      ctx.fillRect(rx - 2.5, rz - 2.5, 5, 5);
    }

    // Police vehicles blinking red/blue
    for (const v of this.game.vehicles.vehicles) {
      if (v.type !== 'polizia') continue;
      const rx = (v.x - px) * scale;
      const rz = (v.z - pz) * scale;
      ctx.fillStyle = this.game.state.wantedLevel > 0 ? '#ef4444' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(rx, rz, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // GPS target beacon (on-radar target ring OR crisp directional perimeter arrow when off-radar)
    if (this.game.world.gpsTarget) {
      const tx = (this.game.world.gpsTarget.x - px) * scale;
      const tz = (this.game.world.gpsTarget.z - pz) * scale;
      const dist = Math.hypot(tx, tz);
      const ang = Math.atan2(tz, tx);
      if (dist > 54) {
        ctx.save();
        ctx.translate(Math.cos(ang) * 54, Math.sin(ang) * 54);
        ctx.rotate(ang);
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(7.5, 0);
        ctx.lineTo(-4.5, -5.2);
        ctx.lineTo(-2.2, 0);
        ctx.lineTo(-4.5, 5.2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(tx, tz, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();

    // Player center heading arrow
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7);
    ctx.lineTo(cx - 5, cy + 5);
    ctx.lineTo(cx + 5, cy + 5);
    ctx.closePath();
    ctx.fill();
  }
}
