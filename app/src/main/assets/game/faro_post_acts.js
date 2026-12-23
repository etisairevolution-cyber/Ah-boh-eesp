import * as THREE from 'three';

// ============================================================================
// FARO PROLOGUE — POST-LANDING ACTS:
//   7. ship_split_cutscene  : ~2-minute (120s) deck dialogue & live-calculated
//                             15% Sonia / 20% Victor / 30% Dante / 35% Tu split
//                             with "Salta scena" button.
//   8. night_assault_cutscene: Following-night police & military assault on the
//                             ship + crew sprinting to the helicopter.
//   9. night_armada_escape  : Playable helicopter escape through 6 warships,
//                             8 patrol boats, 6 police helis, & 7 military jets
//                             with instant 3-role Character Switching
//                             (TU Pilota + Dante tips | SONIA Gunner | VICTOR Bomber).
//  10. spain_kare_cutscene  : Landing in Spain at Kare the hacker's villa;
//                             forced separation (Metropoli / Lingotto /
//                             Valverde / America with Kare).
//  11. wakeup_2025          : "2025 • METROPOLI" title card + 3D wake-up-in-bed
//                             animation inside the Metropoli bedroom.
// ============================================================================

function fmtEuro(n) {
  return `€${Math.round(n).toLocaleString('it-IT')}`;
}

export function computeLootSplit(totalLoot) {
  const base = totalLoot && totalLoot > 0 ? Math.round(totalLoot) : 97000;
  const sonia = Math.round(base * 0.15);
  const victor = Math.round(base * 0.20);
  const dante = Math.round(base * 0.30);
  const player = base - sonia - victor - dante; // Exact 35% (absorbs rounding)
  return { total: base, sonia, victor, dante, player };
}

export function setSceneSkipVisible(visible, label = '⏭ Salta scena') {
  const btn = document.getElementById('btn-prologue-scene-skip');
  if (!btn) return;
  btn.textContent = label;
  btn.style.display = visible ? 'inline-flex' : 'none';
}

export function hidePostActOverlays() {
  setSceneSkipVisible(false);
  const splitCard = document.getElementById('prologue-split-card');
  if (splitCard) splitCard.classList.remove('active');
  const roleBar = document.getElementById('prologue-role-bar');
  if (roleBar) roleBar.classList.remove('active');
  const bombBtn = document.getElementById('btn-prologue-bomb');
  if (bombBtn) bombBtn.style.display = 'none';
}

// ============================================================================
// ACT 7: 2-MINUTE SUPPORT SHIP DECK LOOT-SPLIT CUTSCENE (120 SECONDS)
// ============================================================================
export function enterShipSplitCutscene(ctrl) {
  ctrl.phase = 'ship_split_cutscene';
  ctrl.phaseTime = 0;
  ctrl._splitBeatIdx = -1;
  ctrl._setControlsMode('cinematic');
  hidePostActOverlays();
  setSceneSkipVisible(true, '⏭ Salta scena');

  const split = computeLootSplit(ctrl.totalLootEuro);
  ctrl.lootSplit = split;

  // Position helicopter parked on the ship helipad & reveal the crew on deck around the cash crate!
  const sp = ctrl.world.shipPos;
  ctrl.world.alliedHeli.root.visible = true;
  ctrl.world.alliedHeli.root.position.set(sp.x, sp.y + 6.35, sp.z + 10);
  ctrl.world.alliedHeli.root.rotation.set(0, 0, 0);
  ctrl.world.deckCrew.group.visible = true;
  ctrl.world.deckCrew.player.root.position.set(-2.4, 6.25, 1.5);
  ctrl.world.deckCrew.sonia.root.position.set(2.4, 6.25, 1.5);
  ctrl.world.deckCrew.victor.root.position.set(-2.2, 6.25, 5.4);
  ctrl.world.deckCrew.dante.root.position.set(2.2, 6.25, 5.4);

  // Build 18 rich dialogue beats spanning 120 seconds (2 full minutes)
  ctrl._splitScript = [
    { t: 0.5, who: 'Tu', color: '#f59e0b', text: 'Scendiamo dall\'elicottero... Ce l\'abbiamo fatta! Siamo vivi sul ponte in mare aperto!' },
    { t: 7.0, who: 'Sonia "Falco"', color: '#38bdf8', text: 'I rotori stanno rallentando. Nessuna volante all\'orizzonte: nella bufera li abbiamo seminati tutti!' },
    { t: 14.0, who: 'Victor', color: '#ef4444', text: 'Ahia... quella pallottola al petto davanti alla Banca di Faro brucia ancora, ma il giubbotto mi ha salvato la pelle!' },
    { t: 21.5, who: 'Dante', color: '#fbbf24', text: 'Sei un duro, Victor! Quando hai intimidito le guardie nell\'atrio sembravano statue di ghiaccio!' },
    { t: 29.0, who: 'Tu', color: '#f59e0b', text: 'Apriamo i borsoni qui sul ponte. Vediamo quanto siamo riusciti a strappare dal caveau e dalle casse di Faro.' },
    { t: 36.5, who: 'Dante', color: '#fbbf24', text: `Conteggio finito! Tra banconote segnate e mazzette del caveau abbiamo raccolto esattamente ${fmtEuro(split.total)} in contanti!` },
    { t: 44.0, who: 'Sonia "Falco"', color: '#38bdf8', text: `${fmtEuro(split.total)} sotto una tormenta di Natale... Dividiamo subito le quote come promesso prima del colpo.` },
    { t: 51.5, who: 'Tu', color: '#f59e0b', text: `Partiamo da te, Sonia: per l'estrazione perfetta in elicottero ti spetta il 15% del bottino — esattamente ${fmtEuro(split.sonia)}!` },
    { t: 59.5, who: 'Sonia "Falco"', color: '#38bdf8', text: `${fmtEuro(split.sonia)} puliti per volare tra i tetti innevati di Faro. Mi basta e avanza, affare fatto!` },
    { t: 66.5, who: 'Tu', color: '#f59e0b', text: `Victor, ti sei preso una pallottola per coprirci all'uscita: il tuo 20% è di ${fmtEuro(split.victor)}. Te lo sei guadagnato tutto.` },
    { t: 74.5, who: 'Victor', color: '#ef4444', text: `${fmtEuro(split.victor)}! Con questi mi sistemo la spalla e sparisco al caldo lontano dalla neve di Faro.` },
    { t: 82.0, who: 'Tu', color: '#f59e0b', text: `Dante, hai guidato sul ghiaccio come un pazzo tenendoci vivi tra le vie della città: il tuo 30% vale ${fmtEuro(split.dante)}.` },
    { t: 90.0, who: 'Dante', color: '#fbbf24', text: `${fmtEuro(split.dante)} nelle mie mani! E per te che hai guidato il piano, sfondato il caveau e tenuto a bada tutti con la mitragliatrice...` },
    { t: 97.5, who: 'Tu', color: '#f59e0b', text: `Il mio 35% fa esattamente ${fmtEuro(split.player)}. Un colpo da leggenda il 23 dicembre 2016.` },
    { t: 105.0, who: 'Sonia "Falco"', color: '#38bdf8', text: 'Non cantiamo vittoria troppo presto: le banconote delle casse erano segnate. Questa nave deve filare via stanotte.' },
    { t: 112.5, who: 'Dante', color: '#fbbf24', text: 'Dormiamo a turni qui a bordo. Domani notte facciamo rotta verso la Spagna da Kare per ripulire le tracce.' }
  ];

  // Populate live loot-split tactical overlay card
  const card = document.getElementById('prologue-split-card');
  const titleEl = document.getElementById('prologue-split-title');
  const bodyEl = document.getElementById('prologue-split-body');
  if (card && titleEl && bodyEl) {
    titleEl.textContent = `💰 SPARTIZIONE BOTTINO • TOTALE ${fmtEuro(split.total)}`;
    bodyEl.innerHTML = `
      <div class="split-row"><span>🚁 Sonia (15%)</span><strong style="color:#38bdf8">${fmtEuro(split.sonia)}</strong></div>
      <div class="split-row"><span>💣 Victor (20%)</span><strong style="color:#f87171">${fmtEuro(split.victor)}</strong></div>
      <div class="split-row"><span>🚗 Dante (30%)</span><strong style="color:#fbbf24">${fmtEuro(split.dante)}</strong></div>
      <div class="split-row highlight"><span>⭐ Tu (35%)</span><strong style="color:#4ade80">${fmtEuro(split.player)}</strong></div>
    `;
    card.classList.add('active');
  }

  ctrl._setObjective(
    'ATTO 7 • SPARTIZIONE SULLA NAVE (02:00)',
    `Bottino reale: ${fmtEuro(split.total)} — 15% Sonia • 20% Victor • 30% Dante • 35% Tu`
  );
}

