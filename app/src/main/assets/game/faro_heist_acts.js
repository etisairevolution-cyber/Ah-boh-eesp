import * as THREE from 'three';

// ============================================================================
// FARO PROLOGUE — ACTS 1–3: CONCRETE BANK HEIST SEQUENCE
//   1. drive_to_bank: Player drives the crew car along snowy Faro avenues
//      right up to the front entrance of Banca di Faro.
//   2. bank_lobby_heist: Storm the marble atrium, intimidate the 2 bank police
//      guards, grab the 6 marked banknote bundles from the teller counters,
//      and open the steel security door down to the vault corridor.
//   3. vault_bomb_loot: Plant the bomb on the circular vault door, blow it
//      open, and manually grab 100+ individual €100–€1,000 cash stacks
//      (one stack per USA tap, zero time limit!) before exiting into the snow.
// ============================================================================

export function updateLootHud(ctrl, lastDelta = 0) {
  const pill = document.getElementById('prologue-loot-pill');
  const valEl = document.getElementById('prologue-loot-val');
  const stackEl = document.getElementById('prologue-loot-stacks');
  const deltaEl = document.getElementById('prologue-loot-delta');
  if (!pill) return;

  const show = ctrl.phase === 'bank_lobby_heist' || ctrl.phase === 'vault_bomb_loot';
  pill.style.display = show ? 'flex' : 'none';
  if (!show) return;

  const formatted = Math.round(ctrl.totalLootEuro || 0).toLocaleString('it-IT');
  if (valEl) valEl.textContent = `€${formatted}`;
  if (stackEl) {
    const sc = ctrl.stacksCollected || 0;
    stackEl.textContent = sc >= 100 ? `Mazzette: ${sc}/100+ ✅` : `Mazzette: ${sc}/100+`;
    stackEl.style.color = sc >= 100 ? '#4ade80' : '#fbbf24';
  }
  if (deltaEl && lastDelta > 0) {
    deltaEl.textContent = `+€${lastDelta}`;
    deltaEl.style.opacity = '1';
    ctrl._lootDeltaTimer = 0.75;
  }
}

export function enterDriveToBankPhase(ctrl) {
  ctrl.phase = 'drive_to_bank';
  ctrl.phaseTime = 0;
  ctrl.drivePos = new THREE.Vector3(58, 0, 112);
  ctrl.driveYaw = -Math.PI * 0.5; // Facing West along Corso di Natale toward Via della Banca -> Bank!
  ctrl.driveSpeed = 0;
  ctrl.driveSteer = 0;

  // Hide on-foot rigs & bank cops outside until shootout
  ctrl.world.playerRig.root.visible = false;
  ctrl.world.danteRig.root.visible = false;
  ctrl.world.viktorRig.root.visible = false;
  ctrl.world.bankPoliceL.root.visible = false;
  ctrl.world.bankPoliceR.root.visible = false;
  for (const sc of ctrl.world.streetCops) sc.rig.root.visible = false;
  for (const cp of ctrl.world.chasePolice) cp.car.root.visible = false;
  ctrl.world.alliedHeli.root.visible = false;
  for (const eh of ctrl.world.enemyHelis) eh.heli.root.visible = false;

  ctrl.world.getawayCar.root.visible = true;
  ctrl.world.getawayCar.root.position.copy(ctrl.drivePos);
  ctrl.world.getawayCar.root.rotation.set(0, ctrl.driveYaw, 0);

  // Glowing golden beacon right in front of Banca di Faro (0, 0, 19.5)
  ctrl.world.objectiveBeacon.visible = true;
  ctrl.world.objectiveBeacon.position.set(0, 0.2, 19.5);

  ctrl._setControlsMode('drive');
  updateLootHud(ctrl);

  ctrl._speakAndSub(
    'Dante',
    'Strade ghiacciate su Corso di Natale! Segui il faro d\'oro, gira a destra su Via della Banca e ferma l\'auto davanti alla Banca di Faro!',
    '#f59e0b',
    6.0
  );
  ctrl._setObjective(
    'ATTO 1 • GUIDA VERSO LA BANCA DI FARO',
    'Guida nella bufera fino all\'ingresso della Banca di Faro (faro dorato davanti a te).'
  );
}

