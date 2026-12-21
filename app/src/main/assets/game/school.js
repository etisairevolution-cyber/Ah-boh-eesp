import { computePayroll } from './economy_jobs.js';

// School / University with real calendar schedule (Mon-Fri 08:30-13:30 and 14:30-17:30),
// Student enrollment, 3-question University Medical Exam (#142), and Teacher Career Exam.

const TEACHER_EXAM_QUESTIONS = [
  {
    q: 'Qual è l\'orario standard delle lezioni scolastiche in questa città?',
    opts: ['Lun-Ven 08:30-13:30 e 14:30-17:30', 'Solo Domenica notte', '24 ore su 24'],
    ans: 0
  },
  {
    q: 'Con 103€ giornalieri lordi e trattenute totali del 10% (5% tasse + 5% contributi), qual è il netto giornaliero?',
    opts: ['€103,00', '€92,70', '€75,00'],
    ans: 1
  },
  {
    q: 'Quale organo pompa il sangue ossigenato nel corpo umano?',
    opts: ['Fegato', 'Cuore', 'Rene'],
    ans: 1
  },
  {
    q: 'Qual è la capitale d\'Italia e sede istituzionale?',
    opts: ['Milano', 'Napoli', 'Roma'],
    ans: 2
  },
  {
    q: 'Cosa succede se un insegnante fa ripetute assenze ingiustificate?',
    opts: ['Riceve un aumento', 'Riceve richiami fino al licenziamento', 'Nulla'],
    ans: 1
  }
];

const MEDICAL_EXAM_QUESTIONS = [
  {
    q: 'Quale intervento immediato è richiesto in caso di Fibrillazione Ventricolare senza polso?',
    opts: ['Solo osservazione', 'Defibrillazione immediata 200J', 'Impacco di ghiaccio'],
    ans: 1
  },
  {
    q: 'Nel Triage del Pronto Soccorso, quale codice indica pericolo di vita immediato?',
    opts: ['Codice Verde', 'Codice Giallo', 'Codice Rosso'],
    ans: 2
  },
  {
    q: 'Quale farmaco è salvavita nello shock anafilattico acuto?',
    opts: ['Adrenalina intramuscolo', 'Vitamina C', 'Collirio'],
    ans: 0
  }
];

const STUDENT_LESSONS = [
  { subject: 'Anatomia & Medicina', q: 'Quale esame registra l\'attività elettrica del cuore?', opts: ['Elettrocardiogramma (ECG)', 'Radiografia dentale', 'Spirometria'], ans: 0 },
  { subject: 'Economia & Diritto', q: 'Su €1.000 lordi con -5% tasse e -5% contributi, quanto resta netto?', opts: ['€950', '€900', '€800'], ans: 1 },
  { subject: 'Fisica & Ingegneria', q: 'Quale forza rallenta un\'auto in frenata sull\'asfalto?', opts: ['Attrito', 'Galleggiamento', 'Magnetismo'], ans: 0 }
];

export class SchoolController {
  constructor(game) {
    this.game = game;
  }

  isSchoolOpen(parts) {
    const isWeekday = parts.dayOfWeek >= 1 && parts.dayOfWeek <= 5;
    const h = parts.hourFloat;
    const morning = h >= 8.5 && h <= 13.5;
    const afternoon = h >= 14.5 && h <= 17.5;
    return isWeekday && (morning || afternoon);
  }

  advanceToNextClassSlot() {
    let safety = 0;
    while (!this.isSchoolOpen(this.game.weather.getDateParts()) && safety < 400) {
      this.game.weather.advanceMinutes(30);
      safety++;
    }
    this.game.sound.playSchoolBell();
    this.game.ui.showToast(`Campanella! Ora sei in orario di lezione (${this.game.weather.getDateParts().formatted}).`);
  }

