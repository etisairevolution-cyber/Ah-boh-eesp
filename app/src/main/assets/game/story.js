import * as THREE from 'three';
import { createHumanoidRig } from './vehicles.js';
import { getSurfaceHeight } from './world.js';
import { SEA_LEVEL, LIDO_DOCK_POS } from './world_flora.js';
import { getLambertMaterial, getBasicMaterial } from './materials.js';

// ============================================================================
// SEZIONE 6 — CAMPAGNA STORIA COMPLETA ("L'ISOLA D'ORO")
// Pure 10 Hz state machine, zero per-frame allocations, zero external binaries.
// 5 Chapters, 15 Playable Missions, 5 Main Characters, Legal/Criminal Branch,
// 2 Distinct Endings + Skippable Cutscenes/Credits + Post-Story Free Roam.
// ============================================================================

export const STORY_CHARACTERS = [
  {
    id: 'marco_bellini',
    name: 'Marco Bellini',
    role: 'Ex pilota e mediatore dell\'isola',
    location: 'Bar/Gelateria Lungomare Valverde',
    accent: '#f59e0b',
    shirtColor: 0x92400e,
    pantsColor: 0x1e293b,
    hatColor: null,
    outdoorPos: { x: -24, z: -962 },
    indoorBuildingType: null,
    bio: 'Ex pilota commerciale che conosce ogni rotta, dogana e hangar dell\'isola. Informale e furbo, ti guida nei primi passi su Nuova Vita.'
  },
  {
    id: 'isp_conti',
    name: 'Ispettore Matteo Conti',
    role: 'Polizia di Stato',
    location: 'Centrale Polizia Metropoli / Belvedere Pietralta / Lingotto',
    accent: '#38bdf8',
    shirtColor: 0x0369a1,
    pantsColor: 0x0f172a,
    hatColor: 0x0c4a6e,
    outdoorPos: { x: -84, z: 78 },
    pietraltaPos: { x: 932, z: -12 },
    lingottoPos: { x: -876, z: 254 },
    indoorBuildingType: null,
    bio: 'Ispettore della Polizia di Stato. Diretto e incorruttibile, indaga sul contrabbando costiero e premia chi sceglie la legalità (REP +).'
  },
  {
    id: 'elena_moretti',
    name: 'Dott.ssa Elena Moretti',
    role: 'Primario — Ospedale Metropoli',
    location: 'Hall Interna Ospedale Metropoli',
    accent: '#22d3ee',
    shirtColor: 0xf8fafc,
    pantsColor: 0x38bdf8,
    hatColor: null,
    outdoorPos: null,
    indoorBuildingType: 'hospital',
    bio: 'Primario di Medicina d\'Urgenza all\'Ospedale Centrale di Metropoli. Empatica e precisa, offre supporto medico e contatti riservati.'
  },
  {
    id: 'lorenzo_valli',
    name: 'Don Lorenzo Valli',
    role: 'Imprenditore ombra e capo contrabbando',
    location: 'Piazza Belvedere — Pietralta',
    accent: '#ef4444',
    shirtColor: 0x18181b,
    pantsColor: 0x09090b,
    hatColor: 0x7f1d1d,
    outdoorPos: { x: 948, z: 12 },
    indoorBuildingType: null,
    bio: 'Uomo d\'affari carismatico e spregiudicato che controlla i traffici del porto e della costa. Promette fortune rapide ad altissimo rischio (REP -).'
  },
  {
    id: 'clara_desantis',
    name: 'Direttrice Clara De Santis',
    role: 'Direttrice — Zecca di Stato Lingotto',
    location: 'Sala Stampa Banconote (Zecca di Stato)',
    accent: '#facc15',
    shirtColor: 0xcbd5e1,
    pantsColor: 0x334155,
    hatColor: null,
    outdoorPos: null,
    indoorBuildingType: 'zecca',
    bio: 'Professionista irreprensibile alla guida della Fabbrica dei Soldi di Lingotto. Unica custode dei protocolli di sicurezza del Caveau Blindato.'
  }
];

export const STORY_CHAPTERS = [
  { num: 1, title: 'Capitolo 1 — Un Nuovo Inizio', area: 'Periferia & Metropoli', missions: ['M1.1', 'M1.2', 'M1.3'] },
  { num: 2, title: 'Capitolo 2 — Le Onde di Valverde', area: 'Valverde & Lido', missions: ['M2.1', 'M2.2', 'M2.3'] },
  { num: 3, title: 'Capitolo 3 — Vento su Pietralta', area: 'Viadotto A4 & Pietralta (Il Bivio)', missions: ['M3.1', 'M3.2', 'M3.3'] },
  { num: 4, title: 'Capitolo 4 — Padroni del Cielo', area: 'Aeroporto, Hangar & Eliporti', missions: ['M4.1', 'M4.2', 'M4.3'] },
  { num: 5, title: 'Capitolo 5 — L\'Oro di Lingotto', area: 'Zecca di Stato (2 Finali)', missions: ['M5.1', 'M5.2', 'M5.3'] }
];