export function updateDriveToBank(ctrl, dt) {
  const inp = ctrl.game.ui.input;
  const { dx, dy } = ctrl.game.ui.consumeCameraDelta();
  ctrl.camYaw = (ctrl.camYaw || 0) - dx * 0.7;

  // Steering from Right Analog Stick (analogX) or keyboard left/right
  const keySteer = (inp.left ? 1 : 0) - (inp.right ? 1 : 0);
  const steerInput = Math.abs(inp.analogX || 0) > 0.05 ? -inp.analogX : keySteer;

  // Throttle/Brake from Left GAS/FRENO pedals, analogY push, or W/S
  let gas = inp.forward ? 1 : 0;
  let brake = inp.backward ? 1 : 0;
  if (Math.abs(inp.analogY || 0) > 0.25 && !gas && !brake) {
    if (inp.analogY > 0.25) gas = inp.analogY;
    else brake = -inp.analogY;
  }

  // Smooth snowy sedan acceleration & gentle ice drift
  const accel = gas * 15.5 - brake * 18.0;
  ctrl.driveSpeed += accel * dt;
  ctrl.driveSpeed *= Math.max(0, 1 - 1.15 * dt); // snow rolling resistance
  ctrl.driveSpeed = THREE.MathUtils.clamp(ctrl.driveSpeed, -8.5, 22.0);

  const steerFactor = Math.min(1, Math.abs(ctrl.driveSpeed) / 4.2);
  const dirSign = ctrl.driveSpeed >= 0 ? 1 : -1;
  ctrl.driveSteer = THREE.MathUtils.lerp(ctrl.driveSteer, steerInput, Math.min(1, dt * 8));
  ctrl.driveYaw += ctrl.driveSteer * 1.95 * steerFactor * dirSign * dt;

  const fx = Math.sin(ctrl.driveYaw);
  const fz = Math.cos(ctrl.driveYaw);
  ctrl.drivePos.x = THREE.MathUtils.clamp(ctrl.drivePos.x + fx * ctrl.driveSpeed * dt, -95, 130);
  ctrl.drivePos.z = THREE.MathUtils.clamp(ctrl.drivePos.z + fz * ctrl.driveSpeed * dt, 15.5, 136);

  // Prevent driving into the bank building walls
  if (ctrl.drivePos.z < 16.2 && Math.abs(ctrl.drivePos.x) < 12) {
    ctrl.drivePos.z = 16.2;
    ctrl.driveSpeed *= 0.2;
  }

  const car = ctrl.world.getawayCar;
  car.root.position.copy(ctrl.drivePos);
  car.root.rotation.set(0, ctrl.driveYaw, -ctrl.driveSteer * 0.05 * steerFactor);
  for (const w of car.wheels) w.rotation.x += ctrl.driveSpeed * dt * 1.9;

  // Dynamic chase camera smoothly following behind the car toward Banca di Faro
  const camYawTarget = ctrl.driveYaw + Math.PI;
  const camX = ctrl.drivePos.x - fx * 9.8;
  const camZ = ctrl.drivePos.z - fz * 9.8;
  ctrl.game.camera.position.lerp(ctrl._v1.set(camX, 4.4, camZ), Math.min(1, dt * 6.5));
  ctrl.game.camera.lookAt(ctrl.drivePos.x + fx * 6, 1.8, ctrl.drivePos.z + fz * 6);

  // Check arrival at Banca di Faro parking zone (0, 19.5)
  const distToBank = Math.hypot(ctrl.drivePos.x - 0, ctrl.drivePos.z - 19.5);
  ctrl.world.objectiveBeacon.rotation.y += dt * 2.2;
  if (distToBank < 10.5) {
    ctrl._setProloguePrompt('Arrivato alla Banca di Faro! Ingresso in corso...');
    if (distToBank < 7.8 || Math.abs(ctrl.driveSpeed) < 3.5) {
      enterBankLobbyHeistPhase(ctrl);
    }
  } else {
    ctrl._setProloguePrompt(`Banca di Faro: ${Math.round(distToBank)} m`);
  }
}