  openSchoolModal() {
    const s = this.game.state;
    const parts = this.game.weather.getDateParts();
    const openNow = this.isSchoolOpen(parts);
    const teacherPay = computePayroll('teacher');

    const html = `
      <div class="ui-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
          <h4>Scuola & Università Metropoli</h4>
          <span class="pill ${openNow ? 'green' : 'red'}">${openNow ? 'LEZIONI IN CORSO' : 'FUORI ORARIO'}</span>
        </div>
        <p>Orario ufficiale: <strong>Lun–Ven 08:30–13:30 e 14:30–17:30</strong> • Adesso: <span class="mono">${parts.formatted}</span></p>
        ${!openNow ? '<button class="ui-btn secondary" id="btn-wait-class">Attendi la prossima fascia oraria di lezione</button>' : ''}
      </div>
      <div class="ui-grid">
        <div class="ui-card">
          <h4>Facoltà di Medicina & Università</h4>
          <p>Crediti: <strong>${s.studentCredits}/30 CFU</strong> ${s.medicalCertified ? '<span class="pill green">Laurea Medica Ottenuta!</span>' : '(supera l\'Esame di Medicina o 30 CFU per Chirurgo & Cardiologo)'}</p>
          <div style="display:flex;flex-direction:column;gap:8px">
            <button class="ui-btn" id="btn-attend-student" ${openNow ? '' : 'disabled'}>Frequenta Lezione (+10 CFU & +5 Rep)</button>
            ${!s.medicalCertified ? '<button class="ui-btn success" id="btn-med-exam">Esame Universitario di Medicina (3 Domande)</button>' : ''}
          </div>
        </div>
        <div class="ui-card">
          <h4>Carriera Insegnante (103€/giorno Lordi)</h4>
          <p class="mono" style="font-size:11px">Lordo: €103/g (€${teacherPay.weeklyGross}/sett | €${teacherPay.monthlyGross}/mese)<br/>-5% tasse, -5% contributi → <strong style="color:#22c55e">Netto: €${teacherPay.dailyNet}/g (€${teacherPay.netMonthly}/mese)</strong></p>
          ${!s.teacherCertified
            ? '<button class="ui-btn" id="btn-teacher-exam">Sostieni Esame di Abilitazione Insegnante</button>'
            : s.jobId === 'teacher'
              ? `<button class="ui-btn success" id="btn-teach-class" ${openNow ? '' : 'disabled'}>Tieni Lezione in Aula (+€${teacherPay.dailyNet} netti)</button>`
              : '<button class="ui-btn" id="btn-hire-teacher">Abilitato! Firma Contratto Insegnante (30gg)</button>'
          }
        </div>
      </div>
    `;

    this.game.ui.openModal('Scuola & Università', html, (body) => {
      const waitBtn = body.querySelector('#btn-wait-class');
      if (waitBtn) waitBtn.onclick = () => { this.advanceToNextClassSlot(); this.openSchoolModal(); };

      body.querySelector('#btn-attend-student').onclick = () => this.startStudentLesson();

      const medExamBtn = body.querySelector('#btn-med-exam');
      if (medExamBtn) medExamBtn.onclick = () => this.startMedicalExam();

      const examBtn = body.querySelector('#btn-teacher-exam');
      if (examBtn) examBtn.onclick = () => this.startTeacherExam();

      const hireBtn = body.querySelector('#btn-hire-teacher');
      if (hireBtn) hireBtn.onclick = () => {
        this.game.economy.hireForJob('teacher');
        this.openSchoolModal();
      };

      const teachBtn = body.querySelector('#btn-teach-class');
      if (teachBtn) teachBtn.onclick = () => {
        this.game.workedToday = true;
        this.game.addBankMoney(teacherPay.dailyNet, 'Lezione Insegnante (Netto €92,70)');
        s.reputation += 4;
        if (s.stats) s.stats.lavoriCompletati = (s.stats.lavoriCompletati || 0) + 1;
        this.game.weather.advanceMinutes(60);
        this.game.sound.playSchoolBell();
        this.game.ui.showToast(`Stipendio netto +€${teacherPay.dailyNet} • Tasse -10% (+4 REP)`);
        this.game.ui.closeModal();
        this.game.syncCloudNow();
      };
    });
  }