export const STORY_MISSIONS = [
  // === CAPITOLO 1 ===
  {
    id: 'M1.1', chapter: 1, title: 'Chiavi in Mano',
    summary: 'Rispondi a Marco Bellini, guarda CH 1 Notizie in TV e raggiungi Trova Lavoro a Metropoli.',
    rewardCash: 100, rewardRep: 2, nextMission: 'M1.2',
    steps: [
      { id: 'answer_marco', label: 'Rispondi alla chiamata di Marco Bellini', gps: { x: -231, z: 83, name: 'Monolocale Periferia' } },
      { id: 'watch_tv_ch1', label: 'Accendi la TV in Soggiorno su CH 1 Notizie', gps: { x: -231, z: 83, name: 'Monolocale Periferia (TV)' } },
      { id: 'reach_job_center', label: 'Esci e raggiungi Trova Lavoro a Metropoli', gps: { x: -33, z: 14, name: 'Trova Lavoro — Metropoli' } }
    ]
  },
  {
    id: 'M1.2', chapter: 1, title: 'Primo Guadagno',
    summary: 'Completa un turno (Supermercato o Ospedale), deposita ≥€100 e compra un Giubbotto o un\'arma in Armeria.',
    rewardCash: 150, rewardRep: 3, nextMission: 'M1.3',
    steps: [
      { id: 'complete_shift', label: 'Completa un turno (Supermercato EuroFresh o Ospedale)', gps: { x: -33, z: -80, name: 'Supermercato EuroFresh' } },
      { id: 'deposit_100', label: 'Deposita almeno €100 tramite ATM o Banca Mobile', gps: { x: 99, z: -13, name: 'Banca Centrale / ATM' } },
      { id: 'buy_gunshop', label: 'Acquista un Giubbotto Antiproiettile o un\'arma in Armeria', gps: { x: -99, z: 15, name: 'Armeria Centrale' } }
    ]
  },
  {
    id: 'M1.3', chapter: 1, title: 'Oltre il Casello',
    summary: 'Imbocca il Viadotto verso Valverde, paga il pass alla Dogana (€15) ed entra in centro.',
    rewardCash: 200, rewardRep: 2, nextMission: 'M2.1', unlockChapter: 2,
    steps: [
      { id: 'pay_valverde_toll', label: 'Raggiungi la Dogana di Valverde e paga il pass (€15)', gps: { x: 0, z: -720, name: 'Dogana Valverde' } },
      { id: 'enter_valverde', label: 'Entra nel centro di Valverde', gps: { x: 0, z: -880, name: 'Piazza Valverde' } }
    ]
  },
  // === CAPITOLO 2 ===
  {
    id: 'M2.1', chapter: 2, title: 'Incontro sul Lungomare',
    summary: 'Parla con Marco Bellini al Bar/Gelateria di Valverde e percorri la passerella fino al pontile.',
    rewardCash: 150, rewardRep: 2, nextMission: 'M2.2',
    steps: [
      { id: 'talk_marco_valv', label: 'Parla con Marco Bellini al Bar/Gelateria di Valverde', gps: { x: -24, z: -962, name: 'Marco Bellini (Bar Valverde)' } },
      { id: 'walk_pier', label: 'Percorri la passerella in legno fino al pontile del Lido', gps: { x: -46, z: -1042, name: 'Pontile Lido Valverde' } }
    ]
  },
  {
    id: 'M2.2', chapter: 2, title: 'Rotta tra gli Scogli',
    summary: 'Sali su un Motoscafo, attraversa 5 boe luminose entro 90s e rientra al pontile (<12 km/h).',
    rewardCash: 450, rewardRep: 3, nextMission: 'M2.3', timeLimit: 90,
    steps: [
      { id: 'board_boat', label: 'Sali su un Motoscafo Costiero ormeggiato al molo', gps: { x: -46, z: -1046, name: 'Motoscafo Costiero (Molo)' } },
      { id: 'hit_5_buoys', label: 'Attraversa in sequenza le 5 boe luminose al largo (90s)', gps: { x: 40, z: -1131, name: 'Boa 1/5 — Scogli Valverde' } },
      { id: 'dock_boat', label: 'Riporta il motoscafo al pontile rallentando sotto 12 km/h', gps: { x: -46, z: -1042, name: 'Pontile Lido Valverde' } }
    ]
  },
  {
    id: 'M2.3', chapter: 2, title: 'Relitto Sommerso',
    summary: 'Raggiungi la boa gialla, immergiti (profondità > 2.2) per recuperare la Valigetta e consegnala a Marco.',
    rewardCash: 600, rewardRep: 3, nextMission: 'M3.1', unlockChapter: 3,
    steps: [
      { id: 'dive_briefcase', label: 'Raggiungi la boa gialla nella baia e immergiti per la Valigetta', gps: { x: -253, z: -1132, name: 'Boa Gialla — Relitto Sommerso' } },
      { id: 'deliver_briefcase', label: 'Consegna la Valigetta Sigillata a Marco Bellini', gps: { x: -24, z: -962, name: 'Marco Bellini (Bar Valverde)' } }
    ]
  },
  // === CAPITOLO 3 ===
  {
    id: 'M3.1', chapter: 3, title: 'Salita al Borgo',
    summary: 'Attraversa i caselli lungo il Viadotto A4 verso Pietralta e raggiungi Piazza Belvedere.',
    rewardCash: 200, rewardRep: 2, nextMission: 'M3.2',
    steps: [
      { id: 'pass_pietralta_toll', label: 'Percorri il Viadotto A4 e passa la Dogana di Pietralta', gps: { x: 780, z: 0, name: 'Dogana Pietralta' } },
      { id: 'reach_belvedere', label: 'Raggiungi Piazza Belvedere panoramica di Pietralta', gps: { x: 940, z: 0, name: 'Piazza Belvedere Pietralta' } }
    ]
  },
  {
    id: 'M3.2', chapter: 3, title: 'Doppia Offerta (Il Bivio)',
    summary: 'Parla con Ispettore Conti e Don Lorenzo Valli al Belvedere e scegli ufficialmente la tua fazione.',
    rewardCash: 250, rewardRep: 0, nextMission: 'M3.3',
    steps: [
      { id: 'choose_faction', label: 'Parla con Ispettore Conti o Don Valli e scegli fazione (Legale/Criminale)', gps: { x: 940, z: 0, name: 'Bivio Belvedere Pietralta' } }
    ]
  },
  {
    id: 'M3.3', chapter: 3, title: 'Il Convoglio',
    summary: 'Legale: scorta il Furgone Blindato su A4 fino alla Banca. Criminale: intercettalo e semina 3★ Wanted.',
    rewardCash: 1000, rewardRep: 8, criminalCash: 1400, criminalRep: -8, nextMission: 'M4.1', unlockChapter: 4,
    steps: [
      { id: 'convoy_engage', label: 'Raggiungi il Furgone Blindato sul Viadotto A4', gps: { x: 640, z: -4, name: 'Furgone Blindato — Viadotto A4' } },
      { id: 'convoy_finish', label: 'Completa la scorta alla Banca / Recupera il plico e semina 3★', gps: { x: 99, z: -13, name: 'Banca Centrale Metropoli' } }
    ]
  },
  // === CAPITOLO 4 ===
  {
    id: 'M4.1', chapter: 4, title: 'Brevetto di Volo',
    summary: 'Decolla con l\'Aereo da Turismo dall\'hangar, attraversa 4 anelli sopra le 4 città e atterra in pista.',
    rewardCash: 800, rewardRep: 4, nextMission: 'M4.2', grantsFlightLicense: true,
    steps: [
      { id: 'board_touring', label: 'Entra nell\'hangar aperto e sali sull\'Aereo da Turismo', gps: { x: -195, z: 495, name: 'Hangar Aeroporto' } },
      { id: 'fly_4_rings', label: 'Attraversa i 4 anelli aerei panoramici sopra le 4 città', gps: { x: 0, z: 0, name: 'Anello 1/4 — Metropoli' } },
      { id: 'land_runway', label: 'Atterra in sicurezza sulla pista dell\'Aeroporto', gps: { x: -60, z: 520, name: 'Pista Aeroporto' } }
    ]
  },
  {
    id: 'M4.2', chapter: 4, title: 'Scambio ad Alta Quota',
    summary: 'Legale: vola in Elicottero fino a Horizon Corp. Criminale: ammara con l\'Idrovolante davanti a Valverde.',
    rewardCash: 1200, rewardRep: 6, criminalCash: 1500, criminalRep: -6, nextMission: 'M4.3',
    steps: [
      { id: 'air_exchange_go', label: 'Legale: Elicottero su Horizon Corp / Criminale: Idrovolante a Valverde', gps: { x: 33, z: 33, name: 'Eliporto Horizon Corp' } },
      { id: 'air_exchange_done', label: 'Consegna i codici / Rientra in pista con il decodificatore', gps: { x: -60, z: 520, name: 'Pista Aeroporto' } }
    ]
  },
  {
    id: 'M4.3', chapter: 4, title: 'Vigilia a Lingotto',
    summary: 'Percorri il Viadotto A4 Sud, paga la dogana di Lingotto ed esegui una ricognizione davanti alla Zecca.',
    rewardCash: 500, rewardRep: 3, nextMission: 'M5.1', unlockChapter: 5,
    steps: [
      { id: 'pay_lingotto_toll', label: 'Percorri il Viadotto A4 Sud e passa la Dogana di Lingotto', gps: { x: -700, z: 264, name: 'Dogana Lingotto' } },
      { id: 'recon_zecca', label: 'Raggiungi l\'ingresso della Zecca di Stato (Fabbrica dei Soldi)', gps: { x: -893, z: 252, name: 'Zecca di Stato Lingotto' } }
    ]
  },
  // === CAPITOLO 5 ===
  {
    id: 'M5.1', chapter: 5, title: 'Allarme Rosso',
    summary: 'Entra nella Zecca di Stato di Lingotto e parla con la Direttrice Clara De Santis in Sala Stampa.',
    rewardCash: 350, rewardRep: 2, nextMission: 'M5.2',
    steps: [
      { id: 'enter_zecca', label: 'Entra nella Zecca di Stato di Lingotto', gps: { x: -893, z: 252, name: 'Zecca di Stato Lingotto' } },
      { id: 'talk_clara', label: 'Parla con Clara De Santis nella Sala Stampa Banconote', gps: { x: -893, z: 231, name: 'Sala Stampa — Zecca' } }
    ]
  },
  {
    id: 'M5.2', chapter: 5, title: 'Il Caveau',
    summary: 'Legale: difendi il Caveau respingendo 6 assalitori con Conti. Criminale: forza i codici del Caveau.',
    rewardCash: 600, rewardRep: 5, criminalCash: 900, criminalRep: -5, nextMission: 'M5.3',
    steps: [
      { id: 'vault_climax', label: 'Legale: Respingi i 6 assalitori / Criminale: Forza la sequenza codici Caveau', gps: { x: -893, z: 231, name: 'Caveau Blindato — Zecca' } }
    ]
  },
  {
    id: 'M5.3', chapter: 5, title: 'Fuga o Trionfo + Epilogo',
    summary: 'Finale A (Legale): scorta Clara fuori dalla Zecca (+€5.000 + Attico P20). Finale B (Criminale): fuggi in Jet o Motoscafo (+€8.000 + Jet Privato).',
    rewardCash: 5000, rewardRep: 15, criminalCash: 8000, criminalRep: -15, nextMission: null, isFinale: true,
    steps: [
      { id: 'finale_escape', label: 'Completa la scorta di Clara / Fuggi con 5★ fino al Jet o Motoscafo', gps: { x: -893, z: 256, name: 'Uscita Zecca di Stato' } }
    ]
  }
];

export function createDefaultStoryState() {
  return {
    active: true,
    freeRoamPause: false,
    currentChapter: 1,
    currentMissionId: 'M1.1',
    currentStepIndex: 0,
    storyChoice: null,          // 'legal' | 'criminal' | null
    completedMissions: [],
    metCharacters: [],
    endingUnlocked: null,       // 'hero_of_island' | 'king_of_vault' | null
    missionTimer: 0,
    introSeen: false,
    flightLicense: false
  };
}

export function sanitizeStoryState(raw) {
  const def = createDefaultStoryState();
  if (!raw || typeof raw !== 'object') return def;
  const completed = Array.isArray(raw.completedMissions)
    ? raw.completedMissions.filter(id => STORY_MISSIONS.some(m => m.id === id))
    : [];
  const met = Array.isArray(raw.metCharacters)
    ? raw.metCharacters.filter(id => STORY_CHARACTERS.some(c => c.id === id))
    : [];
  const ending = (raw.endingUnlocked === 'hero_of_island' || raw.endingUnlocked === 'king_of_vault') ? raw.endingUnlocked : null;
  const validMission = STORY_MISSIONS.some(m => m.id === raw.currentMissionId) ? raw.currentMissionId : (ending ? null : 'M1.1');
  return {
    active: ending ? false : (raw.active !== false),
    freeRoamPause: Boolean(raw.freeRoamPause),
    currentChapter: Math.max(1, Math.min(5, Number(raw.currentChapter) || 1)),
    currentMissionId: validMission,
    currentStepIndex: Math.max(0, Number(raw.currentStepIndex) || 0),
    storyChoice: (raw.storyChoice === 'legal' || raw.storyChoice === 'criminal') ? raw.storyChoice : null,
    completedMissions: completed,
    metCharacters: met,
    endingUnlocked: ending,
    missionTimer: Math.max(0, Number(raw.missionTimer) || 0),
    introSeen: Boolean(raw.introSeen),
    flightLicense: Boolean(raw.flightLicense)
  };
}

