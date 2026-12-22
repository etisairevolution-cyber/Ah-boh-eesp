// Playable Medical Careers (ER Nurse + 4 Doctor Specializations: Surgeon, ER Doctor, Cardiologist, GP/Internist)
// + Paid ER Healing across all 3 cities (Metropoli, Valverde, Pietralta).

export class MedicalController {
  constructor(game) {
    this.game = game;
    this.ecgAnimId = null;
  }

  openErCureModal(building) {
    const s = this.game.state;
    const html = `
      <div class="ui-card">
        <h4>${building.name} — Accettazione Pazienti</h4>
        <p>Salute attuale: <strong>${s.health}/100 HP</strong>. Il Pronto Soccorso stabilizza ferite e ricarica completamente la salute.</p>
        <button class="ui-btn success" id="btn-heal-now">Curati al Pronto Soccorso (100% HP) — €120</button>
      </div>
    `;
    this.game.ui.openModal('Pronto Soccorso — Cure', html, (body) => {
      body.querySelector('#btn-heal-now').onclick = () => {
        if (s.health >= 100) {
          this.game.ui.showToast('Sei già in perfetta salute!');
          return;
        }
        if (this.game.spendCash(120) || this.game.spendBank(120, 'Ticket Pronto Soccorso')) {
          s.health = 100;
          this.game.sound.playBeep(980, 0.14, 0.18);
          this.game.ui.showToast('Cure completate: Salute ripristinata al 100%!');
          this.game.ui.closeModal();
          this.game.syncCloudNow();
        } else {
          this.game.ui.showToast('Fondi insufficienti (€120 richiesti).');
        }
      };
    });
  }

  openMedicalShiftHub(building) {
    const s = this.game.state;
    const isDoctorContract = s.jobId && s.jobId.startsWith('doc_');
    const html = `
      <div class="ui-card">
        <h4>Reparto Sanitario — ${building.name}</h4>
        <p>Pazienti curati: <strong>${s.patientsTreated}</strong> | REP: <strong>${s.reputation}</strong> | Lavoro: <strong>${s.jobSpecialty || 'Tirocinio libero'}</strong></p>
        ${isDoctorContract ? '<button class="ui-btn success" id="med-quick-doc" style="margin-top:8px">Turno Visite Mediche Rapide (+€240 netti)</button>' : ''}
      </div>
      <div class="ui-grid">
        <div class="ui-card">
          <span class="pill cyan">Pronto Soccorso</span>
          <h4>1. Infermiere al PS</h4>
          <p>Triage codici Verde/Giallo/Rosso, stabilizzazione parametri, medicazioni rapide e flebo.</p>
          <button class="ui-btn" id="med-nurse">Turno Infermiere PS</button>
        </div>
        <div class="ui-card">
          <span class="pill red">Sala Operatoria • Top €</span>
          <h4>2. Chirurgo</h4>
          <p>Procedura chirurgica di precisione: incisione, controllo emorragia/battito e sutura su paziente critico.</p>
          <button class="ui-btn" id="med-surgeon">Sala Operatoria (Chirurgo)</button>
        </div>
        <div class="ui-card">
          <span class="pill">Urgenza PS</span>
          <h4>3. Medico d'Urgenza</h4>
          <p>Diagnosi lampo su traumi e incidenti gravi con scelta immediata della terapia salvavita.</p>
          <button class="ui-btn" id="med-er">Turno Medico d'Urgenza</button>
        </div>
        <div class="ui-card">
          <span class="pill green">Unità Coronarica</span>
          <h4>4. Cardiologo</h4>
          <p>Monitoraggio tracciato ECG in tempo reale, aritmie/infarti, farmaci mirati o defibrillazione.</p>
          <button class="ui-btn" id="med-cardio">Monitor ECG (Cardiologo)</button>
        </div>
        <div class="ui-card">
          <span class="pill cyan">Ambulatorio</span>
          <h4>5. Medico di Base / Internista</h4>
          <p>Visita in ambulatorio: ascolta i sintomi, scegli esami diagnostici e prescrivi la terapia giusta.</p>
          <button class="ui-btn" id="med-gp">Visita Ambulatorio (Base)</button>
        </div>
      </div>
    `;
    this.game.ui.openModal('Carriere Mediche Giocabili', html, (body) => {
      const qBtn = body.querySelector('#med-quick-doc');
      if (qBtn) qBtn.onclick = () => this.startGpConsultation();
      body.querySelector('#med-nurse').onclick = () => this.startNurseTriage();
      body.querySelector('#med-surgeon').onclick = () => this.startSurgeonMinigame();
      body.querySelector('#med-er').onclick = () => this.startEmergencyDoctor();
      body.querySelector('#med-cardio').onclick = () => this.startCardiologistECG();
      body.querySelector('#med-gp').onclick = () => this.startGpConsultation();
    });
  }

