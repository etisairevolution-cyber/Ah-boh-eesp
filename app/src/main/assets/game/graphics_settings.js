// Live Graphics, Audio & Controls Settings, 120 FPS Presets (Bassa / Media / Alta), Auto-Quality & FPS Counter
// Persisted in localStorage ('nv_graphics_settings')

const STORAGE_KEY = 'nv_graphics_settings';

export const GRAPHICS_PRESETS = {
  low: {
    preset: 'low',
    pixelRatio: 0.75,
    bloomEnabled: false,
    shadowMode: 'off',       // 'off' | 'base' | 'high'
    viewDistance: 300,
    maxTraffic: 10,
    maxNpcs: 14,
    seaDetail: 'static'      // 'static' | 'waves' | 'foam'
  },
  medium: {
    preset: 'medium',
    pixelRatio: 1.0,
    bloomEnabled: false,
    shadowMode: 'off',
    viewDistance: 450,
    maxTraffic: 18,
    maxNpcs: 24,
    seaDetail: 'waves'
  },
  high: {
    preset: 'high',
    pixelRatio: 1.0,         // Crisp 1.0x default to hold 90–120 FPS on 120Hz displays (1.25x/1.5x selectable!)
    bloomEnabled: true,
    shadowMode: 'base',      // Optional 1024 shadow map on High preset only
    viewDistance: 620,
    maxTraffic: 26,
    maxNpcs: 34,
    seaDetail: 'foam'
  }
};

export const CONTROL_DEFAULTS = {
  showFps: false,
  autoQuality: true,
  volSfx: 0.85,
  volAmbient: 0.70,
  camSensitivity: 1.0,
  invertFlightPitch: false,
  hapticsEnabled: true,
  ttsVoiceEnabled: true
};

export function loadGraphicsSettings() {
  const defaults = { ...GRAPHICS_PRESETS.medium, ...CONTROL_DEFAULTS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

export function saveGraphicsSettings(settings) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors in restricted WebViews
  }
}

export class GraphicsSettingsManager {
  constructor() {
    this.settings = loadGraphicsSettings();
    this.fpsFrames = 0;
    this.fpsAccum = 0;
    this.currentFps = 60;
    this.lowFpsTimer = 0;
    this.autoCooldown = 8.0;
    this.modalEl = null;
    this.fpsBadgeEl = null;
    this.isOpen = false;
    this._onCloseResume = null;
  }

