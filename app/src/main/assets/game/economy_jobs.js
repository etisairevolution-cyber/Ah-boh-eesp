// Employment Center ("Trova Lavoro"), Gross-to-Net Tax Calculator (-5% tax, -5% contrib = -10%),
// Real Estate Catalog (Free Starter Studio + buyable/rentable Villas & P20 Penthouse),
// Dealership & Nautical Shop with paint swatches & REP pricing, ATM, City Toll Gates, and 4 Active Field Missions.

export const JOBS_CATALOG = [
  { id: 'nurse_er', title: 'Infermiere Pronto Soccorso', category: 'Sanità', weeklyGross: 580, desc: 'Triage codici verde/giallo/rosso, flebo e medicazioni d\'urgenza.', requiresMed: false },
  { id: 'doc_gp', title: 'Dottore — Medico di Base / Internista', category: 'Sanità', weeklyGross: 1150, desc: 'Visite in ambulatorio, analisi sintomi, esami e prescrizione cure.', requiresMed: false },
  { id: 'doc_er', title: 'Dottore — Medico d\'Urgenza (PS)', category: 'Sanità', weeklyGross: 1420, desc: 'Diagnosi rapida sotto pressione su traumi e incidenti gravi.', requiresMed: false },
  { id: 'doc_cardio', title: 'Dottore — Cardiologo', category: 'Sanità', weeklyGross: 1680, desc: 'Monitoraggio ECG in tempo reale, aritmie, infarti e defibrillazione.', requiresMed: true },
  { id: 'doc_surgeon', title: 'Dottore — Chirurgo (Top Stipendio)', category: 'Sanità', weeklyGross: 2100, desc: 'Sala operatoria: incisione, controllo emorragia/battito e sutura su casi critici.', requiresMed: true },
  { id: 'teacher', title: 'Insegnante Scuola / Università', category: 'Istruzione', weeklyGross: 515, dailyGross: 103, desc: '103€ giornalieri lordi. Richiede il superamento dell\'Esame a scuola.', requiresExam: true },
  { id: 'cashier', title: 'Cassiere di Supermercato', category: 'Commercio', weeklyGross: 420, desc: 'Turni alla cassa: 3 clienti rapidi con bonus velocità.' },
  { id: 'banker', title: 'Lavoratore in Banca', category: 'Finanza', weeklyGross: 760, desc: 'Turni allo sportello gestendo bonifici, depositi e controlli antifrode.' },
  { id: 'gamedev', title: 'Sviluppatore Videogiochi (Team)', category: 'Tech', weeklyGross: 880, desc: 'Crea giochi in team: recensioni e vendite alzano o abbassano lo stipendio!' },
  { id: 'cleaner', title: 'Addetto alle Pulizie', category: 'Servizi', weeklyGross: 380, desc: 'Igienizza ambienti ed edifici cittadini assegnati.' },
  { id: 'garbage', title: 'Raccolta Rifiuti', category: 'Servizi', weeklyGross: 490, desc: 'Percorso 3 tappe a tempo con il Camion Rifiuti AMA.' },
  { id: 'courier', title: 'Corriere Espresso', category: 'Logistica', weeklyGross: 460, desc: 'Consegna pacchi urgenti tra Metropoli, Valverde e Pietralta.' },
  { id: 'taxi', title: 'Autista / Tassista VIP', category: 'Trasporti', weeklyGross: 540, desc: 'Accompagna passeggeri VIP dall\'Aeroporto al Lido o ai Grattacieli.' },
  { id: 'security', title: 'Guardia / Vigilante Stradale', category: 'Sicurezza', weeklyGross: 520, desc: 'Intercetta auto pirata o pattuglia banche e centri commerciali.' }
];

export const PROPERTIES_CATALOG = [
  { id: 'starter_studio_periferia', name: 'Monolocale Periferia (Base)', city: 'Metropoli', buyPrice: 0, rentWeekly: 0, x: -168, z: 162, desc: 'Casa iniziale gratuita con soggiorno, TV, letto e bagno completo.' },
  { id: 'villa_valverde', name: 'Villa Vista Mare Valverde', city: 'Valverde', buyPrice: 4800, rentWeekly: 320, x: 58, z: -862, desc: 'Villa costiera luminosa a due passi dal Lido Valverde.' },
  { id: 'casa_pietralta', name: 'Casa Rustica Pietralta', city: 'Pietralta', buyPrice: 3600, rentWeekly: 240, x: 966, z: -64, desc: 'Abitazione in pietra calda vicino al Belvedere del Canyon.' },
  { id: 'tower_p10', name: 'Suite Panoramica P10 (Horizon)', city: 'Metropoli', buyPrice: 6500, rentWeekly: 420, x: 0, z: 0, desc: 'Suite vetrata al decimo piano di Torre Horizon Corp.' },
  { id: 'tower_p20', name: 'Attico P20 + Garage Privato', city: 'Metropoli', buyPrice: 12000, rentWeekly: 750, x: 0, z: 0, desc: 'Attico di lusso con vetrata 360°, soggiorno TV e Garage privato.' }
];

export const DEALERSHIP_CATALOG = [
  { id: 'scooter', name: 'Scooter Isola 150', price: 650, desc: 'Agile in curva con piega realistica e impennata.' },
  { id: 'sedan', name: 'Berlina Metropoli', price: 1450, desc: 'Comoda per viaggi su Viadotto A4 e autostrade.' },
  { id: 'suv', name: 'SUV Fuoristrada 4x4', price: 2400, desc: 'Ottima tenuta su sabbia, colline e strade sterrate.' },
  { id: 'sport', name: 'GT Sportiva V8', price: 4200, desc: 'Velocità massima e drift controllato su asfalto.' }
];