export function updateShipSplitCutscene(ctrl, dt) {
  const t = ctrl.phaseTime;
  const sp = ctrl.world.shipPos;

  // Trigger paced dialogue beats across the 2-minute cutscene
  if (ctrl._splitScript) {
    for (let i = ctrl._splitBeatIdx + 1; i < ctrl._splitScript.length; i++) {
      if (t >= ctrl._splitScript[i].t) {
        ctrl._splitBeatIdx = i;
        const b = ctrl._splitScript[i];
        ctrl._speakAndSub(b.who, b.text, b.color, 7.2);
      }
    }
  }

  // Gentle idle talking gestures on the deck crew
  ctrl.world.deckCrew.player.animate(dt, 0, false, false, false);
  ctrl.world.deckCrew.sonia.animate(dt, 0, false, false, false);
  ctrl.world.deckCrew.victor.animate(dt, 0, false, false, false);
  ctrl.world.deckCrew.dante.animate(dt, 0, false, false, false);

  // Smooth multi-shot cinematic camera orbiting the deck crew & cash crate
  const angle = t * 0.16;
  const radius = 8.6 + Math.sin(t * 0.25) * 1.8;
  const camY = sp.y + 8.6 + Math.sin(t * 0.35) * 0.9;
  ctrl.game.camera.position.set(
    sp.x + Math.cos(angle) * radius,
    camY,
    sp.z + 3.45 + Math.sin(angle) * radius
  );
  ctrl.game.camera.lookAt(sp.x, sp.y + 7.5, sp.z + 3.45);

  // Live MM:SS countdown in objective label
  const sec = Math.min(120, Math.floor(t));
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(sec % 60).padStart(2, '0');
  if (ctrl.phaseLabelEl) ctrl.phaseLabelEl.textContent = `ATTO 7 • SPARTIZIONE SULLA NAVE (${mm}:${ss} / 02:00)`;

  if (t >= 120.0) {
    enterNightAssaultCutscene(ctrl);
  }
}

// ============================================================================
// ACT 8: FOLLOWING NIGHT — POLICE & MILITARY ASSAULT CUTSCENE ON THE SHIP
// ============================================================================
export function enterNightAssaultCutscene(ctrl) {
  ctrl.phase = 'night_assault_cutscene';
  ctrl.phaseTime = 0;
  ctrl._assaultBeat = 0;
  hidePostActOverlays();
  ctrl._setControlsMode('cinematic');
  setSceneSkipVisible(true, '⏭ Salta assalto');

  // Switch atmosphere to pitch-black stormy night with naval searchlights!
  ctrl.world.scene.background.setHex(0x04070f);
  ctrl.world.scene.fog.color.setHex(0x070d1a);
  ctrl.world.scene.fog.density = 0.0028;
  ctrl.world.hemi.intensity = 0.48;
  ctrl.world.moon.intensity = 0.52;

  const sp = ctrl.world.shipPos;
  const armada = ctrl.world.nightArmada;
  armada.group.visible = true;
  armada.bombSightRing.visible = false;

  // Position warships, patrol boats, police helicopters & military fighter jets surrounding the ship!
  armada.warships.forEach((ws, i) => {
    ws.hp = ws.maxHp;
    ws.sunk = false;
    ws.sinkT = 0;
    ws.mesh.fireBall.visible = false;
    ws.mesh.smokeBall.visible = false;
    ws.mesh.root.visible = true;
    ws.mesh.root.rotation.set(0, 0, 0);
    ws.mesh.root.position.set(sp.x + ws.side * ws.lateralDist, -2.0, sp.z + ws.zAhead);
  });
  armada.patrolBoats.forEach((pb, i) => {
    pb.hp = pb.maxHp;
    pb.sunk = false;
    pb.sinkT = 0;
    pb.mesh.fireBall.visible = false;
    pb.mesh.root.visible = true;
    pb.mesh.root.position.set(sp.x + pb.side * pb.lateralDist, -2.1, sp.z + pb.zAhead);
  });
  armada.nightHelis.forEach((nh, i) => {
    nh.active = true;
    nh.state = 'pursuit';
    nh.hp = nh.maxHp;
    nh.heli.smokeBall.visible = false;
    nh.heli.fireBall.visible = false;
    nh.heli.root.visible = true;
    nh.heli.root.position.set(sp.x + Math.cos(i * 1.1) * 52, 26 + (i % 3) * 7, sp.z + 25 + i * 24);
  });
  armada.fighterJets.forEach((fj, i) => {
    fj.active = true;
    fj.state = 'swoop';
    fj.hp = fj.maxHp;
    fj.jet.fireBall.visible = false;
    fj.jet.root.visible = true;
    fj.passT = i * 1.8;
    fj.jet.root.position.set(sp.x + fj.side * 70, 38 + (i % 3) * 9, sp.z - 120 + i * 40);
  });

  ctrl.world.deckCrew.group.visible = true;
  ctrl.world.alliedHeli.root.visible = true;
  ctrl.world.alliedHeli.root.position.set(sp.x, sp.y + 6.35, sp.z + 10);

  ctrl._showTitleCard(
    'LA NOTTE SEGUENTE • MARE APERTO',
    'ALLARME ROSSO! Navi da guerra, motovedette, elicotteri e caccia militari stanno assaltando la nave!'
  );
  ctrl._speakAndSub(
    'Sonia "Falco"',
    'SVEGLIA TUTTI! CI HANNO RINTRACCIATI! Navi, barche, elicotteri della polizia e aerei militari ovunque — CORRIAMO ALL\'ELICOTTERO!',
    '#ef4444',
    5.5
  );
  ctrl._setObjective(
    'ATTO 8 • ASSALTO NOTTURNO SULLA NAVE',
    'La squadra corre di fretta verso l\'elicottero sotto il fuoco della flotta!'
  );
}