  applyToGame(game) {
    if (!game) return;
    const s = this.settings;

    // 1. Resolution / PixelRatio (clamped to device DPR, default 1.0x for smooth 120Hz)
    const dpr = Math.min(window.devicePixelRatio || 1, 2.0);
    const targetPr = Math.min(dpr, Math.max(0.65, Number(s.pixelRatio) || 1.0));
    const w = Math.max(2, window.innerWidth || 1280);
    const h = Math.max(2, window.innerHeight || 720);

    if (game.renderer) {
      game.renderer.setPixelRatio(targetPr);
      game.renderer.setSize(w, h, false);
    }
    if (game.composer) {
      game.composer.setPixelRatio(targetPr);
      game.composer.setSize(w, h);
    }

    // 2. Half-Resolution Bloom Pass (huge GPU savings for 120 FPS!)
    if (game.bloomPass) {
      game.bloomPass.enabled = Boolean(s.bloomEnabled);
      if (typeof game.bloomPass.setSize === 'function') {
        game.bloomPass.setSize(Math.max(2, Math.floor(w * 0.5)), Math.max(2, Math.floor(h * 0.5)));
      }
    }

    // 3. Shadows ('off' | 'base' | 'high')
    if (game.renderer && game.weather && game.weather.sunLight) {
      const sun = game.weather.sunLight;
      if (s.shadowMode === 'off') {
        game.renderer.shadowMap.enabled = false;
        sun.castShadow = false;
      } else {
        game.renderer.shadowMap.enabled = true;
        sun.castShadow = true;
        const mapSize = s.shadowMode === 'high' ? 2048 : 1024;
        if (sun.shadow.mapSize.width !== mapSize) {
          sun.shadow.mapSize.set(mapSize, mapSize);
          if (sun.shadow.map) {
            sun.shadow.map.dispose();
            sun.shadow.map = null;
          }
        }
      }
      game.renderer.shadowMap.needsUpdate = true;
    }

    // 4. Visual Horizon Distance (keep camera.far >= 2600 so SkyDome/Sun/Stars never clip!)
    const viewDist = Math.max(240, Math.min(750, Number(s.viewDistance) || 450));
    if (game.camera && game.camera.far < 2400) {
      game.camera.far = 2600;
      game.camera.updateProjectionMatrix();
    }
    if (game.weather) {
      game.weather.viewDistanceCap = viewDist;
    }

    // 5. Traffic Density & NPC Pedestrians
    if (game.vehicles && typeof game.vehicles.setMaxTraffic === 'function') {
      game.vehicles.setMaxTraffic(s.maxTraffic || 18);
    }
    game.maxNpcs = Math.max(8, Math.min(44, Number(s.maxNpcs) || 24));

    // 6. Sea / Coast Detail ('static' | 'waves' | 'foam')
    if (game.world && game.world.coastAnim) {
      game.world.coastAnim.seaDetail = s.seaDetail || 'waves';
      if (game.world.coastAnim.foamMesh) {
        game.world.coastAnim.foamMesh.visible = s.seaDetail === 'foam';
      }
    }

    // 7. Audio Volumes (SFX vs Ambient) & Controls
    if (game.sound && typeof game.sound.setVolumes === 'function') {
      game.sound.setVolumes(
        typeof s.volSfx === 'number' ? s.volSfx : 0.85,
        typeof s.volAmbient === 'number' ? s.volAmbient : 0.70
      );
    }
    if (game.ui) {
      game.ui.camSensitivity = Math.max(0.5, Math.min(2.0, Number(s.camSensitivity) || 1.0));
      game.ui.hapticsEnabled = s.hapticsEnabled !== false;
    }
    game.invertFlightPitch = Boolean(s.invertFlightPitch);
    game.ttsVoiceEnabled = s.ttsVoiceEnabled !== false;

    // 8. FPS Counter Badge
    if (!this.fpsBadgeEl) {
      this.fpsBadgeEl = document.getElementById('fps-badge');
    }
    if (this.fpsBadgeEl) {
      this.fpsBadgeEl.classList.toggle('hidden', !s.showFps);
    }

    saveGraphicsSettings(s);
  }

  tickFps(dt, game) {
    if (dt <= 0 || dt > 0.5) return;
    this.fpsFrames++;
    this.fpsAccum += dt;

    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsFrames = 0;
      this.fpsAccum = 0;

      if (!this.fpsBadgeEl) this.fpsBadgeEl = document.getElementById('fps-badge');
      if (this.fpsBadgeEl && this.settings.showFps) {
        this.fpsBadgeEl.textContent = `${this.currentFps} FPS`;
        this.fpsBadgeEl.style.color = this.currentFps < 25 ? '#f87171' : (this.currentFps < 50 ? '#facc15' : '#4ade80');
      }
    }