export const NAUTICAL_CATALOG = [
  { id: 'boat', name: 'Motoscafo Costiero', price: 2900, desc: 'Planata con spruzzi laterali e attracco assistito al Lido.' },
  { id: 'seaplane', name: 'Idrovolante Isola', price: 7800, desc: 'Anfibio: decolla sia dal mare che dalla pista aeroporto!' },
  { id: 'touring_plane', name: 'Aereo Turismo Elica', price: 5400, desc: 'Volo panoramico agile con decollo breve a 78 km/h.' },
  { id: 'helicopter', name: 'Elicottero Executive', price: 9500, desc: 'Decollo verticale dagli eliporti e dai tetti delle torri.' }
];

const PAINT_SWATCHES = [
  { name: 'Rosso Corsa', hex: '#dc2626', num: 0xdc2626 },
  { name: 'Blu Oceano', hex: '#0284c7', num: 0x0284c7 },
  { name: 'Bianco Perla', hex: '#f1f5f9', num: 0xf1f5f9 },
  { name: 'Giallo Sole', hex: '#eab308', num: 0xeab308 },
  { name: 'Verde Smeraldo', hex: '#16a34a', num: 0x16a34a },
  { name: 'Nero Grafite', hex: '#1e293b', num: 0x1e293b }
];

export function computePayroll(jobId, devSalaryBonus = 0) {
  const job = JOBS_CATALOG.find(j => j.id === jobId);
  if (!job) return null;
  const bonus = jobId === 'gamedev' ? devSalaryBonus : 0;
  const weeklyGross = Math.max(180, Math.round(job.weeklyGross + bonus));
  const monthlyGross = weeklyGross * 4;
  const taxMonthly = +(monthlyGross * 0.05).toFixed(2);
  const contribMonthly = +(monthlyGross * 0.05).toFixed(2);
  const netMonthly = +(monthlyGross - taxMonthly - contribMonthly).toFixed(2);
  const netWeekly = +(weeklyGross * 0.90).toFixed(2);
  const dailyGross = job.dailyGross || Math.round(weeklyGross / 5);
  const dailyNet = +(dailyGross * 0.90).toFixed(2);
  return {
    job,
    weeklyGross,
    monthlyGross,
    taxMonthly,
    contribMonthly,
    totalDeductionsMonthly: +(taxMonthly + contribMonthly).toFixed(2),
    netWeekly,
    netMonthly,
    dailyGross,
    dailyNet
  };
}

export function evaluateLeaveReason(reasonKey, customText = '') {
  const validKeys = ['malattia', 'famiglia', 'riposo', 'visita_medica', 'studio'];
  const badWords = ['rapina', 'voglia', 'dormire', 'noia', 'festa', 'scappo', 'niente'];
  const lower = (customText || '').toLowerCase();
  if (badWords.some(w => lower.includes(w))) {
    return { approved: false, msg: 'Richiesta ferie RESPINTA: motivazione non valida! Ricevi 1 richiamo disciplinare.' };
  }
  if (validKeys.includes(reasonKey)) {
    return { approved: true, days: reasonKey === 'malattia' ? 3 : 2, msg: 'Ferie APPROVATE dall\'ufficio HR! Nessuna penalità durante l\'assenza.' };
  }
  return { approved: false, msg: 'Motivazione ferie non giustificata: richiesta respinta e richiamo registrato.' };
}

export class EconomyJobsController {
  constructor(game) {
    this.game = game;
    this._marketRobCooldownUntil = 0;
    this._selectedPaintNum = PAINT_SWATCHES[0].num;
  }

  // REP price modifier (#165): < 0 => +15%, >= 25 => -10%
  getRepAdjustedPrice(basePrice) {
    const rep = this.game.state.reputation || 0;
    if (rep < 0) return Math.round(basePrice * 1.15);
    if (rep >= 25) return Math.round(basePrice * 0.90);
    return Math.round(basePrice);
  }

  getRepPriceBadge() {
    const rep = this.game.state.reputation || 0;
    if (rep < 0) return '<span class="pill red">REP negativa: prezzi +15%</span>';
    if (rep >= 25) return '<span class="pill green">REP alta: sconto -10%</span>';
    return '<span class="pill">Prezzi standard</span>';
  }

  payFlexible(amount, label) {
    const s = this.game.state;
    if (s.cashEur >= amount) {
      s.cashEur -= amount;
      return { ok: true, via: 'Contanti' };
    }
    if (s.bankBalanceEur >= amount) {
      s.bankBalanceEur -= amount;
      this.game.logTransaction(`-€${amount} ${label} (Carta Banca)`);
      return { ok: true, via: 'Carta Banca' };
    }
    return { ok: false, via: null };
  }