export function updateNightAssaultCutscene(ctrl, dt) {
  const t = ctrl.phaseTime;
  const sp = ctrl.world.shipPos;
  const armada = ctrl.world.nightArmada;

  if (t > 2.6) ctrl._hideTitleCard();

  // Animate searchlights, enemy rotors, and screaming military jets overhead!
  for (const ws of armada.warships) {
    ws.mesh.searchlight.rotation.y = Math.sin(t * 1.8 + ws.lateralDist) * 0.7;
  }
  for (const nh of armada.nightHelis) {
    nh.heli.mainRotor.rotation.y += dt * 26;
    nh.heli.tailRotor.rotation.x += dt * 34;
    nh.heli.root.lookAt(sp.x, sp.y + 8, sp.z + 10);
  }
  for (const fj of armada.fighterJets) {
    fj.jet.root.position.z += dt * 82;
    if (fj.jet.root.position.z > sp.z + 240) fj.jet.root.position.z = sp.z - 220;
  }

  // Incoming assault tracers & deck explosions!
  if (Math.random() < dt * 4.5) {
    const src = armada.warships[Math.floor(Math.random() * armada.warships.length)].mesh.root.position;
    ctrl._spawnTracer(
      ctrl._v1.set(src.x, src.y + 8, src.z),
      ctrl._v2.set(sp.x + (Math.random() - 0.5) * 14, sp.y + 7, sp.z + (Math.random() - 0.5) * 20),
      0xf87171
    );
  }
  if (ctrl._assaultBeat === 0 && t >= 4.2) {
    ctrl._assaultBeat = 1;
    ctrl._spawnExplosion(ctrl._v1.set(sp.x - 4, sp.y + 7.5, sp.z - 8), 1.35);
    ctrl._speakAndSub('Dante', 'HANNO COLPITO LA PRUA! TUTTI A BORDO DELL\'ELICOTTERO, DECOLLIAMO SUBITO!', '#f59e0b', 4.5);
  }
  if (ctrl._assaultBeat === 1 && t >= 8.4) {
    ctrl._assaultBeat = 2;
    ctrl._spawnExplosion(ctrl._v1.set(sp.x + 6, sp.y + 8.0, sp.z - 3), 1.5);
    ctrl._speakAndSub('Victor', 'Sonia alla mitragliatrice, io preparo le bombe! Tu mettiti ai comandi e portaci in Spagna!', '#ef4444', 4.5);
  }

  // Crew sprints from deck crate (z=1.5..5.4) toward helicopter on helipad (z=10) from t=3..8.5, then chopper lifts off!
  if (t < 8.5) {
    const runP = Math.max(0, Math.min(1, (t - 2.5) / 5.2));
    ctrl.world.deckCrew.player.root.position.set(THREE.MathUtils.lerp(-2.4, -0.8, runP), 6.25, THREE.MathUtils.lerp(1.5, 9.6, runP));
    ctrl.world.deckCrew.sonia.root.position.set(THREE.MathUtils.lerp(2.4, 0.8, runP), 6.25, THREE.MathUtils.lerp(1.5, 9.6, runP));
    ctrl.world.deckCrew.victor.root.position.set(THREE.MathUtils.lerp(-2.2, -0.6, runP), 6.25, THREE.MathUtils.lerp(5.4, 9.8, runP));
    ctrl.world.deckCrew.dante.root.position.set(THREE.MathUtils.lerp(2.2, 0.6, runP), 6.25, THREE.MathUtils.lerp(5.4, 9.8, runP));
    const spd = runP > 0 && runP < 1 ? 7.5 : 0;
    ctrl.world.deckCrew.player.animate(dt, spd, false, false, false);
    ctrl.world.deckCrew.sonia.animate(dt, spd, false, false, false);
    ctrl.world.deckCrew.victor.animate(dt, spd, false, false, false);
    ctrl.world.deckCrew.dante.animate(dt, spd, false, false, false);
  } else {
    // Crew aboard — helicopter rapidly lifts off the burning ship!
    ctrl.world.deckCrew.group.visible = false;
    const liftP = Math.min(1, (t - 8.5) / 4.2);
    ctrl.world.alliedHeli.root.position.set(sp.x, sp.y + 6.35 + liftP * 24, sp.z + 10 + liftP * 22);
    ctrl.world.alliedHeli.root.rotation.x = liftP * 0.14;
  }

  // Dramatic low-angle camera tracking the assault & lift-off
  const heliP = ctrl.world.alliedHeli.root.position;
  ctrl.game.camera.position.set(sp.x - 24 + t * 1.2, sp.y + 13 + Math.max(0, t - 8.5) * 2.2, sp.z + 32 - t * 0.6);
  ctrl.game.camera.lookAt(heliP.x, heliP.y + 1.5, heliP.z);

  if (t >= 13.0) {
    enterNightArmadaEscape(ctrl);
  }
}

// ============================================================================
// ACT 9: PLAYABLE NIGHT ARMADA ESCAPE WITH INSTANT CHARACTER SWITCHING!
//   - TU (pilot + Dante co-pilot live tactical advice)
//   - SONIA (side-door Heavy Machine Gun vs Police Helis & Fighter Jets)
//   - VICTOR (tactical sea bomber vs Warships & Patrol Boats)
// ============================================================================
export function enterNightArmadaEscape(ctrl) {
  ctrl.phase = 'night_armada_escape';
  ctrl.phaseTime = 0;
  ctrl.escapeProgress = 0; // 0 .. 100% -> reaches Spain!
  ctrl.escapeEnemiesDestroyed = 0;
  ctrl.vehicleHp = 100;
  ctrl.activeRole = 'pilot'; // 'pilot' | 'sonia' | 'victor'
  ctrl._danteTipTimer = 3.5;
  ctrl._danteTipIdx = 0;
  ctrl._autoSoniaCd = 0.6;
  ctrl._autoVictorCd = 2.4;
  ctrl._bombCd = 0;
  ctrl.gunYaw = 0;
  ctrl.gunPitch = 0;
  ctrl.bomberAimX = 0;
  ctrl.bomberAimZ = 42;
  ctrl.lockedTarget = null;

  hidePostActOverlays();
  ctrl._hideTitleCard();
  ctrl.world.deckCrew.group.visible = false;
  ctrl.world.nightArmada.group.visible = true;

  const sp = ctrl.world.shipPos;
  ctrl.heliPos.set(sp.x, 30, sp.z + 45);
  ctrl.heliYaw = 0; // Flying +Z toward Spain across the dark stormy ocean!
  ctrl.heliSpeed = 28;
  ctrl.heliBank = 0;
  ctrl.world.alliedHeli.root.visible = true;
  ctrl.world.alliedHeli.root.position.copy(ctrl.heliPos);
  ctrl.world.alliedHeli.root.rotation.set(0, 0, 0);

  // Reset pooled bombs
  for (const b of ctrl.world.nightArmada.bombs) {
    b.active = false;
    b.grp.visible = false;
  }

  // Show HUD vehicle bar + 3-Character Quick Switcher!
  if (ctrl.vehWrapEl) ctrl.vehWrapEl.style.display = 'flex';
  if (ctrl.vehLabelEl) ctrl.vehLabelEl.textContent = 'ELICOTTERO • FUGA 0%';
  if (ctrl.vehFillEl) ctrl.vehFillEl.style.width = '100%';

  const roleBar = document.getElementById('prologue-role-bar');
  if (roleBar) roleBar.classList.add('active');

  setNightEscapeRole(ctrl, 'pilot');

  ctrl._speakAndSub(
    'Dante',
    'Sono al tuo fianco come co-pilota! Vola verso la Spagna: Sonia copre in aria, Victor lancia bombe sulle navi — usa i tasti in basso per cambiare personaggio quando vuoi!',
    '#fbbf24',
    6.2
  );
}