// ============================================================================
// STORY CAMPAIGN CONTROLLER (10 Hz Pure Logic + Reusable 3D Mission Pool)
// ============================================================================
export class StoryCampaignController {
  constructor(game) {
    this.game = game;
    this._accum = 0;
    this._subtitleTimer = 0;
    this._callQueued = false;
    this._m22BuoyIdx = 0;
    this._m41RingIdx = 0;
    this._m33ConvoyU = 0;
    this._m33RaidersDown = 0;
    this._m52RaidersDown = 0;
    this._m52VaultCracked = false;
    this._m52AttackCd = 0;
    this._m33AttackCd = 0;
    this._lastHudKey = '';

    // Pre-allocated scratch vectors (zero per-frame GC allocations!)
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._v3 = new THREE.Vector3();

    // Ensure story state exists on game.state
    this.game.state.story = sanitizeStoryState(this.game.state.story);

    // 3D group for cast NPCs & reusable mission markers
    this.group = new THREE.Group();
    if (this.game.scene) this.game.scene.add(this.group);

    this.castNpcs = [];
    this.missionEntities = {
      beacon: null,
      buoys: [],
      diveBuoy: null,
      briefcase: null,
      skyRings: [],
      decoderBuoy: null,
      convoyVan: null,
      raiders: []
    };

    // DOM elements (optional safe guards for headless Node simulation)
    this.hudBoxEl = typeof document !== 'undefined' ? document.getElementById('story-hud-box') : null;
    this.hudTitleEl = typeof document !== 'undefined' ? document.getElementById('story-hud-title') : null;
    this.hudStepEl = typeof document !== 'undefined' ? document.getElementById('story-hud-step') : null;
    this.hudTimerEl = typeof document !== 'undefined' ? document.getElementById('story-hud-timer') : null;
    this.hudGpsBtn = typeof document !== 'undefined' ? document.getElementById('story-hud-gps') : null;
    this.hudSkipBtn = typeof document !== 'undefined' ? document.getElementById('story-hud-skip') : null;
    this.subEl = typeof document !== 'undefined' ? document.getElementById('story-subtitles') : null;
    this.creditsEl = typeof document !== 'undefined' ? document.getElementById('story-credits-overlay') : null;
    this.creditsSkipBtn = typeof document !== 'undefined' ? document.getElementById('btn-skip-credits') : null;

    if (this.hudGpsBtn) {
      this.hudGpsBtn.addEventListener('click', () => this.setGpsToCurrentObjective(true));
    }
    if (this.hudSkipBtn) {
      this.hudSkipBtn.addEventListener('click', () => this.skipCurrentMission());
    }
    if (this.creditsSkipBtn) {
      this.creditsSkipBtn.addEventListener('click', () => this.hideCredits());
    }

    if (this.game.scene) {
      this._spawnCastNpcs();
      this._buildReusableMissionPool();
    }

    this._syncMissionObjects();
    this._refreshHud(true);
  }

  get st() {
    return this.game.state.story;
  }

  getEffectiveFaction() {
    if (this.st.storyChoice === 'legal' || this.st.storyChoice === 'criminal') return this.st.storyChoice;
    return (this.game.state.reputation || 0) >= 15 ? 'legal' : 'criminal';
  }

  getCurrentMission() {
    if (!this.st.active || !this.st.currentMissionId) return null;
    return STORY_MISSIONS.find(m => m.id === this.st.currentMissionId) || null;
  }

  getCurrentStep() {
    const m = this.getCurrentMission();
    if (!m) return null;
    return m.steps[Math.min(this.st.currentStepIndex, m.steps.length - 1)] || null;
  }

  getProgressPercent() {
    if (this.st.endingUnlocked) return 100;
    return Math.min(100, Math.round((this.st.completedMissions.length / STORY_MISSIONS.length) * 100));
  }

  isPausedForFreeRoam() {
    return Boolean(this.st.freeRoamPause || !this.st.active || this.st.endingUnlocked);
  }

  toggleFreeRoam(forceVal = null) {
    this.st.freeRoamPause = forceVal !== null ? Boolean(forceVal) : !this.st.freeRoamPause;
    this._syncMissionObjects();
    this._refreshHud(true);
    this.game.syncCloudNow?.();
    this.game.ui?.showToast(
      this.st.freeRoamPause
        ? 'Esplorazione Libera attiva — Campagna Storia in pausa.'
        : 'Campagna Storia ripresa!'
    );
  }

  // Trigger skippable 3.0s Intro Cutscene automatically once on start (including existing saves!)
  startIntroIfNeeded() {
    if (this.st.introSeen || this.st.endingUnlocked || !this.st.active || this.st.freeRoamPause) {
      if (this.st.currentMissionId === 'M1.1' && this.st.currentStepIndex === 0 && !this.st.freeRoamPause) {
        this._queueMarcoIntroCall();
      }
      return;
    }
    this.st.introSeen = true;
    this.game.syncCloudNow?.();

    const finishIntro = () => {
      this._showNarrative('Marco Bellini', 'Ehi, benvenuto sull\'Isola d\'Oro! Rispondi al telefono, ho una dritta per iniziare subito.', '#f59e0b', 5.5);
      this._queueMarcoIntroCall();
      this.setGpsToCurrentObjective(false);
    };

    if (this.game.activities && typeof this.game.activities.playCutscene === 'function') {
      this.game.activities.playCutscene([
        {
          fromPos: new THREE.Vector3(-420, 145, 320),
          toPos: new THREE.Vector3(-250, 48, 150),
          lookAt: new THREE.Vector3(-231, 6, 99),
          dur: 1.6
        },
        {
          fromPos: new THREE.Vector3(-250, 48, 150),
          toPos: new THREE.Vector3(-231, 14, 72),
          lookAt: new THREE.Vector3(-231, 4, 99),
          dur: 1.4
        }
      ], 'Capitolo 1 — "Un Nuovo Inizio" • L\'Isola d\'Oro', finishIntro);
    } else {
      finishIntro();
    }
  }

  _queueMarcoIntroCall() {
    if (this._callQueued) return;
    this._callQueued = true;
    this.showStoryIncomingCall(
      'Marco Bellini',
      'Benvenuto a Metropoli! Accendi la TV su CH 1 Notizie in soggiorno, poi passa a Trova Lavoro: ti apro le porte dell\'isola.',
      () => {
        this._markMet('marco_bellini');
        this.notifyEvent('answer_marco');
      }
    );
  }

  showStoryIncomingCall(caller, msg, onAccept) {
    const banner = typeof document !== 'undefined' ? document.getElementById('incoming-call-banner') : null;
    this.game.sound?.playPhoneClick?.();
    if (!banner) {
      if (onAccept) onAccept();
      return;
    }
    banner.innerHTML = `
      <div style="flex:1;min-width:0;">
        <div style="font-size:12px;font-weight:800;color:#f59e0b;">📞 ${caller} (Storia)</div>
        <div style="font-size:11px;color:#e2e8f0;line-height:1.3;margin-top:2px;">${msg}</div>
      </div>
      <div style="display:flex;gap:6px;flex-shrink:0;">
        <button id="story-call-acc" class="ui-btn success" style="min-height:40px;padding:4px 12px;font-size:11px;">Rispondi</button>
        <button id="story-call-later" class="ui-btn secondary" style="min-height:40px;padding:4px 10px;font-size:11px;">Dopo</button>
      </div>
    `;
    banner.classList.add('open');
    const acc = banner.querySelector('#story-call-acc');
    const lat = banner.querySelector('#story-call-later');
    if (acc) {
      acc.onclick = () => {
        banner.classList.remove('open');
        this._callQueued = false;
        this._showNarrative(caller, msg, '#f59e0b', 5.5);
        if (onAccept) onAccept();
      };
    }
    if (lat) {
      lat.onclick = () => {
        banner.classList.remove('open');
        this._callQueued = false;
        this.game.ui?.showToast('Puoi richiamare Marco dall\'app Storia su MetroPhone OS.');
      };
    }
  }

  _speakItalian(text) {
    if (this.game.ttsVoiceEnabled === false) return;
    if (typeof window === 'undefined' || !window.speechSynthesis || !text) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'it-IT';
      u.rate = 1.03;
      u.pitch = 1.0;
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }

  _showNarrative(speaker, text, accent = '#f59e0b', duration = 5.2) {
    this._subtitleTimer = duration;
    if (this.subEl) {
      this.subEl.innerHTML = `<span style="color:${accent};font-weight:800;">${speaker}:</span> ${text}`;
      this.subEl.style.display = 'block';
    }
    this._speakItalian(text);
  }

  _markMet(charId) {
    if (!this.st.metCharacters.includes(charId)) {
      this.st.metCharacters.push(charId);
    }
  }

  // ============================================================================
  // SPAWN 5 MAIN CHARACTERS + REUSABLE 3D MISSION POOL (ZERO ALLOCATIONS IN LOOP)
  // ============================================================================
  _spawnCastNpcs() {
    const outdoorIds = ['marco_bellini', 'isp_conti', 'lorenzo_valli'];
    for (const id of outdoorIds) {
      const def = STORY_CHARACTERS.find(c => c.id === id);
      if (!def || !def.outdoorPos) continue;
      const rig = createHumanoidRig({
        shirtColor: def.shirtColor,
        pantsColor: def.pantsColor,
        hatColor: def.hatColor,
        role: id === 'isp_conti' ? 'police' : 'civilian'
      });
      if (id === 'isp_conti') rig.setWeapon('pistol');
      const y = getSurfaceHeight(def.outdoorPos.x, def.outdoorPos.z);
      rig.root.position.set(def.outdoorPos.x, y, def.outdoorPos.z);
      this.group.add(rig.root);

      // Subtle floating gold/role indicator ring above story NPC
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.06, 6, 16),
        getBasicMaterial(def.accent)
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 2.35, 0);
      rig.root.add(ring);