  openJobCenterModal() {
    const s = this.game.state;
    const html = `
      <div class="ui-card" style="border-color:rgba(245,158,11,0.5)">
        <h4>Centro per l'Impiego — Trasparenza Busta Paga (€)</h4>
        <p>Ogni contratto applica trattenute fisse: <strong>-5% Tasse</strong> + <strong>-5% Contributi</strong> = <strong>-10% totale</strong>. Rinnovi ogni 30 giorni dallo Smartphone. ${s.medicalCertified ? '<span class="pill green">Laurea Medica Sbloccata</span>' : '<span class="pill">Esame Medicina a Scuola per Chirurgo/Cardiologo</span>'}</p>
      </div>
      <div class="ui-grid">
        ${JOBS_CATALOG.map(job => {
          const pay = computePayroll(job.id, s.devSalaryBonus);
          const isCurrent = s.jobId === job.id;
          const lockedMed = job.requiresMed && !s.medicalCertified;
          const lockedExam = job.requiresExam && !s.teacherCertified;
          return `
            <div class="ui-card">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <span class="pill cyan">${job.category}</span>
                ${isCurrent ? '<span class="pill green">ATTUALE</span>' : ''}
              </div>
              <h4>${job.title}</h4>
              <p>${job.desc}</p>
              <div class="mono" style="font-size:11px;background:#0b1220;padding:7px;border-radius:8px;color:#cbd5e1">
                Lordo Sett: <strong>€${pay.weeklyGross}</strong> | Lordo Mese: <strong>€${pay.monthlyGross}</strong><br/>
                Tasse (-5%): -€${pay.taxMonthly} | Contrib (-5%): -€${pay.contribMonthly}<br/>
                <span style="color:#22c55e"><strong>Netto Mese: €${pay.netMonthly} (€${pay.netWeekly}/sett)</strong></span>
              </div>
              <button class="ui-btn ${isCurrent ? 'secondary' : ''}" data-hire="${job.id}" ${isCurrent ? 'disabled' : ''}>
                ${isCurrent ? 'Già Assunto' : lockedExam ? 'Richiede Esame a Scuola' : lockedMed ? 'Richiede Laurea Medica' : 'Firma Contratto (30gg)'}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;
    this.game.ui.openModal('Centro per l\'Impiego — Trova Lavoro', html, (body) => {
      body.querySelectorAll('[data-hire]').forEach(btn => {
        btn.addEventListener('click', () => this.hireForJob(btn.getAttribute('data-hire')));
      });
    });
  }

  hireForJob(jobId) {
    const s = this.game.state;
    const job = JOBS_CATALOG.find(j => j.id === jobId);
    if (!job) return;
    if (job.requiresExam && !s.teacherCertified) {
      this.game.ui.showToast('Devi prima superare l\'Esame Insegnante alla Scuola/Università!');
      return;
    }
    if (job.requiresMed && !s.medicalCertified) {
      this.game.ui.showToast('Serve la Laurea Medica: supera l\'Esame di Medicina a Scuola!');
      return;
    }
    s.jobId = job.id;
    s.jobSpecialty = job.title;
    s.jobDaysLeft = 30;
    s.jobWarnings = 0;
    s.onLeaveDays = 0;
    this.game.sound.playCashRegister();
    this.game.ui.showToast(`Contratto firmato: ${job.title} (rinnovo tra 30 giorni)!`);
    this.game.syncCloudNow();
    this.openJobCenterModal();
  }

  processDailyContractTick() {
    const s = this.game.state;
    if (!s.jobId) return;
    const pay = computePayroll(s.jobId, s.devSalaryBonus);
    if (!pay) return;

    if (s.onLeaveDays > 0) {
      s.onLeaveDays -= 1;
      this.game.ui.showToast(`Giorno di ferie autorizzate (${s.onLeaveDays} rimanenti).`);
    } else if (!this.game.workedToday) {
      s.jobWarnings += 1;
      s.reputation = Math.max(-100, s.reputation - 3);
      if (s.jobWarnings >= 3) {
        this.game.ui.showToast(`LICENZIATO da ${s.jobSpecialty} per assenze ingiustificate!`);
        s.jobId = '';
        s.jobSpecialty = '';
        s.jobDaysLeft = 0;
        s.jobWarnings = 0;
        this.game.syncCloudNow();
        return;
      } else {
        this.game.ui.showToast(`Assenza ingiustificata! Richiamo ${s.jobWarnings}/3.`);
      }
    } else {
      // Net salary toast format (#139)
      this.game.addBankMoney(pay.dailyNet, `Stipendio Netto ${pay.job.title}`);
      this.game.ui.showToast(`Stipendio netto +€${pay.dailyNet.toFixed(2)} • Tasse -10%`);
    }
    this.game.workedToday = false;

    s.jobDaysLeft = Math.max(0, s.jobDaysLeft - 1);
    if (s.jobDaysLeft === 0) {
      this.game.ui.showToast('Contratto scaduto! Rinnovalo dallo Smartphone.');
    }
  }