export function setNightEscapeRole(ctrl, role) {
  if (ctrl.phase !== 'night_armada_escape') return;
  ctrl.activeRole = role;
  ctrl.lockedTarget = null;
  ctrl.gunYaw = 0;
  ctrl.gunPitch = role === 'victor' ? -0.58 : 0.0;

  // Highlight active role button
  for (const r of ['pilot', 'sonia', 'victor']) {
    const btn = document.getElementById(`btn-role-${r}`);
    if (btn) btn.classList.toggle('active', r === role);
  }

  const bombBtn = document.getElementById('btn-prologue-bomb');
  if (ctrl.world?.nightArmada) {
    ctrl.world.nightArmada.bombSightRing.visible = (role === 'victor');
  }

  if (role === 'pilot') {
    ctrl._setControlsMode('heli_pilot');
    if (bombBtn) bombBtn.style.display = 'none';
    ctrl._setObjective(
      'ATTO 9 • 🧑‍✈️ TU (PILOTA + DANTE CO-PILOTA)',
      'Pilota tra navi, elicotteri e caccia militari! Cambia su SONIA o VICTOR in qualsiasi momento.'
    );
  } else if (role === 'sonia') {
    ctrl._setControlsMode('gunner');
    if (bombBtn) bombBtn.style.display = 'none';
    ctrl._setObjective(
      'ATTO 9 • 🔫 SONIA (MITRAGLIERE ARIA-ARIA)',
      'Trascina ovunque + 🎯 AGGANCIA + SPARA per abbattere elicotteri della polizia e aerei militari!'
    );
  } else {
    ctrl._setControlsMode('cinematic');
    if (bombBtn) bombBtn.style.display = 'inline-flex';
    if (ctrl.reticleEl) ctrl.reticleEl.style.display = 'block';
    ctrl._setObjective(
      'ATTO 9 • 💣 VICTOR (BOMBARDIERE ANTI-NAVE)',
      'Trascina per puntare il mirino dorato sul mare e premi 💣 BOMBA per affondare navi e barche!'
    );
  }
}

export function dropVictorBomb(ctrl, targetWorldPos = null) {
  if (ctrl.phase !== 'night_armada_escape' || !ctrl.world) return;
  const armada = ctrl.world.nightArmada;
  const slot = armada.bombs.find(b => !b.active);
  if (!slot) return;

  slot.active = true;
  slot.ttl = 4.2;
  slot.grp.visible = true;
  slot.grp.position.set(ctrl.heliPos.x, ctrl.heliPos.y - 1.8, ctrl.heliPos.z);

  if (targetWorldPos) {
    const fallT = Math.max(0.65, Math.sqrt(Math.max(4, ctrl.heliPos.y) / 14));
    slot.vel.set(
      (targetWorldPos.x - ctrl.heliPos.x) / fallT,
      -4.0,
      (targetWorldPos.z - ctrl.heliPos.z) / fallT
    );
  } else {
    // Drop toward Victor's aimed sea ring
    const aimX = ctrl.heliPos.x + ctrl.bomberAimX;
    const aimZ = ctrl.heliPos.z + ctrl.bomberAimZ;
    const fallT = Math.max(0.75, Math.sqrt(Math.max(4, ctrl.heliPos.y) / 14));
    slot.vel.set((aimX - ctrl.heliPos.x) / fallT, -4.5, (aimZ - ctrl.heliPos.z) / fallT);
  }
  ctrl.game.sound?.playCrash?.(0.45);
}

