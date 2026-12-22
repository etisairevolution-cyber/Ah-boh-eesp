import { computePayroll, evaluateLeaveReason, PROPERTIES_CATALOG } from './economy_jobs.js';
import { WEATHER_STATES, WEATHER_META } from './weather.js';
import { RACES_CATALOG } from './activities.js';
import { STORY_CHAPTERS, STORY_MISSIONS, STORY_CHARACTERS } from './story.js';

// MetroPhone OS (#140, #153-#156, #185, #186):
// - GPS city filter chips + live 1.0s distance refresh while open
// - Lavoro & Contratti
// - Immobiliare & Garage (summon owned vehicles/boats/aircraft)
// - Banca Mobile (+€100 / -€100 quick actions)
// - Servizi, Gare & Crime
// - Meteo & Previsioni (+ Blocca Meteo toggle)
// - Statistiche (km, velMax, rapine, lavori, 20 collezionabili, record gare)

export class SmartphoneController {
  constructor(game) {
    this.game = game;
    this.isOpen = false;
    this.activeTab = 'gps';
    this.gpsFilter = 'Tutti';
    this.selectedStoryChapter = null;
    this._liveTimer = 0;

    this.overlay = document.getElementById('phone-overlay');
    this.tabsEl = document.getElementById('phone-tabs');
    this.bodyEl = document.getElementById('phone-body');
    this.clockEl = document.getElementById('phone-clock');

    document.getElementById('btn-close-phone').addEventListener('click', () => this.close());
  }

  toggle() {
    if (this.isOpen) this.close(); else this.open();
  }

  open(tab = null) {
    if (tab) this.activeTab = tab;
    this.isOpen = true;
    this.game.ui.releaseAllTouchInputs?.();
    this.overlay.classList.add('open');
    this.game.sound.playPhoneClick();
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.render();
  }

  close() {
    this.isOpen = false;
    this.overlay.classList.remove('open');
    this.game.sound.playPhoneClick();
  }

  tickLiveRefresh(dt) {
    if (!this.isOpen) return;
    this._liveTimer += dt;
    if (this._liveTimer >= 1.0) {
      this._liveTimer = 0;
      const parts = this.game.weather.getDateParts();
      this.clockEl.textContent = parts.formatted;
      if (this.activeTab === 'gps') {
        const px = this.game.player.x;
        const pz = this.game.player.z;
        this.bodyEl.querySelectorAll('[data-gps-dist]').forEach(el => {
          const tx = Number(el.getAttribute('data-tx'));
          const tz = Number(el.getAttribute('data-tz'));
          const city = el.getAttribute('data-city');
          el.textContent = `${city} • ${Math.round(Math.hypot(tx - px, tz - pz))}m`;
        });
      }
    }
  }

  render() {
    const parts = this.game.weather.getDateParts();
    this.clockEl.textContent = parts.formatted;

    const tabs = [
      { id: 'story', label: '⭐ Storia' },
      { id: 'gps', label: '🗺 GPS' },
      { id: 'garage', label: '🏠 Casa & Garage' },
      { id: 'work', label: '💼 Lavoro' },
      { id: 'bank', label: '💶 Banca' },
      { id: 'services', label: '🚕 Servizi & Gare' },
      { id: 'weather', label: '🌦 Meteo' },
      { id: 'stats', label: '📊 Statistiche' }
    ];

    this.tabsEl.innerHTML = tabs.map(t =>
      `<button class="phone-tab ${t.id === this.activeTab ? 'active' : ''}" data-tab="${t.id}">${t.label}</button>`
    ).join('');
    this.tabsEl.querySelectorAll('.phone-tab').forEach(btn => {
      btn.onclick = () => {
        this.activeTab = btn.getAttribute('data-tab');
        this.game.sound.playPhoneClick();
        this.render();
      };
    });

    if (this.activeTab === 'story') this._renderStory();
    else if (this.activeTab === 'gps') this._renderGps();
    else if (this.activeTab === 'garage') this._renderHomesAndGarage();
    else if (this.activeTab === 'work') this._renderWork();
    else if (this.activeTab === 'bank') this._renderBank();
    else if (this.activeTab === 'services') this._renderServices();
    else if (this.activeTab === 'weather') this._renderWeather();
    else if (this.activeTab === 'stats') this._renderStats();
  }