  // --- SUPERMARKET (3-customer speed cashier + 120s rob cooldown + snack HP+Energy #143) ---
  openMarketCounterModal(building) {
    const s = this.game.state;
    const snackPrice = this.getRepAdjustedPrice(18);
    const medPrice = this.getRepAdjustedPrice(65);
    const cdLeft = Math.max(0, Math.ceil((this._marketRobCooldownUntil - performance.now()) / 1000));

    const html = `
      <div class="ui-grid">
        <div class="ui-card">
          <h4>Acquista Provviste & Kit ${this.getRepPriceBadge()}</h4>
          <p>Ricarica salute ed energia per correre e lavorare senza stanchezza.</p>
          <button class="ui-btn success" id="buy-snack">Panino & Acqua (+30 HP, +35 Energia) — €${snackPrice}</button>
          <button class="ui-btn success" id="buy-medkit">Kit Primo Soccorso (+75 HP, +20 Energia) — €${medPrice}</button>
        </div>
        <div class="ui-card">
          <h4>Turno Cassiere Supermercato (3 Clienti)</h4>
          <p>Servi 3 clienti veloci in fila: +€25 bonus velocità! Avanza l'orologio di soli 5 minuti.</p>
          <button class="ui-btn" id="start-cashier">Avvia Turno Cassa</button>
        </div>
        <div class="ui-card" style="border-color:rgba(239,68,68,0.5)">
          <h4>Rapina alla Cassa (Crime)</h4>
          <p>Svuota la cassa (+€320..€650), ma fa scattare 2 stelle Wanted! ${cdLeft > 0 ? `Attendi ${cdLeft}s.` : ''}</p>
          <button class="ui-btn danger" id="rob-market" ${cdLeft > 0 ? 'disabled' : ''}>${cdLeft > 0 ? `Cassa Vuota (${cdLeft}s)` : 'Rapina Cassa'}</button>
        </div>
      </div>
    `;
    this.game.ui.openModal(`${building.name} — Cassa`, html, (body) => {
      body.querySelector('#buy-snack').onclick = () => {
        const res = this.payFlexible(snackPrice, 'Panino & Acqua');
        if (res.ok) {
          s.health = Math.min(100, s.health + 30);
          s.energy = Math.min(100, (s.energy ?? 100) + 35);
          this.game.sound.playCashRegister();
          this.game.ui.showToast(`Salute +30, Energia +35 (${res.via})!`);
        } else this.game.ui.showToast('Fondi insufficienti.');
      };
      body.querySelector('#buy-medkit').onclick = () => {
        const res = this.payFlexible(medPrice, 'Kit Primo Soccorso');
        if (res.ok) {
          s.health = Math.min(100, s.health + 75);
          s.energy = Math.min(100, (s.energy ?? 100) + 20);
          this.game.sound.playCashRegister();
          this.game.ui.showToast(`Kit usato: Salute +75, Energia +20 (${res.via})!`);
        } else this.game.ui.showToast('Fondi insufficienti.');
      };
      body.querySelector('#start-cashier').onclick = () => this.startCashierMinigame();
      body.querySelector('#rob-market').onclick = () => {
        if (performance.now() < this._marketRobCooldownUntil) return;
        this._marketRobCooldownUntil = performance.now() + 120000;
        const loot = 320 + Math.floor(Math.random() * 330);
        this.game.addCash(loot);
        s.wantedLevel = Math.min(5, Math.max(2, s.wantedLevel + 2));
        s.reputation = Math.max(-100, s.reputation - 8);
        if (s.stats) s.stats.rapine = (s.stats.rapine || 0) + 1;
        this.game.sound.playBankAlarm();
        this.game.ui.closeModal();
        this.game.ui.showToast(`Rapina riuscita: +€${loot}! La Polizia è in arrivo!`);
        this.game.syncCloudNow();
      };
    });
  }

  startCashierMinigame() {
    const pool = [
      { name: 'Pasta & Olio EVO', price: 14 },
      { name: 'Spesa Famiglia', price: 37 },
      { name: 'Caffè & Latte', price: 9 },
      { name: 'Frutta & Pane', price: 23 },
      { name: 'Acqua & Biscotti', price: 12 },
      { name: 'Formaggi & Verdure', price: 28 }
    ];
    let customer = 0;
    let correctCount = 0;
    const startTs = performance.now();

    const nextCustomer = () => {
      const pick = pool[Math.floor(Math.random() * pool.length)];
      const paid = pick.price <= 20 ? 20 : 50;
      const correctChange = paid - pick.price;
      const opts = [correctChange, correctChange + 3, Math.max(1, correctChange - 2), correctChange + 5]
        .filter((v, idx, arr) => arr.indexOf(v) === idx)
        .sort(() => Math.random() - 0.5);

      const html = `
        <div class="ui-card">
          <span class="pill cyan">Cliente ${customer + 1} / 3</span>
          <h4>${pick.name}</h4>
          <p>Totale scontrino: <strong>€${pick.price}</strong> • Paga con <strong>€${paid}</strong>. Seleziona il resto:</p>
          <div class="ui-grid">
            ${opts.map(v => `<button class="ui-btn secondary" data-chg="${v}">Resto €${v}</button>`).join('')}
          </div>
        </div>
      `;
      this.game.ui.openModal('Turno Cassiere Supermercato', html, (body) => {
        body.querySelectorAll('[data-chg]').forEach(btn => {
          btn.onclick = () => {
            if (Number(btn.getAttribute('data-chg')) === correctChange) {
              correctCount++;
              this.game.sound.playCashRegister();
            } else {
              this.game.sound.playBeep(260, 0.14, 0.14, 'sawtooth');
            }
            customer++;
            if (customer < 3) {
              nextCustomer();
            } else {
              const elapsedSec = (performance.now() - startTs) / 1000;
              const speedBonus = (correctCount === 3 && elapsedSec <= 18) ? 25 : 0;
              const pay = correctCount * 28 + speedBonus;
              this.game.workedToday = true;
              if (pay > 0) this.game.addCash(pay);
              this.game.state.reputation += correctCount >= 2 ? 3 : -1;
              if (this.game.state.stats) this.game.state.stats.lavoriCompletati = (this.game.state.stats.lavoriCompletati || 0) + 1;
              this.game.weather.advanceMinutes(5); // Only +5 min (#143)
              this.game.ui.showToast(`Turno finito (${correctCount}/3): +€${pay}${speedBonus ? ' (Bonus velocità +€25!)' : ''}`);
              this.game.ui.closeModal();
              this.game.syncCloudNow();
            }
          };
        });
      });
    };
    nextCustomer();
  }

