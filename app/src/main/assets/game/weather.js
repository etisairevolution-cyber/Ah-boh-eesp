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
    this.timeScale = 2.0; // 2 in-game minutes per real second
    this.lastDayIndex = 0;
    this.weather = 'SERENO';
    this.weatherTimer = 110;
    this.wetness = 0.0;
    this.lightningFlash = 0;
    this.lightningCooldown = 6;
    this.isNight = false;

    this.roadMaterials = [];
    this.nightLights = [];
    this.nightEmissiveMaterials = [];
    this.wetRoughnessMap = createWetAsphaltRoughnessMap();

    this._buildSkyAndLights();
    this._buildRainParticles();
  }

  registerRoadMaterial(mat) {
    this.roadMaterials.push(mat);
  }

  registerNightEmissive(mat, nightIntensity = 2.2) {
    this.nightEmissiveMaterials.push({ mat, nightIntensity });
  }

  _buildSkyAndLights() {
    this.scene.background = new THREE.Color(0x7cc0f0);
    this.scene.fog = new THREE.FogExp2(0x88b4dc, 0.0006);

    // Procedural Sky Dome with dynamic dawn/day/sunset/starry-night shader
    const skyGeo = new THREE.SphereGeometry(1850, 28, 18);
    this.skyUniforms = {
      topColor: { value: new THREE.Color(0x1b4f9c) },
      horizonColor: { value: new THREE.Color(0x9ad1f5) },
      sunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
      starOpacity: { value: 0.0 },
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
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform float starOpacity;
        uniform float flashIntensity;
        varying vec3 vWorldDir;
        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        void main() {
          vec3 dir = normalize(vWorldDir);
          // Clamp strictly > 0.0 before pow() to avoid GLSL ES pow(0.0, y) => NaN corrupting Bloom!
          float h = clamp(dir.y, 0.0001, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.55));
          float rawSunDot = dot(dir, normalize(sunDir));
          float sunDot = clamp(rawSunDot, 0.0001, 1.0);
          col += vec3(1.0, 0.86, 0.62) * pow(sunDot, 22.0) * step(0.02, rawSunDot) * 0.55;
          if (starOpacity > 0.01 && h > 0.08) {
            vec3 cell = floor(dir * 190.0);
            float n = hash(cell);
            if (n > 0.994) {
              col += vec3(0.95, 0.97, 1.0) * starOpacity * smoothstep(0.08, 0.35, h);
            }
          }
          col += vec3(0.85, 0.92, 1.0) * flashIntensity;
          gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
        }
      `
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    // Sun & Moon directional lights
    this.sunLight = new THREE.DirectionalLight(0xfff4df, 2.2);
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

    this.hemiLight = new THREE.HemisphereLight(0x9ad1ff, 0x334155, 0.95);
    this.scene.add(this.hemiLight);

    // Visible Sun & Moon orbs (glow with Bloom)
    this.sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(24, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffdf99 })
    );
    this.moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(16, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xdce8ff })
    );
    this.scene.add(this.sunMesh, this.moonMesh);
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

  setWeather(state) {
    if (WEATHER_META[state]) {
      this.weather = state;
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

    // Auto-cycle weather periodically
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = 95 + Math.random() * 110;
      const roll = Math.random();
      this.weather = roll < 0.42 ? 'SERENO' : roll < 0.64 ? 'NUVOLOSO' : roll < 0.80 ? 'PIOGGIA' : roll < 0.91 ? 'TEMPORALE' : 'NEBBIA';
    }

    const meta = WEATHER_META[this.weather] || WEATHER_META.SERENO;

    // Sky dome follows player
    this.skyDome.position.copy(focusPos);

    // Sun angle
    const angle = ((h - 6) / 24) * Math.PI * 2;
    const sunY = Math.sin(angle);
    const sunX = Math.cos(angle);
    const sunZ = 0.32;
    this.skyUniforms.sunDir.value.set(sunX, sunY, sunZ).normalize();

    this.sunMesh.position.set(focusPos.x + sunX * 950, Math.max(-200, sunY * 950), focusPos.z + sunZ * 950);
    this.moonMesh.position.set(focusPos.x - sunX * 950, Math.max(-200, -sunY * 950), focusPos.z - sunZ * 950);
    this.sunMesh.visible = sunY > -0.08;
    this.moonMesh.visible = sunY < 0.08;

    // Day/Dawn/Sunset/Night color palette
    const dayFactor = THREE.MathUtils.clamp((sunY + 0.12) / 0.45, 0, 1);
    const twilightFactor = Math.exp(-Math.pow(sunY / 0.18, 2));
    this.isNight = h >= 19.5 || h < 6.0;

    const topCol = new THREE.Color().setRGB(
      THREE.MathUtils.lerp(0.02, 0.11, dayFactor) * meta.sunMult,
      THREE.MathUtils.lerp(0.04, 0.34, dayFactor) * meta.sunMult,
      THREE.MathUtils.lerp(0.11, 0.68, dayFactor) * meta.sunMult
    );
    const horCol = new THREE.Color().setRGB(
      THREE.MathUtils.lerp(0.05, 0.58, dayFactor) * meta.sunMult + twilightFactor * 0.45,
      THREE.MathUtils.lerp(0.08, 0.76, dayFactor) * meta.sunMult + twilightFactor * 0.18,
      THREE.MathUtils.lerp(0.16, 0.92, dayFactor) * meta.sunMult
    );
    if (this.weather === 'NEBBIA') {
      horCol.lerp(new THREE.Color(0x94a3b8), 0.55);
      topCol.lerp(new THREE.Color(0x64748b), 0.55);
    }

    this.skyUniforms.topColor.value.copy(topCol);
    this.skyUniforms.horizonColor.value.copy(horCol);
    this.skyUniforms.starOpacity.value = THREE.MathUtils.clamp(1.0 - dayFactor * 2.2, 0, 1) * (this.weather === 'SERENO' ? 1.0 : 0.25);

    if (this.scene.background && this.scene.background.isColor) {
      this.scene.background.copy(horCol);
    }
    this.scene.fog.color.copy(horCol);
    this.scene.fog.density = isIndoors ? 0.00025 : meta.fogDensity;

    // Sun / Moon shadows follow player
    const lightDirY = sunY > 0.05 ? sunY : Math.max(0.28, -sunY);
    const lightDirX = sunY > 0.05 ? sunX : -sunX;
    this.sunLight.position.set(focusPos.x + lightDirX * 140, lightDirY * 140 + 25, focusPos.z + sunZ * 95);
    this.sunLight.target.position.set(focusPos.x, focusPos.y, focusPos.z);
    this.sunLight.color.setHex(sunY > 0.05 ? (twilightFactor > 0.5 ? 0xffb36b : 0xfff5e4) : 0x8bb6ff);
    this.sunLight.intensity = (sunY > 0.05 ? THREE.MathUtils.lerp(0.6, 2.3, dayFactor) : 0.68) * meta.sunMult + this.lightningFlash * 3.8;
    this.hemiLight.intensity = (THREE.MathUtils.lerp(0.32, 0.95, dayFactor)) * meta.sunMult + this.lightningFlash * 1.4;

    // Lightning during TEMPORALE
    if (this.weather === 'TEMPORALE') {
      this.lightningCooldown -= dt;
      if (this.lightningCooldown <= 0) {
        this.lightningFlash = 1.0;
        this.lightningCooldown = 5 + Math.random() * 9;
        this.sound?.playThunder(0.45 + Math.random() * 1.1);
      }
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
    this.skyUniforms.flashIntensity.value = this.lightningFlash;

    // Wet reflective asphalt transition
    this.wetness += (meta.wetness - this.wetness) * Math.min(1, dt * 0.45);
    for (let i = 0; i < this.roadMaterials.length; i++) {
      const m = this.roadMaterials[i];
      if (this.wetness > 0.15) {
        if (m.roughnessMap !== this.wetRoughnessMap) {
          m.roughnessMap = this.wetRoughnessMap;
          m.needsUpdate = true;
        }
        m.roughness = THREE.MathUtils.lerp(0.88, 0.22, this.wetness);
        m.metalness = THREE.MathUtils.lerp(0.06, 0.42, this.wetness);
      } else {
        if (m.roughnessMap !== null) {
          m.roughnessMap = null;
          m.needsUpdate = true;
        }
        m.roughness = 0.88;
        m.metalness = 0.06;
      }
    }

    // Automatic lights & windows at dusk/night
    const nightGlow = this.isNight || this.weather === 'TEMPORALE' ? 1.0 : 0.0;
    for (let i = 0; i < this.nightEmissiveMaterials.length; i++) {
      const item = this.nightEmissiveMaterials[i];
      item.mat.emissiveIntensity = nightGlow * item.nightIntensity;
    }

    // Rain particle movement
    const showRain = meta.rain > 0 && !isIndoors;
    this.rainPoints.visible = showRain;
    if (showRain) {
      this.rainPoints.position.set(focusPos.x, focusPos.y, focusPos.z);
      const arr = this.rainPoints.geometry.attributes.position.array;
      const fallSpeed = (28 + meta.rain * 18) * dt;
      for (let i = 1; i < arr.length; i += 3) {
        arr[i] -= fallSpeed;
        if (arr[i] < -2) arr[i] = 43;
      }
      this.rainPoints.geometry.attributes.position.needsUpdate = true;
    }

    return { parts, meta, isNight: this.isNight };
  }
}
