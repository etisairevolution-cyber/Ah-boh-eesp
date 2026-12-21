// Pure-JS Local Contextual NPC Dialogue AI (< 15 KB, zero network, #217)
// Persistent per-NPC memory (mood, turnCount, lastLine, cooldowns), contextual Italian replies,
// interactive buttons (Saluta, Continua, Chiedi info + Imposta GPS, Provoca, Mancia/Aiuto, Chiudi),
// auto-close on distance, and optional Italian TTS via SoundEngine.speakItalian.

const LANDMARK_TIPS = [
  { name: 'Aeroporto & Volo Tour (€50)', x: -148, z: 495, hint: 'All\'Aeroporto Costiero trovi l\'Hangar aperto con 4 velivoli e il Gate per il Volo Tour!' },
  { name: 'Lido Valverde & Pontile', x: -16, z: -982, hint: 'Al Lido Valverde puoi nuotare, prendere il motoscafo al pontile o un caffè al chiosco.' },
  { name: 'Concessionaria Auto & Moto', x: 132, z: 66, hint: 'In Concessionaria puoi acquistare scooter, SUV e GT Sportiva scegliendo la vernice.' },
  { name: 'Nautica Valverde', x: -58, z: -875, hint: 'Da Nautica Valverde vendono motoscafi, idrovolanti ed elicotteri personali.' },
  { name: 'Scuola & Università', x: -132, z: 66, hint: 'Alla Scuola & Università puoi fare l\'Esame di Medicina per diventare Chirurgo o Cardiologo.' },
  { name: 'Belvedere di Pietralta', x: 966, z: 0, hint: 'Oltre il Viadotto A4 c\'è Pietralta: vista mozzafiato sul canyon e case in pietra.' }
];

export class NpcDialogueAI {
  constructor(game) {
    this.game = game;
    this.memory = new Map(); // key -> { mood, turnCount, lastLine, greetCd, tipCd, tipObj }
    this.activeNpc = null;
    this.activeIsCabin = false;

    this.boxEl = document.getElementById('npc-dialogue-box');
    this.speakerEl = document.getElementById('npc-speaker');
    this.moodEl = document.getElementById('npc-mood-badge');
    this.lineEl = document.getElementById('npc-line');
    this.actionsEl = document.getElementById('npc-dialogue-actions');
  }

  _getMem(npc) {
    const key = npc.id || `${npc.name}_${npc.role}`;
    if (!this.memory.has(key)) {
      const startMood = npc.role === 'police' && (this.game.state.reputation || 0) < 0 ? 'sospettoso' : 'neutro';
      this.memory.set(key, {
        mood: startMood,
        turnCount: 0,
        lastLine: '',
        greetCd: 0,
        tipCd: 0,
        tipObj: null
      });
    }
    return this.memory.get(key);
  }

  _pickNonRepeating(pool, mem) {
    const filtered = pool.filter(l => l !== mem.lastLine);
    const arr = filtered.length > 0 ? filtered : pool;
    const chosen = arr[Math.floor(Math.random() * arr.length)];
    mem.lastLine = chosen;
    return chosen;
  }