export function updateNightArmadaEscape(ctrl, dt) {
  const armada = ctrl.world.nightArmada;
  ctrl._bombCd = Math.max(0, (ctrl._bombCd || 0) - dt);

  // 1. Flight physics: Player controls directly in 'pilot' mode; smooth evasive autopilot in 'sonia'/'victor' modes!
  if (ctrl.activeRole === 'pilot') {
    const inp = ctrl.game.ui.input;
    const keyX = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const stickX = Math.abs(inp.analogX || 0) > 0.04 ? inp.analogX : keyX;
    const stickY = Math.abs(inp.analogY || 0) > 0.04 ? inp.analogY : 0;

    ctrl.heliYaw = THREE.MathUtils.clamp(ctrl.heliYaw - stickX * 1.15 * dt, -0.68, 0.68);
    ctrl.heliBank = THREE.MathUtils.lerp(ctrl.heliBank, -stickX * 0.42, Math.min(1, dt * 6));
    const throttleBoost = (inp.forward ? 14 : 0) + (stickY > 0.2 ? stickY * 10 : 0) - (inp.backward ? 9 : 0);
    ctrl.heliSpeed = THREE.MathUtils.lerp(ctrl.heliSpeed, 28 + throttleBoost, Math.min(1, dt * 4));
    const altVel = (inp.climb ? 14 : 0) - (inp.descend ? 14 : 0);
    ctrl.heliPos.y = THREE.MathUtils.clamp(ctrl.heliPos.y + altVel * dt, 16, 62);
  } else {
    // Evasive weaving autopilot while controlling Sonia or Victor!
    const weave = Math.sin(ctrl.phaseTime * 0.65) * 0.22;
    ctrl.heliYaw = THREE.MathUtils.lerp(ctrl.heliYaw, weave, Math.min(1, dt * 2.5));
    ctrl.heliBank = THREE.MathUtils.lerp(ctrl.heliBank, -Math.cos(ctrl.phaseTime * 0.65) * 0.16, Math.min(1, dt * 3));
    ctrl.heliSpeed = THREE.MathUtils.lerp(ctrl.heliSpeed, 27, Math.min(1, dt * 3));
    ctrl.heliPos.y = THREE.MathUtils.lerp(ctrl.heliPos.y, 32 + Math.sin(ctrl.phaseTime * 0.8) * 3.5, Math.min(1, dt * 2));
  }

  ctrl.heliPos.x = THREE.MathUtils.clamp(ctrl.heliPos.x + Math.sin(ctrl.heliYaw) * ctrl.heliSpeed * dt, ctrl.world.shipPos.x - 160, ctrl.world.shipPos.x + 160);
  ctrl.heliPos.z += Math.cos(ctrl.heliYaw) * ctrl.heliSpeed * dt;

  ctrl.world.alliedHeli.root.position.copy(ctrl.heliPos);
  ctrl.world.alliedHeli.root.rotation.set(0.10, ctrl.heliYaw, ctrl.heliBank);

  // Advance flight progress toward Spain (takes ~52s naturally, faster as you destroy enemy units!)
  ctrl.escapeProgress = Math.min(100, ctrl.escapeProgress + dt * 1.85);

  // 2. Dante Co-Pilot Live Tactical Advice!
  ctrl._danteTipTimer -= dt;
  if (ctrl._danteTipTimer <= 0) {
    ctrl._danteTipTimer = 7.2;
    const tips = [
      'Aerei militari in avvicinamento! Vira forte o passa a SONIA per abbatterli!',
      'Incrociatori e motovedette sotto di noi! Passa a VICTOR e sgancia le bombe sulle navi!',
      'Quota perfetta! Schiva i fari delle navi da guerra e tieni la rotta verso la Spagna!',
      'Sonia sta facendo fuoco dal portellone e Victor prepara altre cariche — ancora poco e siamo fuori dalla zona militare!',
      'Elicotteri della polizia sul fianco! Abbattili con Sonia o spingi il gas al massimo!'
    ];
    ctrl._speakAndSub('Dante (Co-Pilota)', tips[ctrl._danteTipIdx % tips.length], '#fbbf24', 4.6);
    ctrl._danteTipIdx++;
  }

  // 3. Update Warships (6) & Patrol Boats (8) — recycle ahead of helicopter so the ocean stays packed!
  for (const ws of armada.warships) {
    ws.mesh.searchlight.rotation.y = Math.sin(ctrl.phaseTime * 1.9 + ws.lateralDist) * 0.75;
    if (ws.sunk) {
      ws.sinkT += dt;
      ws.mesh.root.position.y -= dt * 2.2;
      ws.mesh.root.rotation.z += dt * 0.25 * ws.side;
      if (ws.sinkT > 5.0) {
        // Respawn fresh warship further ahead so the fleet feels huge!
        ws.sunk = false; ws.sinkT = 0; ws.hp = ws.maxHp;
        ws.mesh.fireBall.visible = false; ws.mesh.smokeBall.visible = false;
        ws.mesh.root.rotation.set(0, 0, 0);
        ws.mesh.root.position.set(ctrl.heliPos.x + ws.side * (35 + Math.random() * 65), -2.0, ctrl.heliPos.z + 230 + Math.random() * 140);
      }
      continue;
    }
    if (ws.mesh.root.position.z < ctrl.heliPos.z - 95) {
      ws.mesh.root.position.set(ctrl.heliPos.x + ws.side * (32 + Math.random() * 75), -2.0, ctrl.heliPos.z + 210 + Math.random() * 130);
    }
    ws.fireCd -= dt;
    if (ws.fireCd <= 0 && Math.abs(ws.mesh.root.position.z - ctrl.heliPos.z) < 150) {
      ws.fireCd = 2.0 + Math.random() * 1.4;
      ctrl._spawnTracer(
        ctrl._v1.set(ws.mesh.root.position.x, ws.mesh.root.position.y + 8, ws.mesh.root.position.z),
        ctrl._v2.set(ctrl.heliPos.x + (Math.random() - 0.5) * 8, ctrl.heliPos.y + (Math.random() - 0.5) * 6, ctrl.heliPos.z),
        0xf87171
      );
    }
  }

  for (const pb of armada.patrolBoats) {
    if (pb.sunk) {
      pb.sinkT += dt;
      pb.mesh.root.position.y -= dt * 2.5;
      if (pb.sinkT > 3.8) {
        pb.sunk = false; pb.sinkT = 0; pb.hp = pb.maxHp;
        pb.mesh.fireBall.visible = false;
        pb.mesh.root.position.set(ctrl.heliPos.x + pb.side * (18 + Math.random() * 58), -2.1, ctrl.heliPos.z + 150 + Math.random() * 120);
      }
      continue;
    }
    pb.mesh.root.position.z += dt * 16;
    pb.mesh.root.position.x += Math.sin(ctrl.phaseTime * 1.8 + pb.weavePhase) * 7 * dt;
    if (pb.mesh.root.position.z < ctrl.heliPos.z - 70 || pb.mesh.root.position.z > ctrl.heliPos.z + 290) {
      pb.mesh.root.position.set(ctrl.heliPos.x + pb.side * (18 + Math.random() * 58), -2.1, ctrl.heliPos.z + 140 + Math.random() * 100);
    }
  }

  // 4. Update Night Police Helicopters (6) & Military Fighter Jets (7)
  for (const nh of armada.nightHelis) {
    nh.heli.mainRotor.rotation.y += dt * (nh.state === 'crashing' ? 8 : 26);
    nh.heli.tailRotor.rotation.x += dt * 34;
    if (nh.state === 'exploded') {
      nh.crashTimer += dt;
      if (nh.crashTimer > 4.5) {
        nh.state = 'pursuit'; nh.hp = nh.maxHp; nh.crashTimer = 0;
        nh.heli.smokeBall.visible = false; nh.heli.fireBall.visible = false; nh.heli.root.visible = true;
      }
      continue;
    }
    if (nh.state === 'crashing') {
      nh.crashTimer -= dt;
      nh.vy -= 14 * dt;
      nh.heli.root.position.y += nh.vy * dt;
      nh.heli.root.rotation.y += nh.spinRate * dt;
      nh.heli.root.rotation.z += dt * 2.5;
      if (nh.crashTimer <= 0 || nh.heli.root.position.y <= 1) {
        nh.state = 'exploded'; nh.crashTimer = 0;
        nh.heli.root.visible = false;
        ctrl._spawnExplosion(nh.heli.root.position, 1.45);
        ctrl.escapeProgress = Math.min(100, ctrl.escapeProgress + 4.5);
      }
      continue;
    }
    nh.orbitAngle += dt * 0.42;
    const rx = Math.cos(ctrl.heliYaw), rz = -Math.sin(ctrl.heliYaw);
    const sideD = nh.dist + Math.sin(ctrl.phaseTime * 1.4 + nh.swervePhase) * 8;
    const aheadD = 12 + Math.sin(nh.orbitAngle) * 26;
    nh.heli.root.position.set(
      ctrl.heliPos.x + rx * sideD * (nh.swervePhase % 2 < 1 ? 1 : -1),
      Math.max(12, ctrl.heliPos.y + nh.altOffset + Math.cos(nh.orbitAngle) * 4),
      ctrl.heliPos.z + aheadD
    );
    nh.heli.root.lookAt(ctrl.heliPos);
    nh.fireCd -= dt;
    if (nh.fireCd <= 0) {
      nh.fireCd = 2.1 + Math.random() * 1.2;
      ctrl._spawnTracer(nh.heli.root.position, ctrl.heliPos, 0xf87171);
      ctrl.vehicleHp = Math.max(35, ctrl.vehicleHp - 1.2);
    }
  }

  for (const fj of armada.fighterJets) {
    if (fj.state === 'exploded') {
      fj.crashTimer += dt;
      if (fj.crashTimer > 4.2) {
        fj.state = 'swoop'; fj.hp = fj.maxHp; fj.crashTimer = 0;
        fj.jet.fireBall.visible = false; fj.jet.root.visible = true;
        fj.passT = 0;
      }
      continue;
    }
    if (fj.state === 'crashing') {
      fj.crashTimer -= dt;
      fj.vy -= 18 * dt;
      fj.jet.root.position.y += fj.vy * dt;
      fj.jet.root.position.z += dt * 36;
      fj.jet.root.rotation.z += dt * 4.5;
      fj.jet.root.rotation.x += dt * 1.4;
      if (fj.crashTimer <= 0 || fj.jet.root.position.y <= 1) {
        fj.state = 'exploded'; fj.crashTimer = 0;
        fj.jet.root.visible = false;
        ctrl._spawnExplosion(fj.jet.root.position, 1.65);
        ctrl.escapeProgress = Math.min(100, ctrl.escapeProgress + 5.5);
      }
      continue;
    }
    // High-speed supersonic fighter jet swooping passes alongside/over our helicopter!
    fj.passT += dt * 0.55;
    const cycle = (fj.passT % 4.0) / 4.0; // 0..1 pass from behind to way ahead
    const zOff = -95 + cycle * 280;
    const xOff = fj.side * (fj.lateralOffset + Math.sin(cycle * Math.PI) * 18);
    const yOff = fj.altOffset + Math.sin(cycle * Math.PI * 2) * 7;
    fj.jet.root.position.set(ctrl.heliPos.x + xOff, Math.max(18, ctrl.heliPos.y + yOff), ctrl.heliPos.z + zOff);
    fj.jet.root.rotation.set(-Math.cos(cycle * Math.PI * 2) * 0.14, 0, -fj.side * Math.sin(cycle * Math.PI) * 0.52);
    // Flickering afterburner scale
    const bScale = 0.85 + Math.random() * 0.45;
    fj.jet.burnerL.scale.set(1, bScale, 1);
    fj.jet.burnerR.scale.set(1, bScale, 1);
    fj.fireCd -= dt;
    if (fj.fireCd <= 0 && zOff > -20 && zOff < 75) {
      fj.fireCd = 2.4 + Math.random();
      ctrl._spawnTracer(fj.jet.root.position, ctrl.heliPos, 0xfbbf24);
    }
  }

  // 5. Automatic AI Crew Support when NOT actively controlling Sonia or Victor!
  if (ctrl.activeRole !== 'sonia') {
    ctrl._autoSoniaCd -= dt;
    if (ctrl._autoSoniaCd <= 0) {
      ctrl._autoSoniaCd = 0.42;
      const targetAir = armada.nightHelis.find(h => h.state === 'pursuit') || armada.fighterJets.find(j => j.state === 'swoop');
      if (targetAir) {
        const pos = targetAir.heli ? targetAir.heli.root.position : targetAir.jet.root.position;
        ctrl._spawnTracer(ctrl.heliPos, pos, 0x38bdf8);
        targetAir.hp -= 12;
        if (targetAir.hp <= 0) {
          targetAir.state = 'crashing';
          targetAir.crashTimer = 1.6;
          targetAir.vy = 2;
          if (targetAir.heli) { targetAir.heli.fireBall.visible = true; targetAir.spinRate = 8; }
          if (targetAir.jet) targetAir.jet.fireBall.visible = true;
        }
      }
    }
  }
  if (ctrl.activeRole !== 'victor') {
    ctrl._autoVictorCd -= dt;
    if (ctrl._autoVictorCd <= 0) {
      ctrl._autoVictorCd = 3.2;
      const targetSea = armada.warships.find(w => !w.sunk && w.mesh.root.position.z > ctrl.heliPos.z && w.mesh.root.position.z < ctrl.heliPos.z + 150)
        || armada.patrolBoats.find(b => !b.sunk && b.mesh.root.position.z > ctrl.heliPos.z && b.mesh.root.position.z < ctrl.heliPos.z + 130);
      if (targetSea) dropVictorBomb(ctrl, targetSea.mesh.root.position);
    }
  }

  // 6. Update Pooled Bombs & Sea Impact Explosions on Warships & Patrol Boats!
  for (const b of armada.bombs) {
    if (!b.active) continue;
    b.ttl -= dt;
    b.vel.y -= 28 * dt;
    b.grp.position.addScaledVector(b.vel, dt);
    b.grp.rotation.x += dt * 4;
    if (b.grp.position.y <= 0.5 || b.ttl <= 0) {
      b.active = false;
      b.grp.visible = false;
      ctrl._spawnExplosion(ctrl._v1.set(b.grp.position.x, 2.0, b.grp.position.z), 1.85);
      // Damage any warship or patrol boat within blast radius!
      for (const ws of armada.warships) {
        if (ws.sunk) continue;
        if (Math.hypot(ws.mesh.root.position.x - b.grp.position.x, ws.mesh.root.position.z - b.grp.position.z) < 28) {
          ws.hp -= 65;
          ws.mesh.fireBall.visible = true;
          ws.mesh.smokeBall.visible = true;
          if (ws.hp <= 0) {
            ws.sunk = true; ws.sinkT = 0;
            ctrl.escapeEnemiesDestroyed++;
            ctrl.escapeProgress = Math.min(100, ctrl.escapeProgress + 6.5);
            ctrl._spawnExplosion(ws.mesh.root.position, 2.2);
          }
        }
      }
      for (const pb of armada.patrolBoats) {
        if (pb.sunk) continue;
        if (Math.hypot(pb.mesh.root.position.x - b.grp.position.x, pb.mesh.root.position.z - b.grp.position.z) < 22) {
          pb.hp -= 60;
          pb.mesh.fireBall.visible = true;
          if (pb.hp <= 0) {
            pb.sunk = true; pb.sinkT = 0;
            ctrl.escapeEnemiesDestroyed++;
            ctrl.escapeProgress = Math.min(100, ctrl.escapeProgress + 4.5);
            ctrl._spawnExplosion(pb.mesh.root.position, 1.5);
          }
        }
      }
    }
  }

  // 7. Role-Specific Camera & Aiming
  const { dx, dy } = ctrl.game.ui.consumeCameraDelta();
  if (ctrl.activeRole === 'pilot') {
    const camX = ctrl.heliPos.x - Math.sin(ctrl.heliYaw) * 16;
    const camZ = ctrl.heliPos.z - Math.cos(ctrl.heliYaw) * 16;
    ctrl.game.camera.position.lerp(ctrl._v1.set(camX, ctrl.heliPos.y + 6.5, camZ), Math.min(1, dt * 6));
    ctrl.game.camera.lookAt(ctrl.heliPos.x + Math.sin(ctrl.heliYaw) * 30, ctrl.heliPos.y - 1.5, ctrl.heliPos.z + Math.cos(ctrl.heliYaw) * 30);
  } else if (ctrl.activeRole === 'sonia') {
    ctrl.gunYaw = THREE.MathUtils.clamp(ctrl.gunYaw - dx * 1.15, -2.5, 2.5);
    ctrl.gunPitch = THREE.MathUtils.clamp(ctrl.gunPitch - dy * 0.9, -0.55, 0.65);
    ctrl.game.camera.position.set(ctrl.heliPos.x + 2.0, ctrl.heliPos.y + 1.2, ctrl.heliPos.z + 0.8);
    // Combine nightHelis & fighterJets as Sonia's lockable air targets!
    const airTargets = [
      ...armada.nightHelis.filter(h => h.state === 'pursuit'),
      ...armada.fighterJets.filter(j => j.state === 'swoop').map(j => ({ heli: { root: j.jet.root }, state: 'pursuit', _jetRef: j }))
    ];
    ctrl._applyCombinedGunnerAim(dt, ctrl.heliYaw + Math.PI, airTargets, Math.abs(dx) + Math.abs(dy));
  } else {
    // Victor Bomber View — drag anywhere to slide the glowing golden bomb-sight ring over warships & boats!
    ctrl.bomberAimX = THREE.MathUtils.clamp(ctrl.bomberAimX + dx * 65, -85, 85);
    ctrl.bomberAimZ = THREE.MathUtils.clamp(ctrl.bomberAimZ - dy * 75, 18, 145);
    const ringX = ctrl.heliPos.x + ctrl.bomberAimX;
    const ringZ = ctrl.heliPos.z + ctrl.bomberAimZ;
    armada.bombSightRing.position.set(ringX, 0.35, ringZ);
    armada.bombSightRing.rotation.z += dt * 2.2;

    ctrl.game.camera.position.set(ctrl.heliPos.x, ctrl.heliPos.y - 1.2, ctrl.heliPos.z - 2.0);
    ctrl.game.camera.lookAt(ringX, 0.5, ringZ);
  }

  // Update HUD progress bar
  if (ctrl.vehLabelEl) ctrl.vehLabelEl.textContent = `ROTTA SPAGNA • ${Math.round(ctrl.escapeProgress)}%`;
  if (ctrl.vehFillEl) ctrl.vehFillEl.style.width = `${Math.round(ctrl.escapeProgress)}%`;

  if (ctrl.escapeProgress >= 100) {
    enterSpainKareCutscene(ctrl);
  }
}

