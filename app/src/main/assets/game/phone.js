import { computePayroll, evaluateLeaveReason } from './economy_jobs.js';
import { WEATHER_STATES, WEATHER_META } from './weather.js';

export class SmartphoneController {
  constructor(game) {
    this.game = game;
    this.isOpen = false;
    this.activeTab = 'gps';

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

  render() {
    const parts = this.game.weather.getDateParts();
    this.clockEl.textContent = parts.formatted;

    const tabs = [
      { id: 'gps', label: '🗺 GPS / Mappa' },
      { id: 'work', label: '💼 Lavoro & Contratti' },
      { id: 'bank', label: '💶 Banca Mobile' },
      { id: 'services', label: '🚕 Servizi & Crime' },
      { id: 'weather', label: '🌦 Meteo & Tempo' }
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

    if (this.activeTab === 'gps') this._renderGps();
    else if (this.activeTab === 'work') this._renderWork();
    else if (this.activeTab === 'bank') this._renderBank();
    else if (this.activeTab === 'services') this._renderServices();
    else if (this.activeTab === 'weather') this._renderWeather();
  }

  _renderGps() {
    const px = this.game.player.x;
    const pz = this.game.player.z;
    const places = [
      ...this.game.world.buildings.map(b => ({
        name: b.name,
        city: b.city,
        x: b.entryX,
        z: b.entryZ
      })),
      { name: 'Aeroporto & Pista Jet Costiero', city: 'Costa Sud', x: -175, z: 598 },
      { name: 'Viadotto delle Due Montagne (A4)', city: 'Montagne Est', x: 585, z: 0 },
      { name: 'Città di Valverde (Nord)', city: 'Valverde', x: 0, z: -860 },
      { name: 'Città di Pietralta (Est)', city: 'Pietralta', x: 925, z: 0 }
    ];

    this.bodyEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center">
        <span style="font-size:12px;color:#94a3b8">Imposta un beacon 3D GPS verso qualsiasi edificio o città:</span>
        <button class="ui-btn danger" style="min-height:32px;padding:4px 10px" id="gps-clear">Cancella GPS</button>
      </div>
      <div class="ui-grid">
        ${places.map((p, idx) => {
          const dist = Math.round(Math.hypot(p.x - px, p.z - pz));
          return `
            <div class="ui-card">
              <span class="pill cyan">${p.city} • ${dist}m</span>
              <h4>${p.name}</h4>
              <button class="ui-btn secondary" data-gps-idx="${idx}">Imposta Percorso GPS</button>
            </div>
          `;
        }).join('')}
      </div>
    `;
    this.bodyEl.querySelector('#gps-clear').onclick = () => {
      this.game.world.setGpsTarget(null);
      this.game.ui.showToast('Percorso GPS rimosso.');
      this.close();
    };
    this.bodyEl.querySelectorAll('[data-gps-idx]').forEach(btn => {
      btn.onclick = () => {
        const p = places[Number(btn.getAttribute('data-gps-idx'))];
        this.game.world.setGpsTarget(p);
        this.game.ui.showToast(`GPS impostato su: ${p.name}`);
        this.close();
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
          <p>Reputazione: <strong>${s.reputation}</strong> | Crediti Università: <strong>${s.studentCredits} CFU</strong></p>
          <p>Visita un edificio <strong>Trova Lavoro</strong> (a Metropoli, Valverde o Pietralta) oppure la <strong>Scuola / Università</strong> per l'esame da Insegnante.</p>
          <button class="ui-btn" id="gps-jobs">Imposta GPS su Trova Lavoro</button>
        </div>
      `;
      this.bodyEl.querySelector('#gps-jobs').onclick = () => {
        const b = this.game.world.buildings.find(x => x.id === 'metro_jobs');
        if (b) this.game.world.setGpsTarget({ name: b.name, x: b.entryX, z: b.entryZ });
        this.close();
      };
      return;
    }

    this.bodyEl.innerHTML = `
      <div class="ui-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap">
          <h4>${pay.job.title}</h4>
          <span class="pill ${s.jobDaysLeft <= 5 ? 'red' : 'green'}">Rinnovo contratto tra ${s.jobDaysLeft} gg</span>
        </div>
        <p>Reputazione: <strong>${s.reputation}</strong> • Richiami: <strong>${s.jobWarnings}/3</strong> • Ferie attive: <strong>${s.onLeaveDays} gg</strong></p>
        <div class="mono" style="background:#0b1220;padding:9px;border-radius:10px;font-size:12px">
          Busta Paga Trasparente (€):<br/>
          • Lordo Settimanale: <strong>€${pay.weeklyGross}</strong> | Lordo Mensile: <strong>€${pay.monthlyGross}</strong><br/>
          • Trattenuta Tasse (-5%): <span style="color:#fca5a5">-€${pay.taxMonthly}</span><br/>
          • Trattenuta Contributi (-5%): <span style="color:#fca5a5">-€${pay.contribMonthly}</span><br/>
          • <strong style="color:#22c55e">STIPENDIO NETTO: €${pay.netMonthly}/mese (€${pay.netWeekly}/sett • €${pay.dailyNet}/giorno)</strong>
        </div>
        <p style="font-size:11px;color:#38bdf8">Pazienti curati: ${s.patientsTreated} | Videogiochi lanciati: ${s.devGamesReleased} (Bonus Dev: ${s.devSalaryBonus >= 0 ? '+' : ''}€${s.devSalaryBonus}/sett)</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="ui-btn success" id="btn-renew">Rinnova Contratto Mensile (+30gg)</button>
          <button class="ui-btn danger" id="btn-resign">Dimettiti dal Lavoro</button>
        </div>
      </div>

      <div class="ui-card">
        <h4>Richiedi Ferie (Valutazione Motivo HR)</h4>
        <select class="ui-select" id="leave-reason">
          <option value="malattia">Malattia certificata (Valido)</option>
          <option value="famiglia">Motivi familiari urgenti (Valido)</option>
          <option value="riposo">Ferie programmate / riposo (Valido)</option>
          <option value="visita_medica">Visita medica specialistica (Valido)</option>
          <option value="invalido">Non ho voglia di lavorare oggi (Non valido)</option>
        </select>
        <input class="ui-input" id="leave-note" placeholder="Dettaglio opzionale motivo ferie..." />
        <button class="ui-btn secondary" id="btn-req-leave">Invia Richiesta Ferie</button>
      </div>
    `;

    this.bodyEl.querySelector('#btn-renew').onclick = () => {
      s.jobDaysLeft = 30;
      this.game.sound.playCashRegister();
      this.game.ui.showToast('Contratto mensile rinnovato per altri 30 giorni!');
      this.game.syncCloudNow();
      this.render();
    };
    this.bodyEl.querySelector('#btn-resign').onclick = () => {
      const old = s.jobSpecialty;
      s.jobId = '';
      s.jobSpecialty = '';
      s.jobDaysLeft = 0;
      s.jobWarnings = 0;
      s.onLeaveDays = 0;
      this.game.ui.showToast(`Ti sei dimesso da: ${old}`);
      this.game.syncCloudNow();
      this.render();
    };
    this.bodyEl.querySelector('#btn-req-leave').onclick = () => {
      const key = this.bodyEl.querySelector('#leave-reason').value;
      const note = this.bodyEl.querySelector('#leave-note').value;
      const res = evaluateLeaveReason(key, note);
      if (res.approved) {
        s.onLeaveDays += res.days;
      } else {
        s.jobWarnings += 1;
        s.reputation = Math.max(-100, s.reputation - 3);
        if (s.jobWarnings >= 3) {
          s.jobId = ''; s.jobSpecialty = ''; s.jobDaysLeft = 0; s.jobWarnings = 0;
          this.game.ui.showToast('LICENZIATO per richieste ferie abusive / richiami!');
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
        <div style="display:flex;gap:14px;flex-wrap:wrap" class="mono">
          <div>Contanti: <strong style="color:#22c55e;font-size:18px">€${s.cashEur.toFixed(0)}</strong></div>
          <div>Conto Bancario: <strong style="color:#38bdf8;font-size:18px">€${s.bankBalanceEur.toFixed(0)}</strong></div>
        </div>
      </div>
      <div class="ui-card">
        <h4>Ultimi Movimenti & Stipendi</h4>
        ${s.transactions.length === 0 ? '<p>Nessun movimento registrato.</p>' : s.transactions.slice(0, 14).map(t => `<div class="mono" style="font-size:11px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.06)">${t}</div>`).join('')}
      </div>
    `;
  }

  _renderServices() {
    const s = this.game.state;
    this.bodyEl.innerHTML = `
      <div class="ui-grid">
        <div class="ui-card">
          <h4>🔧 Chiama Meccanico (€150)</h4>
          <p>Consegna subito una GT Sportiva nuova vicino alla tua posizione.</p>
          <button class="ui-btn" id="svc-mech">Consegna Auto (€150)</button>
        </div>
        <div class="ui-card">
          <h4>🚕 Taxi Rapido (€45)</h4>
          <p>Viaggio rapido istantaneo verso città, aeroporto e montagne:</p>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="ui-btn secondary" data-taxi="metro">Metropoli</button>
            <button class="ui-btn secondary" data-taxi="airport">✈ Aeroporto</button>
            <button class="ui-btn secondary" data-taxi="valverde">Valverde</button>
            <button class="ui-btn secondary" data-taxi="pietralta">Pietralta</button>
          </div>
        </div>
        <div class="ui-card" style="border-color:rgba(239,68,68,0.5)">
          <h4>🕶 Contatto Corrotto (€500)</h4>
          <p>Azzera istantaneamente tutte le stelle Wanted (${s.wantedLevel} ★ attuali).</p>
          <button class="ui-btn danger" id="svc-bribe">Azzera Wanted (€500)</button>
        </div>
        <div class="ui-card" style="border-color:rgba(245,158,11,0.5)">
          <h4>💼 Contratto Crime (+€1.200)</h4>
          <p>Recupera un carico clandestino sulle colline o a Valverde (+3 ★ Wanted al ritiro).</p>
          <button class="ui-btn" id="svc-crime">Accetta Missione Crime</button>
        </div>
      </div>
    `;

    this.bodyEl.querySelector('#svc-mech').onclick = () => {
      if (this.game.spendCash(150) || this.game.spendBank(150, 'Servizio Meccanico')) {
        const px = this.game.player.x + 5;
        const pz = this.game.player.z + 5;
        this.game.vehicles.spawnVehicle('sportiva', px, pz, this.game.player.yaw, false, 0xf59e0b);
        this.game.ui.showToast('Meccanico: GT Sportiva consegnata accanto a te!');
        this.close();
      } else this.game.ui.showToast('Servono €150.');
    };

    this.bodyEl.querySelectorAll('[data-taxi]').forEach(btn => {
      btn.onclick = () => {
        if (this.game.spendCash(45) || this.game.spendBank(45, 'Taxi Interurbano')) {
          const dest = btn.getAttribute('data-taxi');
          if (this.game.interiors.isIndoors()) this.game.interiors.clearInterior();
          this.game.playerVehicle = null;
          if (dest === 'metro') { this.game.player.x = 0; this.game.player.z = 14; }
          if (dest === 'airport') { this.game.player.x = -66; this.game.player.z = 442; }
          if (dest === 'valverde') { this.game.player.x = 0; this.game.player.z = -855; }
          if (dest === 'pietralta') { this.game.player.x = 922; this.game.player.z = 0; }
          this.game.weather.advanceMinutes(35);
          this.game.ui.showToast(`Arrivato in Taxi a ${dest.toUpperCase()}!`);
          this.close();
        } else this.game.ui.showToast('Servono €45 per il Taxi.');
      };
    });

    this.bodyEl.querySelector('#svc-bribe').onclick = () => {
      if (s.wantedLevel === 0) {
        this.game.ui.showToast('Non sei ricercato dalla Polizia.');
        return;
      }
      if (this.game.spendCash(500) || this.game.spendBank(500, 'Contatto Riservato')) {
        s.wantedLevel = 0;
        this.game.ui.showToast('Contatto Corrotto: Federazione informata, Wanted azzerato!');
        this.game.syncCloudNow();
        this.close();
      } else this.game.ui.showToast('Servono €500!');
    };

    this.bodyEl.querySelector('#svc-crime').onclick = () => {
      this.game.startActiveFieldMission({
        type: 'crime',
        title: 'Contratto Crime: Ritira Valigetta sulle Colline Nord-Est',
        x: 240, z: -260, reward: 1200, rep: -10, wantedBoost: 3
      });
      this.close();
    };
  }

  _renderWeather() {
    const parts = this.game.weather.getDateParts();
    const cur = this.game.weather.weather;
    this.bodyEl.innerHTML = `
      <div class="ui-card">
        <h4>Meteo & Orologio Regionale</h4>
        <p class="mono">Data/Ora: <strong>${parts.formatted}</strong> • Meteo: <strong>${WEATHER_META[cur].icon} ${cur}</strong></p>
        <p>Controlli rapidi meteo (test PBR asfalto bagnato, fulmini & nebbia):</p>
        <div style="display:flex;gap:7px;flex-wrap:wrap">
          ${WEATHER_STATES.map(st => `<button class="ui-btn ${st === cur ? '' : 'secondary'}" data-w="${st}">${WEATHER_META[st].icon} ${st}</button>`).join('')}
        </div>
      </div>
      <div class="ui-card">
        <h4>Controlli Rapidi Orario & Calendario</h4>
        <div style="display:flex;gap:7px;flex-wrap:wrap">
          <button class="ui-btn secondary" data-h="6.5">🌅 Alba (06:30)</button>
          <button class="ui-btn secondary" data-h="12.5">☀ Giorno (12:30)</button>
          <button class="ui-btn secondary" data-h="18.8">🌇 Tramonto (18:48)</button>
          <button class="ui-btn secondary" data-h="22.5">🌙 Notte (22:30)</button>
          <button class="ui-btn" id="btn-next-day">⏭ +1 Giorno Calendario</button>
        </div>
      </div>
    `;
    this.bodyEl.querySelectorAll('[data-w]').forEach(btn => {
      btn.onclick = () => {
        const w = btn.getAttribute('data-w');
        this.game.weather.setWeather(w);
        this.game.state.weatherState = w;
        this.render();
      };
    });
    this.bodyEl.querySelectorAll('[data-h]').forEach(btn => {
      btn.onclick = () => {
        this.game.weather.setHourOfDay(Number(btn.getAttribute('data-h')));
        this.render();
      };
    });
    this.bodyEl.querySelector('#btn-next-day').onclick = () => {
      this.game.weather.advanceMinutes(1440);
      this.render();
    };
  }
}