      this.castNpcs.push({
        id: def.id,
        def,
        rig,
        ring,
        x: def.outdoorPos.x,
        z: def.outdoorPos.z,
        y
      });
    }
  }

  _repositionInspectorConti() {
    const conti = this.castNpcs.find(c => c.id === 'isp_conti');
    if (!conti) return;
    const mId = this.st.currentMissionId;
    let pos = conti.def.outdoorPos;
    if (mId === 'M3.1' || mId === 'M3.2' || mId === 'M3.3') pos = conti.def.pietraltaPos;
    else if (mId === 'M4.3' || mId === 'M5.1' || mId === 'M5.2' || mId === 'M5.3') pos = conti.def.lingottoPos;
    conti.x = pos.x;
    conti.z = pos.z;
    conti.y = getSurfaceHeight(pos.x, pos.z);
    conti.rig.root.position.set(conti.x, conti.y, conti.z);
  }

  _buildReusableMissionPool() {
    // 1. Golden vertical mission beacon
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.4, 24, 12, 1, true),
      getBasicMaterial('#facc15', { transparent: true, opacity: 0.22, side: THREE.DoubleSide })
    );
    beacon.visible = false;
    this.group.add(beacon);
    this.missionEntities.beacon = beacon;

    // 2. 5 Luminous sea buoys for M2.2 ("Rotta tra gli Scogli") — strictly verified open sea (sd +95..+155)
    const buoyCoords = [
      { x: 40, z: -1131 },
      { x: 256, z: -1206 },
      { x: 494, z: -1200 },
      { x: 300, z: -1258 },
      { x: -24, z: -1178 }
    ];
    const buoyGeo = new THREE.CylinderGeometry(1.4, 1.8, 3.6, 10);
    const buoyMat = getBasicMaterial('#38bdf8');
    const ringGeo = new THREE.TorusGeometry(4.2, 0.25, 6, 18);
    const ringMat = getBasicMaterial('#facc15');
    for (const bc of buoyCoords) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(buoyGeo, buoyMat);
      body.position.y = 1.6;
      const halo = new THREE.Mesh(ringGeo, ringMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.6;
      g.add(body, halo);
      g.position.set(bc.x, SEA_LEVEL, bc.z);
      g.visible = false;
      this.group.add(g);
      this.missionEntities.buoys.push({ x: bc.x, z: bc.z, mesh: g, hit: false });
    }

    // 3. M2.3 Yellow dive buoy + submerged briefcase (verified deep open sea off Lido Valverde, sd +95)
    const diveBuoy = new THREE.Mesh(
      new THREE.SphereGeometry(1.5, 10, 8),
      getBasicMaterial('#facc15')
    );
    diveBuoy.position.set(-253, SEA_LEVEL + 0.6, -1132);
    diveBuoy.visible = false;
    this.group.add(diveBuoy);
    this.missionEntities.diveBuoy = diveBuoy;

    const briefcase = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.75, 0.35),
      getLambertMaterial('#f59e0b')
    );
    briefcase.position.set(-253, SEA_LEVEL - 2.9, -1132);
    briefcase.visible = false;
    this.group.add(briefcase);
    this.missionEntities.briefcase = briefcase;

    // 4. 4 Panoramic Sky Rings over all 4 cities for M4.1 ("Brevetto di Volo")
    const skyCoords = [
      { x: 0, y: 85, z: 0, city: 'Metropoli' },
      { x: 0, y: 78, z: -880, city: 'Valverde' },
      { x: 940, y: 82, z: 0, city: 'Pietralta' },
      { x: -860, y: 82, z: 264, city: 'Lingotto' }
    ];
    const skyGeo = new THREE.TorusGeometry(15, 0.9, 8, 24);
    const skyMat = getBasicMaterial('#38bdf8');
    for (const sc of skyCoords) {
      const m = new THREE.Mesh(skyGeo, skyMat);
      m.position.set(sc.x, sc.y, sc.z);
      m.visible = false;
      this.group.add(m);
      this.missionEntities.skyRings.push({ ...sc, mesh: m, hit: false });
    }

    // 5. M4.2 Criminal Offshore Decoder Buoy near Valverde open sea (sd +120)
    const decBuoy = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 1.6, 4.0, 10),
      getBasicMaterial('#ef4444')
    );
    decBuoy.position.set(234, SEA_LEVEL + 1.0, -1210);
    decBuoy.visible = false;
    this.group.add(decBuoy);
    this.missionEntities.decoderBuoy = decBuoy;

    // 6. M3.3 Armored Convoy Van (simple procedural mesh, zero castShadow)
    const van = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.1, 6.2), getLambertMaterial('#1e3a5f'));
    hull.position.y = 1.45;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.35, 6.24), getBasicMaterial('#facc15'));
    stripe.position.y = 1.3;
    const roofBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 0.35), getBasicMaterial('#38bdf8'));
    roofBeacon.position.set(0, 2.65, 1.4);
    van.add(hull, stripe, roofBeacon);
    van.visible = false;
    this.group.add(van);
    this.missionEntities.convoyVan = { mesh: van, x: 760, y: 0, z: 0, hp: 100 };

    // 7. 6 Reusable Action Raiders (used for M3.3 ambush & M5.2 Vault Defense)
    for (let i = 0; i < 6; i++) {
      const rig = createHumanoidRig({
        shirtColor: 0x7f1d1d,
        pantsColor: 0x18181b,
        hatColor: 0x09090b,
        role: 'civilian'
      });
      rig.setWeapon('pistol');
      rig.root.visible = false;
      this.group.add(rig.root);
      this.missionEntities.raiders.push({
        rig,
        active: false,
        hp: 75, // Balanced "via di mezzo" HP
        x: 0, y: 0, z: 0,
        yaw: 0
      });
    }
  }

  _hideAllMissionEntities() {
    const me = this.missionEntities;
    if (me.beacon) me.beacon.visible = false;
    for (const b of me.buoys) { b.mesh.visible = false; b.hit = false; }
    if (me.diveBuoy) me.diveBuoy.visible = false;
    if (me.briefcase) me.briefcase.visible = false;
    for (const r of me.skyRings) { r.mesh.visible = false; r.hit = false; }
    if (me.decoderBuoy) me.decoderBuoy.visible = false;
    if (me.convoyVan) me.convoyVan.mesh.visible = false;
    for (const e of me.raiders) { e.active = false; e.rig.root.visible = false; }
  }

  _syncMissionObjects() {
    this._hideAllMissionEntities();
    this._repositionInspectorConti();
    if (this.isPausedForFreeRoam()) return;

    const m = this.getCurrentMission();
    const step = this.getCurrentStep();
    if (!m || !step) return;

    const me = this.missionEntities;
    const faction = this.getEffectiveFaction();

    if (m.id === 'M2.2') {
      this._m22BuoyIdx = 0;
      if (step.id === 'hit_5_buoys') {
        this.st.missionTimer = m.timeLimit || 90;
        me.buoys.forEach((b, idx) => { b.hit = false; b.mesh.visible = idx === 0; });
      }
    } else if (m.id === 'M2.3' && step.id === 'dive_briefcase') {
      if (me.diveBuoy) me.diveBuoy.visible = true;
      if (me.briefcase) me.briefcase.visible = true;
    } else if (m.id === 'M3.3') {
      if (step.id === 'convoy_engage') {
        this._m33ConvoyU = 0;
        this._m33RaidersDown = 0;
        if (me.convoyVan) {
          me.convoyVan.x = 760;
          me.convoyVan.z = -4;
          me.convoyVan.y = getSurfaceHeight(760, -4);
          me.convoyVan.mesh.position.set(me.convoyVan.x, me.convoyVan.y, me.convoyVan.z);
          me.convoyVan.mesh.visible = true;
        }
      } else if (me.convoyVan) {
        me.convoyVan.mesh.visible = true;
      }
      if (faction === 'legal') {
        // 3 balanced ambush raiders along Viadotto A4 midpoint
        const spots = [[540, -10], [510, -14], [480, -10]];
        spots.forEach(([rx, rz], i) => {
          const e = me.raiders[i];
          if (!e) return;
          e.active = true; e.hp = 70; e.x = rx; e.z = rz; e.y = getSurfaceHeight(rx, rz);
          e.rig.root.position.set(rx, e.y, rz);
          e.rig.root.visible = true;
        });
      }
    } else if (m.id === 'M4.1' && step.id === 'fly_4_rings') {
      this._m41RingIdx = 0;
      me.skyRings.forEach((r, idx) => { r.hit = false; r.mesh.visible = idx === 0; });
    } else if (m.id === 'M4.2' && faction === 'criminal' && step.id === 'air_exchange_go') {
      if (me.decoderBuoy) me.decoderBuoy.visible = true;
    } else if (m.id === 'M5.2') {
      this._m52RaidersDown = 0;
      this._m52VaultCracked = false;
      if (faction === 'legal' && this.game.interiors?.isIndoors?.() && this.game.interiors.activeBuilding?.type === 'zecca') {
        this._spawnZeccaVaultRaiders();
      }
    }

    // Position mission beacon at active outdoor GPS point (floating on water if offshore)
    this._syncBeaconToActiveGps();
  }

  _syncBeaconToActiveGps() {
    const beacon = this.missionEntities.beacon;
    if (!beacon) return;
    if (this.isPausedForFreeRoam() || this.game.interiors?.isIndoors?.()) {
      beacon.visible = false;
      return;
    }
    const gps = this.getActiveStepGps();
    if (!gps) {
      beacon.visible = false;
      return;
    }
    const by = Math.max(SEA_LEVEL, getSurfaceHeight(gps.x, gps.z));
    beacon.position.set(gps.x, by + 12, gps.z);
    beacon.visible = true;
  }

  _spawnZeccaVaultRaiders() {
    const b = this.game.interiors?.bounds;
    if (!b) return;
    const cx = (b.minX + b.maxX) * 0.5;
    const cz = (b.minZ + b.maxZ) * 0.5;
    const y = b.y ?? b.floorY ?? 0;
    const offsets = [[-6, -4], [-3, -6], [0, -5], [3, -6], [6, -4], [0, -8]];
    offsets.forEach(([ox, oz], i) => {
      const e = this.missionEntities.raiders[i];
      if (!e) return;
      e.active = true;
      e.hp = 68; // Balanced "via di mezzo"
      e.x = THREE.MathUtils.clamp(cx + ox, b.minX + 1.5, b.maxX - 1.5);
      e.z = THREE.MathUtils.clamp(cz + oz, b.minZ + 1.5, b.maxZ - 1.5);
      e.y = y;
      e.rig.root.position.set(e.x, e.y, e.z);
      e.rig.root.visible = true;
    });
  }

  getActiveStepGps() {
    const m = this.getCurrentMission();
    const step = this.getCurrentStep();
    if (!m || !step) return null;
    const faction = this.getEffectiveFaction();

    if (m.id === 'M2.2' && step.id === 'hit_5_buoys') {
      const b = this.missionEntities.buoys[this._m22BuoyIdx];
      if (b) return { x: b.x, z: b.z, name: `Boa ${this._m22BuoyIdx + 1}/5 — Scogli Valverde` };
    }
    if (m.id === 'M3.3' && step.id === 'convoy_engage' && this.missionEntities.convoyVan) {
      return { x: this.missionEntities.convoyVan.x, z: this.missionEntities.convoyVan.z, name: 'Furgone Blindato — Viadotto A4' };
    }
    if (m.id === 'M4.1' && step.id === 'fly_4_rings') {
      const r = this.missionEntities.skyRings[this._m41RingIdx];
      if (r) return { x: r.x, z: r.z, name: `Anello Aereo ${this._m41RingIdx + 1}/4 (${r.city})` };
    }
    if (m.id === 'M4.2') {
      if (faction === 'criminal') {
        return step.id === 'air_exchange_go'
          ? { x: 234, z: -1210, name: 'Scogli Valverde (Idrovolante)' }
          : { x: -60, z: 520, name: 'Pista Aeroporto (Rientro)' };
      }
      return step.id === 'air_exchange_go'
        ? { x: 33, z: 33, name: 'Eliporto T — Grattacielo Horizon Corp' }
        : { x: 33, z: 33, name: 'Consegna codici a Clara De Santis' };
    }
    if (m.id === 'M5.3') {
      return faction === 'legal'
        ? { x: -893, z: 256, name: 'Scorta Clara fuori dalla Zecca' }
        : { x: -195, z: 495, name: 'Fuga: Jet Privato (Hangar) o Motoscafo' };
    }
    return step.gps || null;
  }

  setGpsToCurrentObjective(notifyToast = true) {
    const gps = this.getActiveStepGps();
    if (!gps) return;
    if (typeof this.game.setGpsTarget === 'function') {
      this.game.setGpsTarget(gps.x, gps.z, gps.name);
    } else if (this.game.world?.setGpsTarget) {
      this.game.world.setGpsTarget({ x: gps.x, z: gps.z, name: gps.name });
    }
    if (notifyToast) this.game.ui?.showToast(`📍 GPS Storia: ${gps.name}`);
  }

  retryCurrentMission() {
    const m = this.getCurrentMission();
    if (!m) return;
    this.st.currentStepIndex = 0;
    this.st.missionTimer = m.timeLimit || 0;
    this._syncMissionObjects();
    this._refreshHud(true);
    this.setGpsToCurrentObjective(false);
    this.game.ui?.showToast(`Checkpoint ricaricato: ${m.id} — ${m.title}`);
    this.game.syncCloudNow?.();
  }

  // 1-Tap Instant Skip to next mission (zero cash/REP reward; preserves M3.2 faction choice!)
  skipCurrentMission() {
    if (this.isPausedForFreeRoam()) return false;
    const m = this.getCurrentMission();
    if (!m) return false;

    // Preserve player's Legal vs Criminal choice at the Chapter 3 fork (M3.2)
    if (m.id === 'M3.2' && !this.st.storyChoice) {
      this._markMet('isp_conti');
      this._markMet('lorenzo_valli');
      this.game.ui?.showToast('Scegli prima la tua fazione per proseguire la storia!');
      this.openFactionChoiceModal();
      return 'faction_modal';
    }

    // Dismiss any pending incoming story call banner
    const callBanner = typeof document !== 'undefined' ? document.getElementById('incoming-call-banner') : null;
    if (callBanner) callBanner.classList.remove('open');
    this._callQueued = false;

    // Advance structural progression without awarding cash or REP
    if (!this.st.completedMissions.includes(m.id)) {
      this.st.completedMissions.push(m.id);
    }
    if (m.grantsFlightLicense) this.st.flightLicense = true;
    if (m.unlockChapter) this.st.currentChapter = Math.max(this.st.currentChapter, m.unlockChapter);
    this.st.missionTimer = 0;

    // Clear mission-induced wanted spike cleanly
    if (m.id === 'M3.3' || m.id === 'M5.2' || m.id === 'M5.3') {
      this.game.state.wantedLevel = 0;
    }

    this.game.sound?.playPhoneClick?.();

    if (m.isFinale) {
      this._triggerEnding(this.getEffectiveFaction(), true);
      return true;
    }

    this.st.currentMissionId = m.nextMission;
    this.st.currentStepIndex = 0;
    const nextM = this.getCurrentMission();
    if (nextM) {
      this.st.currentChapter = nextM.chapter;
      this.st.missionTimer = nextM.timeLimit || 0;
    }

    this._syncMissionObjects();
    this.setGpsToCurrentObjective(false);
    this._refreshHud(true);
    this.game.syncCloudNow?.();
    this.game.ui?.showToast(
      nextM
        ? `Missione ${m.id} saltata → ${nextM.id}: ${nextM.title}`
        : `Missione ${m.id} saltata!`
    );
    return true;
  }

  // ============================================================================
  // INTERACTIONS WITH STORY CHARACTERS (OUTDOOR & INDOOR)
  // ============================================================================
  findNearbyStoryNpc(px, pz, maxDist = 4.6) {
    if (this.game.playerVehicle || this.game.tourFlight?.active) return null;

    // Indoor story characters: Dott.ssa Elena Moretti (Hospital) & Clara De Santis (Zecca)
    if (this.game.interiors?.isIndoors?.()) {
      const bType = this.game.interiors.activeBuilding?.type;
      if (bType === 'hospital') return STORY_CHARACTERS.find(c => c.id === 'elena_moretti');
      if (bType === 'zecca') return STORY_CHARACTERS.find(c => c.id === 'clara_desantis');
      return null;
    }

    let best = null, bestD = maxDist;
    for (const c of this.castNpcs) {
      const d = Math.hypot(c.x - px, c.z - pz);
      if (d < bestD) { bestD = d; best = c.def; }
    }
    return best;
  }

  interactWithCharacter(charDef) {
    if (!charDef) return false;
    this._markMet(charDef.id);
    this.game.syncCloudNow?.();

    const m = this.getCurrentMission();
    const step = this.getCurrentStep();

    // M2.1 Talk to Marco Bellini at Valverde Bar/Gelateria
    if (charDef.id === 'marco_bellini' && m?.id === 'M2.1' && step?.id === 'talk_marco_valv') {
      this._showNarrative('Marco Bellini', 'Eccoti finalmente a Valverde! Scendi lungo la passerella in legno fino al pontile del Lido: ho pronto un motoscafo per noi.', charDef.accent, 6.0);
      this.notifyEvent('talk_marco_valv');
      return true;
    }
    // M2.3 Deliver submerged briefcase to Marco
    if (charDef.id === 'marco_bellini' && m?.id === 'M2.3' && step?.id === 'deliver_briefcase') {
      this._showNarrative('Marco Bellini', 'Fantastico, hai recuperato la Valigetta Sigillata! Qui dentro ci sono i manifesti del contrabbando verso Pietralta...', charDef.accent, 6.0);
      this.notifyEvent('deliver_briefcase');
      return true;
    }
    // M3.2 Faction Choice Modal (Ispettore Conti or Don Lorenzo Valli at Pietralta Belvedere)
    if ((charDef.id === 'isp_conti' || charDef.id === 'lorenzo_valli') && m?.id === 'M3.2') {
      this._markMet('isp_conti');
      this._markMet('lorenzo_valli');
      this.openFactionChoiceModal();
      return true;
    }
    // M5.1 Talk to Clara De Santis in Zecca Sala Stampa
    if (charDef.id === 'clara_desantis' && m?.id === 'M5.1') {
      this._showNarrative('Direttrice Clara De Santis', 'Allarme perimetrale scattato! Gli uomini di Don Valli stanno puntando al Caveau Blindato: decidi da che parte stare!', charDef.accent, 6.0);
      this.game.sound?.playBankAlarm?.();
      this.notifyEvent('talk_clara');
      return true;
    }

    // Standard flavor dialogue outside active story step
    const lines = {
      marco_bellini: 'Conosco ogni casello e ogni pista di questa isola. Controlla l\'app Storia su MetroPhone OS per la prossima mossa!',
      isp_conti: 'La legge protegge l\'Isola d\'Oro. Tieni alta la reputazione e potremo fermare il contrabbando.',
      elena_moretti: 'Benvenuto in Ospedale! Se la situazione si scalda in missione, qui avrai sempre assistenza immediata.',
      lorenzo_valli: 'Il potere appartiene a chi osa prenderselo. Quando sarai pronto al vero salto di qualità, sai dove trovarmi.',
      clara_desantis: 'La Zecca di Stato custodisce le riserve dell\'intera isola. Ogni protocollo del Caveau è sotto chiave.'
    };
    this._showNarrative(charDef.name, lines[charDef.id] || charDef.bio, charDef.accent, 4.8);
    return true;
  }

  openFactionChoiceModal() {
    const html = `
      <div class="ui-card" style="border-color:rgba(250,204,21,0.55)">
        <h4>M3.2 — Doppia Offerta (Il Bivio di Pietralta)</h4>
        <p>Al Belvedere si fronteggiano la legge e l'ombra. La tua scelta cambierà le missioni dei Capitoli 3, 4 e 5 e il <strong>Finale dell'Isola d'Oro</strong>!</p>
      </div>
      <div class="ui-grid" style="margin-top:8px">
        <div class="ui-card" style="border-color:rgba(56,189,248,0.6)">
          <span class="pill cyan">Via Legale • +15 REP</span>
          <h4>Ispettore Matteo Conti</h4>
          <p>Collabora con la Polizia di Stato: scorta il convoglio blindato, proteggi la Zecca e sblocca il Finale "Eroe dell'Isola" (+€5.000 + Attico P20 gratis).</p>
          <button class="ui-btn success" id="story-pick-legal">Scegli la Polizia (+15 REP)</button>
        </div>
        <div class="ui-card" style="border-color:rgba(239,68,68,0.6)">
          <span class="pill red">Via Criminale • -15 REP</span>
          <h4>Don Lorenzo Valli</h4>
          <p>Accetta l'accordo di Don Valli: assalta il convoglio, forza il Caveau della Zecca e sblocca il Finale "Re del Caveau" (+€8.000 + Jet Privato gratis).</p>
          <button class="ui-btn danger" id="story-pick-criminal">Accetta Don Valli (-15 REP)</button>
        </div>
      </div>
    `;
    this.game.ui.openModal('Scelta di Fazione — L\'Isola d\'Oro', html, (body) => {
      body.querySelector('#story-pick-legal').onclick = () => {
        this.chooseFaction('legal');
        this.game.ui.closeModal();
      };
      body.querySelector('#story-pick-criminal').onclick = () => {
        this.chooseFaction('criminal');
        this.game.ui.closeModal();
      };
    });
  }

  chooseFaction(choice) {
    if (choice !== 'legal' && choice !== 'criminal') return;
    this.st.storyChoice = choice;
    if (choice === 'legal') {
      this.game.state.reputation = Math.min(100, (this.game.state.reputation || 0) + 15);
      this._showNarrative('Ispettore Matteo Conti', 'Ottima scelta! Sei ufficialmente dalla parte della legge. Preparati a scortare il Furgone Blindato sul Viadotto A4!', '#38bdf8', 5.8);
    } else {
      this.game.state.reputation = Math.max(-100, (this.game.state.reputation || 0) - 15);
      this._showNarrative('Don Lorenzo Valli', 'Benvenuto nella famiglia. Intercetta il Furgone Blindato prima della dogana di Metropoli e il plico sarà nostro!', '#ef4444', 5.8);
    }
    this.notifyEvent('choose_faction');
  }

  // Criminal M5.2 Vault Code Sequence Modal
  openVaultCodeSequenceModal() {
    if (this._m52VaultCracked) return;
    const targetCode = ['7', '4', '9', '2'];
    let entered = [];
    const html = `
      <div class="ui-card" style="border-color:rgba(239,68,68,0.6)">
        <h4>M5.2 — Forza Porta Circolare del Caveau Blindato</h4>
        <p>Inserisci la sequenza di decodifica intercettata da Don Valli: <strong style="color:#facc15;font-size:15px">7 - 4 - 9 - 2</strong></p>
        <div id="vault-code-display" class="mono" style="margin:10px 0;padding:10px;border-radius:10px;background:#0b1220;font-size:20px;text-align:center;letter-spacing:8px;color:#38bdf8;">_ _ _ _</div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">
          ${[1,2,3,4,5,6,7,8,9].map(n => `<button class="ui-btn secondary" data-vkey="${n}" style="min-height:48px;font-size:16px">${n}</button>`).join('')}
        </div>
      </div>
    `;
    this.game.ui.openModal('Caveau Blindato — Sequenza Codici', html, (body) => {
      const disp = body.querySelector('#vault-code-display');
      const renderDisp = () => {
        disp.textContent = [0,1,2,3].map(i => entered[i] || '_').join(' ');
      };
      body.querySelectorAll('[data-vkey]').forEach(btn => {
        btn.onclick = () => {
          const digit = btn.getAttribute('data-vkey');
          const expected = targetCode[entered.length];
          if (digit === expected) {
            entered.push(digit);
            this.game.sound?.playBeep?.(680 + entered.length * 110, 0.08, 0.16);
            renderDisp();
            if (entered.length === targetCode.length) {
              this._m52VaultCracked = true;
              this.game.sound?.playBankAlarm?.();
              this.game.state.wantedLevel = 5;
              this.game.ui.closeModal();
              this._showNarrative('Don Lorenzo Valli', 'CAVEAU APERTO! Prendi l\'oro e fuggi subito con 5★ fino al Jet Privato nell\'hangar o al motoscafo!', '#ef4444', 6.0);
              this.notifyEvent('vault_climax');
            }
          } else {
            entered = [];
            this.game.sound?.playBeep?.(220, 0.14, 0.18, 'sawtooth');
            renderDisp();
          }
        };
      });
    });
  }

  // Handle player gunshot hitting an active story raider (M3.3 / M5.2)
  handlePlayerShot(origin, dir, range, dmg) {
    if (this.isPausedForFreeRoam()) return false;
    const m = this.getCurrentMission();
    if (!m || (m.id !== 'M3.3' && m.id !== 'M5.2')) return false;

    for (const r of this.missionEntities.raiders) {
      if (!r.active) continue;
      this._v1.set(r.x - origin.x, (r.y + 1.1) - origin.y, r.z - origin.z);
      const proj = this._v1.dot(dir);
      if (proj > 0 && proj < range) {
        const perpSq = this._v1.lengthSq() - proj * proj;
        if (perpSq < 1.85) {
          r.hp -= dmg;
          if (r.hp <= 0) {
            r.active = false;
            r.rig.root.visible = false;
            if (m.id === 'M3.3') {
              this._m33RaidersDown++;
              this.game.ui?.showToast(`Assalitore convoglio neutralizzato (${this._m33RaidersDown}/3)!`);
            } else if (m.id === 'M5.2') {
              this._m52RaidersDown++;
              this.game.ui?.showToast(`Assalitore Caveau respinto (${this._m52RaidersDown}/6)!`);
              if (this._m52RaidersDown >= 6) {
                this._showNarrative('Ispettore Matteo Conti', 'Tutti i 6 assalitori sono stati respinti! Scorta subito Clara De Santis fuori dalla Zecca!', '#38bdf8', 5.5);
                this.notifyEvent('vault_climax');
              }
            }
          }
          return true;
        }
      }
    }
    return false;
  }

  // ============================================================================
  // EVENT HOOKS — CALLED DIRECTLY BY GAME ACTIONS (NO EXPENSIVE POLLING)
  // ============================================================================
  notifyEvent(eventId, payload = null) {
    if (this.isPausedForFreeRoam()) return false;
    const m = this.getCurrentMission();
    const step = this.getCurrentStep();
    if (!m || !step) return false;

    let matched = false;
    if (step.id === eventId) {
      matched = true;
    } else if (eventId === 'toll_paid' && payload) {
      const city = String(payload.city || '').toLowerCase();
      if (step.id === 'pay_valverde_toll' && city.includes('valverde')) matched = true;
      if (step.id === 'pass_pietralta_toll' && city.includes('pietralta')) matched = true;
      if (step.id === 'pay_lingotto_toll' && city.includes('lingotto')) matched = true;
    } else if (eventId === 'bank_deposit' && step.id === 'deposit_100') {
      if ((payload?.amount || 0) >= 100) matched = true;
    } else if (eventId === 'work_shift_done' && step.id === 'complete_shift') {
      matched = true;
    } else if (eventId === 'gunshop_purchase' && step.id === 'buy_gunshop') {
      matched = true;
    } else if (eventId === 'tv_ch1_on' && step.id === 'watch_tv_ch1') {
      matched = true;
    } else if (eventId === 'entered_building' && payload) {
      if (step.id === 'enter_zecca' && payload.type === 'zecca') {
        matched = true;
        this._markMet('clara_desantis');
      }
      if (payload.type === 'hospital') this._markMet('elena_moretti');
    } else if (eventId === 'zecca_vault_interact' && m.id === 'M5.2' && this.getEffectiveFaction() === 'criminal') {
      this.openVaultCodeSequenceModal();
      return true;
    }

    if (!matched) return false;

    this._advanceStep();
    return true;
  }

  _advanceStep() {
    const m = this.getCurrentMission();
    if (!m) return;

    if (this.st.currentStepIndex + 1 < m.steps.length) {
      this.st.currentStepIndex += 1;
      this.game.sound?.playCollectible?.();
      this._syncMissionObjects();
      this.setGpsToCurrentObjective(false);
      this._refreshHud(true);
      this.game.syncCloudNow?.();
      return;
    }

    this._completeMission(m);
  }

  _completeMission(m) {
    const faction = this.getEffectiveFaction();
    const isCrim = faction === 'criminal';
    const cash = (isCrim && typeof m.criminalCash === 'number') ? m.criminalCash : (m.rewardCash || 0);
    const rep = (isCrim && typeof m.criminalRep === 'number') ? m.criminalRep : (m.rewardRep || 0);

    if (!this.st.completedMissions.includes(m.id)) {
      this.st.completedMissions.push(m.id);
    }
    if (cash > 0) this.game.addCash?.(cash);
    if (rep !== 0) {
      this.game.state.reputation = THREE.MathUtils.clamp((this.game.state.reputation || 0) + rep, -100, 100);
    }
    if (m.grantsFlightLicense) this.st.flightLicense = true;
    if (m.unlockChapter) this.st.currentChapter = Math.max(this.st.currentChapter, m.unlockChapter);

    this.game.sound?.playCashRegister?.();
    const repLabel = rep > 0 ? `, +${rep} REP` : (rep < 0 ? `, ${rep} REP` : '');
    this.game.ui?.showToast(`Missione ${m.id} "${m.title}" completata! +€${cash}${repLabel}`);

    if (m.isFinale) {
      this._triggerEnding(faction);
      return;
    }

    this.st.currentMissionId = m.nextMission;
    this.st.currentStepIndex = 0;
    const nextM = this.getCurrentMission();
    if (nextM) {
      this.st.currentChapter = nextM.chapter;
      this.st.missionTimer = nextM.timeLimit || 0;
    }

    this._syncMissionObjects();
    this.setGpsToCurrentObjective(false);
    this._refreshHud(true);
    this.game.syncCloudNow?.();
  }

  _triggerEnding(faction, skipped = false) {
    const s = this.game.state;
    const isLegal = faction === 'legal';
    this.st.endingUnlocked = isLegal ? 'hero_of_island' : 'king_of_vault';
    this.st.active = false;
    this.st.currentMissionId = null;
    this.st.currentStepIndex = 0;
    this.st.missionTimer = 0;
    this._hideAllMissionEntities();

    if (!skipped) {
      if (isLegal) {
        // Finale A — "Eroe dell'Isola": +€5.000 already awarded + Free P20 Penthouse with garage!
        if (!Array.isArray(s.ownedProperties)) s.ownedProperties = ['starter_studio_periferia'];
        if (!s.ownedProperties.includes('tower_p20')) s.ownedProperties.push('tower_p20');
      } else {
        // Finale B — "Re del Caveau": +€8.000 already awarded + Free Coastal Private Jet in personal garage/hangar!
        if (!Array.isArray(s.garageVehicles)) s.garageVehicles = [];
        if (!s.garageVehicles.some(v => v.type === 'jet')) {
          s.garageVehicles.push({ type: 'jet', name: 'Jet Privato Coastal (Re del Caveau)', color: 0xfacc15 });
        }
      }
    }
    s.wantedLevel = 0;

    this._refreshHud(true);
    this.game.syncCloudNow?.();

    const title = isLegal ? 'FINALE A — "Eroe dell\'Isola"' : 'FINALE B — "Re del Caveau"';
    const sub = isLegal
      ? (skipped
        ? 'Epilogo sbloccato: CH 1 Metropoli News 24 celebra l\'Eroe dell\'Isola! Modalità Libera Post-Storia attiva.'
        : 'Clara De Santis è al sicuro! CH 1 Metropoli News 24: "Tentato colpo sventato a Lingotto!" — Attico Panoramico P20 sbloccato gratis!')
      : (skipped
        ? 'Epilogo sbloccato: CH 1 Metropoli News 24 racconta il Colpo alla Zecca! Modalità Libera Post-Storia attiva.'
        : 'Fuga leggendaria sopra il Mediterraneo! CH 1 Metropoli News 24: "Colpo storico alla Zecca di Stato!" — Jet Privato Coastal sbloccato nel tuo hangar!');

    this._showNarrative('Epilogo — L\'Isola d\'Oro', sub, isLegal ? '#38bdf8' : '#f59e0b', 7.0);

    const showCreditsNow = () => this.showCredits(title, sub);
    if (this.game.activities && typeof this.game.activities.playCutscene === 'function') {
      this.game.activities.playCutscene([
        {
          fromPos: new THREE.Vector3(-840, 42, 340),
          toPos: new THREE.Vector3(-920, 72, 160),
          lookAt: new THREE.Vector3(-893, 16, 231),
          dur: 2.0
        },
        {
          fromPos: new THREE.Vector3(-300, 120, 260),
          toPos: new THREE.Vector3(120, 135, -180),
          lookAt: new THREE.Vector3(0, 18, 0),
          dur: 2.0
        }
      ], title, showCreditsNow);
    } else {
      showCreditsNow();
    }
  }

  showCredits(title, subtitle) {
    if (!this.creditsEl) return;
    const tEl = this.creditsEl.querySelector('#credits-ending-title');
    const sEl = this.creditsEl.querySelector('#credits-ending-sub');
    if (tEl) tEl.textContent = title;
    if (sEl) sEl.textContent = subtitle;
    this.creditsEl.classList.add('active');
  }

  hideCredits() {
    if (this.creditsEl) this.creditsEl.classList.remove('active');
    this.game.ui?.showToast('Modalità Libera Post-Storia attiva — Buon divertimento sull\'Isola d\'Oro!');
  }

  // ============================================================================
  // DYNAMIC TV CH 1 • METROPOLI NEWS 24 HEADLINES (SECTION 6.1 & 6.3)
  // ============================================================================
  getTvHeadline() {
    if (this.st.endingUnlocked === 'hero_of_island') {
      return {
        alert: 'EROE DELL\'ISOLA A LINGOTTO',
        ticker: '  ULTIM\'ORA: TENTATO COLPO SVENTATO A LINGOTTO! CLARA DE SANTIS RINGRAZIA LA POLIZIA  •  ATTICO P20 ASSEGNATO ALL\'EROE  '
      };
    }
    if (this.st.endingUnlocked === 'king_of_vault') {
      return {
        alert: 'COLPO STORICO ALLA ZECCA!',
        ticker: '  EDIZIONE STRAORDINARIA: COLPO STORICO ALLA ZECCA DI STATO! CACCIA AL JET PRIVATO SUL MEDITERRANEO  '
      };
    }
    const ch = this.st.currentChapter || 1;
    const byChapter = {
      1: { alert: 'NUOVI ARRIVI A METROPOLI', ticker: '  NUOVA VITA A METROPOLI: OFFERTE A TROVA LAVORO  •  DOGANE ATTIVE SU VIADOTTO A1 E A4  •  VOLO TOUR APERTO  ' },
      2: { alert: 'TRAFFICI SUL LIDO VALVERDE', ticker: '  VALVERDE: MARE CALMO AL LIDO  •  SEGNALATO RELITTO SOMMERSO NELLA BAIA SABBIOSA  •  MOTOSCAFI PRONTI AL MOLO  ' },
      3: { alert: 'TENSIONE SU PIETRALTA A4', ticker: '  PIETRALTA: POSTI DI BLOCCO DELL\'ISPETTORE CONTI  •  FURGONE BLINDATO IN TRANSITO SUL VIADOTTO A4  ' },
      4: { alert: 'TRAFFICO AEREO IN AUMENTO', ticker: '  AEROPORTO COSTIERO: HANGAR APERTO CON 4 VELIVOLI  •  VIADOTTO A4 SUD VERSO LINGOTTO SCORREVOLE  ' },
      5: { alert: 'ALLERTA MASSIMA A LINGOTTO', ticker: '  LINGOTTO: ALLARME PERIMETRALE ALLA ZECCA DI STATO  •  PROTOCOLLI CAVEAU BLINDATO ATTIVATI DA CLARA DE SANTIS  ' }
    };
    return byChapter[ch] || byChapter[1];
  }

  // ============================================================================
  // 10 Hz FIXED-STEP UPDATE (ZERO PER-FRAME ALLOCATIONS)
  // ============================================================================
  update(dt) {
    // Handle subtitle fade smoothly
    if (this._subtitleTimer > 0) {
      this._subtitleTimer -= dt;
      if (this._subtitleTimer <= 0 && this.subEl) {
        this.subEl.style.display = 'none';
      }
    }

    // Gentle ring bobbing on cast NPCs (cheap rotation)
    for (let i = 0; i < this.castNpcs.length; i++) {
      this.castNpcs[i].ring.rotation.z += dt * 1.6;
    }

    this._accum += dt;
    if (this._accum < 0.1) return; // 10 Hz tick!
    const stepDt = this._accum;
    this._accum = 0;

    if (this.isPausedForFreeRoam()) {
      this._refreshHud(false);
      return;
    }

    const m = this.getCurrentMission();
    const step = this.getCurrentStep();
    if (!m || !step) return;

    const pv = this.game.playerVehicle;
    const px = pv ? pv.x : this.game.player.x;
    const py = pv ? pv.y : this.game.player.y;
    const pz = pv ? pv.z : this.game.player.z;
    const faction = this.getEffectiveFaction();

    // Active mission timer check (M2.2)
    if (this.st.missionTimer > 0) {
      this.st.missionTimer = Math.max(0, this.st.missionTimer - stepDt);
      if (this.st.missionTimer <= 0) {
        this.game.ui?.showToast('Tempo scaduto! Checkpoint pronto: riprova la missione.');
        this.retryCurrentMission();
        return;
      }
    }

    // Proximity & gameplay condition triggers per mission step
    if (m.id === 'M1.1' && step.id === 'reach_job_center') {
      if (Math.hypot(px - (-33), pz - 14) < 16) this._advanceStep();
    } else if (m.id === 'M1.3' && step.id === 'enter_valverde') {
      if (Math.hypot(px - 0, pz - (-880)) < 115) this._advanceStep();
    } else if (m.id === 'M2.1' && step.id === 'walk_pier') {
      if (Math.hypot(px - LIDO_DOCK_POS.x, pz - LIDO_DOCK_POS.z) < 12) this._advanceStep();
    } else if (m.id === 'M2.2') {
      if (step.id === 'board_boat' && pv && pv.type === 'boat') {
        this._advanceStep();
      } else if (step.id === 'hit_5_buoys' && pv && pv.type === 'boat') {
        const curBuoy = this.missionEntities.buoys[this._m22BuoyIdx];
        if (curBuoy && Math.hypot(px - curBuoy.x, pz - curBuoy.z) < 14) {
          curBuoy.hit = true;
          curBuoy.mesh.visible = false;
          this._m22BuoyIdx++;
          this.game.sound?.playCollectible?.();
          if (this._m22BuoyIdx >= this.missionEntities.buoys.length) {
            this.st.missionTimer = 0;
            this._advanceStep();
          } else {
            this.missionEntities.buoys[this._m22BuoyIdx].mesh.visible = true;
            this._syncBeaconToActiveGps();
            this.setGpsToCurrentObjective(false);
          }
        }
      } else if (step.id === 'dock_boat' && pv && pv.type === 'boat') {
        const kmh = Math.abs(pv.speed || 0) * 3.6;
        if (Math.hypot(px - LIDO_DOCK_POS.x, pz - LIDO_DOCK_POS.z) < 15 && kmh < 12) {
          this._advanceStep();
        }
      }
    } else if (m.id === 'M2.3' && step.id === 'dive_briefcase') {
      const depth = SEA_LEVEL - py;
      if (Math.hypot(px - (-253), pz - (-1132)) < 13 && (this.game.isUnderwater || depth > 2.0)) {
        this.game.sound?.playCollectible?.();
        this._showNarrative('Sistema', 'Valigetta Sigillata recuperata! Torna da Marco Bellini al Bar di Valverde.', '#f59e0b', 4.5);
        this._advanceStep();
      }
    } else if (m.id === 'M3.1' && step.id === 'reach_belvedere') {
      if (Math.hypot(px - 940, pz - 0) < 28) this._advanceStep();
    } else if (m.id === 'M3.3') {
      this._tickConvoyMission(stepDt, px, pz, faction, step);
    } else if (m.id === 'M4.1') {
      if (step.id === 'board_touring' && pv && pv.type === 'touring_plane') {
        this._advanceStep();
      } else if (step.id === 'fly_4_rings' && pv && pv.spec?.isAircraft) {
        const ring = this.missionEntities.skyRings[this._m41RingIdx];
        if (ring && Math.hypot(px - ring.x, pz - ring.z) < 34 && Math.abs(py - ring.y) < 34) {
          ring.hit = true;
          ring.mesh.visible = false;
          this._m41RingIdx++;
          this.game.sound?.playCollectible?.();
          if (this._m41RingIdx >= this.missionEntities.skyRings.length) {
            this._advanceStep();
          } else {
            this.missionEntities.skyRings[this._m41RingIdx].mesh.visible = true;
            this._syncBeaconToActiveGps();
            this.setGpsToCurrentObjective(false);
          }
        }
      } else if (step.id === 'land_runway' && pv && pv.spec?.isAircraft) {
        const onRunway = px >= -322 && px <= 232 && pz >= 446 && pz <= 634;
        if (onRunway && !pv.airborne && Math.abs(pv.speed || 0) * 3.6 < 35) {
          this._advanceStep();
        }
      }
    } else if (m.id === 'M4.2') {
      if (faction === 'legal') {
        if (step.id === 'air_exchange_go' && pv && pv.type === 'helicopter') {
          if (Math.hypot(px - 33, pz - 33) < 24 && py > 95) {
            this._showNarrative('Direttrice Clara De Santis', 'Codici di sicurezza ricevuti sull\'eliporto Horizon Corp! Rientra alla base.', '#facc15', 5.0);
            this._advanceStep();
          }
        } else if (step.id === 'air_exchange_done') {
          if (Math.hypot(px - 33, pz - 33) < 30 || (px >= -322 && px <= 232 && pz >= 446 && pz <= 634)) {
            this._advanceStep();
          }
        }
      } else {
        if (step.id === 'air_exchange_go' && pv && pv.type === 'seaplane') {
          if (Math.hypot(px - 234, pz - (-1210)) < 28 && py < SEA_LEVEL + 4.5) {
            this._showNarrative('Don Lorenzo Valli', 'Decodificatore recuperato sugli scogli! Rientra subito in pista!', '#ef4444', 5.0);
            this._advanceStep();
          }
        } else if (step.id === 'air_exchange_done' && pv && pv.type === 'seaplane') {
          const onRunway = px >= -322 && px <= 232 && pz >= 446 && pz <= 634;
          if (onRunway && !pv.airborne) this._advanceStep();
        }
      }
    } else if (m.id === 'M4.3' && step.id === 'recon_zecca') {
      if (Math.hypot(px - (-893), pz - 252) < 24) this._advanceStep();
    } else if (m.id === 'M5.2' && faction === 'legal') {
      this._tickVaultDefense(stepDt, px, pz);
    } else if (m.id === 'M5.3') {
      if (faction === 'legal') {
        // Escort Clara outside Zecca di Stato
        if (!this.game.interiors?.isIndoors?.() && Math.hypot(px - (-893), pz - 256) < 28) {
          this._advanceStep();
        }
      } else {
        // Criminal: flee with 5★ in Private Jet airborne over sea OR speedboat offshore
        const airborneJet = pv && (pv.type === 'jet' || pv.spec?.isAircraft) && (pv.airborne || py > 18);
        const offshoreBoat = pv && pv.type === 'boat' && Math.hypot(px, pz) > 950;
        if (airborneJet || offshoreBoat) {
          this._advanceStep();
        }
      }
    }

    this._refreshHud(false);
  }

  _tickConvoyMission(dt, px, pz, faction, step) {
    const van = this.missionEntities.convoyVan;
    if (!van) return;
    // Advance Armored Convoy smoothly westward from Pietralta (760) to Metropoli Bank (115)
    if (this._m33ConvoyU < 1) {
      this._m33ConvoyU = Math.min(1, this._m33ConvoyU + dt * 0.014);
      van.x = THREE.MathUtils.lerp(760, 115, this._m33ConvoyU);
      van.z = THREE.MathUtils.lerp(-4, -14, this._m33ConvoyU);
      van.y = getSurfaceHeight(van.x, van.z);
      van.mesh.position.set(van.x, van.y, van.z);
      van.mesh.rotation.y = -Math.PI / 2;
    }

    if (step.id === 'convoy_engage') {
      if (Math.hypot(px - van.x, pz - van.z) < 26) {
        if (faction === 'criminal') {
          this.game.state.wantedLevel = Math.max(3, this.game.state.wantedLevel || 0);
          this.game.sound?.playBankAlarm?.();
          this._showNarrative('Don Lorenzo Valli', 'Plico blindato preso! Ora semina le 3 stelle Wanted!', '#ef4444', 5.0);
        } else {
          this._showNarrative('Ispettore Matteo Conti', 'Agguato sul Viadotto A4! Respingi gli assalitori e scorta il blindato fino alla Banca!', '#38bdf8', 5.0);
        }
        this._advanceStep();
      }
    } else if (step.id === 'convoy_finish') {
      if (faction === 'legal') {
        // Medium difficulty Raider fire when close
        this._m33AttackCd = Math.max(0, this._m33AttackCd - dt);
        if (this._m33AttackCd <= 0) {
          for (const r of this.missionEntities.raiders) {
            if (r.active && Math.hypot(px - r.x, pz - r.z) < 35) {
              this._m33AttackCd = 2.2;
              this.game.damagePlayer?.(5);
              break;
            }
          }
        }
        if (this._m33ConvoyU >= 0.96 || (Math.hypot(px - 99, pz - (-13)) < 32 && this._m33ConvoyU > 0.45)) {
          this._advanceStep();
        }
      } else {
        if ((this.game.state.wantedLevel || 0) === 0 || Math.hypot(px - van.x, pz - van.z) > 260) {
          this.game.state.wantedLevel = 0;
          this._advanceStep();
        }
      }
    }
  }

  _tickVaultDefense(dt, px, pz) {
    if (!this.game.interiors?.isIndoors?.() || this.game.interiors.activeBuilding?.type !== 'zecca') return;
    // Lazy-spawn 6 raiders as soon as player is inside Zecca during M5.2 legal
    if (this._m52RaidersDown === 0 && !this.missionEntities.raiders.some(r => r.active)) {
      this._spawnZeccaVaultRaiders();
    }
    this._m52AttackCd = Math.max(0, this._m52AttackCd - dt);
    if (this._m52AttackCd <= 0) {
      for (const r of this.missionEntities.raiders) {
        if (!r.active) continue;
        if (Math.hypot(px - r.x, pz - r.z) < 24) {
          this._m52AttackCd = 1.9; // Medium difficulty cadence
          this.game.sound?.playGunshot?.('pistol');
          this.game.damagePlayer?.(6);
          break;
        }
      }
    }
  }

  _refreshHud(force = false) {
    if (!this.hudBoxEl) return;
    if (this.isPausedForFreeRoam()) {
      if (this._lastHudKey !== 'hidden' || force) {
        this._lastHudKey = 'hidden';
        this.hudBoxEl.style.display = 'none';
      }
      return;
    }
    const m = this.getCurrentMission();
    const step = this.getCurrentStep();
    if (!m || !step) {
      this.hudBoxEl.style.display = 'none';
      return;
    }
    const tStr = this.st.missionTimer > 0 ? `⏱ ${Math.ceil(this.st.missionTimer)}s` : '';
    const key = `${m.id}|${step.id}|${tStr}|${this.st.storyChoice || ''}`;
    if (!force && key === this._lastHudKey) return;
    this._lastHudKey = key;

    this.hudBoxEl.style.display = 'flex';
    if (this.hudTitleEl) this.hudTitleEl.textContent = `CAP.${m.chapter} • ${m.id} ${m.title}`;
    if (this.hudStepEl) this.hudStepEl.textContent = step.label;
    if (this.hudTimerEl) {
      this.hudTimerEl.textContent = tStr;
      this.hudTimerEl.style.display = tStr ? 'inline-block' : 'none';
    }
  }
}