export function handleNightEscapeFire(ctrl) {
  if (ctrl.activeRole === 'victor') {
    if (ctrl._bombCd <= 0) {
      ctrl._bombCd = 0.55;
      dropVictorBomb(ctrl);
    }
    return;
  }
  if (ctrl.activeRole !== 'sonia') return;

  ctrl.gunFireCd = 0.11;
  ctrl.game.sound?.playGunshot?.('rifle');
  const cam = ctrl.game.camera;
  const dir = ctrl._v1.set(0, 0, -1).applyQuaternion(cam.quaternion).normalize();
  const origin = ctrl._v2.copy(cam.position).addScaledVector(dir, 1.4);
  const endPt = ctrl._v3.copy(origin).addScaledVector(dir, 200);
  ctrl._spawnTracer(origin, endPt, 0x38bdf8);

  const armada = ctrl.world.nightArmada;
  // Check hits on nightHelis & fighterJets
  for (const nh of armada.nightHelis) {
    if (nh.state !== 'pursuit') continue;
    const toE = ctrl._v4.copy(nh.heli.root.position).sub(origin);
    const dist = toE.length();
    if (dist > 220) continue;
    if (toE.normalize().dot(dir) > 0.945) {
      nh.hp -= 28;
      nh.heli.smokeBall.visible = true;
      if (nh.hp <= 0) {
        nh.state = 'crashing'; nh.crashTimer = 1.6; nh.vy = 2; nh.spinRate = 8.5;
        nh.heli.fireBall.visible = true;
        ctrl.escapeEnemiesDestroyed++;
      }
      break;
    }
  }
  for (const fj of armada.fighterJets) {
    if (fj.state !== 'swoop') continue;
    const toE = ctrl._v4.copy(fj.jet.root.position).sub(origin);
    const dist = toE.length();
    if (dist > 240) continue;
    if (toE.normalize().dot(dir) > 0.94) {
      fj.hp -= 28;
      fj.jet.fireBall.visible = true;
      if (fj.hp <= 0) {
        fj.state = 'crashing'; fj.crashTimer = 1.4; fj.vy = 1;
        ctrl.escapeEnemiesDestroyed++;
      }
      break;
    }
  }
}