    if (!this.settings.autoQuality) {
      this.lowFpsTimer = 0;
      return;
    }
    if (this.autoCooldown > 0) {
      this.autoCooldown -= dt;
      return;
    }
    if (this.currentFps < 25 && !this.isOpen) {
      this.lowFpsTimer += dt;
      if (this.lowFpsTimer >= 3.0) {
        this.lowFpsTimer = 0;
        this.autoCooldown = 12.0;
        this._stepDownQuality(game);
      }
    } else {
      this.lowFpsTimer = Math.max(0, this.lowFpsTimer - dt * 1.5);
    }
  }

  _stepDownQuality(game) {
    const s = this.settings;
    let changed = false;
    let reason = '';

    if (s.preset === 'high' || s.pixelRatio > 1.05 || s.shadowMode === 'high') {
      Object.assign(s, GRAPHICS_PRESETS.medium);
      changed = true;
      reason = 'Qualità adattata a Media per fluidità';
    } else if (s.bloomEnabled || s.shadowMode !== 'off' || s.pixelRatio > 0.8) {
      Object.assign(s, GRAPHICS_PRESETS.low);
      changed = true;
      reason = 'Qualità adattata a Bassa per fluidità';
    }

    if (changed) {
      this.applyToGame(game);
      if (game && game.ui && typeof game.ui.showToast === 'function') {
        game.ui.showToast(reason);
      }
    }
  }

  openModal(game, onClose = null) {
    this._onCloseResume = onClose;
    this._activeGame = game;
    this.isOpen = true;
    this._ensureModalDom(game);
    this._syncControlsToState();
    this._refreshDiagnostics(game);
    this.modalEl.classList.remove('hidden');
  }

  _buildDiagnosticsLine(game) {
    const fps = this.currentFps || 0;
    const info = game?.renderer?.info?.render;
    const calls = info ? info.calls : 0;
    const tris = info ? info.triangles : 0;
    const preset = this.settings.preset || 'medium';
    const weather = game?.weather?.weather || 'SERENO';
    const zone = game?.getCurrentZoneLabel ? game.getCurrentZoneLabel() : 'Metropoli';
    const px = Math.round(game?.player?.x || 0);
    const py = Math.round(game?.player?.y || 0);
    const pz = Math.round(game?.player?.z || 0);
    return `FPS:${fps} | calls:${calls} | tris:${tris} | preset:${preset} | weather:${weather} | zone:${zone} | pos:(${px},${py},${pz})`;
  }

  _refreshDiagnostics(game) {
    if (!this.modalEl) return;
    const lineEl = this.modalEl.querySelector('#gfx-diag-line');
    if (lineEl) lineEl.textContent = this._buildDiagnosticsLine(game || this._activeGame);
  }

  closeModal() {
    this.isOpen = false;
    if (this.modalEl) this.modalEl.classList.add('hidden');
    if (typeof this._onCloseResume === 'function') {
      const cb = this._onCloseResume;
      this._onCloseResume = null;
      cb();
    }
  }

  _ensureModalDom(game) {
    if (this.modalEl) return;
    const overlay = document.createElement('div');
    overlay.id = 'graphics-modal-overlay';
    overlay.className = 'modal-overlay hidden';
    overlay.style.zIndex = '65';
    overlay.innerHTML = `
      <div class="modal-card" style="max-width:460px; width:94%; max-height:88vh; overflow-y:auto; padding:18px 20px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
          <div style="font-size:16px; font-weight:800; color:#f8fafc;">Impostazioni Grafica, Audio e Comandi</div>
          <button id="gfx-close-x" class="hud-btn" style="min-height:40px; min-width:40px; padding:4px 10px;">✕</button>
        </div>

        <div style="font-size:11px; color:#94a3b8; font-weight:700; text-transform:uppercase; margin-bottom:6px;">Preset Grafica (Target 120 FPS)</div>
        <div style="display:flex; gap:8px; margin-bottom:14px;">
          <button id="gfx-preset-low" class="gfx-chip" data-preset="low">Bassa</button>
          <button id="gfx-preset-medium" class="gfx-chip" data-preset="medium">Media</button>
          <button id="gfx-preset-high" class="gfx-chip" data-preset="high">Alta</button>
        </div>

        <div class="gfx-row">
          <span>Risoluzione</span>
          <select id="gfx-pixelratio" class="gfx-select">
            <option value="0.75">0.75x (120 FPS Max)</option>
            <option value="1">1.0x (Consigliata)</option>
            <option value="1.25">1.25x (Nitida)</option>
            <option value="1.5">1.5x (Ultra)</option>
          </select>
        </div>

        <div class="gfx-row">
          <span>Bloom / Bagliore</span>
          <input id="gfx-bloom" type="checkbox" class="gfx-toggle" />
        </div>

        <div class="gfx-row">
          <span>Ombre Sole</span>
          <select id="gfx-shadows" class="gfx-select">
            <option value="off">Spente</option>
            <option value="base">Base (1024)</option>
            <option value="high">Alte (2048)</option>
          </select>
        </div>

        <div class="gfx-row">
          <span>Distanza visiva (<span id="gfx-dist-val">450</span>m)</span>
          <input id="gfx-dist" type="range" min="300" max="650" step="25" style="width:140px;" />
        </div>

        <div class="gfx-row">
          <span>Densità traffico (<span id="gfx-traffic-val">18</span>)</span>
          <input id="gfx-traffic" type="range" min="8" max="28" step="2" style="width:140px;" />
        </div>

        <div class="gfx-row">
          <span>Pedoni (<span id="gfx-npcs-val">24</span>)</span>
          <input id="gfx-npcs" type="range" min="10" max="40" step="2" style="width:140px;" />
        </div>

        <div class="gfx-row">
          <span>Dettaglio Mare</span>
          <select id="gfx-sea" class="gfx-select">
            <option value="static">Statico</option>
            <option value="waves">Onde morbide</option>
            <option value="foam">Onde + Schiuma</option>
          </select>
        </div>

        <div style="font-size:11px; color:#38bdf8; font-weight:700; text-transform:uppercase; margin:12px 0 4px;">Audio, Voce e Comandi</div>

        <div class="gfx-row">
          <span>Volume Effetti SFX (<span id="gfx-sfx-val">85</span>%)</span>
          <input id="gfx-sfx" type="range" min="0" max="100" step="5" style="width:140px;" />
        </div>

        <div class="gfx-row">
          <span>Volume Ambiente/Radio (<span id="gfx-amb-val">70</span>%)</span>
          <input id="gfx-amb" type="range" min="0" max="100" step="5" style="width:140px;" />
        </div>

        <div class="gfx-row">
          <span>Sensibilità camera (<span id="gfx-sens-val">1.0</span>x)</span>
          <input id="gfx-sens" type="range" min="0.5" max="2.0" step="0.1" style="width:140px;" />
        </div>

        <div class="gfx-row">
          <span>Inverti beccheggio volo</span>
          <input id="gfx-invflight" type="checkbox" class="gfx-toggle" />
        </div>

        <div class="gfx-row">
          <span>Voce italiana (Tour e NPC)</span>
          <input id="gfx-tts" type="checkbox" class="gfx-toggle" />
        </div>

        <div class="gfx-row">
          <span>Vibrazione aptica urti</span>
          <input id="gfx-haptics" type="checkbox" class="gfx-toggle" />
        </div>

        <div class="gfx-row">
          <span>Mostra contatore FPS</span>
          <input id="gfx-showfps" type="checkbox" class="gfx-toggle" />
        </div>

        <div class="gfx-row">
          <span>Qualità automatica (&lt;25 FPS)</span>
          <input id="gfx-autoq" type="checkbox" class="gfx-toggle" />
        </div>

        <div style="margin-top:12px; padding:10px; border-radius:10px; background:rgba(15,23,42,0.85); border:1px solid rgba(148,163,184,0.22);">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <span style="font-size:10px; font-weight:700; color:#38bdf8; text-transform:uppercase;">Diagnostica Live</span>
            <button id="gfx-diag-copy" class="hud-btn" style="min-height:30px; padding:2px 10px; font-size:11px;">Copia</button>
          </div>
          <div id="gfx-diag-line" style="font-family:monospace; font-size:11px; color:#cbd5e1; word-break:break-all; user-select:all;">FPS:60</div>
        </div>

        <div style="margin-top:14px; display:flex; justify-content:flex-end;">
          <button id="gfx-save-close" class="hud-btn primary" style="min-height:44px; padding:0 22px; font-weight:800;">Applica e Chiudi</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    this.modalEl = overlay;

    const applyUpdate = () => {
      this.applyToGame(game);
      this._syncControlsToState();
    };

    for (const key of ['low', 'medium', 'high']) {
      overlay.querySelector(`#gfx-preset-${key}`).addEventListener('click', () => {
        Object.assign(this.settings, GRAPHICS_PRESETS[key]);
        applyUpdate();
      });
    }

    overlay.querySelector('#gfx-pixelratio').addEventListener('change', (e) => {
      this.settings.pixelRatio = parseFloat(e.target.value);
      this.settings.preset = 'custom';
      applyUpdate();
    });
    overlay.querySelector('#gfx-bloom').addEventListener('change', (e) => {
      this.settings.bloomEnabled = e.target.checked;
      this.settings.preset = 'custom';
      applyUpdate();
    });
    overlay.querySelector('#gfx-shadows').addEventListener('change', (e) => {
      this.settings.shadowMode = e.target.value;
      this.settings.preset = 'custom';
      applyUpdate();
    });
    overlay.querySelector('#gfx-dist').addEventListener('input', (e) => {
      this.settings.viewDistance = parseInt(e.target.value, 10);
      this.settings.preset = 'custom';
      applyUpdate();
    });
    overlay.querySelector('#gfx-traffic').addEventListener('input', (e) => {
      this.settings.maxTraffic = parseInt(e.target.value, 10);
      this.settings.preset = 'custom';
      applyUpdate();
    });
    overlay.querySelector('#gfx-npcs').addEventListener('input', (e) => {
      this.settings.maxNpcs = parseInt(e.target.value, 10);
      this.settings.preset = 'custom';
      applyUpdate();
    });
    overlay.querySelector('#gfx-sea').addEventListener('change', (e) => {
      this.settings.seaDetail = e.target.value;
      this.settings.preset = 'custom';
      applyUpdate();
    });
    overlay.querySelector('#gfx-sfx').addEventListener('input', (e) => {
      this.settings.volSfx = parseInt(e.target.value, 10) / 100;
      applyUpdate();
    });
    overlay.querySelector('#gfx-amb').addEventListener('input', (e) => {
      this.settings.volAmbient = parseInt(e.target.value, 10) / 100;
      applyUpdate();
    });
    overlay.querySelector('#gfx-sens').addEventListener('input', (e) => {
      this.settings.camSensitivity = parseFloat(e.target.value);
      applyUpdate();
    });
    overlay.querySelector('#gfx-invflight').addEventListener('change', (e) => {
      this.settings.invertFlightPitch = e.target.checked;
      applyUpdate();
    });
    overlay.querySelector('#gfx-tts').addEventListener('change', (e) => {
      this.settings.ttsVoiceEnabled = e.target.checked;
      if (!e.target.checked && window.speechSynthesis) {
        try { window.speechSynthesis.cancel(); } catch (_) {}
      }
      applyUpdate();
    });
    overlay.querySelector('#gfx-haptics').addEventListener('change', (e) => {
      this.settings.hapticsEnabled = e.target.checked;
      applyUpdate();
    });
    overlay.querySelector('#gfx-showfps').addEventListener('change', (e) => {
      this.settings.showFps = e.target.checked;
      applyUpdate();
    });
    overlay.querySelector('#gfx-autoq').addEventListener('change', (e) => {
      this.settings.autoQuality = e.target.checked;
      applyUpdate();
    });

    overlay.querySelector('#gfx-diag-copy').addEventListener('click', () => {
      const txt = this._buildDiagnosticsLine(this._activeGame || game);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).catch(() => {});
      }
      if (game?.ui?.showToast) game.ui.showToast('Diagnostica copiata negli appunti!');
    });

    overlay.querySelector('#gfx-diag-copy').addEventListener('click', () => {
      const txt = this._buildDiagnosticsLine(this._activeGame || game);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).catch(() => {});
      }
      if (game?.ui?.showToast) game.ui.showToast('Diagnostica copiata negli appunti!');
    });

    overlay.querySelector('#gfx-close-x').addEventListener('click', () => this.closeModal());
    overlay.querySelector('#gfx-save-close').addEventListener('click', () => this.closeModal());
  }

  _syncControlsToState() {
    if (!this.modalEl) return;
    const s = this.settings;
    for (const key of ['low', 'medium', 'high']) {
      const btn = this.modalEl.querySelector(`#gfx-preset-${key}`);
      if (btn) btn.classList.toggle('active', s.preset === key);
    }
    const setVal = (id, val) => { const el = this.modalEl.querySelector(id); if (el) el.value = String(val); };
    const setTxt = (id, val) => { const el = this.modalEl.querySelector(id); if (el) el.textContent = String(val); };
    const setChk = (id, val) => { const el = this.modalEl.querySelector(id); if (el) el.checked = Boolean(val); };

    setVal('#gfx-pixelratio', s.pixelRatio);
    setChk('#gfx-bloom', s.bloomEnabled);
    setVal('#gfx-shadows', s.shadowMode || 'base');
    setVal('#gfx-dist', s.viewDistance || 450);
    setTxt('#gfx-dist-val', s.viewDistance || 450);
    setVal('#gfx-traffic', s.maxTraffic || 18);
    setTxt('#gfx-traffic-val', s.maxTraffic || 18);
    setVal('#gfx-npcs', s.maxNpcs || 24);
    setTxt('#gfx-npcs-val', s.maxNpcs || 24);
    setVal('#gfx-sea', s.seaDetail || 'waves');
    setVal('#gfx-sfx', Math.round((s.volSfx ?? 0.85) * 100));
    setTxt('#gfx-sfx-val', Math.round((s.volSfx ?? 0.85) * 100));
    setVal('#gfx-amb', Math.round((s.volAmbient ?? 0.70) * 100));
    setTxt('#gfx-amb-val', Math.round((s.volAmbient ?? 0.70) * 100));
    setVal('#gfx-sens', (s.camSensitivity ?? 1.0).toFixed(1));
    setTxt('#gfx-sens-val', (s.camSensitivity ?? 1.0).toFixed(1));
    setChk('#gfx-invflight', s.invertFlightPitch);
    setChk('#gfx-tts', s.ttsVoiceEnabled !== false);
    setChk('#gfx-haptics', s.hapticsEnabled !== false);
    setChk('#gfx-showfps', s.showFps);
    setChk('#gfx-autoq', s.autoQuality);
  }
}
