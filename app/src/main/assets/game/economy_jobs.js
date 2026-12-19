// Employment Center ("Trova Lavoro"), Gross-to-Net Tax Calculator (-5% tax, -5% contrib = -10%),
// Contract lifecycle (resign, leave with reason evaluation, warnings/firing, monthly renewal),
// and playable shifts/minigames for all non-medical careers.

export const JOBS_CATALOG = [
  // Medical careers (handled in medical.js)
  { id: 'nurse_er', title: 'Infermiere Pronto Soccorso', category: 'Sanità', weeklyGross: 580, desc: 'Triage codici verde/giallo/rosso, flebo e medicazioni d\'urgenza. Bonus emergenze.', requiresMed: false },
  { id: 'doc_gp', title: 'Dottore — Medico di Base / Internista', category: 'Sanità', weeklyGross: 1150, desc: 'Visite in ambulatorio, analisi sintomi, esami e prescrizione cure.', requiresMed: false },
  { id: 'doc_er', title: 'Dottore — Medico d\'Urgenza (PS)', category: 'Sanità', weeklyGross: 1420, desc: 'Diagnosi rapida sotto pressione su traumi e incidenti gravi.', requiresMed: false },
  { id: 'doc_cardio', title: 'Dottore — Cardiologo', category: 'Sanità', weeklyGross: 1680, desc: 'Monitoraggio ECG in tempo reale, aritmie, infarti e defibrillazione.', requiresMed: true },
  { id: 'doc_surgeon', title: 'Dottore — Chirurgo (Top Stipendio)', category: 'Sanità', weeklyGross: 2100, desc: 'Sala operatoria: incisione, controllo emorragia/battito e sutura su casi critici.', requiresMed: true },
  // Teaching career (handled in school.js — 103€/day gross * 5 days = 515€/week)
  { id: 'teacher', title: 'Insegnante Scuola / Università', category: 'Istruzione', weeklyGross: 515, dailyGross: 103, desc: '103€ giornalieri lordi. Richiede il superamento dell\'Esame interattivo a scuola.', requiresExam: true },
  // Other playable careers
  { id: 'cashier', title: 'Cassiere di Supermercato', category: 'Commercio', weeklyGross: 420, desc: 'Turni alla cassa: scansione prodotti e resto esatto in Euro.' },
  { id: 'banker', title: 'Lavoratore in Banca', category: 'Finanza', weeklyGross: 760, desc: 'Turni allo sportello gestendo bonifici, depositi e controlli antifrode.' },
  { id: 'gamedev', title: 'Sviluppatore Videogiochi (Team)', category: 'Tech', weeklyGross: 880, desc: 'Crea giochi in team: recensioni e vendite al lancio alzano o abbassano stipendio e reputazione!' },
  { id: 'cleaner', title: 'Addetto alle Pulizie', category: 'Servizi', weeklyGross: 380, desc: 'Igienizza ambienti ed edifici cittadini assegnati.' },
  { id: 'garbage', title: 'Raccolta Rifiuti', category: 'Servizi', weeklyGross: 490, desc: 'Guida il camion rifiuti AMA o raccogli i sacchi lungo il percorso cittadino.' },
  { id: 'courier', title: 'Corriere Espresso', category: 'Logistica', weeklyGross: 460, desc: 'Consegna pacchi urgenti tra Metropoli, Valverde e Pietralta.' },
  { id: 'taxi', title: 'Autista / Tassista', category: 'Trasporti', weeklyGross: 540, desc: 'Trasporta passeggeri in città e sulle autostrade con puntualità.' },
  { id: 'security', title: 'Guardia di Sicurezza', category: 'Sicurezza', weeklyGross: 520, desc: 'Pattuglia banche e centri commerciali sventando anomalie.' }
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
  }

  openJobCenterModal() {
    const s = this.game.state;
    const html = `
      <div class="ui-card" style="border-color:rgba(245,158,11,0.5)">
        <h4>Centro per l'Impiego — Trasparenza Busta Paga (€)</h4>
        <p>Ogni contratto applica trattenute fisse: <strong>-5% Tasse</strong> + <strong>-5% Contributi</strong> = <strong>-10% totale</strong>. I contratti vanno rinnovati ogni 30 giorni dallo Smartphone. ${s.medicalCertified ? '<span class="pill green">Laurea Medica Sbloccata</span>' : '<span class="pill">Frequenta l\'Università per sbloccare Chirurgo e Cardiologo</span>'}</p>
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
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-hire');
          this.hireForJob(id);
        });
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
      this.game.ui.showToast('Serve la qualifica medica universitaria (frequenta le lezioni a Scuola)!');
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
      // Unjustified absence warning!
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
        this.game.ui.showToast(`Assenza ingiustificata! Richiamo ${s.jobWarnings}/3 (3 = licenziamento).`);
      }
    } else {
      // Daily net salary credited to bank
      this.game.addBankMoney(pay.dailyNet, `Stipendio Netto ${pay.job.title}`);
    }
    this.game.workedToday = false;

    s.jobDaysLeft = Math.max(0, s.jobDaysLeft - 1);
    if (s.jobDaysLeft === 0) {
      this.game.ui.showToast('Contratto scaduto! Rinnovalo subito dallo Smartphone.');
    }
  }

  // --- PLAYABLE SHIFTS ---

  openMarketCounterModal(building) {
    const s = this.game.state;
    const html = `
      <div class="ui-grid">
        <div class="ui-card">
          <h4>Acquista Provviste & Kit</h4>
          <p>Ricarica energia e salute immediata.</p>
          <button class="ui-btn success" id="buy-snack">Panino & Acqua (+30 HP) — €18</button>
          <button class="ui-btn success" id="buy-medkit">Kit Primo Soccorso (+75 HP) — €65</button>
        </div>
        <div class="ui-card">
          <h4>Turno Cassiere Supermercato</h4>
          <p>Scansiona i prodotti e consegna il resto esatto ai clienti per guadagnare stipendio e bonus.</p>
          <button class="ui-btn" id="start-cashier">Avvia Turno Cassa</button>
        </div>
        <div class="ui-card" style="border-color:rgba(239,68,68,0.5)">
          <h4>Rapina alla Cassa (Crime)</h4>
          <p>Svuota il registratore di cassa (+€320..€650), ma fa scattare 2 stelle Wanted!</p>
          <button class="ui-btn danger" id="rob-market">Rapina Cassa</button>
        </div>
      </div>
    `;
    this.game.ui.openModal(`${building.name} — Cassa`, html, (body) => {
      body.querySelector('#buy-snack').onclick = () => {
        if (this.game.spendCash(18)) {
          s.health = Math.min(100, s.health + 30);
          this.game.ui.showToast('Salute +30 HP!');
        }
      };
      body.querySelector('#buy-medkit').onclick = () => {
        if (this.game.spendCash(65)) {
          s.health = Math.min(100, s.health + 75);
          this.game.ui.showToast('Kit usato: Salute +75 HP!');
        }
      };
      body.querySelector('#start-cashier').onclick = () => this.startCashierMinigame();
      body.querySelector('#rob-market').onclick = () => {
        const loot = 320 + Math.floor(Math.random() * 330);
        this.game.addCash(loot);
        s.wantedLevel = Math.min(5, Math.max(2, s.wantedLevel + 2));
        s.reputation = Math.max(-100, s.reputation - 8);
        this.game.sound.playBankAlarm();
        this.game.ui.closeModal();
        this.game.ui.showToast(`Rapina riuscita: +€${loot}! La Polizia è in arrivo!`);
        this.game.syncCloudNow();
      };
    });
  }

  startCashierMinigame() {
    const items = [
      { name: 'Pasta & Olio EVO', price: 14 },
      { name: 'Spesa Famiglia', price: 37 },
      { name: 'Caffè & Latte', price: 9 },
      { name: 'Frutta & Pane', price: 23 }
    ];
    const pick = items[Math.floor(Math.random() * items.length)];
    const paid = pick.price <= 20 ? 20 : 50;
    const correctChange = paid - pick.price;
    const opts = [correctChange, correctChange + 3, Math.max(1, correctChange - 2), correctChange + 5].sort(() => Math.random() - 0.5);

    const html = `
      <div class="ui-card">
        <h4>Cliente alla Cassa — ${pick.name}</h4>
        <p>Totale scontrino: <strong>€${pick.price}</strong> • Cliente paga con banconota da <strong>€${paid}</strong>.</p>
        <p>Seleziona il resto corretto in Euro:</p>
        <div class="ui-grid">
          ${opts.map(v => `<button class="ui-btn secondary" data-chg="${v}">Resto €${v}</button>`).join('')}
        </div>
      </div>
    `;
    this.game.ui.openModal('Turno Cassiere Supermercato', html, (body) => {
      body.querySelectorAll('[data-chg]').forEach(btn => {
        btn.onclick = () => {
          const val = Number(btn.getAttribute('data-chg'));
          if (val === correctChange) {
            this.game.workedToday = true;
            this.game.addCash(76);
            this.game.state.reputation += 2;
            this.game.sound.playCashRegister();
            this.game.ui.showToast('Resto perfetto! Turno completato: +€76 netti e +2 Reputazione.');
          } else {
            this.game.ui.showToast(`Resto errato (era €${correctChange})! Il direttore ti richiama.`);
            this.game.state.reputation = Math.max(-100, this.game.state.reputation - 1);
          }
          this.game.weather.advanceMinutes(90);
          this.game.ui.closeModal();
          this.game.syncCloudNow();
        };
      });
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
            <button class="ui-btn success" id="dep-200">Deposita €200</button>
            <button class="ui-btn success" id="dep-all">Deposita Tutto</button>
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
      body.querySelector('#dep-200').onclick = () => {
        if (this.game.spendCash(200)) {
          this.game.addBankMoney(200, 'Deposito contanti');
          this.openBankCounterModal();
        }
      };
      body.querySelector('#dep-all').onclick = () => {
        const amt = Math.floor(s.cashEur);
        if (amt > 0 && this.game.spendCash(amt)) {
          this.game.addBankMoney(amt, 'Deposito totale');
          this.openBankCounterModal();
        }
      };
      body.querySelector('#wit-200').onclick = () => {
        if (s.bankBalanceEur >= 200) {
          s.bankBalanceEur -= 200;
          this.game.addCash(200);
          this.game.logTransaction('-€200 Prelievo sportello');
          this.openBankCounterModal();
        } else this.game.ui.showToast('Saldo bancario insufficiente.');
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
          this.game.sound.playCashRegister();
          this.game.ui.showToast('Operazione gestita correttamente: +€136 netti e +4 Reputazione!');
        } else {
          this.game.state.reputation = Math.max(-100, this.game.state.reputation - 4);
          this.game.ui.showToast('Errore di controllo bancario! Reputazione -4.');
        }
        this.game.weather.advanceMinutes(120);
        this.game.ui.closeModal();
        this.game.syncCloudNow();
      };
      body.querySelector('#btn-approve').onclick = () => resolve(true);
      body.querySelector('#btn-reject').onclick = () => resolve(false);
    });
  }

  startBankVaultRobbery(building) {
    const s = this.game.state;
    const html = `
      <div class="ui-card" style="border-color:rgba(239,68,68,0.6)">
        <h4>RAPINA AL CAVEAU — ${building.name}</h4>
        <p>Sblocca la combinazione elettronica del caveau! Rischio immediato: <strong>4 Stelle Wanted</strong> e intervento volanti Polizia.</p>
        <p class="mono" style="color:#38bdf8">Indizio codice: Anno di partenza del gioco (4 cifre)</p>
        <input class="ui-input mono" id="vault-code" placeholder="Inserisci codice..." maxlength="6" />
        <button class="ui-btn danger" id="crack-vault">Forza Caveau</button>
      </div>
    `;
    this.game.ui.openModal('Rapina al Caveau', html, (body) => {
      body.querySelector('#crack-vault').onclick = () => {
        const val = body.querySelector('#vault-code').value.trim();
        this.game.sound.playBankAlarm();
        s.wantedLevel = Math.min(5, Math.max(4, s.wantedLevel + 3));
        if (val === '2023') {
          const loot = 4500 + Math.floor(Math.random() * 3500);
          this.game.addCash(loot);
          s.reputation = Math.max(-100, s.reputation - 15);
          this.game.ui.showToast(`CAVEAU APERTO! Bottino +€${loot}! Scappa dalla Polizia!`);
        } else {
          this.game.ui.showToast('Codice errato! Allarme scattato, Polizia fuori dalla banca!');
        }
        this.game.ui.closeModal();
        this.game.syncCloudNow();
      };
    });
  }

  // --- GAME DEVELOPER TEAM MINIGAME (Reviews & Sales affect salary & reputation!) ---
  openGameDevModal() {
    const s = this.game.state;
    const pay = computePayroll('gamedev', s.devSalaryBonus);
    const html = `
      <div class="ui-card">
        <h4>NovaPlay Game Studio — Sviluppo Videogiochi in Team</h4>
        <p>Giochi pubblicati: <strong>${s.devGamesReleased}</strong> | Bonus/Malus stipendio attuale: <strong class="mono">${s.devSalaryBonus >= 0 ? '+' : ''}€${s.devSalaryBonus}/sett</strong> (Stipendio netto stimato: €${pay.netMonthly}/mese)</p>
        <label>Titolo del progetto</label>
        <input class="ui-input" id="gd-title" value="Metropoli Drift ${s.devGamesReleased + 1}" />
        <label>Genere</label>
        <select class="ui-select" id="gd-genre">
          <option value="Open-World Action">Open-World Action (Alta richiesta)</option>
          <option value="Simulatore Medico">Simulatore Medico (Nicchia fedele)</option>
          <option value="Racing PBR">Racing PBR (Adrenalina)</option>
          <option value="RPG Fantasy">RPG Fantasy (Ambizioso)</option>
        </select>
        <label>Priorità del Team nello Sprint</label>
        <select class="ui-select" id="gd-focus">
          <option value="polish">Fix Bug & Ottimizzazione 60 FPS (Alta qualità)</option>
          <option value="mechanics">Nuove Meccaniche & IA Avanzata (Bilanciato)</option>
          <option value="rush">Lancio Affrettato con Bug (Alto rischio Flop!)</option>
        </select>
        <button class="ui-btn" id="gd-ship">Completa Sprint, Risolvi Bug & Lancia Gioco</button>
      </div>
    `;
    this.game.ui.openModal('Team Sviluppo Videogiochi', html, (body) => {
      body.querySelector('#gd-ship').onclick = () => {
        const title = body.querySelector('#gd-title').value.trim() || 'Nuovo Gioco';
        const focus = body.querySelector('#gd-focus').value;
        // Interactive bug-fix bonus + launch outcome
        let baseScore = focus === 'polish' ? 76 : focus === 'mechanics' ? 68 : 34;
        const score = Math.max(18, Math.min(99, baseScore + Math.floor(Math.random() * 25) - 6));
        const salesK = Math.max(5, Math.round((score * score) / 14));
        s.devGamesReleased += 1;
        this.game.workedToday = true;

        let msg = '';
        if (score >= 75) {
          const raise = 140;
          const bonusEur = 420 + score * 4;
          s.devSalaryBonus += raise;
          s.reputation += 12;
          this.game.addBankMoney(bonusEur, `Royalties Hit "${title}" (${score}/100)`);
          msg = `SUCCESSO! "${title}" voto ${score}/100 (${salesK}k copie)! Stipendio +€${raise}/sett, Reputazione +12, Bonus +€${bonusEur}!`;
        } else if (score >= 55) {
          const bonusEur = 160;
          s.reputation += 3;
          this.game.addBankMoney(bonusEur, `Vendite "${title}" (${score}/100)`);
          msg = `Lancio discreto per "${title}" (${score}/100, ${salesK}k copie). Bonus +€${bonusEur}, Reputazione +3.`;
        } else {
          const cut = -110;
          s.devSalaryBonus = Math.max(-450, s.devSalaryBonus + cut);
          s.reputation = Math.max(-100, s.reputation - 10);
          msg = `FLOP! "${title}" stroncato (${score}/100, bug al lancio)! Stipendio ${cut}€/sett e Reputazione -10!`;
        }
        this.game.weather.advanceMinutes(180);
        this.game.ui.showToast(msg);
        this.game.ui.closeModal();
        this.game.syncCloudNow();
      };
    });
  }

  // --- CLEANER / GARBAGE / COURIER / TAXI / SECURITY ---
  openFieldWorkModal() {
    const html = `
      <div class="ui-grid">
        <div class="ui-card">
          <h4>Raccolta Rifiuti (Camion AMA)</h4>
          <p>Prendi il Camion Rifiuti fuori dal deposito e raccogli i sacchi al punto GPS cittadino (+€145 netti).</p>
          <button class="ui-btn success" id="work-garbage">Avvia Percorso Camion Rifiuti</button>
        </div>
        <div class="ui-card">
          <h4>Addetto alle Pulizie</h4>
          <p>Turno rapido di pulizia ambienti aziendali e sanitari (+€72 netti, +2 Reputazione).</p>
          <button class="ui-btn" id="work-clean">Pulisci Edificio Ora</button>
        </div>
        <div class="ui-card">
          <h4>Corriere Espresso / Tassista</h4>
          <p>Consegna un pacco o accompagna un passeggero verso Valverde o Pietralta (+€165 netti).</p>
          <button class="ui-btn secondary" id="work-courier">Accetta Corsa / Consegna</button>
        </div>
        <div class="ui-card">
          <h4>Guardia di Sicurezza</h4>
          <p>Completa un giro di vigilanza antifurto nel quartiere (+€105 netti, +3 Reputazione).</p>
          <button class="ui-btn secondary" id="work-sec">Completa Turno Vigilanza</button>
        </div>
      </div>
    `;
    this.game.ui.openModal('Turni Servizi, Logistica & Sicurezza', html, (body) => {
      body.querySelector('#work-garbage').onclick = () => {
        const pt = this.game.world.trashPoints[Math.floor(Math.random() * this.game.world.trashPoints.length)];
        this.game.startActiveFieldMission({
          type: 'garbage',
          title: `Raccolta Rifiuti: raggiungi ${pt.label}`,
          x: pt.x, z: pt.z, reward: 145, rep: 4
        });
        this.game.ui.closeModal();
      };
      body.querySelector('#work-clean').onclick = () => {
        this.game.workedToday = true;
        this.game.addBankMoney(72, 'Turno Pulizie Edificio (Netto)');
        this.game.state.reputation += 2;
        this.game.weather.advanceMinutes(75);
        this.game.ui.showToast('Pulizia completata! +€72 netti e +2 Reputazione.');
        this.game.ui.closeModal();
        this.game.syncCloudNow();
      };
      body.querySelector('#work-courier').onclick = () => {
        const dests = [
          { x: 0, z: -555, label: 'Valverde Centro' },
          { x: 555, z: 0, label: 'Pietralta Piazza' },
          { x: 99, z: 33, label: 'Centro Commerciale Galleria' }
        ];
        const d = dests[Math.floor(Math.random() * dests.length)];
        this.game.startActiveFieldMission({
          type: 'courier',
          title: `Corriere/Taxi: porta a ${d.label}`,
          x: d.x, z: d.z, reward: 165, rep: 4
        });
        this.game.ui.closeModal();
      };
      body.querySelector('#work-sec').onclick = () => {
        this.game.workedToday = true;
        this.game.addBankMoney(105, 'Turno Guardia di Sicurezza (Netto)');
        this.game.state.reputation += 3;
        this.game.weather.advanceMinutes(90);
        this.game.ui.showToast('Pattuglia sicurezza completata! +€105 netti e +3 Reputazione.');
        this.game.ui.closeModal();
        this.game.syncCloudNow();
      };
    });
  }
}