// ============================================================================
// ACT 10: SPAIN SAFE HOUSE — CASA DI KARE (HACKER) & CREW SEPARATION
// ============================================================================
export function enterSpainKareCutscene(ctrl) {
  ctrl.phase = 'spain_kare_cutscene';
  ctrl.phaseTime = 0;
  ctrl._spainBeat = -1;
  hidePostActOverlays();
  ctrl._setControlsMode('cinematic');
  setSceneSkipVisible(true, '⏭ Salta scena');
  if (ctrl.vehWrapEl) ctrl.vehWrapEl.style.display = 'none';

  // Hide snow & armada, shift sky to warm Spanish dusk!
  ctrl.world.nightArmada.group.visible = false;
  if (ctrl.world.snowPoints) ctrl.world.snowPoints.visible = false;
  ctrl.world.scene.background.setHex(0x281c28);
  ctrl.world.scene.fog.color.setHex(0x3a252c);
  ctrl.world.scene.fog.density = 0.0022;
  ctrl.world.hemi.intensity = 1.05;
  ctrl.world.moon.intensity = 0.85;

  const so = ctrl.world.spainSet.origin;
  ctrl.world.spainSet.group.visible = true;
  ctrl.world.alliedHeli.root.visible = true;
  ctrl.world.alliedHeli.root.position.set(so.x, so.y + 0.5, so.z + 17);
  ctrl.world.alliedHeli.root.rotation.set(0, Math.PI, 0);

  ctrl._spainScript = [
    { t: 0.4, who: 'Narratore', color: '#f59e0b', text: 'Spagna — Costa del Sud. Atterrati al sicuro nella villa di Kare, il vostro hacker di fiducia.' },
    { t: 5.5, who: 'Kare (Hacker)', color: '#22d3ee', text: 'Ragazzi, ho bucato i server dell\'Interpol: le banconote segnate di Faro hanno attivato una caccia internazionale su tutti e quattro!' },
    { t: 11.5, who: 'Kare (Hacker)', color: '#22d3ee', text: 'Se restate insieme vi prendono in 48 ore. Ho preparato identità pulite: dovete separarvi subito in quattro posti diversi!' },
    { t: 17.5, who: 'Kare (Hacker)', color: '#22d3ee', text: 'Tu sparirai sull\'Isola di Metropoli. Sonia vola a Lingotto. Victor va a Valverde. E Dante... tu sei costretto a restare nascosto in America con me.' },
    { t: 24.0, who: 'Tu', color: '#f59e0b', text: 'Nessun contatto per anni, finché le acque non si calmano. Un giorno ci ritroveremo tutti... Buona fortuna, fratelli.' }
  ];

  // Show Kare's Separation Destination Tactical Card!
  const card = document.getElementById('prologue-split-card');
  const titleEl = document.getElementById('prologue-split-title');
  const bodyEl = document.getElementById('prologue-split-body');
  if (card && titleEl && bodyEl) {
    titleEl.textContent = '💻 KARE (HACKER) • PIANO DI SEPARAZIONE';
    bodyEl.innerHTML = `
      <div class="split-row highlight"><span>⭐ Tu (Protagonista)</span><strong style="color:#4ade80">METROPOLI</strong></div>
      <div class="split-row"><span>🚁 Sonia</span><strong style="color:#38bdf8">LINGOTTO</strong></div>
      <div class="split-row"><span>💣 Victor</span><strong style="color:#f87171">VALVERDE</strong></div>
      <div class="split-row"><span>🚗 Dante + 💻 Kare</span><strong style="color:#fbbf24">AMERICA</strong></div>
    `;
    card.classList.add('active');
  }

  ctrl._setObjective(
    'ATTO 10 • SPAGNA — CASA DI KARE',
    'Kare l\'hacker scopre la tracciatura: la banda si separa (Metropoli • Lingotto • Valverde • America).'
  );
}

