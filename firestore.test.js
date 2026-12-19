const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_player_1";
const BOB_UID = "bob_player_2";

const [emulatorHost, emulatorPortStr] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085").split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

function validSavePayload(uid, createdDate = new Date(Date.now() - 5000)) {
  return {
    userId: uid,
    calendarMinutes: 0,
    cashEur: 850.0,
    bankBalanceEur: 2500.0,
    reputation: 15,
    health: 100,
    armor: 50,
    wantedLevel: 0,
    weatherState: "SERENO",
    zoneName: "Metropoli Centro",
    posX: 0.0,
    posY: 0.0,
    posZ: 12.0,
    interiorId: "",
    elevatorFloor: 0,
    jobId: "",
    jobSpecialty: "",
    jobDaysLeft: 0,
    jobWarnings: 0,
    onLeaveDays: 0,
    patientsTreated: 0,
    teacherCertified: false,
    medicalCertified: false,
    studentCredits: 0,
    devGamesReleased: 0,
    devSalaryBonus: 0.0,
    ownedWeapons: ["pistol"],
    ammo: { pistol: 48, shotgun: 0, smg: 0 },
    transactions: ["+€2500 Deposito Iniziale"],
    outfitColor: "#1E293B",
    createdAt: createdDate,
    updatedAt: createdDate,
  };
}

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

test("Unauthenticated user cannot read or write profiles or game saves", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).get());
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).collection("saves").doc("primary").get()
  );
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).collection("saves").doc("primary").set(
      validSavePayload(ALICE_UID)
    )
  );
});

test("Authenticated owner can create, update, read, and list own saves with Kotlin-aligned payloads", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const created = new Date(Date.now() - 10000);

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).set({
      userId: ALICE_UID,
      displayName: "Marco Rossi",
      createdAt: created,
      updatedAt: created,
    })
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("saves").doc("primary").set(
      validSavePayload(ALICE_UID, created)
    )
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("saves").doc("primary").update({
      cashEur: 1420.5,
      reputation: 42,
      jobId: "surgeon",
      jobSpecialty: "Chirurgo",
      jobDaysLeft: 30,
      weatherState: "PIOGGIA",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("saves").doc("primary").get()
  );
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("saves").get()
  );
});

test("Cross-user access and shadow-field or immutable-field attacks are denied", async () => {
  const created = new Date(Date.now() - 10000);
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await context.firestore().collection("users").doc(BOB_UID).collection("saves").doc("primary").set(
      validSavePayload(BOB_UID, created)
    );
  });

  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  await assertFails(aliceDb.collection("users").doc(BOB_UID).collection("saves").doc("primary").get());
  await assertFails(aliceDb.collection("users").doc(BOB_UID).collection("saves").get());
  await assertFails(
    aliceDb.collection("users").doc(BOB_UID).collection("saves").doc("primary").update({
      cashEur: 99999,
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Create own save then attempt immutable createdAt change and ghost field injection
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("saves").doc("primary").set(
      validSavePayload(ALICE_UID, created)
    )
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("saves").doc("primary").update({
      createdAt: new Date(Date.now() - 500),
      updatedAt: new Date(Date.now() - 500),
    })
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("saves").doc("secondary").set({
      ...validSavePayload(ALICE_UID, created),
      isAdmin: true,
    })
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("saves").doc("future_ts").set({
      ...validSavePayload(ALICE_UID, new Date(Date.now() + 60000)),
    })
  );
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).collection("saves").doc("bad_weather").set({
      ...validSavePayload(ALICE_UID, created),
      weatherState: "TORNADO",
    })
  );
});
