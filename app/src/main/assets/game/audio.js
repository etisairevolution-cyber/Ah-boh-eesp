// Procedural Web Audio API synthesizer — zero external MP3 assets
// Multi-harmonic 5-speed engine, distance-attenuated sirens (muted indoors/menus), crash impacts, rain, thunder, guns & UI

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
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
    this.ecgTimer = 0;
    this.crashCd = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.34;
      this.master.connect(this.ctx.destination);
      this._setupLoops();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _setupLoops() {
    // 1. Realistic multi-harmonic vehicle engine (fundamental + warm harmonic + sub-bass through dynamic lowpass)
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
    this.engineGain.connect(this.master);

    this.engineFund.start();
    this.engineHarm.start();
    this.engineSub.start();

    // Shared 2s white noise buffer for rain & road/wind tire whoosh
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    // 2. Subtle tire/wind speed noise while driving fast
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
    this.roadNoiseGain.connect(this.master);
    roadNode.start();

    // 2b. Continuous bandpass tire screech loop for drifts & hard braking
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
    this.tireScreechGain.connect(this.master);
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
    this.rainGain.connect(this.master);
    this.rainNode.start();

    // 4. Police / Ambulance siren with lowpass filter for smooth outdoor/muffled response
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
    this.sirenGain.connect(this.master);
    this.sirenOsc.start();

    // 5. Dual-layer Jet Turbine loop (bandpass air roar 350-1800 Hz + high-pitch turbine whine 600-1400 Hz)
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
    this.jetNoiseGain.connect(this.master);
    jetNode.start();

    this.jetWhineOsc = this.ctx.createOscillator();
    this.jetWhineOsc.type = 'sine';
    this.jetWhineOsc.frequency.value = 680;
    this.jetWhineGain = this.ctx.createGain();
    this.jetWhineGain.gain.value = 0.0;
    this.jetWhineOsc.connect(this.jetWhineGain);
    this.jetWhineGain.connect(this.master);
    this.jetWhineOsc.start();
  }

  update(dt, {
    inVehicle = false,
    isAircraft = false,
    isAirborne = false,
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

    // 1. Dual profile: Jet Turbine (when flying/taxiing aircraft) vs Multi-harmonic 5-speed piston engine
    if (inVehicle && isAircraft && !isUiOpen) {
      const rpmNorm = Math.max(0.18, Math.min(1.0, engineRpm));
      // Silence car piston engine & airborne tire screech
      this.engineGain.gain.setTargetAtTime(0.0, now, 0.08);
      if (this.tireScreechGain) this.tireScreechGain.gain.setTargetAtTime(0.0, now, 0.06);

      const jetFreq = 350 + rpmNorm * 1450;
      const whineFreq = 600 + rpmNorm * 800;
      if (this.jetNoiseFilter && this.jetNoiseGain) {
        this.jetNoiseFilter.frequency.setTargetAtTime(jetFreq, now, 0.09);
        this.jetNoiseGain.gain.setTargetAtTime(0.12 + rpmNorm * 0.14 + (throttle > 0 ? 0.04 : 0), now, 0.1);
      }
      if (this.jetWhineOsc && this.jetWhineGain) {
        this.jetWhineOsc.frequency.setTargetAtTime(whineFreq, now, 0.08);
        this.jetWhineGain.gain.setTargetAtTime(0.032 + rpmNorm * 0.044, now, 0.1);
      }
      const airVol = isAirborne ? Math.min(0.09, Math.abs(speedKmh) * 0.00038) : Math.max(0, Math.min(0.05, (Math.abs(speedKmh) - 30) * 0.0004));
      this.roadNoiseGain.gain.setTargetAtTime(airVol, now, 0.15);
    } else if (inVehicle && !isUiOpen) {
      if (this.jetNoiseGain) this.jetNoiseGain.gain.setTargetAtTime(0.0, now, 0.09);
      if (this.jetWhineGain) this.jetWhineGain.gain.setTargetAtTime(0.0, now, 0.09);

      const rpmNorm = Math.max(0.14, Math.min(1.0, engineRpm));
      const gearNum = gear === 'R' ? 1 : Math.max(1, Math.min(5, Number(gear) || 1));
      const fundFreq = 42 + rpmNorm * 95 + (gearNum - 1) * 4;
      this.engineFund.frequency.setTargetAtTime(fundFreq, now, 0.055);
      this.engineHarm.frequency.setTargetAtTime(fundFreq * 2.02, now, 0.055);
      this.engineSub.frequency.setTargetAtTime(fundFreq * 0.5, now, 0.07);

      const cutoff = 180 + rpmNorm * 620 + (throttle > 0 ? 110 : 0);
      this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.065);

      const vol = 0.14 + rpmNorm * 0.095 + (throttle > 0 ? 0.04 : 0);
      this.engineGain.gain.setTargetAtTime(vol, now, 0.075);

      // Subtle tire + air whoosh above 25 km/h
      const roadVol = Math.max(0, Math.min(0.085, (Math.abs(speedKmh) - 22) * 0.00075));
      this.roadNoiseGain.gain.setTargetAtTime(roadVol, now, 0.14);

      // Continuous bandpass white-noise tire screech during drift, high slip, or hard braking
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
    } else {
      this.engineGain.gain.setTargetAtTime(0.0, now, 0.12);
      this.roadNoiseGain.gain.setTargetAtTime(0.0, now, 0.12);
      if (this.tireScreechGain) this.tireScreechGain.gain.setTargetAtTime(0.0, now, 0.08);
      if (this.jetNoiseGain) this.jetNoiseGain.gain.setTargetAtTime(0.0, now, 0.12);
      if (this.jetWhineGain) this.jetWhineGain.gain.setTargetAtTime(0.0, now, 0.12);
    }

    // 2. Rain ambience (muted/soft indoors)
    const effectiveRain = isIndoors ? rainIntensity * 0.05 : rainIntensity * 0.22;
    this.rainGain.gain.setTargetAtTime(effectiveRain, now, 0.35);

    // 3. Context-aware Police / Ambulance siren:
    // Balanced behind engine sound so continuous driving never fatigues the ear
    const effectiveSiren = (isUiOpen || isIndoors) ? 0 : Math.max(0, Math.min(1, sirenVolume));
    if (effectiveSiren > 0.01) {
      this.sirenPhase += dt * (sirenType === 'ambulance' ? 2.2 : 2.8);
      const tone = sirenType === 'ambulance'
        ? (Math.sin(this.sirenPhase) > 0 ? 640 : 510)
        : (575 + Math.sin(this.sirenPhase * 1.85) * 180);
      this.sirenOsc.frequency.setTargetAtTime(tone, now, 0.045);
      this.sirenFilter.frequency.setTargetAtTime(1750 + effectiveSiren * 400, now, 0.08);
      this.sirenGain.gain.setTargetAtTime(0.095 * effectiveSiren, now, 0.09);
    } else {
      this.sirenGain.gain.setTargetAtTime(0.0, now, 0.08);
    }

    // 4. Hospital ECG cardiac monitor beep (quiet & paused during modals)
    if (inHospital && !isUiOpen) {
      this.ecgTimer += dt;
      if (this.ecgTimer >= 1.15) {
        this.ecgTimer = 0;
        this.playBeep(980, 0.07, 0.055, 'sine');
      }
    }
  }

  playCrash(intensity = 0.6) {
    if (!this.ctx || this.ctx.state !== 'running' || this.crashCd > 0) return;
    this.crashCd = 0.16;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0.15, Math.min(1.0, intensity));

    // Punchy 75-110 Hz low-end impact thud (120 ms)
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(82 + clamped * 28, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.125);
    og.gain.setValueAtTime(0.38 * clamped, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(og);
    og.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.15);

    // Metallic crunch burst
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
    g.connect(this.master);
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
      g.connect(this.master);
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
    g.connect(this.master);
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
    g.connect(this.master);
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
    g.connect(this.master);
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
    g.connect(this.master);
    src.start(now);
  }

  // Zone 1 Jet Wing/Side Scrape: metallic bandpass 1600 Hz, 220 ms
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
    g.connect(this.master);
    src.start(now);
  }

  // Zone 2 Jet Slow Frontal Impact: dull thud 90 Hz, 180 ms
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
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  // Zone 3 Jet Crash Explosion: lowpass 420 Hz noise with 0.9 s decay + sub thump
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
    g.connect(this.master);
    src.start(now);

    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(75, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 0.45);
    sg.gain.setValueAtTime(0.55, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    sub.connect(sg);
    sg.connect(this.master);
    sub.start(now);
    sub.stop(now + 0.5);
  }
}