  _renderStory() {
    const story = this.game.story;
    const st = story?.st || this.game.state.story || {};
    const pct = story ? story.getProgressPercent() : 0;
    const curM = story ? story.getCurrentMission() : null;
    const completed = st.completedMissions || [];
    const met = st.metCharacters || [];
    const activeChapter = curM ? curM.chapter : (st.currentChapter || 6);
    if (this.selectedStoryChapter == null) {
      this.selectedStoryChapter = activeChapter;
    }
    const selCh = STORY_CHAPTERS.find(c => c.id === this.selectedStoryChapter) || STORY_CHAPTERS[0];

    const endingBadge = st.endingUnlocked === 'king_of_vault'
      ? '<span class="pill green">👑 Finale Completato: Leggenda di Faro e Metropoli</span>'
      : '<span class="pill red">Banda di Faro • Ricerca Compagni (2026)</span>';

    const prologueBadge = st.prologueCompleted
      ? '<span class="pill cyan">❄ Prologo Faro 2016: Completato</span>'
      : '<span class="pill">❄ Prologo Faro 2016: Disponibile</span>';

    this.bodyEl.innerHTML = `
      <div class="ui-card" style="border-color:rgba(245,158,11,0.6)">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
          <h4>⭐ Campagna Criminale "La Banda di Faro"</h4>
          <span class="mono" style="font-size:13px;font-weight:800;color:#f59e0b">${pct}% (${completed.length}/${STORY_MISSIONS.length})</span>
        </div>
        <div style="width:100%;height:8px;border-radius:99px;background:rgba(255,255,255,0.12);overflow:hidden;margin:4px 0">
          <div style="width:${pct}%;height:100%;background:linear-gradient(90deg,#f59e0b,#ef4444,#38bdf8)"></div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin:2px 0">
          ${endingBadge}
          ${prologueBadge}
          ${st.flightLicense ? '<span class="pill green">✈ Brevetto di Volo</span>' : ''}
        </div>
        <button class="ui-btn secondary" id="story-btn-replay-faro" style="margin-top:4px;border-color:rgba(56,189,248,0.75);color:#bae6fd">
          ❄ Rigioca Prologo: Il Colpo di Natale a Faro (23 Dic 2016)
        </button>
        ${curM ? `
          <div style="background:#0b1220;padding:9px 11px;border-radius:10px;border:1px solid rgba(245,158,11,0.45);margin-top:4px">
            <div style="font-size:11px;color:#f59e0b;font-weight:800">MISSIONE ATTIVA • CAP.${curM.chapter}/6 • ${curM.id} ${curM.title}</div>
            <div style="font-size:12px;color:#f8fafc;margin-top:3px">${curM.summary}</div>
            <div style="font-size:11px;color:#94a3b8;margin-top:3px">Ricompensa: <strong style="color:#4ade80">+€${(curM.rewardCash || 0).toLocaleString('it-IT')}</strong></div>
          </div>
        ` : `
          <div style="background:#0b1220;padding:9px 11px;border-radius:10px;border:1px solid rgba(34,197,94,0.45);margin-top:4px">
            <div style="font-size:12px;color:#86efac;font-weight:800">Tutte le 90 missioni completate! La Banda di Faro domina Metropoli. Modalità Libera attiva.</div>
          </div>
        `}
        <div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:6px">
          ${curM ? '<button class="ui-btn secondary" id="story-btn-gps">📍 Imposta GPS Obiettivo</button>' : ''}
          ${curM && !st.freeRoamPause ? '<button class="ui-btn" id="story-btn-skip">⏭ Salta Missione</button>' : ''}
          ${!st.endingUnlocked ? `<button class="ui-btn ${st.freeRoamPause ? 'success' : 'secondary'}" id="story-btn-freeroam">${st.freeRoamPause ? '▶ Riprendi Campagna Storia' : '⏸ Esplorazione Libera (Pausa)'}</button>` : ''}
          ${curM ? '<button class="ui-btn danger" id="story-btn-retry">🔄 Riprova Missione</button>' : ''}
        </div>
      </div>

      <div class="ui-card">
        <h4>📖 Diario Capitoli (6 Capitoli • 15 Missioni ciascuno • 90 Totali)</h4>
        <div style="display:flex;gap:5px;flex-wrap:wrap;margin:4px 0">
          ${STORY_CHAPTERS.map(ch => {
            const doneCount = ch.missions.filter(id => completed.includes(id)).length;
            const isSel = ch.id === selCh.id;
            return `<button class="ui-btn ${isSel ? '' : 'secondary'}" data-story-ch="${ch.id}" style="min-height:36px;padding:4px 9px;font-size:11px">Cap.${ch.id} (${doneCount}/${ch.missions.length})</button>`;
          }).join('')}
        </div>
        <div style="margin-top:4px;padding:9px 10px;border-radius:10px;background:#0b1220;border:1px solid rgba(148,163,184,0.22)">
          <div style="font-size:12.5px;font-weight:800;color:#38bdf8">${selCh.title}</div>
          <div style="font-size:11px;color:#f59e0b;margin-top:2px">📍 ${selCh.area} • ${selCh.subtitle || ''}</div>
          <div style="margin-top:6px;display:flex;flex-direction:column;gap:5px">
            ${selCh.missions.map(mId => {
              const m = STORY_MISSIONS.find(x => x.id === mId);
              if (!m) return '';
              const isDone = completed.includes(m.id);
              const isAct = curM && curM.id === m.id;
              const icon = isDone ? '✓' : (isAct ? '▶' : '•');
              const col = isDone ? '#4ade80' : (isAct ? '#f59e0b' : '#94a3b8');
              return `<div style="font-size:11.5px;line-height:1.35;color:${col};padding:4px 6px;border-radius:7px;background:${isAct ? 'rgba(245,158,11,0.12)' : 'transparent'}">
                <strong>${icon} ${m.id} ${m.title}</strong>
                <span style="color:#64748b;font-size:10.5px"> (+€${(m.rewardCash || 0).toLocaleString('it-IT')})</span><br/>
                <span style="color:#cbd5e1">${m.summary}</span>
              </div>`;
            }).join('')}
          </div>
        </div>
      </div>

      <div class="ui-card">
        <h4>🎭 Banda di Faro &amp; Protagonisti (${met.length}/${STORY_CHARACTERS.length})</h4>
        <div class="ui-grid" style="margin-top:4px">
          ${STORY_CHARACTERS.map(c => {
            const seen = met.includes(c.id) || (c.reunionChapter && activeChapter >= c.reunionChapter && !curM?.id?.startsWith('M1.1'));
            const isFaroCrew = ['dante_moretti', 'viktor_rinaldi', 'sonia_greco'].includes(c.id);
            const badgeText = seen
              ? (isFaroCrew ? '✓ Riunito (Banda Faro)' : '✓ Incontrato')
              : (isFaroCrew ? `Disperso dal 2016 (Cap.${c.reunionChapter})` : `Cap.${c.reunionChapter || 1}`);
            return `
              <div class="ui-card" style="background:#0b1220;border-color:${seen ? c.accent : 'rgba(148,163,184,0.22)'}">
                <span class="pill ${seen ? 'green' : ''}">${badgeText}</span>
                <h4 style="color:${c.accent}">${c.name}</h4>
                <p><strong style="color:#e2e8f0">${c.role}</strong><br/>📍 ${c.location}</p>
                <p style="margin-top:3px">${seen ? c.bio : 'Avanza nei capitoli per riunire la vecchia squadra del Colpo di Natale a Faro.'}</p>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    const replayBtn = this.bodyEl.querySelector('#story-btn-replay-faro');
    if (replayBtn) {
      replayBtn.onclick = () => {
        this.close();
        this.game.faroPrologue?.start(true);
      };
    }

    this.bodyEl.querySelectorAll('[data-story-ch]').forEach(btn => {
      btn.onclick = () => {
        this.selectedStoryChapter = Number(btn.getAttribute('data-story-ch')) || 1;
        this.game.sound.playPhoneClick();
        this.render();
      };
    });

    const gpsBtn = this.bodyEl.querySelector('#story-btn-gps');
    if (gpsBtn) gpsBtn.onclick = () => { story?.setGpsToCurrentObjective(true); this.close(); };

    const freeBtn = this.bodyEl.querySelector('#story-btn-freeroam');
    if (freeBtn) freeBtn.onclick = () => { story?.toggleFreeRoam(); this.render(); };

    const retryBtn = this.bodyEl.querySelector('#story-btn-retry');
    if (retryBtn) retryBtn.onclick = () => { story?.retryCurrentMission(); this.close(); };

    const skipBtn = this.bodyEl.querySelector('#story-btn-skip');
    if (skipBtn) {
      skipBtn.onclick = () => {
        story?.skipCurrentMission();
        const nextCur = story?.getCurrentMission();
        if (nextCur) this.selectedStoryChapter = nextCur.chapter;
        this.render();
      };
    }
  }