export function enterBankLobbyHeistPhase(ctrl) {
  ctrl.phase = 'bank_lobby_heist';
  ctrl.phaseTime = 0;
  ctrl.lobbyStage = 'intimidate'; // 'intimidate' -> 'marked_cash' -> 'open_door'
  ctrl.totalLootEuro = 0;
  ctrl.markedCash = 0;
  ctrl.markedCollected = 0;
  ctrl.stacksCollected = 0;

  // Park getaway car cleanly facing South on Via della Banca ready for the escape!
  ctrl.world.getawayCar.root.visible = true;
  ctrl.world.getawayCar.root.position.set(0, 0, 21.5);
  ctrl.world.getawayCar.root.rotation.set(0, 0, 0);

  // Reset bank guards, marked notes, security door, and 116 vault stacks
  for (const g of ctrl.world.bankGuards) {
    g.intimidated = false;
    g.kneelProgress = 0;
    g.rig.root.visible = true;
    g.rig.root.position.set(g.x, 0, g.z);
    g.rig.root.rotation.set(0, g.baseYaw, 0);
  }
  for (const mn of ctrl.world.markedNotes) {
    mn.collected = false;
    mn.grp.visible = true;
  }
  ctrl.world.vaultAccessDoor.open = false;
  ctrl.world.vaultAccessDoor.angle = 0;
  ctrl.world.vaultAccessDoor.pivot.rotation.y = 0;
  ctrl.world.vaultAccessDoor.led.material.color.setHex(0xef4444);

  for (const st of ctrl.world.vaultStacks) {
    st.collected = false;
    st.grp.visible = true;
  }
  ctrl.vaultBlown = false;
  ctrl.vaultAngle = 0;
  ctrl.world.vaultDoorPivot.rotation.y = 0;
  ctrl.world.alarmBeacon.visible = false;

  // Place Player, Dante, and Victor inside the marble entrance of Banca di Faro
  ctrl.px = 0;
  ctrl.py = 0;
  ctrl.pz = 8.8;
  ctrl.pyaw = Math.PI;
  ctrl.camYaw = 0; // Looking straight along -Z into the marble bank lobby!
  ctrl.camPitch = 0.12;

  ctrl.world.playerRig.root.visible = true;
  ctrl.world.danteRig.root.visible = true;
  ctrl.world.viktorRig.root.visible = true;
  ctrl.world.danteRig.root.position.set(-2.1, 0, 7.6);
  ctrl.world.danteRig.root.rotation.y = Math.PI;
  ctrl.world.viktorRig.root.position.set(2.1, 0, 7.6);
  ctrl.world.viktorRig.root.rotation.y = Math.PI;

  ctrl._setControlsMode('foot');
  updateLootHud(ctrl);

  ctrl._speakAndSub(
    'Tu',
    'FERMI TUTTI! QUESTA È UNA RAPINA! Poliziotti della banca, giù le armi e mani in alto!',
    '#f59e0b',
    5.2
  );
  ctrl._setObjective(
    'ATTO 2 • INTIMIDISCI LE GUARDIE DELLA BANCA',
    'Avvicinati ai 2 poliziotti nell\'atrio e premi USA (o spara un colpo) per farli arrendere (0/2).'
  );
}