  // --- BANK & ATM (#140, #190) ---
  openAtmModal(atmLabel = 'Bancomat ATM') {
    const s = this.game.state;
    const html = `
      <div class="ui-card">
        <h4>${atmLabel} — Operazioni Rapide</h4>
        <p class="mono">Contanti: <strong style="color:#22c55e">€${s.cashEur.toFixed(0)}</strong> • Conto Banca: <strong style="color:#38bdf8">€${s.bankBalanceEur.toFixed(0)}</strong></p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="ui-btn success" id="atm-dep-100">Deposita €100</button>
          <button class="ui-btn success" id="atm-dep-all">Deposita Tutto</button>
          <button class="ui-btn secondary" id="atm-wit-100">Preleva €100</button>
          <button class="ui-btn secondary" id="atm-wit-500">Preleva €500</button>
        </div>
      </div>
    `;
    this.game.ui.openModal(atmLabel, html, (body) => {
      body.querySelector('#atm-dep-100').onclick = () => {
        if (this.game.spendCash(100)) { this.game.addBankMoney(100, 'Deposito ATM'); this.openAtmModal(atmLabel); }
      };
      body.querySelector('#atm-dep-all').onclick = () => {
        const amt = Math.floor(s.cashEur);
        if (amt > 0 && this.game.spendCash(amt)) { this.game.addBankMoney(amt, 'Deposito Totale ATM'); this.openAtmModal(atmLabel); }
      };
      body.querySelector('#atm-wit-100').onclick = () => {
        if (s.bankBalanceEur >= 100) { s.bankBalanceEur -= 100; this.game.addCash(100); this.game.logTransaction('-€100 Prelievo ATM'); this.openAtmModal(atmLabel); }
        else this.game.ui.showToast('Saldo bancario insufficiente.');
      };
      body.querySelector('#atm-wit-500').onclick = () => {
        if (s.bankBalanceEur >= 500) { s.bankBalanceEur -= 500; this.game.addCash(500); this.game.logTransaction('-€500 Prelievo ATM'); this.openAtmModal(atmLabel); }
        else this.game.ui.showToast('Saldo bancario insufficiente.');
      };
    });
  }

  openBankCounterModal() {
    const s = this.game.state;
    const html = `
      <div class="ui-grid">
        <div class="ui-card">
          <h4>Conto Bancario Personale</h4>
          <p class="mono">Contanti: <strong style="color:#22c55e">€${s.cashEur.toFixed(0)}</strong><br/>Saldo Banca: <strong style="color:#38bdf8">€${s.bankBalanceEur.toFixed(0)}</strong></p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="ui-btn success" id="dep-100">Deposita €100</button>
            <button class="ui-btn success" id="dep-200">Deposita €200</button>
            <button class="ui-btn success" id="dep-all">Deposita Tutto</button>
            <button class="ui-btn secondary" id="wit-100">Preleva €100</button>
            <button class="ui-btn secondary" id="wit-200">Preleva €200</button>
          </div>
        </div>
        <div class="ui-card">
          <h4>Turno Lavoratore in Banca</h4>
          <p>Verifica un'operazione allo sportello per guadagnare stipendio bancario e reputazione.</p>
          <button class="ui-btn" id="bank-shift">Avvia Turno Sportello</button>
        </div>
      </div>
    `;
    this.game.ui.openModal('Sportello Bancario', html, (body) => {
      body.querySelector('#dep-100').onclick = () => {
        if (this.game.spendCash(100)) { this.game.addBankMoney(100, 'Deposito contanti'); this.openBankCounterModal(); }
      };
      body.querySelector('#dep-200').onclick = () => {
        if (this.game.spendCash(200)) { this.game.addBankMoney(200, 'Deposito contanti'); this.openBankCounterModal(); }
      };
      body.querySelector('#dep-all').onclick = () => {
        const amt = Math.floor(s.cashEur);
        if (amt > 0 && this.game.spendCash(amt)) { this.game.addBankMoney(amt, 'Deposito totale'); this.openBankCounterModal(); }
      };
      body.querySelector('#wit-100').onclick = () => {
        if (s.bankBalanceEur >= 100) { s.bankBalanceEur -= 100; this.game.addCash(100); this.game.logTransaction('-€100 Prelievo sportello'); this.openBankCounterModal(); }
        else this.game.ui.showToast('Saldo bancario insufficiente.');
      };
      body.querySelector('#wit-200').onclick = () => {
        if (s.bankBalanceEur >= 200) { s.bankBalanceEur -= 200; this.game.addCash(200); this.game.logTransaction('-€200 Prelievo sportello'); this.openBankCounterModal(); }
        else this.game.ui.showToast('Saldo bancario insufficiente.');
      };
      body.querySelector('#bank-shift').onclick = () => this.startBankerMinigame();
    });
  }

  startBankerMinigame() {
    const cases = [
      { desc: 'Cliente richiede bonifico di €1.200 — Saldo conto: €1.850 — Documento valido.', valid: true },
      { desc: 'Cliente richiede prelievo di €4.500 — Saldo conto: €920 — Firma non conforme.', valid: false },
      { desc: 'Azienda deposita €3.400 con fattura verificata — IBAN italiano corretto.', valid: true }
    ];
    const c = cases[Math.floor(Math.random() * cases.length)];
    const html = `
      <div class="ui-card">
        <h4>Verifica Operazione allo Sportello</h4>
        <p>${c.desc}</p>
        <div style="display:flex;gap:10px">
          <button class="ui-btn success" id="btn-approve">Approva Operazione</button>
          <button class="ui-btn danger" id="btn-reject">Blocca / Segnala</button>
        </div>
      </div>
    `;
    this.game.ui.openModal('Turno Bancario', html, (body) => {
      const resolve = (choice) => {
        if (choice === c.valid) {
          this.game.workedToday = true;
          this.game.addBankMoney(136, 'Turno Sportello Bancario (Netto)');
          this.game.state.reputation += 4;
          if (this.game.state.stats) this.game.state.stats.lavoriCompletati = (this.game.state.stats.lavoriCompletati || 0) + 1;
          this.game.sound.playCashRegister();
          this.game.ui.showToast('Stipendio netto +€136 • Tasse -10% (+4 REP)');
        } else {
          this.game.state.reputation = Math.max(-100, this.game.state.reputation - 4);
          this.game.ui.showToast('Errore di controllo bancario! Reputazione -4.');
        }
        this.game.weather.advanceMinutes(30);
        this.game.ui.closeModal();
        this.game.syncCloudNow();
      };
      body.querySelector('#btn-approve').onclick = () => resolve(true);
      body.querySelector('#btn-reject').onclick = () => resolve(false);
    });
  }