  _renderGps() {
    const px = this.game.player.x;
    const pz = this.game.player.z;
    const allPlaces = [
      ...this.game.world.buildings.map(b => ({
        name: b.name,
        city: b.city || 'Metropoli',
        x: b.entryX,
        z: b.entryZ
      })),
      { name: 'Hangar Aperto & 4 Velivoli', city: 'Costa/Aeroporto', x: -195, z: 495 },
      { name: 'Lido Valverde & Pontile Barche', city: 'Valverde', x: -46, z: -1042 },
      { name: 'Faro Costiero & Scogliera', city: 'Costa/Aeroporto', x: 635, z: 525 },
      { name: 'Viadotto A4 (2+2 Corsie)', city: 'Pietralta', x: 585, z: 0 },
      { name: 'Viadotto A4 Sud (verso Lingotto)', city: 'Lingotto', x: -560, z: 235 },
      { name: 'Piazza della Moneta — Lingotto', city: 'Lingotto', x: -860, z: 264 }
    ];

    const filters = ['Tutti', 'Metropoli', 'Valverde', 'Pietralta', 'Lingotto', 'Costa/Aeroporto'];
    const matchesFilter = (p) => {
      if (this.gpsFilter === 'Tutti') return true;
      if (this.gpsFilter === 'Costa/Aeroporto') return p.city.includes('Costa') || p.city.includes('Aeroporto');
      return p.city.toLowerCase().includes(this.gpsFilter.toLowerCase());
    };
    const filtered = allPlaces.filter(matchesFilter);

    this.bodyEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
        <div style="display:flex;gap:5px;flex-wrap:wrap">
          ${filters.map(f => `<button class="phone-tab ${f === this.gpsFilter ? 'active' : ''}" data-gps-flt="${f}">${f}</button>`).join('')}
        </div>
        <button class="ui-btn danger" style="min-height:36px;padding:4px 10px;font-size:11px" id="gps-clear">Cancella GPS</button>
      </div>
      <div class="ui-grid">
        ${filtered.map((p, idx) => {
          const dist = Math.round(Math.hypot(p.x - px, p.z - pz));
          return `
            <div class="ui-card">
              <span class="pill cyan" data-gps-dist="1" data-tx="${p.x}" data-tz="${p.z}" data-city="${p.city}">${p.city} • ${dist}m</span>
              <h4>${p.name}</h4>
              <button class="ui-btn secondary" data-gps-idx="${idx}">Imposta Percorso GPS</button>
            </div>
          `;
        }).join('')}
      </div>
    `;

    this.bodyEl.querySelectorAll('[data-gps-flt]').forEach(btn => {
      btn.onclick = () => {
        this.gpsFilter = btn.getAttribute('data-gps-flt');
        this._renderGps();
      };
    });
    this.bodyEl.querySelector('#gps-clear').onclick = () => {
      this.game.world.setGpsTarget(null);
      this.game.ui.showToast('Percorso GPS rimosso.');
      this.close();
    };
    this.bodyEl.querySelectorAll('[data-gps-idx]').forEach(btn => {
      btn.onclick = () => {
        const p = filtered[Number(btn.getAttribute('data-gps-idx'))];
        this.game.setGpsTarget(p.x, p.z, p.name);
        this.close();
      };
    });
  }

  _renderHomesAndGarage() {
    const s = this.game.state;
    const ownedProps = s.ownedProperties || ['starter_studio_periferia'];
    const garage = s.garageVehicles || [];

    this.bodyEl.innerHTML = `
      <div class="ui-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
          <h4>🏠 Le Tue Case (${ownedProps.length}/${PROPERTIES_CATALOG.length})</h4>
          <button class="ui-btn secondary" id="open-realestate" style="min-height:36px;padding:4px 10px;font-size:11px">Agenzia Immobiliare</button>
        </div>
        <div class="ui-grid" style="margin-top:6px">
          ${PROPERTIES_CATALOG.filter(p => ownedProps.includes(p.id)).map(p => `
            <div class="ui-card" style="background:#0b1220">
              <span class="pill green">${p.city}</span>
              <h4>${p.name}</h4>
              <button class="ui-btn secondary" data-prop-gps="${p.id}">GPS Casa</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="ui-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
          <h4>🚗 Garage Personale (${garage.length} mezzi)</h4>
          <div style="display:flex;gap:6px">
            <button class="ui-btn secondary" id="open-dealer" style="min-height:36px;padding:4px 9px;font-size:11px">Auto & Moto</button>
            <button class="ui-btn secondary" id="open-nautic" style="min-height:36px;padding:4px 9px;font-size:11px">Nautica & Volo</button>
          </div>
        </div>
        ${garage.length === 0
          ? '<p style="margin-top:6px">Nessun mezzo acquistato ancora. Visita la Concessionaria o Nautica Valverde!</p>'
          : `<div class="ui-grid" style="margin-top:6px">
              ${garage.map((g, i) => `
                <div class="ui-card" style="background:#0b1220">
                  <h4>${g.name}</h4>
                  <button class="ui-btn success" data-summon="${i}">Richiama Mezzo</button>
                </div>
              `).join('')}
            </div>`
        }
      </div>
    `;

    this.bodyEl.querySelector('#open-realestate').onclick = () => { this.close(); this.game.economy.openRealEstateModal(); };
    this.bodyEl.querySelector('#open-dealer').onclick = () => { this.close(); this.game.economy.openDealershipModal(); };
    this.bodyEl.querySelector('#open-nautic').onclick = () => { this.close(); this.game.economy.openNauticalModal(); };
    this.bodyEl.querySelectorAll('[data-prop-gps]').forEach(btn => {
      btn.onclick = () => {
        const p = PROPERTIES_CATALOG.find(x => x.id === btn.getAttribute('data-prop-gps'));
        if (p) { this.game.setGpsTarget(p.x, p.z, p.name); this.close(); }
      };
    });
    this.bodyEl.querySelectorAll('[data-summon]').forEach(btn => {
      btn.onclick = () => {
        const g = garage[Number(btn.getAttribute('data-summon'))];
        if (g) { this.game.summonGarageVehicle(g); this.close(); }
      };
    });
  }

  _renderWork() {
    const s = this.game.state;
    const pay = s.jobId ? computePayroll(s.jobId, s.devSalaryBonus) : null;

    if (!pay) {
      this.bodyEl.innerHTML = `
        <div class="ui-card">
          <h4>Nessun Lavoro Attivo</h4>
          <p>REP: <strong>${s.reputation}</strong> | Crediti Università: <strong>${s.studentCredits} CFU</strong></p>
          <p>Visita un ufficio <strong>Trova Lavoro</strong> oppure la <strong>Scuola / Università</strong> per l'esame di Medicina o Insegnante.</p>
          <button class="ui-btn" id="gps-jobs">Imposta GPS su Trova Lavoro</button>
        </div>
      `;
      this.bodyEl.querySelector('#gps-jobs').onclick = () => {
        const b = this.game.world.buildings.find(x => x.id === 'metro_jobs');
        if (b) this.game.setGpsTarget(b.entryX, b.entryZ, b.name);
        this.close();
      };
      return;
    }

    this.bodyEl.innerHTML = `
      <div class="ui-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap">
          <h4>${pay.job.title}</h4>
          <span class="pill ${s.jobDaysLeft <= 5 ? 'red' : 'green'}">Rinnovo tra ${s.jobDaysLeft} gg</span>
        </div>
        <p>REP: <strong>${s.reputation}</strong> • Richiami: <strong>${s.jobWarnings}/3</strong> • Ferie: <strong>${s.onLeaveDays} gg</strong></p>
        <div class="mono" style="background:#0b1220;padding:9px;border-radius:10px;font-size:12px">
          Lordo Mese: <strong>€${pay.monthlyGross}</strong> • Trattenute (-10%): <span style="color:#fca5a5">-€${pay.totalDeductionsMonthly}</span><br/>
          <strong style="color:#22c55e">NETTO: €${pay.netMonthly}/mese (€${pay.dailyNet}/giorno)</strong>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="ui-btn success" id="btn-renew">Rinnova Contratto (+30gg)</button>
          <button class="ui-btn danger" id="btn-resign">Dimettiti</button>
        </div>
      </div>

      <div class="ui-card">
        <h4>Richiedi Ferie (HR)</h4>
        <select class="ui-select" id="leave-reason">
          <option value="malattia">Malattia certificata (Valido)</option>
          <option value="famiglia">Motivi familiari urgenti (Valido)</option>
          <option value="riposo">Ferie programmate / riposo (Valido)</option>
          <option value="visita_medica">Visita medica specialistica (Valido)</option>
          <option value="invalido">Non ho voglia oggi (Non valido)</option>
        </select>
        <input class="ui-input" id="leave-note" placeholder="Nota opzionale..." />
        <button class="ui-btn secondary" id="btn-req-leave">Invia Richiesta Ferie</button>
      </div>
    `;

    this.bodyEl.querySelector('#btn-renew').onclick = () => {
      s.jobDaysLeft = 30;
      this.game.sound.playCashRegister();
      this.game.ui.showToast('Contratto rinnovato per 30 giorni!');
      this.game.syncCloudNow();
      this.render();
    };
    this.bodyEl.querySelector('#btn-resign').onclick = () => {
      const old = s.jobSpecialty;
      s.jobId = ''; s.jobSpecialty = ''; s.jobDaysLeft = 0; s.jobWarnings = 0; s.onLeaveDays = 0;
      this.game.ui.showToast(`Dimesso da: ${old}`);
      this.game.syncCloudNow();
      this.render();
    };
    this.bodyEl.querySelector('#btn-req-leave').onclick = () => {
      const key = this.bodyEl.querySelector('#leave-reason').value;
      const note = this.bodyEl.querySelector('#leave-note').value;
      const res = evaluateLeaveReason(key, note);
      if (res.approved) s.onLeaveDays += res.days;
      else {
        s.jobWarnings += 1;
        s.reputation = Math.max(-100, s.reputation - 3);
        if (s.jobWarnings >= 3) {
          s.jobId = ''; s.jobSpecialty = ''; s.jobDaysLeft = 0; s.jobWarnings = 0;
          this.game.ui.showToast('LICENZIATO per richiami disciplinari!');
          this.game.syncCloudNow();
          this.render();
          return;
        }
      }
      this.game.ui.showToast(res.msg);
      this.game.syncCloudNow();
      this.render();
    };
  }

  _renderBank() {
    const s = this.game.state;
    this.bodyEl.innerHTML = `
      <div class="ui-card">
        <h4>Banca Mobile — Euro (€)</h4>
        <div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:8px" class="mono">
          <div>Contanti: <strong style="color:#22c55e;font-size:18px">€${s.cashEur.toFixed(0)}</strong></div>
          <div>Conto Banca: <strong style="color:#38bdf8;font-size:18px">€${s.bankBalanceEur.toFixed(0)}</strong></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="ui-btn success" id="mb-dep100">Deposita €100</button>
          <button class="ui-btn secondary" id="mb-wit100">Preleva €100</button>
        </div>
      </div>
      <div class="ui-card">
        <h4>Ultimi Movimenti</h4>
        ${s.transactions.length === 0 ? '<p>Nessun movimento.</p>' : s.transactions.slice(0, 12).map(t => `<div class="mono" style="font-size:11px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.06)">${t}</div>`).join('')}
      </div>
    `;
    this.bodyEl.querySelector('#mb-dep100').onclick = () => {
      if (this.game.spendCash(100)) {
        this.game.addBankMoney(100, 'Deposito Mobile');
        this.game.story?.notifyEvent('bank_deposit', { amount: 100 });
        this.render();
      } else this.game.ui.showToast('Contanti insufficienti.');
    };
    this.bodyEl.querySelector('#mb-wit100').onclick = () => {
      if (s.bankBalanceEur >= 100) { s.bankBalanceEur -= 100; this.game.addCash(100); this.game.logTransaction('-€100 Prelievo Mobile'); this.render(); }
      else this.game.ui.showToast('Saldo bancario insufficiente.');
    };
  }

  _renderServices() {
    const s = this.game.state;
    this.bodyEl.innerHTML = `
      <div class="ui-grid">
        <div class="ui-card">
          <h4>🏁 Gare a Checkpoint dell'Isola</h4>
          <p>Scegli una gara e imposta il GPS sulla partenza:</p>
          <div style="display:flex;flex-direction:column;gap:6px">
            ${RACES_CATALOG.map(r => `<button class="ui-btn secondary" data-race-gps="${r.id}">${r.name} (+€${r.prize})</button>`).join('')}
          </div>
        </div>
        <div class="ui-card">
          <h4>🚕 Taxi Rapido (€45)</h4>
          <p>Viaggio rapido istantaneo verso città, aeroporto e Lido:</p>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="ui-btn secondary" data-taxi="metro">Metropoli</button>
            <button class="ui-btn secondary" data-taxi="airport">✈ Aeroporto</button>
            <button class="ui-btn secondary" data-taxi="valverde">Valverde</button>
            <button class="ui-btn secondary" data-taxi="lido">🏖 Lido</button>
            <button class="ui-btn secondary" data-taxi="pietralta">Pietralta</button>
          </div>
        </div>
        <div class="ui-card">
          <h4>🔧 Chiama Meccanico (€150)</h4>
          <p>Consegna subito una GT Sportiva vicino a te.</p>
          <button class="ui-btn" id="svc-mech">Consegna Auto (€150)</button>
        </div>
        <div class="ui-card" style="border-color:rgba(239,68,68,0.5)">
          <h4>🕶 Contatto Corrotto (€500)</h4>
          <p>Azzera subito le stelle Wanted (${s.wantedLevel} ★ attuali).</p>
          <button class="ui-btn danger" id="svc-bribe">Azzera Wanted (€500)</button>
        </div>
      </div>
    `;

    this.bodyEl.querySelectorAll('[data-race-gps]').forEach(btn => {
      btn.onclick = () => {
        const r = RACES_CATALOG.find(x => x.id === btn.getAttribute('data-race-gps'));
        if (r) { this.game.setGpsTarget(r.startX, r.startZ, `Partenza ${r.name}`); this.close(); }
      };
    });

    this.bodyEl.querySelector('#svc-mech').onclick = () => {
      const res = this.game.economy.payFlexible(150, 'Servizio Meccanico');
      if (res.ok) {
        this.game.vehicles.spawnVehicle('sportiva', this.game.player.x + 5, this.game.player.z + 5, this.game.player.yaw, false, 0xf59e0b);
        this.game.ui.showToast(`GT Sportiva consegnata (${res.via})!`);
        this.close();
      } else this.game.ui.showToast('Servono €150.');
    };

    this.bodyEl.querySelectorAll('[data-taxi]').forEach(btn => {
      btn.onclick = () => {
        const res = this.game.economy.payFlexible(45, 'Taxi Interurbano');
        if (res.ok) {
          const dest = btn.getAttribute('data-taxi');
          if (this.game.interiors.isIndoors()) this.game.interiors.clearInterior();
          this.game.playerVehicle = null;
          this.game.ui.setDrivingMode(false, false);
          if (dest === 'metro') { this.game.player.x = 0; this.game.player.z = 14; }
          if (dest === 'airport') { this.game.player.x = -148; this.game.player.z = 495; }
          if (dest === 'valverde') { this.game.player.x = 0; this.game.player.z = -855; }
          if (dest === 'lido') { this.game.player.x = -16; this.game.player.z = -975; }
          if (dest === 'pietralta') { this.game.player.x = 922; this.game.player.z = 0; }
          this.game.player.y = this.game.world.getSurfaceHeight(this.game.player.x, this.game.player.z);
          this.game._snapCameraToPlayer();
          this.game.weather.advanceMinutes(25);
          this.game.ui.showToast(`Arrivato in Taxi (${res.via})!`);
          this.close();
        } else this.game.ui.showToast('Servono €45 per il Taxi.');
      };
    });

    this.bodyEl.querySelector('#svc-bribe').onclick = () => {
      if (s.wantedLevel === 0) { this.game.ui.showToast('Non sei ricercato.'); return; }
      const res = this.game.economy.payFlexible(500, 'Contatto Riservato');
      if (res.ok) {
        s.wantedLevel = 0;
        this.game.ui.showToast(`Wanted azzerato (${res.via})!`);
        this.game.syncCloudNow();
        this.close();
      } else this.game.ui.showToast('Servono €500!');
    };
  }

  _renderWeather() {
    const parts = this.game.weather.getDateParts();
    const cur = this.game.weather.weather;
    const fc = this.game.weather.getForecast ? this.game.weather.getForecast() : { next: 'NUVOLOSO', minutesUntil: 20 };
    const locked = Boolean(this.game.weather.weatherLocked);

    this.bodyEl.innerHTML = `
      <div class="ui-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
          <h4>Meteo & Previsioni Isola</h4>
          <button class="ui-btn ${locked ? '' : 'secondary'}" id="btn-lock-w" style="min-height:36px;padding:4px 10px;font-size:11px">
            ${locked ? '🔒 Meteo Bloccato' : '🔓 Blocca Meteo'}
          </button>
        </div>
        <p class="mono">Ora: <strong>${parts.formatted}</strong> • Attuale: <strong>${WEATHER_META[cur].icon} ${cur}</strong></p>
        <p style="font-size:12px;color:#38bdf8">Previsione prossima: <strong>${WEATHER_META[fc.next]?.icon || '⛅'} ${fc.next}</strong> ${locked ? '(in pausa)' : `(tra ~${fc.minutesUntil}m)`}</p>
        <div style="display:flex;gap:7px;flex-wrap:wrap">
          ${WEATHER_STATES.map(st => `<button class="ui-btn ${st === cur ? '' : 'secondary'}" data-w="${st}">${WEATHER_META[st].icon} ${st}</button>`).join('')}
        </div>
      </div>
      <div class="ui-card">
        <h4>Orario Rapido</h4>
        <div style="display:flex;gap:7px;flex-wrap:wrap">
          <button class="ui-btn secondary" data-h="6.5">🌅 Alba</button>
          <button class="ui-btn secondary" data-h="12.5">☀ Giorno</button>
          <button class="ui-btn secondary" data-h="18.8">🌇 Tramonto</button>
          <button class="ui-btn secondary" data-h="22.5">🌙 Notte</button>
          <button class="ui-btn" id="btn-next-day">⏭ +1 Giorno</button>
        </div>
      </div>
    `;
    this.bodyEl.querySelector('#btn-lock-w').onclick = () => {
      this.game.weather.setWeatherLocked(!locked);
      this.render();
    };
    this.bodyEl.querySelectorAll('[data-w]').forEach(btn => {
      btn.onclick = () => {
        const w = btn.getAttribute('data-w');
        this.game.weather.setWeather(w);
        this.game.state.weatherState = w;
        this.render();
      };
    });
    this.bodyEl.querySelectorAll('[data-h]').forEach(btn => {
      btn.onclick = () => { this.game.weather.setHourOfDay(Number(btn.getAttribute('data-h'))); this.render(); };
    });
    this.bodyEl.querySelector('#btn-next-day').onclick = () => { this.game.weather.advanceMinutes(1440); this.render(); };
  }

  _renderStats() {
    const s = this.game.state;
    const st = s.stats || {};
    const coll = (s.collectiblesFound || []).length;
    const rec = s.raceRecords || {};
    this.bodyEl.innerHTML = `
      <div class="ui-grid">
        <div class="ui-card">
          <h4>📊 Statistiche Giocatore</h4>
          <div class="mono" style="font-size:12px;line-height:1.7">
            Distanza percorsa: <strong>${(st.kmPercorsi || 0).toFixed(2)} km</strong><br/>
            Velocità massima: <strong>${st.velMax || 0} km/h</strong><br/>
            Lavori completati: <strong>${st.lavoriCompletati || 0}</strong><br/>
            Rapine eseguite: <strong>${st.rapine || 0}</strong><br/>
            Pazienti curati: <strong>${s.patientsTreated || 0}</strong><br/>
            Collezionabili: <strong style="color:#facc15">${coll} / 20</strong>
          </div>
        </div>
        <div class="ui-card">
          <h4>🏆 Record Gare a Checkpoint</h4>
          <div class="mono" style="font-size:12px;line-height:1.7">
            ${RACES_CATALOG.map(r => `${r.name}: <strong>${rec[r.id] ? rec[r.id] + 's' : 'Nessun record'}</strong>`).join('<br/>')}
          </div>
        </div>
      </div>
    `;
  }
}