export function updateBankLobbyHeist(ctrl, dt) {
  ctrl._moveOnFoot(dt);

  // Smoothly swing basement security door open when unlocked
  if (ctrl.world.vaultAccessDoor.open && ctrl.world.vaultAccessDoor.angle < 1.65) {
    ctrl.world.vaultAccessDoor.angle = Math.min(1.65, ctrl.world.vaultAccessDoor.angle + dt * 2.4);
    ctrl.world.vaultAccessDoor.pivot.rotation.y = -ctrl.world.vaultAccessDoor.angle;
  }

  // Animate bank guards (kneeling & raising arms when intimidated)
  for (const g of ctrl.world.bankGuards) {
    if (g.intimidated) {
      g.kneelProgress = Math.min(1, g.kneelProgress + dt * 3.2);
      g.rig.root.position.y = -0.45 * g.kneelProgress;
      if (g.rig.leftArm) g.rig.leftArm.rotation.x = -2.6 * g.kneelProgress;
      if (g.rig.rightArm) g.rig.rightArm.rotation.x = -2.6 * g.kneelProgress;
    } else {
      g.rig.animate(dt, 0, false, false, false);
    }
  }
  ctrl.world.danteRig.animate(dt, 0, false, false, false);
  ctrl.world.viktorRig.animate(dt, 0, false, false, false);

  if (ctrl._lootDeltaTimer > 0) {
    ctrl._lootDeltaTimer -= dt;
    if (ctrl._lootDeltaTimer <= 0) {
      const deltaEl = document.getElementById('prologue-loot-delta');
      if (deltaEl) deltaEl.style.opacity = '0';
    }
  }

  // Contextual beacons & prompts per lobby substage
  if (ctrl.lobbyStage === 'intimidate') {
    const nextGuard = ctrl.world.bankGuards.find(g => !g.intimidated);
    if (nextGuard) {
      ctrl.world.objectiveBeacon.visible = true;
      ctrl.world.objectiveBeacon.position.set(nextGuard.x, 0.2, nextGuard.z);
      const d = Math.hypot(ctrl.px - nextGuard.x, ctrl.pz - nextGuard.z);
      ctrl._setProloguePrompt(d < 5.6 ? 'Premi USA o SPARA — Intimidisci il poliziotto!' : 'Avvicinati ai poliziotti della banca');
    }
  } else if (ctrl.lobbyStage === 'marked_cash') {
    let closest = null;
    let bestD = Infinity;
    for (const mn of ctrl.world.markedNotes) {
      if (mn.collected) continue;
      const d = Math.hypot(ctrl.px - mn.x, ctrl.pz - mn.z);
      if (d < bestD) { bestD = d; closest = mn; }
    }
    if (closest) {
      ctrl.world.objectiveBeacon.visible = true;
      ctrl.world.objectiveBeacon.position.set(closest.x, 0.2, closest.z);
      ctrl._setProloguePrompt(bestD < 3.6 ? `USA — Prendi banconote segnate (+€${closest.value})` : 'Vai alle casse per le banconote segnate');
    }
  } else if (ctrl.lobbyStage === 'open_door') {
    ctrl.world.objectiveBeacon.visible = true;
    ctrl.world.objectiveBeacon.position.set(0, 0.2, -3.4);
    const dDoor = Math.hypot(ctrl.px, ctrl.pz - (-3.4));
    ctrl._setProloguePrompt(dDoor < 3.6 ? 'USA — Apri la porta e scendi al caveau' : 'Raggiungi la porta blindata in fondo all\'atrio');
  }
}