  startBankVaultRobbery(building) {
    const s = this.game.state;
    const expectedYear = String(new Date().getFullYear());
    const html = `
      <div class="ui-card" style="border-color:rgba(239,68,68,0.6)">
        <h4>RAPINA AL CAVEAU — ${building.name}</h4>
        <p>Sblocca la combinazione elettronica del caveau! Rischio immediato: <strong>4 Stelle Wanted</strong> e intervento volanti Polizia.</p>
        <p class="mono" style="color:#38bdf8">Indizio codice: Anno corrente del calendario (4 cifre)</p>
        <input class="ui-input mono" id="vault-code" placeholder="Inserisci anno (es. ${expectedYear})..." maxlength="6" />
        <button class="ui-btn danger" id="crack-vault">Forza Caveau</button>
      </div>
    `;
    this.game.ui.openModal('Rapina al Caveau', html, (body) => {
      body.querySelector('#crack-vault').onclick = () => {
        const val = body.querySelector('#vault-code').value.trim();
        this.game.sound.playBankAlarm();
        s.wantedLevel = Math.min(5, Math.max(4, s.wantedLevel + 3));
        if (val === expectedYear) {
          const loot = 4500 + Math.floor(Math.random() * 3500);
          this.game.addCash(loot);
          s.reputation = Math.max(-100, s.reputation - 15);
          if (s.stats) s.stats.rapine = (s.stats.rapine || 0) + 1;
          this.game.ui.showToast(`CAVEAU APERTO! Bottino +€${loot}! Scappa dalla Polizia!`);
        } else {
          this.game.ui.showToast('Codice errato! Allarme scattato, Polizia fuori dalla banca!');
        }
        this.game.ui.closeModal();
        this.game.syncCloudNow();
      };
    });
  }

  // --- REAL ESTATE MODAL (#185) ---
  openRealEstateModal() {
    const s = this.game.state;
    if (!Array.isArray(s.ownedProperties)) s.ownedProperties = ['starter_studio_periferia'];
    const html = `
      <div class="ui-card">
        <h4>Agenzia Immobiliare Isola</h4>
        <p>Il Monolocale in Periferia è già tuo gratis. Acquista o affitta ville vista mare e l'Attico P20 con Garage privato!</p>
      </div>
      <div class="ui-grid">
        ${PROPERTIES_CATALOG.map(p => {
          const owned = s.ownedProperties.includes(p.id);
          return `
            <div class="ui-card">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <span class="pill cyan">${p.city}</span>
                ${owned ? '<span class="pill green">DI PROPRIETÀ</span>' : ''}
              </div>
              <h4>${p.name}</h4>
              <p>${p.desc}</p>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                ${owned
                  ? `<button class="ui-btn secondary" data-gps-prop="${p.id}">Imposta GPS Casa</button>`
                  : `<button class="ui-btn success" data-buy-prop="${p.id}">Acquista €${p.buyPrice}</button>
                     <button class="ui-btn secondary" data-rent-prop="${p.id}">Affitta €${p.rentWeekly}/sett</button>`
                }
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    this.game.ui.openModal('Agenzia Immobiliare', html, (body) => {
      body.querySelectorAll('[data-buy-prop]').forEach(btn => {
        btn.onclick = () => {
          const p = PROPERTIES_CATALOG.find(x => x.id === btn.getAttribute('data-buy-prop'));
          if (!p) return;
          const res = this.payFlexible(p.buyPrice, `Acquisto ${p.name}`);
          if (res.ok) {
            s.ownedProperties.push(p.id);
            this.game.sound.playCashRegister();
            this.game.ui.showToast(`Casa acquistata: ${p.name} (${res.via})!`);
            this.game.syncCloudNow();
            this.openRealEstateModal();
          } else this.game.ui.showToast('Fondi insufficienti.');
        };
      });
      body.querySelectorAll('[data-rent-prop]').forEach(btn => {
        btn.onclick = () => {
          const p = PROPERTIES_CATALOG.find(x => x.id === btn.getAttribute('data-rent-prop'));
          if (!p) return;
          const res = this.payFlexible(p.rentWeekly, `Affitto ${p.name}`);
          if (res.ok) {
            s.ownedProperties.push(p.id);
            this.game.sound.playCashRegister();
            this.game.ui.showToast(`Affitto attivato: ${p.name} (${res.via})!`);
            this.game.syncCloudNow();
            this.openRealEstateModal();
          } else this.game.ui.showToast('Fondi insufficienti.');
        };
      });
      body.querySelectorAll('[data-gps-prop]').forEach(btn => {
        btn.onclick = () => {
          const p = PROPERTIES_CATALOG.find(x => x.id === btn.getAttribute('data-gps-prop'));
          if (p) {
            this.game.setGpsTarget(p.x, p.z, p.name);
            this.game.ui.closeModal();
          }
        };
      });
    });
  }

  // --- DEALERSHIP & NAUTICAL SHOP (#186) ---
  openDealershipModal() {
    this._openVehicleShopModal('Concessionaria Auto & Moto', DEALERSHIP_CATALOG);
  }

  openNauticalModal() {
    this._openVehicleShopModal('Nautica & Aviazione Valverde', NAUTICAL_CATALOG);
  }