export function updateSpainKareCutscene(ctrl, dt) {
  const t = ctrl.phaseTime;
  const so = ctrl.world.spainSet.origin;

  for (let i = ctrl._spainBeat + 1; i < ctrl._spainScript.length; i++) {
    if (t >= ctrl._spainScript[i].t) {
      ctrl._spainBeat = i;
      const b = ctrl._spainScript[i];
      ctrl._speakAndSub(b.who, b.text, b.color, 6.2);
    }
  }

  // Slow cinematic push from the landed helicopter on the Spanish terrace into Kare's multi-monitor room!
  if (t < 5.0) {
    const p = t / 5.0;
    ctrl.game.camera.position.set(so.x + 12 - p * 10, so.y + 6.5 - p * 3.8, so.z + 28 - p * 22);
    ctrl.game.camera.lookAt(so.x, so.y + 2.0, so.z - 4.5);
  } else {
    const angle = (t - 5.0) * 0.14;
    ctrl.game.camera.position.set(
      so.x + Math.sin(angle) * 6.5,
      so.y + 2.6,
      so.z + 2.8 + Math.cos(angle) * 2.2
    );
    ctrl.game.camera.lookAt(so.x, so.y + 1.5, so.z - 4.8);
  }

  if (t >= 30.0) {
    enterWakeUp2025Phase(ctrl);
  }
}

// ============================================================================
// ACT 11: "2025 • METROPOLI" + 3D WAKE-UP-IN-BED ANIMATION!
// ============================================================================
export function enterWakeUp2025Phase(ctrl) {
  ctrl.phase = 'wakeup_2025';
  ctrl.phaseTime = 0;
  hidePostActOverlays();
  ctrl._setControlsMode('cinematic');
  setSceneSkipVisible(true, '⏭ Vai a Metropoli');

  ctrl.world.spainSet.group.visible = false;
  ctrl.world.alliedHeli.root.visible = false;
  ctrl.world.bedroom2025Set.group.visible = true;
  ctrl.world.scene.background.setHex(0x87ceeb);
  ctrl.world.scene.fog.density = 0.0005;
  ctrl.world.hemi.intensity = 1.25;

  ctrl._showTitleCard(
    '2025 • METROPOLI',
    'Nove anni dopo il Colpo di Natale a Faro. Una nuova vita comincia oggi...'
  );
  ctrl._speakAndSub(
    'Tu',
    '2025... È passato tanto tempo da Faro e dalla notte in Spagna. È ora di alzarsi dal letto e riprendere in mano il mio destino a Metropoli.',
    '#4ade80',
    6.5
  );
  ctrl._setObjective('ATTO 11 • RISVEGLIO NEL 2025', 'Ti svegli nel tuo letto a Metropoli...');
}

export function updateWakeUp2025Phase(ctrl, dt) {
  const t = ctrl.phaseTime;
  const bo = ctrl.world.bedroom2025Set.origin;

  if (t >= 2.8) ctrl._hideTitleCard();

  // First-person 3D Wake-Up-In-Bed Animation (t: 2.8 -> 9.2):
  // Stage 1 (0..4.5): Lying on pillow looking up at ceiling & glancing right at the "2025" digital clock
  // Stage 2 (4.5..6.8): Sitting up upright on the mattress
  // Stage 3 (6.8..9.2): Swinging off the bed & standing up facing the bright morning window of Metropoli!
  if (t < 4.5) {
    const p = Math.max(0, Math.min(1, (t - 2.6) / 1.9));
    ctrl.game.camera.position.set(bo.x - 1.4, bo.y + 1.02, bo.z - 3.05);
    ctrl.game.camera.lookAt(
      bo.x - 1.4 + p * 1.75,
      bo.y + 2.8 - p * 1.95,
      bo.z - 2.8 - p * 0.35
    );
  } else if (t < 6.8) {
    const p = (t - 4.5) / 2.3;
    const smooth = p * p * (3 - 2 * p);
    ctrl.game.camera.position.set(
      bo.x - 1.4 + smooth * 0.45,
      bo.y + 1.02 + smooth * 0.55,
      bo.z - 3.05 + smooth * 0.85
    );
    ctrl.game.camera.lookAt(
      bo.x + 1.5 + smooth * 2.5,
      bo.y + 1.25 + smooth * 0.35,
      bo.z - 1.5 + smooth * 1.5
    );
  } else {
    const p = Math.min(1, (t - 6.8) / 2.2);
    const smooth = p * p * (3 - 2 * p);
    ctrl.game.camera.position.set(
      bo.x - 0.95 + smooth * 1.35,
      bo.y + 1.57 + smooth * 0.25,
      bo.z - 2.2 + smooth * 1.8
    );
    ctrl.game.camera.lookAt(bo.x + 4.5, bo.y + 1.85, bo.z + 0.1);
  }

  if (t >= 9.3) {
    ctrl.finishPrologue(false);
  }
}

export function skipCurrentCutscene(ctrl) {
  if (!ctrl.active) return;
  if (ctrl.phase === 'ship_split_cutscene') {
    enterNightAssaultCutscene(ctrl);
  } else if (ctrl.phase === 'night_assault_cutscene') {
    enterNightArmadaEscape(ctrl);
  } else if (ctrl.phase === 'spain_kare_cutscene') {
    enterWakeUp2025Phase(ctrl);
  } else if (ctrl.phase === 'wakeup_2025') {
    ctrl.finishPrologue(false);
  }
}