export function handleBankLobbyInteract(ctrl, fromWarningShot = false) {
  if (ctrl.lobbyStage === 'intimidate') {
    let changed = false;
    for (const g of ctrl.world.bankGuards) {
      if (g.intimidated) continue;
      const d = Math.hypot(ctrl.px - g.x, ctrl.pz - g.z);
      if (d < (fromWarningShot ? 12.0 : 5.8)) {
        g.intimidated = true;
        changed = true;
        ctrl.game.sound?.playCash?.();
        if (!fromWarningShot) break;
      }
    }
    if (!changed) return;
    const done = ctrl.world.bankGuards.filter(g => g.intimidated).length;
    if (done < ctrl.world.bankGuards.length) {
      ctrl._speakAndSub('Guardia Banca', 'Fermo, non sparare! Metto giù la pistola!', '#38bdf8', 3.2);
      ctrl._setObjective(
        'ATTO 2 • INTIMIDISCI LE GUARDIE DELLA BANCA',
        `Poliziotti intimiditi (${done}/2): intimidisci l'ultima guardia nell'atrio!`
      );
    } else {
      ctrl.lobbyStage = 'marked_cash';
      ctrl._speakAndSub(
        'Victor',
        'Perfetto, le guardie sono a terra! Svuota subito le casse: prendi tutte le banconote segnate dagli sportelli!',
        '#f59e0b',
        4.6
      );
      ctrl._setObjective(
        'ATTO 2 • BANCONOTE SEGNATE ALLE CASSE',
        'Raccogli le 6 mazzette di banconote segnate sui banconi delle casse (0/6).'
      );
    }
    return;
  }

  if (ctrl.lobbyStage === 'marked_cash' && !fromWarningShot) {
    let closest = null;
    let bestD = 3.8;
    for (const mn of ctrl.world.markedNotes) {
      if (mn.collected) continue;
      const d = Math.hypot(ctrl.px - mn.x, ctrl.pz - mn.z);
      if (d < bestD) { bestD = d; closest = mn; }
    }
    if (!closest) return;
    closest.collected = true;
    closest.grp.visible = false;
    ctrl.markedCollected++;
    ctrl.markedCash += closest.value;
    ctrl.totalLootEuro += closest.value;
    ctrl.game.sound?.playCash?.();
    updateLootHud(ctrl, closest.value);

    const totalMarked = ctrl.world.markedNotes.length;
    if (ctrl.markedCollected >= totalMarked) {
      ctrl.lobbyStage = 'open_door';
      ctrl._speakAndSub(
        'Dante',
        'Casse ripulite! Ora apri quella porta blindata in fondo all\'atrio e scendiamo verso il caveau!',
        '#f59e0b',
        4.4
      );
      ctrl._setObjective(
        'ATTO 2 • SCENDI AL CAVEAU',
        'Apri la porta di sicurezza con USA e scendi verso il portellone del caveau.'
      );
    } else {
      ctrl._setObjective(
        'ATTO 2 • BANCONOTE SEGNATE ALLE CASSE',
        `Raccogli le banconote segnate dagli sportelli (${ctrl.markedCollected}/${totalMarked}).`
      );
    }
    return;
  }

  if (ctrl.lobbyStage === 'open_door' && !fromWarningShot) {
    const dDoor = Math.hypot(ctrl.px, ctrl.pz - (-3.4));
    if (dDoor < 3.8) {
      ctrl.world.vaultAccessDoor.open = true;
      ctrl.world.vaultAccessDoor.led.material.color.setHex(0x22c55e);
      ctrl.game.sound?.playCash?.();
      enterVaultBombLootPhase(ctrl);
    }
  }
}

export function enterVaultBombLootPhase(ctrl) {
  ctrl.phase = 'vault_bomb_loot';
  ctrl.phaseTime = 0;

  // Move Victor & Dante down into the vault corridor behind the player
  ctrl.world.danteRig.root.position.set(-2.2, 0, -5.8);
  ctrl.world.danteRig.root.rotation.y = Math.PI;
  ctrl.world.viktorRig.root.position.set(2.2, 0, -5.8);
  ctrl.world.viktorRig.root.rotation.y = Math.PI;

  ctrl._speakAndSub(
    'Victor',
    'Eccoci davanti al caveau blindato! Piazza la bomba sul portellone con USA e facciamolo saltare!',
    '#f59e0b',
    4.6
  );
  ctrl._setObjective(
    'ATTO 3 • PIAZZA LA BOMBA SUL CAVEAU',
    'Avvicinati al portellone circolare del caveau e premi USA per piazzare la carica esplosiva.'
  );
  updateLootHud(ctrl);
}