  _openVehicleShopModal(title, catalog) {
    const s = this.game.state;
    if (!Array.isArray(s.garageVehicles)) s.garageVehicles = [];
    const html = `
      <div class="ui-card">
        <h4>Scegli Vernice Personalizzata ${this.getRepPriceBadge()}</h4>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          ${PAINT_SWATCHES.map(sw => `
            <span class="swatch ${this._selectedPaintNum === sw.num ? 'active' : ''}" data-paint="${sw.num}" title="${sw.name}" style="background:${sw.hex}"></span>
          `).join('')}
        </div>
      </div>
      <div class="ui-grid">
        ${catalog.map(v => {
          const price = this.getRepAdjustedPrice(v.price);
          const owned = s.garageVehicles.some(g => g.type === v.id);
          return `
            <div class="ui-card">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <h4>${v.name}</h4>
                ${owned ? '<span class="pill green">IN GARAGE</span>' : `<span class="pill cyan">€${price}</span>`}
              </div>
              <p>${v.desc}</p>
              <button class="ui-btn ${owned ? 'secondary' : 'success'}" data-buy-veh="${v.id}" data-price="${price}">
                ${owned ? 'Rivernicia & Richiama Ora (Gratis)' : `Acquista €${price}`}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;
    this.game.ui.openModal(title, html, (body) => {
      body.querySelectorAll('[data-paint]').forEach(sw => {
        sw.onclick = () => {
          this._selectedPaintNum = Number(sw.getAttribute('data-paint'));
          this._openVehicleShopModal(title, catalog);
        };
      });
      body.querySelectorAll('[data-buy-veh]').forEach(btn => {
        btn.onclick = () => {
          const type = btn.getAttribute('data-buy-veh');
          const price = Number(btn.getAttribute('data-price'));
          const item = catalog.find(x => x.id === type);
          const existing = s.garageVehicles.find(g => g.type === type);
          if (existing) {
            existing.color = this._selectedPaintNum;
            this.game.summonGarageVehicle(existing);
            this.game.ui.closeModal();
            return;
          }
          const res = this.payFlexible(price, `Acquisto ${item.name}`);
          if (res.ok) {
            const entry = { type, name: item.name, color: this._selectedPaintNum };
            s.garageVehicles.push(entry);
            this.game.sound.playCashRegister();
            this.game.ui.showToast(`${item.name} aggiunto al Garage (${res.via})!`);
            this.game.syncCloudNow();
            this.game.summonGarageVehicle(entry);
            this.game.ui.closeModal();
          } else {
            this.game.ui.showToast('Fondi insufficienti (contanti o banca).');
          }
        };
      });
    });
  }

  // --- CITY TOLL GATE / DOGANA MODAL (#222) ---
  openTollGateModal(gate) {
    const html = `
      <div class="ui-card">
        <h4>${gate.label} — Pass Dogana / Pedaggio</h4>
        <p>Paga il pedaggio per aprire la sbarra automatica in sicurezza, oppure passa subito senza pagare (rischio Polizia!).</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="ui-btn success" id="toll-in">Ingresso Città — €15</button>
          <button class="ui-btn" id="toll-out">Uscita Autostrada — €5</button>
        </div>
      </div>
    `;
    this.game.ui.openModal(gate.label, html, (body) => {
      const payGate = (fee) => {
        const res = this.payFlexible(fee, `Pedaggio ${gate.label}`);
        if (res.ok) {
          gate.paidUntil = performance.now() + 28000;
          gate.openTarget = 1;
          this.game.sound.playCashRegister();
          this.game.ui.showToast(`Sbarra aperta (-€${fee} • ${res.via}). Buon viaggio!`);
          this.game.ui.closeModal();
        } else {
          this.game.ui.showToast('Fondi insufficienti per il pedaggio.');
        }
      };
      body.querySelector('#toll-in').onclick = () => payGate(15);
      body.querySelector('#toll-out').onclick = () => payGate(5);
    });
  }

  // --- GAME DEVELOPER TEAM MINIGAME ---
  openGameDevModal() {
    const s = this.game.state;
    const pay = computePayroll('gamedev', s.devSalaryBonus);
    const html = `
      <div class="ui-card">
        <h4>NovaPlay Game Studio — Sviluppo Videogiochi in Team</h4>
        <p>Giochi pubblicati: <strong>${s.devGamesReleased}</strong> | Bonus/Malus stipendio: <strong class="mono">${s.devSalaryBonus >= 0 ? '+' : ''}€${s.devSalaryBonus}/sett</strong> (Netto stimato: €${pay.netMonthly}/mese)</p>
        <label>Titolo del progetto</label>
        <input class="ui-input" id="gd-title" value="Metropoli Drift ${s.devGamesReleased + 1}" />
        <label>Genere</label>
        <select class="ui-select" id="gd-genre">
          <option value="Open-World Action">Open-World Action</option>
          <option value="Simulatore Medico">Simulatore Medico</option>
          <option value="Corse Stradali">Corse Stradali</option>
          <option value="Avventura Isola">Avventura Isola</option>
        </select>
        <label>Priorità del Team nello Sprint</label>
        <select class="ui-select" id="gd-focus">
          <option value="polish">Fix Bug & Fluidità (Alta qualità)</option>
          <option value="mechanics">Nuove Meccaniche & IA (Bilanciato)</option>
          <option value="rush">Lancio Affrettato con Bug (Alto rischio Flop!)</option>
        </select>
        <button class="ui-btn" id="gd-ship">Completa Sprint & Lancia Gioco</button>
      </div>
    `;
    this.game.ui.openModal('Team Sviluppo Videogiochi', html, (body) => {
      body.querySelector('#gd-ship').onclick = () => {
        const title = body.querySelector('#gd-title').value.trim() || 'Nuovo Gioco';
        const focus = body.querySelector('#gd-focus').value;
        const baseScore = focus === 'polish' ? 76 : focus === 'mechanics' ? 68 : 34;
        const score = Math.max(18, Math.min(99, baseScore + Math.floor(Math.random() * 25) - 6));
        const salesK = Math.max(5, Math.round((score * score) / 14));
        s.devGamesReleased += 1;
        this.game.workedToday = true;
        if (s.stats) s.stats.lavoriCompletati = (s.stats.lavoriCompletati || 0) + 1;

        let msg = '';
        if (score >= 75) {
          const raise = 140;
          const bonusEur = 420 + score * 4;
          s.devSalaryBonus += raise;
          s.reputation += 12;
          this.game.addBankMoney(bonusEur, `Royalties Hit "${title}" (${score}/100)`);
          msg = `SUCCESSO! "${title}" voto ${score}/100 (${salesK}k copie)! Bonus +€${bonusEur}, REP +12!`;
        } else if (score >= 55) {
          const bonusEur = 160;
          s.reputation += 3;
          this.game.addBankMoney(bonusEur, `Vendite "${title}" (${score}/100)`);
          msg = `Lancio discreto per "${title}" (${score}/100). Bonus +€${bonusEur}, REP +3.`;
        } else {
          const cut = -110;
          s.devSalaryBonus = Math.max(-450, s.devSalaryBonus + cut);
          s.reputation = Math.max(-100, s.reputation - 10);
          msg = `FLOP! "${title}" stroncato (${score}/100)! Stipendio ${cut}€/sett, REP -10!`;
        }
        this.game.weather.advanceMinutes(90);
        this.game.ui.showToast(msg);
        this.game.ui.closeModal();
        this.game.syncCloudNow();
      };
    });
  }