  _buildContextLine(npc, mem, intent = 'greet') {
    const g = this.game;
    const s = g.state;
    const parts = g.weather.getDateParts();
    const w = g.weather.weather;
    const zone = g.getCurrentZoneLabel ? g.getCurrentZoneLabel() : (s.zoneName || 'Metropoli');
    const role = npc.role || 'civilian';
    const rep = s.reputation || 0;
    const hour = parts.hour;
    const greeting = hour < 12 ? 'Buongiorno' : hour < 18 ? 'Buon pomeriggio' : 'Buonasera';

    if (intent === 'provoke') {
      if (role === 'police') {
        mem.mood = 'ostile';
        s.wantedLevel = Math.min(5, (s.wantedLevel || 0) + 1);
        g.ui.showPoliceRadio(`${npc.name}: Oltraggio a pubblico ufficiale! +1 ★ Wanted!`);
        return 'Fermo subito! Non tolleriamo minacce contro gli agenti. Sei segnalato alla centrale!';
      }
      mem.mood = 'ostile';
      s.reputation = Math.max(-100, rep - 2);
      if (npc.state !== undefined) {
        npc.state = 'flee';
        npc.fleeTimer = 7.0;
        npc.yaw = Math.atan2(-(npc.x - g.player.x), -(npc.z - g.player.z));
      }
      return 'Ehi, calmati! Non voglio guai con te, me ne vado subito!';
    }

    if (intent === 'tip') {
      if (s.cashEur < 10) return 'Non ti preoccupare per la mancia, tieniti i soldi!';
      g.spendCash(10);
      mem.mood = 'amichevole';
      s.reputation = Math.min(100, rep + 2);
      g.sound.playCashRegister();
      return 'Grazie davvero per la mancia! Se ti serve un passaggio o una dritta, chiedi pure (+2 REP).';
    }

    if (intent === 'help') {
      if (s.health < 65) {
        const er = g.world.findNearestER(g.player.x, g.player.z);
        if (er) {
          mem.tipObj = { name: er.name, x: er.entryX, z: er.entryZ };
          return `Non hai una bella cera! Il ${er.name} è qui vicino, ti segno il percorso GPS se vuoi.`;
        }
      }
      return 'Sembri in forma! Se sei stanco puoi fare una doccia a casa o prendere un caffè al Lido Valverde.';
    }

    if (intent === 'info') {
      const tip = LANDMARK_TIPS[Math.floor(Math.random() * LANDMARK_TIPS.length)];
      mem.tipObj = { name: tip.name, x: tip.x, z: tip.z };
      return tip.hint;
    }

    // Standard greeting or follow-up turns (3-4 contextual lines)
    if (role === 'police') {
      const pool = mem.mood === 'amichevole' || rep >= 20
        ? [
            `${greeting}! Con la tua ottima reputazione qui a ${zone} sei un esempio per tutti.`,
            `Tutto regolare sul Viadotto A4 e alle dogane oggi. Guida prudente!`,
            `Se vedi auto pirata in giro, puoi accettare un turno Vigilante al Deposito.`
          ]
        : [
            `${greeting}. Pattugliamo ${zone}: rispetta i caselli e le strisce pedonali.`,
            w === 'PIOGGIA' || w === 'TEMPORALE'
              ? `Con questo meteo (${w}) l'asfalto è scivoloso: occhio alle curve del viadotto.`
              : `Giornata calma a ${zone}, ma la centrale tiene d'occhio eventuali rapine.`,
            `Se cerchi un impiego stabile, passa al Centro Trova Lavoro.`
          ];
      return this._pickNonRepeating(pool, mem);
    }

    if (role === 'doctor' || role === 'nurse') {
      const pool = [
        `${greeting}! Qui al reparto sanitario lavoriamo sodo per tutta l'isola.`,
        `Se hai studiato Medicina all'Università puoi fare turni da Chirurgo o Cardiologo!`,
        `Ricorda di tenere alta l'Energia dormendo o facendo una pausa snack.`
      ];
      return this._pickNonRepeating(pool, mem);
    }

    if (role === 'attendant') {
      return this._pickNonRepeating([
        `${greeting}! Benvenuto al Terminal: al Gate 1 parte il Volo Tour guidato sull'isola per €50.`,
        `Dall'alto vedrai lo skyline di Metropoli, il Viadotto A4 e il Lido Valverde!`,
        `Buon volo e buona permanenza sull'isola!`
      ], mem);
    }

    // Civilians & students
    const pool = [];
    if (w === 'TEMPORALE' || w === 'PIOGGIA') {
      pool.push(`Che pioggia oggi a ${zone}! Meno male che le strade drenano bene.`);
    } else if (w === 'NEBBIA') {
      pool.push(`Con questa nebbia fitta conviene rallentare vicino alle rampe del Viadotto A4.`);
    } else if (hour >= 21 || hour < 6) {
      pool.push(`${greeting}! Di notte le luci di Metropoli e del Faro sul mare sono spettacolari.`);
    } else {
      pool.push(`${greeting}! Bella giornata qui a ${zone}, vero?`);
    }

    if (s.jobId) {
      pool.push(`Ho sentito che lavori come ${s.jobSpecialty || 'professionista'}! Ottima scelta.`);
    } else {
      pool.push(`Se cerchi guadagni rapidi, prova il Centro Trova Lavoro o le gare a checkpoint dell'isola!`);
    }
    pool.push(`Hai già provato a nuotare al Lido Valverde o a volare dall'Hangar dell'Aeroporto?`);
    pool.push(`Dicono che ci siano 20 oggetti da collezione nascosti tra tetti, faro e colline!`);

    return this._pickNonRepeating(pool, mem);
  }