export function updateVaultBombLoot(ctrl, dt) {
  ctrl._moveOnFoot(dt);

  // Continue swinging access door open
  if (ctrl.world.vaultAccessDoor.open && ctrl.world.vaultAccessDoor.angle < 1.65) {
    ctrl.world.vaultAccessDoor.angle = Math.min(1.65, ctrl.world.vaultAccessDoor.angle + dt * 2.4);
    ctrl.world.vaultAccessDoor.pivot.rotation.y = -ctrl.world.vaultAccessDoor.angle;
  }

  // Vault door explosion animation
  if (ctrl.blastTimer > 0) {
    ctrl.blastTimer -= dt;
    ctrl.world.blastFlash.visible = ctrl.blastTimer > 0.15;
    ctrl.world.blastFlash.scale.setScalar(1 + (0.45 - ctrl.blastTimer) * 4.2);
  } else {
    ctrl.world.blastFlash.visible = false;
  }
  if (ctrl.vaultBlown && ctrl.vaultAngle < 2.15) {
    ctrl.vaultAngle = Math.min(2.15, ctrl.vaultAngle + dt * 2.1);
    ctrl.world.vaultDoorPivot.rotation.y = -ctrl.vaultAngle;
  }

  // Flashing silent alarm once >= 100 stacks are reached
  if (ctrl.alarmActive) {
    ctrl.world.alarmBeacon.visible = Math.floor(ctrl.phaseTime * 8) % 2 === 0;
  }

  if (ctrl._lootDeltaTimer > 0) {
    ctrl._lootDeltaTimer -= dt;
    if (ctrl._lootDeltaTimer <= 0) {
      const deltaEl = document.getElementById('prologue-loot-delta');
      if (deltaEl) deltaEl.style.opacity = '0';
    }
  }

  ctrl.world.danteRig.animate(dt, 0, false, false, false);
  ctrl.world.viktorRig.animate(dt, 0, false, false, false);

  if (!ctrl.vaultBlown) {
    ctrl.world.objectiveBeacon.visible = true;
    ctrl.world.objectiveBeacon.position.set(0, 0.2, -7.2);
    const dVault = Math.hypot(ctrl.px, ctrl.pz - (-8.0));
    ctrl._setProloguePrompt(dVault < 3.8 ? 'USA — Piazza la bomba e fai esplodere il caveau!' : 'Avvicinati al portellone del caveau');
    return;
  }

  // Find closest uncollected cash stack inside the vault
  let closest = null;
  let bestD = Infinity;
  for (const st of ctrl.world.vaultStacks) {
    if (st.collected) continue;
    const d = Math.hypot(ctrl.px - st.x, ctrl.pz - st.z);
    if (d < bestD) { bestD = d; closest = st; }
  }

  if (ctrl.stacksCollected < 100 && closest) {
    ctrl.world.objectiveBeacon.visible = true;
    ctrl.world.objectiveBeacon.position.set(closest.x, 0.2, closest.z);
    if (bestD < 3.4) {
      ctrl._setProloguePrompt(`USA — Prendi mazzetta (+€${closest.value}) • ${ctrl.stacksCollected}/100+`);
    } else {
      ctrl._setProloguePrompt(`Avvicinati ai tavoli del caveau (${ctrl.stacksCollected}/100+ mazzette)`);
    }
  } else {
    // 100+ stacks reached! Player can keep looting extra stacks OR walk out the front bank entrance!
    ctrl.world.objectiveBeacon.visible = true;
    ctrl.world.objectiveBeacon.position.set(0, 0.2, 10.6);
    if (closest && bestD < 3.0) {
      ctrl._setProloguePrompt(`USA — Mazzetta extra (+€${closest.value}) oppure esci in strada!`);
    } else {
      ctrl._setProloguePrompt('Esci dall\'ingresso della Banca nella neve!');
    }
    if (ctrl.pz >= 10.6) {
      ctrl._enterShootoutPhase();
      updateLootHud(ctrl);
    }
  }
}