  startMedicalExam() {
    let idx = 0;
    let score = 0;
    const renderQ = () => {
      const q = MEDICAL_EXAM_QUESTIONS[idx];
      const html = `
        <div class="ui-card">
          <span class="pill green">Esame Medicina • Domanda ${idx + 1} / ${MEDICAL_EXAM_QUESTIONS.length}</span>
          <h4>Abilitazione Chirurgo & Cardiologo</h4>
          <p>${q.q}</p>
          ${q.opts.map((o, i) => `<button class="ui-btn secondary" data-mex="${i}">${o}</button>`).join('')}
        </div>
      `;
      this.game.ui.openModal('Esame Universitario di Medicina', html, (body) => {
        body.querySelectorAll('[data-mex]').forEach(btn => {
          btn.onclick = () => {
            if (Number(btn.getAttribute('data-mex')) === q.ans) score++;
            idx++;
            if (idx < MEDICAL_EXAM_QUESTIONS.length) {
              renderQ();
            } else {
              if (score >= 2) {
                this.game.state.medicalCertified = true;
                this.game.state.studentCredits = Math.max(30, this.game.state.studentCredits);
                this.game.state.reputation += 12;
                this.game.sound.playSchoolBell();
                this.game.ui.showToast(`LAUREA MEDICA CONSEGUITA (${score}/3)! Ora puoi fare Chirurgo e Cardiologo!`);
              } else {
                this.game.ui.showToast(`Esame non superato (${score}/3, servono almeno 2/3). Riprova!`);
              }
              this.game.ui.closeModal();
              this.game.syncCloudNow();
            }
          };
        });
      });
    };
    renderQ();
  }

  startStudentLesson() {
    const lesson = STUDENT_LESSONS[Math.floor(Math.random() * STUDENT_LESSONS.length)];
    const html = `
      <div class="ui-card">
        <span class="pill cyan">${lesson.subject}</span>
        <h4>Domanda d'Aula</h4>
        <p>${lesson.q}</p>
        ${lesson.opts.map((o, i) => `<button class="ui-btn secondary" data-ans="${i}">${o}</button>`).join('')}
      </div>
    `;
    this.game.ui.openModal('Lezione Universitaria', html, (body) => {
      body.querySelectorAll('[data-ans]').forEach(btn => {
        btn.onclick = () => {
          const ok = Number(btn.getAttribute('data-ans')) === lesson.ans;
          const s = this.game.state;
          this.game.weather.advanceMinutes(60);
          if (ok) {
            s.studentCredits = Math.min(100, s.studentCredits + 10);
            s.reputation += 5;
            if (s.studentCredits >= 30 && !s.medicalCertified) {
              s.medicalCertified = true;
              this.game.ui.showToast('LAUREA MEDICA CONSEGUITA! Ora puoi diventare Chirurgo e Cardiologo!');
            } else {
              this.game.ui.showToast(`Risposta esatta! +10 CFU (${s.studentCredits}/30) e +5 REP.`);
            }
            this.game.sound.playSchoolBell();
          } else {
            this.game.ui.showToast('Risposta errata! Ripassa e riprova nella prossima lezione.');
          }
          this.game.ui.closeModal();
          this.game.syncCloudNow();
        };
      });
    });
  }

  startTeacherExam() {
    let idx = 0;
    let score = 0;
    const renderQ = () => {
      const q = TEACHER_EXAM_QUESTIONS[idx];
      const html = `
        <div class="ui-card">
          <span class="pill">Domanda ${idx + 1} / ${TEACHER_EXAM_QUESTIONS.length}</span>
          <h4>Esame Abilitazione Insegnante</h4>
          <p>${q.q}</p>
          ${q.opts.map((o, i) => `<button class="ui-btn secondary" data-ex="${i}">${o}</button>`).join('')}
        </div>
      `;
      this.game.ui.openModal('Test Interattivo Insegnante', html, (body) => {
        body.querySelectorAll('[data-ex]').forEach(btn => {
          btn.onclick = () => {
            if (Number(btn.getAttribute('data-ex')) === q.ans) score++;
            idx++;
            if (idx < TEACHER_EXAM_QUESTIONS.length) {
              renderQ();
            } else {
              if (score >= 4) {
                this.game.state.teacherCertified = true;
                this.game.state.jobId = 'teacher';
                this.game.state.jobSpecialty = 'Insegnante Scuola / Università';
                this.game.state.jobDaysLeft = 30;
                this.game.state.jobWarnings = 0;
                this.game.state.reputation += 10;
                this.game.sound.playSchoolBell();
                this.game.ui.showToast(`ESAME SUPERATO (${score}/5)! Assunto come Insegnante (€92,70 netti/g)!`);
              } else {
                this.game.ui.showToast(`Esame non superato (${score}/5, servono almeno 4/5). Riprova!`);
              }
              this.game.ui.closeModal();
              this.game.syncCloudNow();
            }
          };
        });
      });
    };
    renderQ();
  }
}