  openDialogue(npc, isCabin = false) {
    this.activeNpc = npc;
    this.activeIsCabin = isCabin;
    if (npc.state !== undefined) {
      npc.state = 'talking';
      npc.talkTimer = 18;
      npc.yaw = Math.atan2(-(this.game.player.x - npc.x), -(this.game.player.z - npc.z));
    }
    const mem = this._getMem(npc);
    if (mem.turnCount === 0 && mem.mood === 'neutro' && (this.game.state.reputation || 0) >= 15) {
      mem.mood = 'amichevole';
    }
    this.game.sound.playNpcGreet();
    this._sayAndRender(npc, mem, 'greet');
  }

  _sayAndRender(npc, mem, intent) {
    const line = this._buildContextLine(npc, mem, intent);
    mem.turnCount += 1;
    if (intent === 'greet' && !npc.greetedOnce && npc.role === 'civilian') {
      npc.greetedOnce = true;
      this.game.state.reputation += 1;
    }

    if (!this.boxEl) {
      this.game.ui.showToast(`${npc.name}: "${line}"`);
      return;
    }

    const moodLabel = {
      amichevole: { txt: 'Amichevole', col: '#22c55e' },
      neutro: { txt: 'Neutro', col: '#94a3b8' },
      sospettoso: { txt: 'Sospettoso', col: '#f59e0b' },
      ostile: { txt: 'Ostile', col: '#ef4444' }
    }[mem.mood] || { txt: 'Neutro', col: '#94a3b8' };

    this.speakerEl.textContent = `${npc.name} • ${npc.jobTitle || 'Cittadino'}`;
    if (this.moodEl) {
      this.moodEl.textContent = moodLabel.txt;
      this.moodEl.style.color = moodLabel.col;
    }
    this.lineEl.textContent = `"${line}"`;

    // Speak aloud in Italian if TTS toggle is enabled
    const ttsOn = this.game.graphics ? this.game.graphics.ttsVoiceEnabled : true;
    this.game.sound.speakItalian(line, ttsOn, 1.05);

    if (this.actionsEl) {
      const needsHelp = (this.game.state.health || 100) < 65;
      this.actionsEl.innerHTML = `
        <button class="npc-act-btn" data-act="greet">👋 Saluta</button>
        <button class="npc-act-btn" data-act="continue">💬 Continua</button>
        <button class="npc-act-btn" data-act="info">📍 Chiedi info</button>
        ${mem.tipObj ? `<button class="npc-act-btn primary" data-act="gps">🗺 Imposta GPS</button>` : ''}
        <button class="npc-act-btn" data-act="${needsHelp ? 'help' : 'tip'}">${needsHelp ? '🩺 Chiedi aiuto' : '💶 Mancia €10'}</button>
        <button class="npc-act-btn danger" data-act="provoke">⚡ Provoca</button>
        <button class="npc-act-btn" data-act="close">✕ Chiudi</button>
      `;
      this.actionsEl.querySelectorAll('[data-act]').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const act = btn.getAttribute('data-act');
          if (act === 'close') { this.close(); return; }
          if (act === 'gps' && mem.tipObj) {
            this.game.setGpsTarget(mem.tipObj.x, mem.tipObj.z, mem.tipObj.name);
            this.close();
            return;
          }
          if (act === 'greet' && mem.mood === 'neutro') mem.mood = 'amichevole';
          this._sayAndRender(npc, mem, act);
          if (act === 'provoke') setTimeout(() => this.close(), 1800);
        };
      });
    }

    this.boxEl.classList.add('show');
  }

  close() {
    if (this.activeNpc && this.activeNpc.state === 'talking') {
      this.activeNpc.state = 'stroll';
    }
    this.activeNpc = null;
    if (this.boxEl) this.boxEl.classList.remove('show');
  }

  update() {
    if (!this.activeNpc) return;
    if (this.game.playerVehicle || this.game.ui.isModalOpen || this.game.phone.isOpen) {
      this.close();
      return;
    }
    const maxD = this.activeIsCabin ? 3.5 : 7.0;
    const d = Math.hypot(this.game.player.x - this.activeNpc.x, this.game.player.z - this.activeNpc.z);
    if (d > maxD || this.activeNpc.fallen) {
      this.close();
    }
  }
}
