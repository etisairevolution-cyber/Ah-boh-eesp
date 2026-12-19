// Procedural Web Audio API synthesizer — zero external MP3 assets

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.rainNode = null;
    this.rainGain = null;
    this.sirenOsc = null;
    this.sirenGain = null;
    this.sirenActive = false;
    this.sirenType = 'police';
    this.sirenPhase = 0;
    this.ecgTimer = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
      this._setupLoops();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _setupLoops() {
    // Engine loop
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineOsc.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();

    // Rain noise buffer loop
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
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

    // Siren oscillator
    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 660;
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0.0;
    this.sirenOsc.connect(this.sirenGain);
    this.sirenGain.connect(this.master);
    this.sirenOsc.start();
  }

  update(dt, { inVehicle, speedKmh, rainIntensity, sirenOn, sirenType, inHospital }) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Engine pitch & volume
    if (inVehicle) {
      const targetFreq = 52 + Math.min(180, Math.abs(speedKmh) * 1.35);
      this.engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.08);
      this.engineGain.gain.setTargetAtTime(0.14 + Math.min(0.12, Math.abs(speedKmh) * 0.001), now, 0.08);
    } else {
      this.engineGain.gain.setTargetAtTime(0.0, now, 0.12);
    }

    // Rain ambience
    this.rainGain.gain.setTargetAtTime(rainIntensity * 0.24, now, 0.35);

    // Police / Ambulance siren
    if (sirenOn) {
      this.sirenPhase += dt * (sirenType === 'ambulance' ? 2.4 : 3.2);
      const tone = sirenType === 'ambulance'
        ? (Math.sin(this.sirenPhase) > 0 ? 660 : 520)
        : (620 + Math.sin(this.sirenPhase * 2.0) * 210);
      this.sirenOsc.frequency.setTargetAtTime(tone, now, 0.04);
      this.sirenGain.gain.setTargetAtTime(0.11, now, 0.08);
    } else {
      this.sirenGain.gain.setTargetAtTime(0.0, now, 0.1);
    }

    // Hospital ECG cardiac monitor beep
    if (inHospital) {
      this.ecgTimer += dt;
      if (this.ecgTimer >= 1.05) {
        this.ecgTimer = 0;
        this.playBeep(980, 0.08, 0.07, 'sine');
      }
    }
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
    g.gain.setValueAtTime(weapon === 'shotgun' ? 0.55 : 0.35, now);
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
    g.gain.setValueAtTime(0.6, start);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(start);
  }

  playElevatorDing() {
    this.playBeep(1046, 0.18, 0.2, 'sine');
    setTimeout(() => this.playBeep(1318, 0.35, 0.22, 'sine'), 140);
  }

  playPhoneClick() {
    this.playBeep(1280, 0.04, 0.1, 'triangle');
  }

  playSchoolBell() {
    for (let i = 0; i < 6; i++) {
      setTimeout(() => this.playBeep(740 + (i % 2) * 140, 0.09, 0.18, 'square'), i * 95);
    }
  }

  playBankAlarm() {
    for (let i = 0; i < 5; i++) {
      setTimeout(() => this.playBeep(i % 2 === 0 ? 920 : 620, 0.18, 0.22, 'sawtooth'), i * 210);
    }
  }

  playCashRegister() {
    this.playBeep(1180, 0.08, 0.16, 'triangle');
    setTimeout(() => this.playBeep(1560, 0.16, 0.18, 'sine'), 85);
  }

  playDriftScreech() {
    this.playBeep(420 + Math.random() * 90, 0.09, 0.05, 'sawtooth');
  }
}