  // --- 4 ACTIVE FIELD MISSIONS (#188) ---
  openFieldWorkModal() {
    const html = `
      <div class="ui-grid">
        <div class="ui-card">
          <h4>1. Raccolta Rifiuti / Corriere (3 Tappe)</h4>
          <p>Completa 3 fermate cittadine a tempo con il camion o furgone (+€220 netti, +5 REP).</p>
          <button class="ui-btn success" id="work-garbage">Avvia Giro 3 Tappe</button>
        </div>
        <div class="ui-card">
          <h4>2. Polizia / Vigilante Stradale</h4>
          <p>Intercetta un'auto pirata in fuga su Metropoli o Viadotto A4 (+€260 netti, +8 REP).</p>
          <button class="ui-btn" id="work-vigilante">Intercetta Auto Pirata</button>
        </div>
        <div class="ui-card">
          <h4>3. Paramedico / Ambulanza 118</h4>
          <p>Soccorri un ferito in città e portalo subito al Pronto Soccorso (+€240 netti, +8 REP).</p>
          <button class="ui-btn success" id="work-paramedic">Avvia Emergenza 118</button>
        </div>
        <div class="ui-card">
          <h4>4. Tassista VIP Aeroporto</h4>
          <p>Accompagna un cliente dall'Aeroporto Costiero al Lido Valverde o alle Torri (+€210 netti, +5 REP).</p>
          <button class="ui-btn secondary" id="work-taxi">Accetta Corsa VIP</button>
        </div>
      </div>
    `;
    this.game.ui.openModal('Missioni & Turni Attivi sul Campo', html, (body) => {
      body.querySelector('#work-garbage').onclick = () => {
        const pts = this.game.world.trashPoints;
        const stops = [
          pts[0] || { x: 95, z: -90, label: 'Centro Nord' },
          pts[1] || { x: -120, z: 95, label: 'Periferia' },
          pts[2] || { x: 0, z: -555, label: 'Valverde' }
        ];
        this.game.startActiveFieldMission({
          type: 'multi_stop',
          stops,
          stopIdx: 0,
          title: `Giro 1/3: ${stops[0].label}`,
          x: stops[0].x, z: stops[0].z,
          timeLeft: 180,
          reward: 220, rep: 5
        });
        this.game.ui.closeModal();
      };
      body.querySelector('#work-vigilante').onclick = () => {
        this.game.startActiveFieldMission({
          type: 'vigilante',
          title: 'Intercetta Auto Pirata (avvicinati sotto 12m!)',
          x: 240, z: 0,
          timeLeft: 150,
          reward: 260, rep: 8
        });
        this.game.ui.closeModal();
      };
      body.querySelector('#work-paramedic').onclick = () => {
        const stops = [
          { x: -120, z: -115, label: 'Soccorri Ferito in Via Nord' },
          { x: -112, z: -120, label: 'Trasporta al Pronto Soccorso' }
        ];
        this.game.startActiveFieldMission({
          type: 'multi_stop',
          stops,
          stopIdx: 0,
          title: 'Emergenza 118 (1/2): Raggiungi il Ferito',
          x: stops[0].x, z: stops[0].z,
          timeLeft: 160,
          reward: 240, rep: 8
        });
        this.game.ui.closeModal();
      };
      body.querySelector('#work-taxi').onclick = () => {
        const stops = [
          { x: -148, z: 495, label: 'Prendi VIP all\'Aeroporto' },
          { x: -16, z: -982, label: 'Porta VIP al Lido Valverde' }
        ];
        this.game.startActiveFieldMission({
          type: 'multi_stop',
          stops,
          stopIdx: 0,
          title: 'Taxi VIP (1/2): Prendi cliente all\'Aeroporto',
          x: stops[0].x, z: stops[0].z,
          timeLeft: 210,
          reward: 210, rep: 5
        });
        this.game.ui.closeModal();
      };
    });
  }
}