  _rewardMedicalOutcome(success, netPay, repDelta, msg) {
    const s = this.game.state;
    this.game.workedToday = true;
    this.game.weather.advanceMinutes(45);
    if (success) {
      s.patientsTreated += 1;
      s.reputation += repDelta;
      if (s.stats) s.stats.lavoriCompletati = (s.stats.lavoriCompletati || 0) + 1;
      this.game.addBankMoney(netPay, `Turno Medico/Sanitario Netto`);
      this.game.sound.playCashRegister();
      this.game.ui.showToast(`Stipendio netto +€${netPay} • Tasse -10% (${msg})`);
      this.game.story?.notifyEvent('work_shift_done');
    } else {
      s.reputation = Math.max(-100, s.reputation - Math.abs(repDelta));
      if ((s.jobId && s.jobId.startsWith('doc_')) || s.jobId === 'nurse_er') {
        s.jobWarnings = Math.min(3, s.jobWarnings + 1);
      }
      this.game.ui.showToast(`ERRORE CLINICO! ${msg} (REP -${Math.abs(repDelta)}, richiamo registrato)`);
    }
    this.game.ui.closeModal();
    this.game.syncCloudNow();
  }

  // 1. ER NURSE TRIAGE
  startNurseTriage() {
    const cases = [
      { patient: 'Ciclista caduto: emorragia arteriosa e pressione 75/45, confuso.', code: 'ROSSO', action: 'Laccio emostatico + Flebo rapida + Sala Rossa' },
      { patient: 'Uomo 52 anni: dolore toracico moderato, sudorazione fredda, SpO2 93%.', code: 'GIALLO', action: 'Monitor ECG + Ossigeno + Accesso venoso' },
      { patient: 'Ragazzo 24 anni: escoriazione lieve al gomito, parametri stabili.', code: 'VERDE', action: 'Disinfezione, medicazione rapida e dimissione' }
    ];
    const c = cases[Math.floor(Math.random() * cases.length)];
    const html = `
      <div class="ui-card">
        <h4>Triage Pronto Soccorso — Infermiere</h4>
        <p><strong>Paziente in ingresso:</strong> ${c.patient}</p>
        <p>1) Assegna il Codice Triage corretto e applica l'intervento infermieristico:</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="ui-btn success" data-code="VERDE">Codice VERDE — Medicazione Rapida</button>
          <button class="ui-btn" data-code="GIALLO">Codice GIALLO — Flebo & Monitoraggio</button>
          <button class="ui-btn danger" data-code="ROSSO">Codice ROSSO — Stabilizzazione Immediata</button>
        </div>
      </div>
    `;
    this.game.ui.openModal('Infermiere PS — Gestione Triage', html, (body) => {
      body.querySelectorAll('[data-code]').forEach(btn => {
        btn.onclick = () => {
          const ok = btn.getAttribute('data-code') === c.code;
          this._rewardMedicalOutcome(
            ok, 128, ok ? 5 : 4,
            ok ? `Triage ${c.code} perfetto (${c.action})!` : `Codice errato: era ${c.code}!`
          );
        };
      });
    });
  }

