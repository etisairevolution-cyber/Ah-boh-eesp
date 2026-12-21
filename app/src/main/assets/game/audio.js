// Procedural Web Audio API synthesizer — zero external MP3 assets
// Separate SFX & Ambient buses, 1.5Hz-throttled engine profiles (car, boat, prop, heli, jet, boeing),
// 4-station procedural in-vehicle Radio, water/interior SFX, and Italian TTS SpeechSynthesis helper.

const RADIO_STATIONS = [
  { id: 'off', name: 'Radio OFF' },
  { id: 'synth', name: 'Synthwave Metropoli' },
  { id: 'chill', name: 'Chill Costiera' },
  { id: 'news', name: 'Radio News Isola' }
];

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxGain = null;
    this.ambientGain = null;
    this.radioGain = null;

    this.volSfx = 0.85;
    this.volAmbient = 0.70;

    this.engineFund = null;
    this.engineHarm = null;
    this.engineSub = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.roadNoiseGain = null;
    this.tireScreechFilter = null;
    this.tireScreechGain = null;
    this.rainNode = null;
    this.rainGain = null;
    this.sirenOsc = null;
    this.sirenFilter = null;
    this.sirenGain = null;
    this.sirenPhase = 0;
    this.jetNoiseFilter = null;
    this.jetNoiseGain = null;
    this.jetWhineOsc = null;
    this.jetWhineGain = null;

    this.rotorLfoPhase = 0;
    this.ecgTimer = 0;
    this.crashCd = 0;

    // 1.5Hz delta cache to avoid redundant setTargetAtTime calls (#213)
    this._lastFundFreq = 0;
    this._lastCutoff = 0;
    this._lastJetFreq = 0;
    this._lastWhineFreq = 0;
    this._lastSirenTone = 0;

    // Procedural Radio state (#195)
    this.radioStationIdx = 0;
    this._radioStepTimer = 0;
    this._radioStep = 0;
    this._newsSpeakingCd = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.36;
      this.master.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.volSfx;
      this.sfxGain.connect(this.master);

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = this.volAmbient;
      this.ambientGain.connect(this.master);

      this.radioGain = this.ctx.createGain();
      this.radioGain.gain.value = 0.0;
      this.radioGain.connect(this.ambientGain);

      this._setupLoops();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setVolumes(sfx = 0.85, ambient = 0.70) {
    this.volSfx = Math.max(0, Math.min(1, Number(sfx)));
    this.volAmbient = Math.max(0, Math.min(1, Number(ambient)));
    if (this.ctx && this.sfxGain && this.ambientGain) {
      const now = this.ctx.currentTime;
      this.sfxGain.gain.setTargetAtTime(this.volSfx, now, 0.06);
      this.ambientGain.gain.setTargetAtTime(this.volAmbient, now, 0.06);
    }
  }

  cycleRadioStation() {
    this.radioStationIdx = (this.radioStationIdx + 1) % RADIO_STATIONS.length;
    this._radioStep = 0;
    this._radioStepTimer = 0;
    this.playBeep(880 + this.radioStationIdx * 90, 0.05, 0.08, 'triangle');
    return RADIO_STATIONS[this.radioStationIdx];
  }

  getRadioStationName() {
    return RADIO_STATIONS[this.radioStationIdx].name;
  }

  getRadioStationId() {
    return RADIO_STATIONS[this.radioStationIdx].id;
  }

  _setFreqIfChanged(param, val, lastKey, now, tc) {
    if (Math.abs(val - this[lastKey]) > 1.5) {
      param.setTargetAtTime(val, now, tc);
      this[lastKey] = val;
    }
  }

  _setupLoops() {
    // 1. Multi-harmonic piston / outboard / propeller / rotor engine bus
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 220;
    this.engineFilter.Q.value = 1.6;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;

    this.engineFund = this.ctx.createOscillator();
    this.engineFund.type = 'triangle';
    this.engineFund.frequency.value = 46;

    this.engineHarm = this.ctx.createOscillator();
    this.engineHarm.type = 'sawtooth';
    this.engineHarm.frequency.value = 92;
    const harmMix = this.ctx.createGain();
    harmMix.gain.value = 0.35;

    this.engineSub = this.ctx.createOscillator();
    this.engineSub.type = 'sine';
    this.engineSub.frequency.value = 28;
    const subMix = this.ctx.createGain();
    subMix.gain.value = 0.42;

    this.engineFund.connect(this.engineFilter);
    this.engineHarm.connect(harmMix);
    harmMix.connect(this.engineFilter);
    this.engineSub.connect(subMix);
    subMix.connect(this.engineFilter);

    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxGain);

    this.engineFund.start();
    this.engineHarm.start();
    this.engineSub.start();

    // Shared 2s white noise buffer
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    // 2. Road / Wind / Water hull whoosh
    const roadNode = this.ctx.createBufferSource();
    roadNode.buffer = noiseBuf;
    roadNode.loop = true;
    const roadFilter = this.ctx.createBiquadFilter();
    roadFilter.type = 'bandpass';
    roadFilter.frequency.value = 420;
    roadFilter.Q.value = 0.55;
    this.roadNoiseGain = this.ctx.createGain();
    this.roadNoiseGain.gain.value = 0.0;
    roadNode.connect(roadFilter);
    roadFilter.connect(this.roadNoiseGain);
    this.roadNoiseGain.connect(this.ambientGain);
    roadNode.start();

    // 2b. Tire screech loop
    const screechNode = this.ctx.createBufferSource();
    screechNode.buffer = noiseBuf;
    screechNode.loop = true;
    this.tireScreechFilter = this.ctx.createBiquadFilter();
    this.tireScreechFilter.type = 'bandpass';
    this.tireScreechFilter.frequency.value = 1120;
    this.tireScreechFilter.Q.value = 3.2;
    this.tireScreechGain = this.ctx.createGain();
    this.tireScreechGain.gain.value = 0.0;
    screechNode.connect(this.tireScreechFilter);
    this.tireScreechFilter.connect(this.tireScreechGain);
    this.tireScreechGain.connect(this.sfxGain);
    screechNode.start();

    // 3. Rain ambience loop
    this.rainNode = this.ctx.createBufferSource();
    this.rainNode.buffer = noiseBuf;
    this.rainNode.loop = true;
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1100;
    rainFilter.Q.value = 0.7;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.0;
    this.rainNode.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.ambientGain);
    this.rainNode.start();

    // 4. Police / Ambulance siren
    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 660;
    this.sirenFilter = this.ctx.createBiquadFilter();
    this.sirenFilter.type = 'lowpass';
    this.sirenFilter.frequency.value = 1600;
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0.0;
    this.sirenOsc.connect(this.sirenFilter);
    this.sirenFilter.connect(this.sirenGain);
    this.sirenGain.connect(this.sfxGain);
    this.sirenOsc.start();

    // 5. Dual-layer Jet / Boeing Turbine loop
    const jetNode = this.ctx.createBufferSource();
    jetNode.buffer = noiseBuf;
    jetNode.loop = true;
    this.jetNoiseFilter = this.ctx.createBiquadFilter();
    this.jetNoiseFilter.type = 'bandpass';
    this.jetNoiseFilter.frequency.value = 520;
    this.jetNoiseFilter.Q.value = 1.15;
    this.jetNoiseGain = this.ctx.createGain();
    this.jetNoiseGain.gain.value = 0.0;
    jetNode.connect(this.jetNoiseFilter);
    this.jetNoiseFilter.connect(this.jetNoiseGain);
    this.jetNoiseGain.connect(this.sfxGain);
    jetNode.start();

    this.jetWhineOsc = this.ctx.createOscillator();
    this.jetWhineOsc.type = 'sine';
    this.jetWhineOsc.frequency.value = 680;
    this.jetWhineGain = this.ctx.createGain();
    this.jetWhineGain.gain.value = 0.0;
    this.jetWhineOsc.connect(this.jetWhineGain);
    this.jetWhineGain.connect(this.sfxGain);
    this.jetWhineOsc.start();
  }

  _tickRadio(dt, inVehicle, isUiOpen) {
    const st = RADIO_STATIONS[this.radioStationIdx];
    const active = inVehicle && !isUiOpen && st.id !== 'off';
    const now = this.ctx.currentTime;
    this.radioGain.gain.setTargetAtTime(active ? 0.24 : 0.0, now, 0.14);
    if (!active) return;

    this._radioStepTimer -= dt;
    if (this._radioStepTimer > 0) return;

    if (st.id === 'synth') {
      // 116 BPM synthwave arpeggio + bass pulse
      this._radioStepTimer = 0.258;
      const bassNotes = [110, 110, 130.8, 146.8, 98, 98, 110, 130.8];
      const leadNotes = [440, 523.25, 659.25, 587.33, 440, 392, 523.25, 659.25];
      const idx = this._radioStep % 8;
      this._playRadioTone(bassNotes[idx], 0.20, 0.16, 'sawtooth', 520);
      if (this._radioStep % 2 === 0) {
        this._playRadioTone(leadNotes[idx], 0.16, 0.09, 'triangle', 1800);
      }
      this._radioStep++;
    } else if (st.id === 'chill') {
      // Relaxed coastal Rhodes-style major 7th chords
      this._radioStepTimer = 0.65;
      const chords = [
        [261.63, 329.63, 392.0, 493.88],
        [220.0, 261.63, 329.63, 392.0],
        [174.61, 220.0, 261.63, 329.63],
        [196.0, 246.94, 293.66, 392.0]
      ];
      const ch = chords[Math.floor(this._radioStep / 2) % chords.length];
      const note = ch[this._radioStep % ch.length];
      this._playRadioTone(note, 0.58, 0.11, 'sine', 1200);
      this._radioStep++;
    } else if (st.id === 'news') {
      // News jingle chime every 5.5s
      this._radioStepTimer = 5.5;
      this._playRadioTone(587.33, 0.12, 0.11, 'triangle', 1600);
      setTimeout(() => this._playRadioTone(880, 0.22, 0.11, 'sine', 2000), 130);
      this._radioStep++;
    }
  }

  _playRadioTone(freq, dur, vol, type, cutoff) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.radioGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    flt.type = 'lowpass';
    flt.frequency.value = cutoff;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.radioGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  update(dt, {
    inVehicle = false,
    isAircraft = false,
    isAirborne = false,
    engineSound = 'car', // 'car' | 'boat' | 'jet' | 'boeing' | 'prop' | 'heli'
    speedKmh = 0,
    engineRpm = 0.2,
    gear = 1,
    throttle = 0,
    isDrifting = false,
    isBraking = false,
    slipAngle = 0,
    rainIntensity = 0,
    sirenVolume = 0,
    sirenType = 'police',
    inHospital = false,
    isIndoors = false,
    isUiOpen = false
  }) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.crashCd = Math.max(0, this.crashCd - dt);

    // Radio tick
    this._tickRadio(dt, inVehicle, isUiOpen);

    // 1. Engine profiles
    if (inVehicle && !isUiOpen) {
      const rpmNorm = Math.max(0.14, Math.min(1.0, engineRpm));

      if (engineSound === 'jet' || engineSound === 'boeing' || (isAircraft && engineSound !== 'prop' && engineSound !== 'heli')) {
        // Turbine profile (Boeing is deeper & richer than Private Jet)
        const isBig = engineSound === 'boeing';
        this.engineGain.gain.setTargetAtTime(0.0, now, 0.08);
        if (this.tireScreechGain) this.tireScreechGain.gain.setTargetAtTime(0.0, now, 0.06);

        const jetFreq = (isBig ? 240 : 350) + rpmNorm * (isBig ? 1050 : 1450);
        const whineFreq = (isBig ? 430 : 600) + rpmNorm * (isBig ? 620 : 800);
        if (this.jetNoiseFilter && this.jetNoiseGain) {
          this._setFreqIfChanged(this.jetNoiseFilter.frequency, jetFreq, '_lastJetFreq', now, 0.09);
          this.jetNoiseGain.gain.setTargetAtTime((isBig ? 0.15 : 0.12) + rpmNorm * 0.14 + (throttle > 0 ? 0.04 : 0), now, 0.1);
        }
        if (this.jetWhineOsc && this.jetWhineGain) {
          this._setFreqIfChanged(this.jetWhineOsc.frequency, whineFreq, '_lastWhineFreq', now, 0.08);
          this.jetWhineGain.gain.setTargetAtTime((isBig ? 0.026 : 0.032) + rpmNorm * 0.042, now, 0.1);
        }
        const airVol = isAirborne ? Math.min(0.09, Math.abs(speedKmh) * 0.00038) : Math.max(0, Math.min(0.05, (Math.abs(speedKmh) - 30) * 0.0004));
        this.roadNoiseGain.gain.setTargetAtTime(airVol, now, 0.15);
      } else if (engineSound === 'heli') {
        // Rhythmic helicopter rotor thump + turbine background
        this.rotorLfoPhase += dt * (11.5 + rpmNorm * 7.5);
        const thump = 0.55 + 0.45 * Math.sin(this.rotorLfoPhase);
        const fundFreq = 34 + rpmNorm * 32;
        this._setFreqIfChanged(this.engineFund.frequency, fundFreq, '_lastFundFreq', now, 0.05);
        this.engineHarm.frequency.setTargetAtTime(fundFreq * 1.5, now, 0.05);
        this.engineSub.frequency.setTargetAtTime(22 + rpmNorm * 14, now, 0.06);
        this._setFreqIfChanged(this.engineFilter.frequency, 150 + thump * 240, '_lastCutoff', now, 0.04);
        this.engineGain.gain.setTargetAtTime((0.11 + rpmNorm * 0.08) * (0.65 + thump * 0.45), now, 0.04);

        this._setFreqIfChanged(this.jetNoiseFilter.frequency, 320 + thump * 210, '_lastJetFreq', now, 0.05);
        this.jetNoiseGain.gain.setTargetAtTime(0.06 + thump * 0.07, now, 0.05);
        this.jetWhineGain.gain.setTargetAtTime(0.018 + rpmNorm * 0.02, now, 0.1);
        this.tireScreechGain.gain.setTargetAtTime(0.0, now, 0.06);
        this.roadNoiseGain.gain.setTargetAtTime(Math.min(0.06, Math.abs(speedKmh) * 0.0004), now, 0.12);
      } else if (engineSound === 'prop') {
        // Propeller plane / seaplane rhythmic piston buzz
        this.rotorLfoPhase += dt * (22 + rpmNorm * 16);
        const flutter = 0.85 + 0.15 * Math.sin(this.rotorLfoPhase);
        const fundFreq = 54 + rpmNorm * 88;
        this._setFreqIfChanged(this.engineFund.frequency, fundFreq, '_lastFundFreq', now, 0.055);
        this.engineHarm.frequency.setTargetAtTime(fundFreq * 2.0, now, 0.055);
        this.engineSub.frequency.setTargetAtTime(fundFreq * 0.5, now, 0.06);
        this._setFreqIfChanged(this.engineFilter.frequency, (240 + rpmNorm * 580) * flutter, '_lastCutoff', now, 0.06);
        this.engineGain.gain.setTargetAtTime((0.13 + rpmNorm * 0.09) * flutter, now, 0.07);
        this.jetNoiseGain.gain.setTargetAtTime(0.04 + rpmNorm * 0.04, now, 0.08);
        this.jetWhineGain.gain.setTargetAtTime(0.0, now, 0.09);
        this.tireScreechGain.gain.setTargetAtTime(0.0, now, 0.06);
        this.roadNoiseGain.gain.setTargetAtTime(Math.min(0.07, Math.abs(speedKmh) * 0.00045), now, 0.14);
      } else if (engineSound === 'boat') {
        // Deep marine outboard motor + hull spray wash
        this.jetNoiseGain.gain.setTargetAtTime(0.0, now, 0.09);
        this.jetWhineGain.gain.setTargetAtTime(0.0, now, 0.09);
        this.tireScreechGain.gain.setTargetAtTime(0.0, now, 0.06);
        const fundFreq = 38 + rpmNorm * 78;
        this._setFreqIfChanged(this.engineFund.frequency, fundFreq, '_lastFundFreq', now, 0.06);
        this.engineHarm.frequency.setTargetAtTime(fundFreq * 1.98, now, 0.06);
        this.engineSub.frequency.setTargetAtTime(fundFreq * 0.5, now, 0.07);
        this._setFreqIfChanged(this.engineFilter.frequency, 190 + rpmNorm * 490, '_lastCutoff', now, 0.07);
        this.engineGain.gain.setTargetAtTime(0.13 + rpmNorm * 0.085, now, 0.08);
        const washVol = Math.min(0.11, Math.abs(speedKmh) * 0.0014);
        this.roadNoiseGain.gain.setTargetAtTime(washVol, now, 0.12);
      } else {
        // Car / Scooter / Truck piston engine
        this.jetNoiseGain.gain.setTargetAtTime(0.0, now, 0.09);
        this.jetWhineGain.gain.setTargetAtTime(0.0, now, 0.09);

        const gearNum = gear === 'R' ? 1 : Math.max(1, Math.min(5, Number(gear) || 1));
        const fundFreq = 42 + rpmNorm * 95 + (gearNum - 1) * 4;
        this._setFreqIfChanged(this.engineFund.frequency, fundFreq, '_lastFundFreq', now, 0.055);
        this.engineHarm.frequency.setTargetAtTime(fundFreq * 2.02, now, 0.055);
        this.engineSub.frequency.setTargetAtTime(fundFreq * 0.5, now, 0.07);

        const cutoff = 180 + rpmNorm * 620 + (throttle > 0 ? 110 : 0);
        this._setFreqIfChanged(this.engineFilter.frequency, cutoff, '_lastCutoff', now, 0.065);

        const vol = 0.14 + rpmNorm * 0.095 + (throttle > 0 ? 0.04 : 0);
        this.engineGain.gain.setTargetAtTime(vol, now, 0.075);

        const roadVol = Math.max(0, Math.min(0.085, (Math.abs(speedKmh) - 22) * 0.00075));
        this.roadNoiseGain.gain.setTargetAtTime(roadVol, now, 0.14);

        const absKmh = Math.abs(speedKmh);
        const screechActive = (isDrifting && absKmh > 18) || (isBraking && absKmh > 26) || (slipAngle > 0.18 && absKmh > 20);
        if (screechActive && this.tireScreechGain) {
          const intensity = Math.min(1.0, (isDrifting ? 0.85 : 0) + (isBraking ? 0.6 : 0) + slipAngle * 1.4);
          const screechFreq = 950 + Math.min(400, absKmh * 2.4 + intensity * 140);
          this.tireScreechFilter.frequency.setTargetAtTime(screechFreq, now, 0.05);
          this.tireScreechGain.gain.setTargetAtTime(0.085 + intensity * 0.055, now, 0.04);
        } else if (this.tireScreechGain) {
          this.tireScreechGain.gain.setTargetAtTime(0.0, now, 0.07);
        }
      }
    } else {
      this.engineGain.gain.setTargetAtTime(0.0, now, 0.12);
      this.roadNoiseGain.gain.setTargetAtTime(0.0, now, 0.12);
      if (this.tireScreechGain) this.tireScreechGain.gain.setTargetAtTime(0.0, now, 0.08);
      if (this.jetNoiseGain) this.jetNoiseGain.gain.setTargetAtTime(0.0, now, 0.12);
      if (this.jetWhineGain) this.jetWhineGain.gain.setTargetAtTime(0.0, now, 0.12);
    }

    // 2. Rain ambience
    const effectiveRain = isIndoors ? rainIntensity * 0.05 : rainIntensity * 0.22;
    this.rainGain.gain.setTargetAtTime(effectiveRain, now, 0.35);

    // 3. Police / Ambulance siren
    const effectiveSiren = (isUiOpen || isIndoors) ? 0 : Math.max(0, Math.min(1, sirenVolume));
    if (effectiveSiren > 0.01) {
      this.sirenPhase += dt * (sirenType === 'ambulance' ? 2.2 : 2.8);
      const tone = sirenType === 'ambulance'
        ? (Math.sin(this.sirenPhase) > 0 ? 640 : 510)
        : (575 + Math.sin(this.sirenPhase * 1.85) * 180);
      this._setFreqIfChanged(this.sirenOsc.frequency, tone, '_lastSirenTone', now, 0.045);
      this.sirenFilter.frequency.setTargetAtTime(1750 + effectiveSiren * 400, now, 0.08);
      this.sirenGain.gain.setTargetAtTime(0.095 * effectiveSiren, now, 0.09);
    } else {
      this.sirenGain.gain.setTargetAtTime(0.0, now, 0.08);
    }

    // 4. Hospital ECG cardiac monitor beep
    if (inHospital && !isUiOpen) {
      this.ecgTimer += dt;
      if (this.ecgTimer >= 1.15) {
        this.ecgTimer = 0;
        this.playBeep(980, 0.07, 0.055, 'sine');
      }
    }
  }

  // Italian Web SpeechSynthesis TTS helper (safe no-op if unavailable or disabled)
  speakItalian(text, enabled = true, rate = 1.03) {
    if (!enabled || !text) return;
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(String(text));
      utt.lang = 'it-IT';
      utt.rate = rate;
      utt.pitch = 1.02;
      utt.volume = Math.max(0.15, Math.min(1.0, this.volSfx));
      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      const itVoice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith('it'));
      if (itVoice) utt.voice = itVoice;
      window.speechSynthesis.speak(utt);
    } catch (_) {
      // Safe fallback when WebView TTS is unavailable
    }
  }

  stopSpeech() {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch (_) {}
  }

  playWaterSplash() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const dur = 0.28;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.35));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(920, now);
    f.frequency.exponentialRampToValueAtTime(340, now + dur);
    f.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
  }

  playShower() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const dur = 1.25;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const env = Math.sin(Math.min(1, i / (d.length * 0.15)) * Math.PI * 0.5) * Math.sin(Math.min(1, (d.length - i) / (d.length * 0.2)) * Math.PI * 0.5);
      d[i] = (Math.random() * 2 - 1) * env;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1750;
    f.Q.value = 0.65;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
  }

  playWcFlush() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const dur = 0.95;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.52));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1100, now);
    f.frequency.exponentialRampToValueAtTime(240, now + dur);
    f.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
  }

  playTvClick() {
    this.playBeep(520, 0.04, 0.11, 'square');
    setTimeout(() => this.playBeep(760, 0.05, 0.09, 'triangle'), 45);
  }

  playCollectible() {
    this.playBeep(784, 0.09, 0.15, 'sine');
    setTimeout(() => this.playBeep(1046.5, 0.12, 0.16, 'sine'), 85);
    setTimeout(() => this.playBeep(1318.5, 0.22, 0.18, 'sine'), 175);
  }

  playCrash(intensity = 0.6) {
    if (!this.ctx || this.ctx.state !== 'running' || this.crashCd > 0) return;
    this.crashCd = 0.16;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0.15, Math.min(1.0, intensity));

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(82 + clamped * 28, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.125);
    og.gain.setValueAtTime(0.38 * clamped, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.15);

    const dur = 0.14 + clamped * 0.12;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.28));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 680 + clamped * 450;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.35 * clamped, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
  }

  playHorn() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    for (const freq of [392, 494]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 1100;
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(flt);
      flt.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.3);
    }
  }

  playNpcGreet() {
    this.playBeep(620, 0.06, 0.09, 'sine');
    setTimeout(() => this.playBeep(780, 0.08, 0.09, 'sine'), 65);
  }

  playBeep(freq = 800, dur = 0.08, vol = 0.15, type = 'sine') {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playGunshot(weapon = 'pistol') {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const dur = weapon === 'shotgun' ? 0.28 : weapon === 'smg' ? 0.09 : 0.15;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.25));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = weapon === 'shotgun' ? 850 : weapon === 'smg' ? 1800 : 1300;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(weapon === 'shotgun' ? 0.52 : 0.34, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
  }

  playThunder(delaySec = 0.8) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const start = this.ctx.currentTime + delaySec;
    const dur = 2.4;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const env = Math.sin(Math.min(1, i / (d.length * 0.12)) * Math.PI * 0.5) * Math.exp(-i / (d.length * 0.42));
      d[i] = (Math.random() * 2 - 1) * env;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 190;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.58, start);
    src.connect(f);
    f.connect(g);
    g.connect(this.ambientGain);
    src.start(start);
  }

  playElevatorDing() {
    this.playBeep(1046, 0.18, 0.18, 'sine');
    setTimeout(() => this.playBeep(1318, 0.35, 0.2, 'sine'), 140);
  }

  playPhoneClick() {
    this.playBeep(1280, 0.04, 0.09, 'triangle');
  }

  playSchoolBell() {
    for (let i = 0; i < 6; i++) {
      setTimeout(() => this.playBeep(740 + (i % 2) * 140, 0.09, 0.16, 'square'), i * 95);
    }
  }

  playBankAlarm() {
    for (let i = 0; i < 5; i++) {
      setTimeout(() => this.playBeep(i % 2 === 0 ? 920 : 620, 0.18, 0.2, 'sawtooth'), i * 210);
    }
  }

  playCashRegister() {
    this.playBeep(1180, 0.08, 0.15, 'triangle');
    setTimeout(() => this.playBeep(1560, 0.16, 0.17, 'sine'), 85);
  }

  playDriftScreech() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const dur = 0.11;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1850 + Math.random() * 350;
    f.Q.value = 6.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
  }

  playMetalScrape() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const dur = 0.22;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.55));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1600;
    f.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
  }

  playDullImpact() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const dur = 0.18;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(90, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + dur);
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playExplosion() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const dur = 0.9;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.34));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 420;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.72, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(now);

    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(75, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 0.45);
    sg.gain.setValueAtTime(0.55, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    sub.connect(sg);
    sg.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.5);
  }
}