export function handleVaultBombLootInteract(ctrl) {
  if (!ctrl.vaultBlown) {
    const dVault = Math.hypot(ctrl.px, ctrl.pz - (-8.0));
    if (dVault < 3.9) {
      ctrl.vaultBlown = true;
      ctrl.blastTimer = 0.48;
      ctrl.world.blastFlash.position.set(0, 1.7, -7.7);
      ctrl.world.blastFlash.visible = true;
      ctrl.game.sound?.playCrash?.(1.0);
      ctrl.game.triggerCameraShake?.(0.7, 0.55);
      ctrl._speakAndSub(
        'Dante',
        'BOOOOM! Il caveau è spalancato! Niente fretta, svuota i tavoli una mazzetta alla volta: dobbiamo prenderne almeno 100!',
        '#f59e0b',
        5.5
      );
      ctrl._setObjective(
        'ATTO 3 • SACCHEGGIA IL CAVEAU (+100 MAZZETTE)',
        'Premi USA vicino ai tavoli per raccogliere le mazzette (€100–€1.000 cad., senza limite di tempo): 0/100+.'
      );
    }
    return;
  }

  // Grab ONE individual cash stack at a time (strictly €100–€1,000, no timer!)
  let closest = null;
  let bestD = 3.5;
  for (const st of ctrl.world.vaultStacks) {
    if (st.collected) continue;
    const d = Math.hypot(ctrl.px - st.x, ctrl.pz - st.z);
    if (d < bestD) { bestD = d; closest = st; }
  }
  if (!closest) return;

  closest.collected = true;
  closest.grp.visible = false;
  ctrl.stacksCollected++;
  ctrl.totalLootEuro += closest.value;
  ctrl.game.sound?.playCash?.();
  updateLootHud(ctrl, closest.value);

  const fmt = Math.round(ctrl.totalLootEuro).toLocaleString('it-IT');
  if (ctrl.stacksCollected === 25) {
    ctrl._speakAndSub('Victor', `25 mazzette prese, siamo già a €${fmt}! Continua così!`, '#22c55e', 3.4);
  } else if (ctrl.stacksCollected === 50) {
    ctrl._speakAndSub('Dante', `Metà lavoro fatto: 50 mazzette e €${fmt} nei borsoni!`, '#f59e0b', 3.5);
  } else if (ctrl.stacksCollected === 75) {
    ctrl._speakAndSub('Victor', `75 mazzette! €${fmt} in contanti, ancora 25 e usciamo!`, '#22c55e', 3.5);
  } else if (ctrl.stacksCollected === 100) {
    ctrl.alarmActive = true;
    ctrl._speakAndSub(
      'Dante',
      `100 MAZZETTE PRESE — €${fmt}! L'allarme silenzioso è appena scattato! Puoi prendere ancora qualche mazzetta o uscire subito in strada!`,
      '#ef4444',
      6.0
    );
    ctrl._setObjective(
      'ATTO 3 • CAVEAU SVUOTATO (100+ MAZZETTE) — ESCI!',
      `Refurtiva attuale: €${fmt}. Esci dall'ingresso della Banca verso la neve (o raccogli le mazzette rimaste)!`
    );
  } else if (ctrl.stacksCollected < 100) {
    ctrl._setObjective(
      'ATTO 3 • SACCHEGGIA IL CAVEAU (+100 MAZZETTE)',
      `Raccogli le mazzette con USA (senza limite di tempo): ${ctrl.stacksCollected}/100+ • Totale: €${fmt}`
    );
  }
}