  // 2. SURGEON PRECISION OPERATING ROOM MINIGAME
  startSurgeonMinigame() {
    let step = 1; // 1=Incisione, 2=Controllo emorragia/battito, 3=Sutura
    let pos = 0;
    let dir = 1;
    let raf = null;

    const render = () => {
      const titles = {
        1: 'Fase 1/3: INCISIONE DI PRECISIONE (ferma il bisturi nella zona verde)',
        2: 'Fase 2/3: CONTROLLO EMORRAGIA & BATTITO (clampa nella zona verde)',
        3: 'Fase 3/3: SUTURA CHIRURGICA FINALE (chiudi nella zona verde)'
      };
      const html = `
        <div class="ui-card">
          <h4>Sala Operatoria — Chirurgo</h4>
          <p>${titles[step]}</p>
          <div style="position:relative;height:30px;background:#0b1220;border:1px solid #334155;border-radius:10px;overflow:hidden">
            <div style="position:absolute;left:38%;width:24%;top:0;bottom:0;background:rgba(34,197,94,0.42);border-left:2px solid #22c55e;border-right:2px solid #22c55e"></div>
            <div id="surg-cursor" style="position:absolute;left:0%;width:8px;top:0;bottom:0;background:#f59e0b;box-shadow:0 0 10px #f59e0b"></div>
          </div>
          <button class="ui-btn" id="surg-act">Esegui Manovra Chirurgica</button>
        </div>
      `;
      this.game.ui.openModal('Intervento Chirurgico', html, (body) => {
        const cursor = body.querySelector('#surg-cursor');
        const speed = 1.25 + step * 0.35;
        const tick = () => {
          pos += dir * speed;
          if (pos >= 97) { pos = 97; dir = -1; }
          if (pos <= 0) { pos = 0; dir = 1; }
          cursor.style.left = `${pos}%`;
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);

        body.querySelector('#surg-act').onclick = () => {
          cancelAnimationFrame(raf);
          const inZone = pos >= 36 && pos <= 64;
          if (!inZone) {
            this._rewardMedicalOutcome(false, 0, 8, 'Complicanza intraoperatoria per manovra fuori zona!');
            return;
          }
          this.game.sound.playBeep(1120, 0.09, 0.16);
          if (step < 3) {
            step += 1;
            render();
          } else {
            this._rewardMedicalOutcome(true, 395, 12, 'Intervento chirurgico riuscito al 100%! Paziente salvo');
          }
        };
      }, () => cancelAnimationFrame(raf));
    };
    render();
  }

  // 3. EMERGENCY DOCTOR RAPID DIAGNOSIS
  startEmergencyDoctor() {
    const cases = [
      {
        caseTxt: 'Incidente autostradale A1: paziente dispnoico, assenza murmure polmone dx, trachea deviata.',
        correct: 0,
        opts: ['Decompressione toracica + drenaggio (Pneumotorace iperteso)', 'Antibiotico orale e riposo', 'Gesso all\'avambraccio']
      },
      {
        caseTxt: 'Shock anafilattico acuto: edema glottide, orticaria diffusa, pressione 68/40.',
        correct: 1,
        opts: ['Solo paracetamolo 500mg', 'Adrenalina intramuscolo immediata + O2 + fluidi EV', 'Radiografia del ginocchio']
      }
    ];
    const c = cases[Math.floor(Math.random() * cases.length)];
    const html = `
      <div class="ui-card">
        <h4>Medico d'Urgenza — Emergenza Trauma</h4>
        <p>${c.caseTxt}</p>
        <p>Scegli immediatamente la terapia corretta per evitare l'aggravamento:</p>
        ${c.opts.map((o, idx) => `<button class="ui-btn secondary" data-er="${idx}">${o}</button>`).join('')}
      </div>
    `;
    this.game.ui.openModal('Medico d\'Urgenza — Pronto Soccorso', html, (body) => {
      body.querySelectorAll('[data-er]').forEach(btn => {
        btn.onclick = () => {
          const ok = Number(btn.getAttribute('data-er')) === c.correct;
          this._rewardMedicalOutcome(
            ok, 265, ok ? 9 : 6,
            ok ? 'Diagnosi d\'urgenza impeccabile, paziente stabilizzato!' : 'Terapia inadeguata, paziente aggravato!'
          );
        };
      });
    });
  }

