import * as THREE from 'three';

// Game starts strictly on 01/01/2023 at 13:24
export const START_EPOCH_MS = Date.UTC(2023, 0, 1, 13, 24, 0);
const DAYS_IT = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];

export const WEATHER_STATES = ['SERENO', 'NUVOLOSO', 'PIOGGIA', 'TEMPORALE', 'NEBBIA'];

export const WEATHER_META = {
  SERENO: { icon: '☀', label: 'SERENO', rain: 0, fogDensity: 0.00055, sunMult: 1.0, wetness: 0.0 },
  NUVOLOSO: { icon: '☁', label: 'NUVOLOSO', rain: 0, fogDensity: 0.0014, sunMult: 0.58, wetness: 0.12 },
  PIOGGIA: { icon: '🌧', label: 'PIOGGIA', rain: 0.72, fogDensity: 0.0024, sunMult: 0.42, wetness: 0.85 },
  TEMPORALE: { icon: '⛈', label: 'TEMPORALE', rain: 1.0, fogDensity: 0.0032, sunMult: 0.30, wetness: 1.0 },
  NEBBIA: { icon: '🌫', label: 'NEBBIA', rain: 0, fogDensity: 0.0075, sunMult: 0.45, wetness: 0.35 }
};

export function getWeatherDisplayIcon(weatherKey, hour) {
  if (weatherKey === 'SERENO' && (hour >= 20 || hour < 6)) return '☾';
  return (WEATHER_META[weatherKey] || WEATHER_META.SERENO).icon;
}

