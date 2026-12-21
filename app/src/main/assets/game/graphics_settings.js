// Live Graphics Settings, Presets (Bassa / Media / Alta), Auto-Quality Step-Down & FPS Counter
// Default preset: 'medium' with autoQuality: true, persisted in localStorage ('nv_graphics_settings')

const STORAGE_KEY = 'nv_graphics_settings';

export const GRAPHICS_PRESETS = {
  low: {
    preset: 'low',
    pixelRatio: 0.75,
    bloomEnabled: false,
    shadowMode: 'off',       // 'off' | 'base' | 'high'
    viewDistance: 300,
    maxTraffic: 8,
    maxNpcs: 10,
    seaDetail: 'static'      // 'static' | 'waves' | 'foam'
  },
  medium: {
    preset: 'medium',
    pixelRatio: 1.0,
    bloomEnabled: true,
    shadowMode: 'base',
    viewDistance: 450,
    maxTraffic: 16,
    maxNpcs: 20,
    seaDetail: 'waves'
  },
  high: {
    preset: 'high',
    pixelRatio: 1.5,
    bloomEnabled: true,
    shadowMode: 'high',
    viewDistance: 650,
    maxTraffic: 26,
    maxNpcs: 34,
    seaDetail: 'foam'
  }
};

export function loadGraphicsSettings() {
  const defaults = { ...GRAPHICS_PRESETS.medium, showFps: false, autoQuality: true };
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
    this.autoCooldown = 8.0; // Grace period right after boot before evaluating auto-downgrade
    this.modalEl = null;
    this.fpsBadgeEl = null;
    this.isOpen = false;
    this._onCloseResume = null;
  }

  applyToGame(game) {
    if (!game) return;
    const s = this.settings;

    // 1. Resolution / PixelRatio (clamped to device DPR)
    const dpr = Math.min(window.devicePixelRatio || 1, 2.0);
    const targetPr = Math.min(dpr, Math.max(0.65, Number(s.pixelRatio) || 1.0));
    if (game.renderer) {
      game.renderer.setPixelRatio(targetPr);
      game.renderer.setSize(window.innerWidth, window.innerHeight, false);
    }
    if (game.composer) {
      game.composer.setPixelRatio(targetPr);
      game.composer.setSize(window.innerWidth, window.innerHeight);
    }

    // 2. Bloom Post-Processing
    if (game.bloomPass) {
      game.bloomPass.enabled = Boolean(s.bloomEnabled);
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

    // 4. Visual Horizon Distance (via atmospheric fog cap, keeping camera.far = 2600 so SkyDome/Sun/Stars never clip!)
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
      game.vehicles.setMaxTraffic(s.maxTraffic || 16);
    }
    game.maxNpcs = Math.max(6, Math.min(40, Number(s.maxNpcs) || 20));

    // 6. Sea / Coast Detail ('static' | 'waves' | 'foam')
    if (game.world && game.world.coastAnim) {
      game.world.coastAnim.seaDetail = s.seaDetail || 'waves';
      if (game.world.coastAnim.foamBand) {
        game.world.coastAnim.foamBand.visible = s.seaDetail === 'foam';
      }
    }

    // 7. FPS Counter Badge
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
        this.fpsBadgeEl.style.color = this.currentFps < 25 ? '#f87171' : (this.currentFps < 40 ? '#facc15' : '#4ade80');
      }
    }

    // Automatic Quality Step-Down if average FPS stays below 25 for 3.0 continuous seconds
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
    this.isOpen = true;
    this._ensureModalDom(game);
    this._syncControlsToState();
    this.modalEl.classList.remove('hidden');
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
    overlay.style.zIndex = '60';
    overlay.innerHTML = `
      <div class="modal-card" style="max-width:440px; width:92%; max-height:86vh; overflow-y:auto; padding:18px 20px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
          <div style="font-size:16px; font-weight:800; color:#f8fafc;">Impostazioni Grafica</div>
          <button id="gfx-close-x" class="hud-btn" style="min-height:36px; min-width:36px; padding:4px 10px;">✕</button>
        </div>

        <div style="font-size:11px; color:#94a3b8; font-weight:700; text-transform:uppercase; margin-bottom:6px;">Preset Rapido</div>
        <div style="display:flex; gap:8px; margin-bottom:14px;">
          <button id="gfx-preset-low" class="gfx-chip" data-preset="low">Bassa</button>
          <button id="gfx-preset-medium" class="gfx-chip" data-preset="medium">Media</button>
          <button id="gfx-preset-high" class="gfx-chip" data-preset="high">Alta</button>
        </div>

        <div class="gfx-row">
          <span>Risoluzione</span>
          <select id="gfx-pixelratio" class="gfx-select">
            <option value="0.75">0.75x (Fluida)</option>
            <option value="1">1.0x (Standard)</option>
            <option value="1.5">1.5x (Nitida)</option>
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
          <span>Densità traffico (<span id="gfx-traffic-val">16</span>)</span>
          <input id="gfx-traffic" type="range" min="6" max="28" step="2" style="width:140px;" />
        </div>

        <div class="gfx-row">
          <span>Pedoni (<span id="gfx-npcs-val">20</span>)</span>
          <input id="gfx-npcs" type="range" min="8" max="36" step="2" style="width:140px;" />
        </div>

        <div class="gfx-row">
          <span>Dettaglio Mare</span>
          <select id="gfx-sea" class="gfx-select">
            <option value="static">Statico</option>
            <option value="waves">Onde morbide</option>
            <option value="foam">Onde + Schiuma</option>
          </select>
        </div>

        <div class="gfx-row">
          <span>Mostra contatore FPS</span>
          <input id="gfx-showfps" type="checkbox" class="gfx-toggle" />
        </div>

        <div class="gfx-row">
          <span>Qualità automatica (&lt;25 FPS)</span>
          <input id="gfx-autoq" type="checkbox" class="gfx-toggle" />
        </div>

        <div style="margin-top:16px; display:flex; justify-content:flex-end;">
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
    overlay.querySelector('#gfx-showfps').addEventListener('change', (e) => {
      this.settings.showFps = e.target.checked;
      applyUpdate();
    });
    overlay.querySelector('#gfx-autoq').addEventListener('change', (e) => {
      this.settings.autoQuality = e.target.checked;
      applyUpdate();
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
    const pr = this.modalEl.querySelector('#gfx-pixelratio');
    if (pr) pr.value = String(s.pixelRatio);
    const bl = this.modalEl.querySelector('#gfx-bloom');
    if (bl) bl.checked = Boolean(s.bloomEnabled);
    const sh = this.modalEl.querySelector('#gfx-shadows');
    if (sh) sh.value = s.shadowMode || 'base';
    const dist = this.modalEl.querySelector('#gfx-dist');
    const distVal = this.modalEl.querySelector('#gfx-dist-val');
    if (dist) dist.value = String(s.viewDistance || 450);
    if (distVal) distVal.textContent = String(s.viewDistance || 450);
    const tr = this.modalEl.querySelector('#gfx-traffic');
    const trVal = this.modalEl.querySelector('#gfx-traffic-val');
    if (tr) tr.value = String(s.maxTraffic || 16);
    if (trVal) trVal.textContent = String(s.maxTraffic || 16);
    const np = this.modalEl.querySelector('#gfx-npcs');
    const npVal = this.modalEl.querySelector('#gfx-npcs-val');
    if (np) np.value = String(s.maxNpcs || 20);
    if (npVal) npVal.textContent = String(s.maxNpcs || 20);
    const sea = this.modalEl.querySelector('#gfx-sea');
    if (sea) sea.value = s.seaDetail || 'waves';
    const fps = this.modalEl.querySelector('#gfx-showfps');
    if (fps) fps.checked = Boolean(s.showFps);
    const aq = this.modalEl.querySelector('#gfx-autoq');
    if (aq) aq.checked = Boolean(s.autoQuality);
  }
}