  // 4. CARDIOLOGIST LIVE ECG + DEFIBRILLATION / DRUGS
  startCardiologistECG() {
    const rhythms = [
      { name: 'Fibrillazione Ventricolare (FV)', chaotic: true, correct: 'defib', desc: 'Ritmo caotico letale senza polso!' },
      { name: 'Tachicardia Sopraventricolare (175 bpm)', chaotic: false, fast: true, correct: 'antiarr', desc: 'Battito molto accelerato ma regolare.' }
    ];
    const r = rhythms[Math.floor(Math.random() * rhythms.length)];
    let phase = 0;
    let raf = null;

    const html = `
      <div class="ui-card">
        <h4>Unità Coronarica — Monitor ECG Live</h4>
        <canvas class="ecg-canvas" id="ecg-live" width="520" height="84"></canvas>
        <p><strong>Rilevamento:</strong> ${r.name} — ${r.desc}</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="ui-btn danger" data-card="defib">Scarica Defibrillatore 200J</button>
          <button class="ui-btn" data-card="antiarr">Somministra Farmaco Antiaritmico EV</button>
          <button class="ui-btn secondary" data-card="wait">Solo Osservazione</button>
        </div>
      </div>
    `;
    this.game.ui.openModal('Cardiologo — Monitoraggio ECG', html, (body) => {
      const cv = body.querySelector('#ecg-live');
      const ctx = cv.getContext('2d');
      const draw = () => {
        ctx.fillStyle = '#06130b';
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let x = 0; x < cv.width; x++) {
          const t = (x + phase) * (r.fast ? 0.14 : 0.08);
          let y = 42;
          if (r.chaotic) {
            y += Math.sin(t * 2.7) * 18 + Math.cos(t * 5.3) * 12;
          } else {
            const mod = (t % 6.28);
            if (mod > 2.6 && mod < 3.1) y -= Math.sin((mod - 2.6) * 6.28) * 32;
            else y += Math.sin(t) * 3;
          }
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        phase += 3.5;
        raf = requestAnimationFrame(draw);
      };
      raf = requestAnimationFrame(draw);

      body.querySelectorAll('[data-card]').forEach(btn => {
        btn.onclick = () => {
          cancelAnimationFrame(raf);
          const ok = btn.getAttribute('data-card') === r.correct;
          this._rewardMedicalOutcome(
            ok, 315, ok ? 10 : 7,
            ok ? 'Ritmo sinusale ripristinato! Intervento cardiologico perfetto' : 'Intervento cardiologico errato!'
          );
        };
      });
    }, () => cancelAnimationFrame(raf));
  }

  // 5. GENERAL PRACTITIONER / INTERNIST
  startGpConsultation() {
    const cases = [
      { sym: 'Febbre 39°C da 3 giorni, tosse produttiva, crepitii basali all\'auscultazione.', correct: 0, opts: ['RX Torace + Terapia Antibiotica mirata', 'Collirio idratante', 'Solo integratore vitaminico'] },
      { sym: 'Sete intensa, poliuria, glicemia a digiuno 245 mg/dL, stanchezza cronica.', correct: 1, opts: ['Sciroppo per la tosse', 'Esame HbA1c + Piano Diabetologico e Metformina', 'Fisioterapia alla spalla'] }
    ];
    const c = cases[Math.floor(Math.random() * cases.length)];
    const html = `
      <div class="ui-card">
        <h4>Ambulatorio — Medico di Base / Internista</h4>
        <p><strong>Sintomi riferiti dal paziente:</strong> ${c.sym}</p>
        ${c.opts.map((o, idx) => `<button class="ui-btn secondary" data-gp="${idx}">${o}</button>`).join('')}
      </div>
    `;
    this.game.ui.openModal('Visita Internistica in Ambulatorio', html, (body) => {
      body.querySelectorAll('[data-gp]').forEach(btn => {
        btn.onclick = () => {
          const ok = Number(btn.getAttribute('data-gp')) === c.correct;
          this._rewardMedicalOutcome(
            ok, 210, ok ? 6 : 4,
            ok ? 'Diagnosi ambulatoriale corretta e paziente guarito!' : 'Prescrizione errata in ambulatorio!'
          );
        };
      });
    });
  }
}