export function createWetAsphaltRoughnessMap() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  // Base medium-rough damp asphalt
  ctx.fillStyle = '#a8a8a8';
  ctx.fillRect(0, 0, 512, 512);
  // Dark mirror-like puddles (low roughness -> glossy reflections!)
  for (let i = 0; i < 42; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 18 + Math.random() * 54;
    const grad = ctx.createRadialGradient(x, y, r * 0.12, x, y, r);
    grad.addColorStop(0, '#0a0a0a');
    grad.addColorStop(0.55, '#1d1d1d');
    grad.addColorStop(1, 'rgba(168,168,168,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  return tex;
}

export class WeatherCalendarSystem {
  constructor(scene, soundEngine, onDayChange) {
    this.scene = scene;
    this.sound = soundEngine;
    this.onDayChange = onDayChange;

    this.calendarMinutes = 0; // 0 => 01/01/2023 13:24
    this.timeScale = 0.4; // Natural pacing: 1 in-game minute every 2.5 real seconds
    this.lastDayIndex = 0;
    this.weather = 'SERENO';
    this.prevWeather = 'SERENO';
    this.targetWeather = 'SERENO';
    this.weatherBlend = 1.0;
    this.weatherTimer = 110;
    this.wetness = 0.0;
    this.nightGlowLevel = 0.0;
    this.lightningFlash = 0;
    this.lightningCooldown = 6;
    this.isNight = false;
    this.isDark = false;
    this.viewDistanceCap = 450;

    this.roadMaterials = [];
    this.nightLights = [];
    this.nightEmissiveMaterials = [];
    this.wetRoughnessMap = createWetAsphaltRoughnessMap();

    this._buildSkyAndLights();
    this._buildStarfield();
    this._buildRainParticles();
  }

  registerRoadMaterial(mat) {
    this.roadMaterials.push(mat);
  }

  registerNightEmissive(mat, nightIntensity = 1.55) {
    this.nightEmissiveMaterials.push({ mat, nightIntensity });
  }

  _buildSkyAndLights() {
    this.scene.background = new THREE.Color(0x7cc0f0);
    this.scene.fog = new THREE.FogExp2(0x88b4dc, 0.0006);

    // Procedural Sky Dome with smooth dawn/day/twilight/night gradient (no blocky shader stars)
    const skyGeo = new THREE.SphereGeometry(1850, 32, 20);
    this.skyUniforms = {
      topColor: { value: new THREE.Color(0x1b4f9c) },
      midColor: { value: new THREE.Color(0x4b87cc) },
      horizonColor: { value: new THREE.Color(0x9ad1f5) },
      sunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
      twilightGlow: { value: 0.0 },
      flashIntensity: { value: 0.0 }
    };
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform float twilightGlow;
        uniform float flashIntensity;
        varying vec3 vWorldDir;
        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0001, 1.0);
          vec3 lowMix = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
          vec3 col = mix(lowMix, topColor, pow(h, 0.62));
          float rawSunDot = dot(dir, normalize(sunDir));
          float sunDot = clamp(rawSunDot, 0.0001, 1.0);
          col += vec3(1.0, 0.84, 0.58) * pow(sunDot, 26.0) * step(0.02, rawSunDot) * 0.45;
          if (twilightGlow > 0.01) {
            float horizonBand = exp(-h * 7.5);
            col += vec3(0.95, 0.42, 0.14) * twilightGlow * horizonBand * (0.35 + 0.65 * pow(sunDot, 3.0));
          }
          col += vec3(0.85, 0.92, 1.0) * flashIntensity;
          gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
        }
      `
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    // Sun & Moon directional lights
    this.sunLight = new THREE.DirectionalLight(0xfff4df, 2.15);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    const d = 140;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0006;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x9ad1ff, 0x334155, 0.92);
    this.scene.add(this.hemiLight);

    // Visible Sun & Moon orbs
    this.sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(22, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffdf99, fog: false })
    );
    this.moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(15, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xdce8ff, fog: false })
    );
    this.scene.add(this.sunMesh, this.moonMesh);
  }

  _buildStarfield() {
    const starCount = 1100;
    const positions = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const alphas = new Float32Array(starCount);
    const colors = new Float32Array(starCount * 3);
    const radius = 1700;

    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < starCount; i++) {
      // Uniform upper hemisphere distribution above horizon
      const u = rand();
      const v = rand();
      const theta = u * Math.PI * 2;
      const y = 0.03 + Math.pow(v, 0.78) * 0.97;
      const rHoriz = Math.sqrt(Math.max(0, 1 - y * y));
      positions[i * 3] = Math.cos(theta) * rHoriz * radius;
      positions[i * 3 + 1] = y * radius;
      positions[i * 3 + 2] = Math.sin(theta) * rHoriz * radius;

      const bright = rand();
      sizes[i] = 1.2 + Math.pow(bright, 2.2) * 2.4;
      alphas[i] = 0.35 + bright * 0.6;

      // Subtle natural starlight tints (blue-white, pure white, warm pale gold)
      const tintRoll = rand();
      if (tintRoll < 0.25) {
        colors[i * 3] = 0.80; colors[i * 3 + 1] = 0.90; colors[i * 3 + 2] = 1.0;
      } else if (tintRoll < 0.45) {
        colors[i * 3] = 1.0; colors[i * 3 + 1] = 0.94; colors[i * 3 + 2] = 0.82;
      } else {
        colors[i * 3] = 0.96; colors[i * 3 + 1] = 0.98; colors[i * 3 + 2] = 1.0;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    this.starUniforms = {
      uOpacity: { value: 0.0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.75) }
    };

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.starUniforms,
      vertexShader: `
        attribute float aSize;
        attribute float aAlpha;
        attribute vec3 aColor;
        uniform float uPixelRatio;
        varying float vAlpha;
        varying float vElev;
        varying vec3 vColor;
        void main() {
          vAlpha = aAlpha;
          vElev = normalize(position).y;
          vColor = aColor;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * uPixelRatio, 1.0, 4.5);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying float vAlpha;
        varying float vElev;
        varying vec3 vColor;
        void main() {
          float dist = length(gl_PointCoord - vec2(0.5));
          if (dist > 0.5) discard;
          float soft = smoothstep(0.5, 0.06, dist);
          float horizonFade = smoothstep(0.04, 0.28, vElev);
          float alpha = soft * vAlpha * horizonFade * uOpacity;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(vColor, alpha);
        }
      `
    });

    this.starfield = new THREE.Points(geo, mat);
    this.starfield.frustumCulled = false;
    this.starfield.visible = false;
    this.scene.add(this.starfield);
  }

  _buildRainParticles() {
    const count = 1600;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 90;
      pos[i * 3 + 1] = Math.random() * 45;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xcbe8ff,
      size: 0.32,
      transparent: true,
      opacity: 0.65,
      depthWrite: false
    });
    this.rainPoints = new THREE.Points(geo, mat);
    this.rainPoints.visible = false;
    this.rainPoints.frustumCulled = false;
    this.scene.add(this.rainPoints);
  }

  getDateParts() {
    const dt = new Date(START_EPOCH_MS + Math.floor(this.calendarMinutes) * 60000);
    const dayOfWeek = dt.getUTCDay(); // 0=Dom..6=Sab
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = dt.getUTCFullYear();
    const hh = dt.getUTCHours();
    const mi = dt.getUTCMinutes();
    const hhStr = String(hh).padStart(2, '0');
    const miStr = String(mi).padStart(2, '0');
    return {
      dayOfWeek,
      dayName: DAYS_IT[dayOfWeek],
      day: dt.getUTCDate(),
      month: dt.getUTCMonth() + 1,
      year: yyyy,
      hour: hh,
      minute: mi,
      hourFloat: hh + mi / 60,
      formatted: `${DAYS_IT[dayOfWeek]} ${dd}/${mm}/${yyyy} • ${hhStr}:${miStr}`,
      shortFormatted: `${dd}/${mm}/${yyyy} - ${hhStr}:${miStr}`,
      dayIndex: Math.floor((START_EPOCH_MS + this.calendarMinutes * 60000) / 86400000)
    };
  }

  setWeather(state, instant = false) {
    if (WEATHER_META[state]) {
      if (instant || this.weather === state) {
        this.prevWeather = state;
        this.targetWeather = state;
        this.weather = state;
        this.weatherBlend = 1.0;
      } else {
        this.prevWeather = this.weather;
        this.targetWeather = state;
        this.weather = state;
        this.weatherBlend = 0.0;
      }
      this.weatherTimer = 140;
    }
  }

  advanceMinutes(mins) {
    const prevDay = this.getDateParts().dayIndex;
    this.calendarMinutes += mins;
    const nextDay = this.getDateParts().dayIndex;
    if (nextDay > prevDay && this.onDayChange) {
      for (let d = prevDay + 1; d <= nextDay; d++) {
        this.onDayChange(this.getDateParts());
      }
    }
  }

  setHourOfDay(targetHour) {
    const parts = this.getDateParts();
    let diffHours = targetHour - parts.hourFloat;
    if (diffHours < 0) diffHours += 24;
    this.advanceMinutes(Math.round(diffHours * 60));
  }

  update(dt, focusPos, isIndoors) {
    this.advanceMinutes(dt * this.timeScale);
    const parts = this.getDateParts();
    const h = parts.hourFloat;

    // Auto-cycle weather periodically with smooth 4.0s transition
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = 105 + Math.random() * 115;
      const roll = Math.random();
      const nextW = roll < 0.44 ? 'SERENO' : roll < 0.66 ? 'NUVOLOSO' : roll < 0.82 ? 'PIOGGIA' : roll < 0.92 ? 'TEMPORALE' : 'NEBBIA';
      this.setWeather(nextW, false);
    }

    // Smooth 4.0-second weather interpolation (eliminates abrupt sky/light flashes!)
    if (this.weatherBlend < 1.0) {
      this.weatherBlend = Math.min(1.0, this.weatherBlend + dt / 4.0);
    }
    const wb = this.weatherBlend * this.weatherBlend * (3 - 2 * this.weatherBlend);
    const prevMeta = WEATHER_META[this.prevWeather] || WEATHER_META.SERENO;
    const nextMeta = WEATHER_META[this.targetWeather] || WEATHER_META.SERENO;
    const blendedRain = THREE.MathUtils.lerp(prevMeta.rain, nextMeta.rain, wb);
    const blendedFogDensity = THREE.MathUtils.lerp(prevMeta.fogDensity, nextMeta.fogDensity, wb);
    const blendedSunMult = THREE.MathUtils.lerp(prevMeta.sunMult, nextMeta.sunMult, wb);
    const blendedWetness = THREE.MathUtils.lerp(prevMeta.wetness, nextMeta.wetness, wb);
    const fogTintWeight = THREE.MathUtils.lerp(
      this.prevWeather === 'NEBBIA' ? 1 : 0,
      this.targetWeather === 'NEBBIA' ? 1 : 0,
      wb
    );
    const clearStarWeight = THREE.MathUtils.lerp(
      this.prevWeather === 'SERENO' ? 1.0 : this.prevWeather === 'NUVOLOSO' ? 0.30 : 0.08,
      this.targetWeather === 'SERENO' ? 1.0 : this.targetWeather === 'NUVOLOSO' ? 0.30 : 0.08,
      wb
    );

    const meta = {
      ...nextMeta,
      rain: blendedRain,
      fogDensity: blendedFogDensity,
      sunMult: blendedSunMult,
      wetness: blendedWetness
    };

    // Sky dome & starfield follow player
    this.skyDome.position.copy(focusPos);
    if (this.starfield) this.starfield.position.copy(focusPos);

    // Sun angle
    const angle = ((h - 6) / 24) * Math.PI * 2;
    const sunY = Math.sin(angle);
    const sunX = Math.cos(angle);
    const sunZ = 0.32;
    this.skyUniforms.sunDir.value.set(sunX, sunY, sunZ).normalize();

    this.sunMesh.position.set(focusPos.x + sunX * 950, Math.max(-220, sunY * 950), focusPos.z + sunZ * 950);
    this.moonMesh.position.set(focusPos.x - sunX * 950, Math.max(-220, -sunY * 950), focusPos.z - sunZ * 950);
    this.sunMesh.visible = sunY > -0.06;
    this.moonMesh.visible = sunY < 0.08;

    // Day / Golden Twilight (18:30-20:15 & dawn 5:15-6:45) / Deep Night palette
    const dayFactor = THREE.MathUtils.clamp((sunY + 0.14) / 0.46, 0, 1);
    const sunsetPeak = Math.exp(-Math.pow((h - 19.25) / 0.85, 2));
    const dawnPeak = Math.exp(-Math.pow((h - 6.0) / 0.75, 2));
    const twilightFactor = Math.max(sunsetPeak, dawnPeak, Math.exp(-Math.pow(sunY / 0.16, 2)) * 0.7);
    this.isNight = h >= 20.0 || h < 6.0;
    this.isDark = h >= 19.2 || h < 6.3;

    const topCol = new THREE.Color().setRGB(
      THREE.MathUtils.lerp(0.015, 0.11, dayFactor) * blendedSunMult + twilightFactor * 0.04,
      THREE.MathUtils.lerp(0.032, 0.33, dayFactor) * blendedSunMult + twilightFactor * 0.03,
      THREE.MathUtils.lerp(0.095, 0.66, dayFactor) * blendedSunMult + twilightFactor * 0.12
    );
    const midCol = new THREE.Color().setRGB(
      THREE.MathUtils.lerp(0.035, 0.30, dayFactor) * blendedSunMult + twilightFactor * 0.28,
      THREE.MathUtils.lerp(0.06, 0.54, dayFactor) * blendedSunMult + twilightFactor * 0.12,
      THREE.MathUtils.lerp(0.14, 0.80, dayFactor) * blendedSunMult + twilightFactor * 0.14
    );
    const horCol = new THREE.Color().setRGB(
      THREE.MathUtils.lerp(0.045, 0.58, dayFactor) * blendedSunMult + twilightFactor * 0.46,
      THREE.MathUtils.lerp(0.072, 0.76, dayFactor) * blendedSunMult + twilightFactor * 0.20,
      THREE.MathUtils.lerp(0.145, 0.92, dayFactor) * blendedSunMult + twilightFactor * 0.06
    );
    if (fogTintWeight > 0.005) {
      const fogHor = new THREE.Color(this.isDark ? 0x263244 : 0x94a3b8);
      const fogTop = new THREE.Color(this.isDark ? 0x182233 : 0x64748b);
      horCol.lerp(fogHor, 0.55 * fogTintWeight);
      midCol.lerp(fogTop, 0.52 * fogTintWeight);
      topCol.lerp(fogTop, 0.55 * fogTintWeight);
    }

    this.skyUniforms.topColor.value.copy(topCol);
    this.skyUniforms.midColor.value.copy(midCol);
    this.skyUniforms.horizonColor.value.copy(horCol);
    this.skyUniforms.twilightGlow.value = twilightFactor * Math.max(0.25, blendedSunMult);

    const starOp = THREE.MathUtils.clamp(1.0 - dayFactor * 2.4, 0, 1) * clearStarWeight;
    if (this.starfield) {
      this.starUniforms.uOpacity.value = starOp;
      this.starfield.visible = !isIndoors && starOp > 0.02;
    }

    if (this.scene.background && this.scene.background.isColor) {
      this.scene.background.copy(horCol);
    }
    this.scene.fog.color.copy(horCol);
    const distFog = 1.05 / Math.max(240, this.viewDistanceCap || 450);
    this.scene.fog.density = isIndoors ? 0.00025 : Math.max(blendedFogDensity, distFog * 0.55);

    // Sun / Moon shadows follow player
    const lightDirY = sunY > 0.05 ? sunY : Math.max(0.28, -sunY);
    const lightDirX = sunY > 0.05 ? sunX : -sunX;
    this.sunLight.position.set(focusPos.x + lightDirX * 140, lightDirY * 140 + 25, focusPos.z + sunZ * 95);
    this.sunLight.target.position.set(focusPos.x, focusPos.y, focusPos.z);
    this.sunLight.color.setHex(sunY > 0.05 ? (twilightFactor > 0.45 ? 0xffae63 : 0xfff5e4) : 0x8bb6ff);
    this.sunLight.intensity = (sunY > 0.05 ? THREE.MathUtils.lerp(0.55, 2.2, dayFactor) : 0.62) * blendedSunMult + this.lightningFlash * 3.4;
    this.hemiLight.intensity = (THREE.MathUtils.lerp(0.30, 0.92, dayFactor)) * blendedSunMult + this.lightningFlash * 1.2;

    // Lightning during TEMPORALE
    if (this.weather === 'TEMPORALE' && this.weatherBlend > 0.45) {
      this.lightningCooldown -= dt;
      if (this.lightningCooldown <= 0) {
        this.lightningFlash = 0.85;
        this.lightningCooldown = 5 + Math.random() * 9;
        this.sound?.playThunder(0.45 + Math.random() * 1.1);
      }
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
    this.skyUniforms.flashIntensity.value = this.lightningFlash;

    // Wet reflective asphalt transition
    this.wetness += (blendedWetness - this.wetness) * Math.min(1, dt * 0.45);
    for (let i = 0; i < this.roadMaterials.length; i++) {
      const m = this.roadMaterials[i];
      if (this.wetness > 0.15) {
        if (m.roughnessMap !== this.wetRoughnessMap) {
          m.roughnessMap = this.wetRoughnessMap;
          m.needsUpdate = true;
        }
        m.roughness = THREE.MathUtils.lerp(0.88, 0.22, this.wetness);
        m.metalness = THREE.MathUtils.lerp(0.04, 0.38, this.wetness);
      } else {
        if (m.roughnessMap !== null) {
          m.roughnessMap = null;
          m.needsUpdate = true;
        }
        m.roughness = 0.88;
        m.metalness = 0.04;
      }
    }

    // Smoothly ramp automatic lights & windows at dusk/night/storm
    const targetNightGlow = (this.isDark || blendedRain > 0.6) ? 1.0 : 0.0;
    this.nightGlowLevel += (targetNightGlow - this.nightGlowLevel) * Math.min(1, dt * 1.2);
    for (let i = 0; i < this.nightEmissiveMaterials.length; i++) {
      const item = this.nightEmissiveMaterials[i];
      item.mat.emissiveIntensity = this.nightGlowLevel * Math.min(1.6, item.nightIntensity);
    }

    // Rain particle movement
    const showRain = blendedRain > 0.04 && !isIndoors;
    this.rainPoints.visible = showRain;
    if (showRain) {
      this.rainPoints.material.opacity = Math.min(0.68, blendedRain * 0.68);
      this.rainPoints.position.set(focusPos.x, focusPos.y, focusPos.z);
      const arr = this.rainPoints.geometry.attributes.position.array;
      const fallSpeed = (28 + blendedRain * 18) * dt;
      for (let i = 1; i < arr.length; i += 3) {
        arr[i] -= fallSpeed;
        if (arr[i] < -2) arr[i] = 43;
      }
      this.rainPoints.geometry.attributes.position.needsUpdate = true;
    }

    return { parts, meta, isNight: this.isNight, isDark: this.isDark };
  }
}
