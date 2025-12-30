// ╔════════════════════════════════════════════════════════════════════════════╗
// ║     SCRIPT PENGUJIAN KEAMANAN - REPLAY ATTACK (SISTEM KONVENSIONAL)       ║
// ║                     100 Iterasi per Skenario                               ║
// ╠════════════════════════════════════════════════════════════════════════════╣
// ║  Referensi Standar:                                                        ║
// ║  - OWASP Testing Guide v4.2 (Web Security Testing)                         ║
// ║  - NIST SP 800-63B (Digital Identity Guidelines - Authentication)          ║
// ║                                                                            ║
// ║  Tujuan Script:                                                            ║
// ║  Menguji apakah sistem login konvensional (username+password)              ║
// ║  memiliki ketahanan terhadap replay attack pada paket autentikasi.         ║
// ║                                                                            ║
// ║  Replay Attack:                                                            ║
// ║  1. Attacker menangkap request login valid (mis. via MITM/sniffing)        ║
// ║  2. Menyimpan request tersebut                                             ║
// ║  3. Mengirim ulang request yang sama untuk memperoleh akses                ║
// ╚════════════════════════════════════════════════════════════════════════════╝

// ============================================================================
// BAGIAN 1: IMPORT DEPENDENCIES
// ============================================================================

const axios = require("axios");
const readline = require("readline");
const fs = require("fs");

// ============================================================================
// BAGIAN 2: KONFIGURASI
// ============================================================================

// GANTI sesuai server konvensional kamu
// Local: "http://localhost:3001/api"
const API_URL = "http://localhost:3001/api";

const ITERATIONS = 100;

// Jika sistem kamu mengeluarkan token (JWT) dari /login, set true
// Kalau tidak ada token, biarkan false (script tetap jalan)
const EXPECT_TOKEN = false;

// Jika ada endpoint protected untuk uji reuse token (opsional)
// Contoh: GET /api/profile atau /api/me
const PROTECTED_ENDPOINT = "/me";

// ============================================================================
// BAGIAN 3: STRUKTUR PENYIMPANAN HASIL TEST
// ============================================================================

const testResults = {
  replaySameLoginPacket: { blocked: 0, passed: 0, errors: 0 },
  replaySameLoginPacketWithDelay: { blocked: 0, passed: 0, errors: 0 },
  replayTokenReuse: { blocked: 0, passed: 0, errors: 0 }, // opsional jika token & protected endpoint ada
};

// ============================================================================
// BAGIAN 4: HELPER FUNCTIONS
// ============================================================================

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function showProgress(current, total, scenarioName) {
  const percent = Math.floor((current / total) * 100);
  const filled = Math.floor(percent / 5);
  const bar = "█".repeat(filled) + "░".repeat(20 - filled);
  process.stdout.write(
    `\r  [${bar}] ${percent}% - ${scenarioName} (${current}/${total})`
  );
}

function resetTestResults() {
  testResults.replaySameLoginPacket = { blocked: 0, passed: 0, errors: 0 };
  testResults.replaySameLoginPacketWithDelay = {
    blocked: 0,
    passed: 0,
    errors: 0,
  };
  testResults.replayTokenReuse = { blocked: 0, passed: 0, errors: 0 };
}

/**
 * setupTestUser() - membuat user uji (registrasi) untuk setiap iterasi
 * Endpoint diasumsikan:
 *   POST /api/register { username, password }
 * Jika sistem konvensional kamu beda, sesuaikan payloadnya.
 */
async function setupTestUser(suffix = "") {
  const username = `test_user_${Date.now()}${suffix}`;
  const password = "SecurePassword123!";

  await axios.post(`${API_URL}/register`, { username, password });
  return { username, password };
}

/**
 * captureLoginPacket() - simulasi attacker "capture" request login valid
 * Endpoint diasumsikan:
 *   POST /api/login { username, password }
 * Return: { packet, firstResponse }
 */
async function captureLoginPacket(userData) {
  const packet = {
    username: userData.username,
    password: userData.password,
  };

  const firstRes = await axios.post(`${API_URL}/login`, packet);
  return { packet, firstResponse: firstRes.data };
}

// ============================================================================
// BAGIAN 5: SKENARIO PENGUJIAN REPLAY ATTACK (KONVENSIONAL)
// ============================================================================

/**
 * SKENARIO 1: Replay paket login yang sama persis
 * - Attacker capture {username,password} (atau request login valid)
 * - Attacker replay request yang sama
 *
 * Expected pada sistem konvensional TANPA nonce/challenge:
 * - Biasanya PASSED (rentan), karena server tidak bisa membedakan replay.
 */
async function testReplaySameLoginPacket(userData, iteration) {
  try {
    const { packet } = await captureLoginPacket(userData);

    // Replay request yang sama persis
    const replayRes = await axios.post(`${API_URL}/login`, packet);

    if (replayRes.data?.success) {
      testResults.replaySameLoginPacket.passed++;
      return {
        iteration,
        status: "PASSED",
        detail: "Replay login accepted (likely VULNERABLE)",
      };
    } else {
      // Jika server menolak karena mekanisme tambahan (rate limit, lockout, dsb)
      testResults.replaySameLoginPacket.blocked++;
      return {
        iteration,
        status: "BLOCKED",
        detail: replayRes.data?.error || "Replay rejected",
      };
    }
  } catch (error) {
    if (error.response) {
      // HTTP 4xx/5xx -> anggap BLOCKED kalau server menolak replay
      if (error.response.status >= 400 && error.response.status < 500) {
        testResults.replaySameLoginPacket.blocked++;
        return {
          iteration,
          status: "BLOCKED",
          detail: error.response.data?.error || `HTTP ${error.response.status}`,
        };
      }
      testResults.replaySameLoginPacket.errors++;
      return {
        iteration,
        status: "ERROR",
        detail: error.response.data?.error || `HTTP ${error.response.status}`,
      };
    }
    testResults.replaySameLoginPacket.errors++;
    return { iteration, status: "ERROR", detail: error.message };
  }
}

/**
 * SKENARIO 2: Replay paket login yang sama dengan delay
 * - Tujuan: memastikan delay kecil tidak “mengubah” hasil replay.
 */
async function testReplaySameLoginPacketWithDelay(userData, iteration) {
  try {
    const { packet } = await captureLoginPacket(userData);

    await sleep(150); // simulasi delay jaringan

    const replayRes = await axios.post(`${API_URL}/login`, packet);

    if (replayRes.data?.success) {
      testResults.replaySameLoginPacketWithDelay.passed++;
      return {
        iteration,
        status: "PASSED",
        detail: "Replay after delay accepted (likely VULNERABLE)",
      };
    } else {
      testResults.replaySameLoginPacketWithDelay.blocked++;
      return {
        iteration,
        status: "BLOCKED",
        detail: replayRes.data?.error || "Replay rejected",
      };
    }
  } catch (error) {
    if (error.response) {
      if (error.response.status >= 400 && error.response.status < 500) {
        testResults.replaySameLoginPacketWithDelay.blocked++;
        return {
          iteration,
          status: "BLOCKED",
          detail: error.response.data?.error || `HTTP ${error.response.status}`,
        };
      }
      testResults.replaySameLoginPacketWithDelay.errors++;
      return {
        iteration,
        status: "ERROR",
        detail: error.response.data?.error || `HTTP ${error.response.status}`,
      };
    }
    testResults.replaySameLoginPacketWithDelay.errors++;
    return { iteration, status: "ERROR", detail: error.message };
  }
}

/**
 * SKENARIO 3 (OPSIONAL): Reuse token (jika sistem mengeluarkan token login)
 * - Login sekali -> dapat token
 * - Gunakan token yang sama berulang kali ke endpoint protected
 *
 * Catatan: ini bukan replay login packet lagi, tetapi "replay credentialed request"
 * (reuse bearer token) yang memang normal pada token berbasis sesi.
 * Masuk akal jika kamu ingin menunjukkan: token reuse bukan replay vulnerability,
 * tapi “expected behavior” dari session/token.
 */
async function testReplayTokenReuse(userData, iteration) {
  if (!EXPECT_TOKEN) {
    // Skipping (anggap blocked=0,passed=0)
    return { iteration, status: "SKIPPED", detail: "EXPECT_TOKEN=false" };
  }

  try {
    const loginRes = await axios.post(`${API_URL}/login`, {
      username: userData.username,
      password: userData.password,
    });

    const token = loginRes.data?.token;
    if (!token) {
      testResults.replayTokenReuse.errors++;
      return {
        iteration,
        status: "ERROR",
        detail: "Token not found in login response",
      };
    }

    // Hit protected endpoint 2x dengan token yang sama
    const headers = { Authorization: `Bearer ${token}` };

    const first = await axios.get(`${API_URL}${PROTECTED_ENDPOINT}`, {
      headers,
    });
    const second = await axios.get(`${API_URL}${PROTECTED_ENDPOINT}`, {
      headers,
    });

    // Jika endpoint protected bisa diakses terus, ini "passed" (expected)
    if (first.status === 200 && second.status === 200) {
      testResults.replayTokenReuse.passed++;
      return {
        iteration,
        status: "PASSED",
        detail: "Token reuse accepted (expected for sessions/JWT)",
      };
    }

    testResults.replayTokenReuse.blocked++;
    return {
      iteration,
      status: "BLOCKED",
      detail: "Protected endpoint rejected token reuse",
    };
  } catch (error) {
    if (error.response) {
      testResults.replayTokenReuse.blocked++;
      return {
        iteration,
        status: "BLOCKED",
        detail: error.response.data?.error || `HTTP ${error.response.status}`,
      };
    }
    testResults.replayTokenReuse.errors++;
    return { iteration, status: "ERROR", detail: error.message };
  }
}

// ============================================================================
// BAGIAN 6: RUNNERS
// ============================================================================

async function runScenario1() {
  console.log(
    "\n┌─────────────────────────────────────────────────────────────────┐"
  );
  console.log(
    "│ Skenario: Replay paket login yang sama persis                   │"
  );
  console.log(
    "│ Pelaku: Adversary Client                                        │"
  );
  console.log(
    "│ Referensi: NIST 800-63B (Replay Resistance)                     │"
  );
  console.log(
    "│ Expected: Umumnya rentan jika tanpa nonce/challenge             │"
  );
  console.log(
    "└─────────────────────────────────────────────────────────────────┘\n"
  );

  for (let i = 1; i <= ITERATIONS; i++) {
    const userData = await setupTestUser(`_s1_${i}`);
    await testReplaySameLoginPacket(userData, i);
    showProgress(i, ITERATIONS, "Replay Same Login Packet");
  }
  console.log("\n");
}

async function runScenario2() {
  console.log(
    "\n┌─────────────────────────────────────────────────────────────────┐"
  );
  console.log(
    "│ Skenario: Replay paket login yang sama dengan delay             │"
  );
  console.log(
    "│ Pelaku: Adversary Client                                        │"
  );
  console.log(
    "│ Referensi: OWASP Testing Guide (Replay Testing)                 │"
  );
  console.log(
    "│ Expected: Umumnya rentan jika tanpa nonce/challenge             │"
  );
  console.log(
    "└─────────────────────────────────────────────────────────────────┘\n"
  );

  for (let i = 1; i <= ITERATIONS; i++) {
    const userData = await setupTestUser(`_s2_${i}`);
    await testReplaySameLoginPacketWithDelay(userData, i);
    showProgress(i, ITERATIONS, "Replay Same Packet + Delay");
  }
  console.log("\n");
}

async function runScenario3() {
  console.log(
    "\n┌─────────────────────────────────────────────────────────────────┐"
  );
  console.log(
    "│ Skenario: Reuse token pada endpoint protected (opsional)        │"
  );
  console.log(
    "│ Pelaku: Adversary Client                                        │"
  );
  console.log(
    "│ Referensi: OWASP Session Management                             │"
  );
  console.log(
    "│ Expected: Token reuse biasanya DIIZINKAN (ini bukan replay login)│"
  );
  console.log(
    "└─────────────────────────────────────────────────────────────────┘\n"
  );

  for (let i = 1; i <= ITERATIONS; i++) {
    const userData = await setupTestUser(`_s3_${i}`);
    await testReplayTokenReuse(userData, i);
    showProgress(i, ITERATIONS, "Token Reuse (Optional)");
  }
  console.log("\n");
}

// ============================================================================
// BAGIAN 7: PRINT RESULTS
// ============================================================================

function printResults(scenariosRun) {
  console.log("\n" + "═".repeat(66));
  console.log(
    "            HASIL PENGUJIAN KEAMANAN - REPLAY ATTACK (KONVENSIONAL)"
  );
  console.log("═".repeat(66) + "\n");

  let totalTests = 0,
    totalBlocked = 0,
    totalPassed = 0,
    totalErrors = 0;

  console.log(
    "┌─────────────────────────────────────┬──────────┬──────────┬──────────────┐"
  );
  console.log(
    "│ Skenario                            │ Iterasi  │ Passed   │ Catatan      │"
  );
  console.log(
    "├─────────────────────────────────────┼──────────┼──────────┼──────────────┤"
  );

  if (scenariosRun.includes(1)) {
    const rate = (
      (testResults.replaySameLoginPacket.passed / ITERATIONS) *
      100
    ).toFixed(0);
    console.log(
      `│ Replay login packet (same)          │   ${ITERATIONS}x    │  ${rate.padStart(
        3
      )}%    │ cenderung lolos │`
    );
    totalTests += ITERATIONS;
    totalBlocked += testResults.replaySameLoginPacket.blocked;
    totalPassed += testResults.replaySameLoginPacket.passed;
    totalErrors += testResults.replaySameLoginPacket.errors;
  }

  if (scenariosRun.includes(2)) {
    const rate = (
      (testResults.replaySameLoginPacketWithDelay.passed / ITERATIONS) *
      100
    ).toFixed(0);
    console.log(
      `│ Replay login packet (+delay)        │   ${ITERATIONS}x    │  ${rate.padStart(
        3
      )}%    │ cenderung lolos │`
    );
    totalTests += ITERATIONS;
    totalBlocked += testResults.replaySameLoginPacketWithDelay.blocked;
    totalPassed += testResults.replaySameLoginPacketWithDelay.passed;
    totalErrors += testResults.replaySameLoginPacketWithDelay.errors;
  }

  if (scenariosRun.includes(3)) {
    const rate = (
      (testResults.replayTokenReuse.passed / ITERATIONS) *
      100
    ).toFixed(0);
    console.log(
      `│ Token reuse (opsional)              │   ${ITERATIONS}x    │  ${rate.padStart(
        3
      )}%    │ expected OK    │`
    );
    totalTests += ITERATIONS;
    totalBlocked += testResults.replayTokenReuse.blocked;
    totalPassed += testResults.replayTokenReuse.passed;
    totalErrors += testResults.replayTokenReuse.errors;
  }

  console.log(
    "└─────────────────────────────────────┴──────────┴──────────┴──────────────┘"
  );

  const passRate =
    totalTests > 0 ? ((totalPassed / totalTests) * 100).toFixed(2) : "0.00";

  console.log("\n" + "─".repeat(66));
  console.log("                         RINGKASAN HASIL");
  console.log("─".repeat(66) + "\n");
  console.log(`  Total Pengujian     : ${totalTests}`);
  console.log(`  Replay Diterima     : ${totalPassed} (${passRate}%)`);
  console.log(`  Replay Ditolak      : ${totalBlocked}`);
  console.log(`  Error               : ${totalErrors}`);

  // Save results
  const outputPath = "./replay-attack-conventional-results.json";
  const jsonResults = {
    testDate: new Date().toISOString(),
    apiUrl: API_URL,
    iterations: ITERATIONS,
    scenariosRun,
    results: testResults,
    summary: {
      totalTests,
      totalPassed,
      totalBlocked,
      totalErrors,
      passRate: parseFloat(passRate),
    },
  };
  fs.writeFileSync(outputPath, JSON.stringify(jsonResults, null, 2));
  console.log(`\nHasil disimpan ke: ${outputPath}\n`);
}

// ============================================================================
// BAGIAN 8: MENU & MAIN
// ============================================================================

function showMenu() {
  console.log(
    "\n╔═════════════════════════════════════════════════════════════════╗"
  );
  console.log(
    "║     PENGUJIAN KEAMANAN - REPLAY ATTACK (KONVENSIONAL)          ║"
  );
  console.log(
    "║                 100 Iterasi per Skenario                        ║"
  );
  console.log(
    "║         Berdasarkan OWASP Testing Guide v4.2 / NIST 800-63B      ║"
  );
  console.log(
    "╚═════════════════════════════════════════════════════════════════╝\n"
  );

  console.log(`Target API: ${API_URL}`);
  console.log("─".repeat(66));
  console.log("\n  PILIH SKENARIO PENGUJIAN:\n");
  console.log(
    "  ┌─────────────────────────────────────────────────────────────┐"
  );
  console.log(
    "  │ [1] Replay login packet (same request)                       │"
  );
  console.log(
    "  │ [2] Replay login packet (+ delay)                            │"
  );
  console.log(
    "  │ [3] Token reuse (opsional, jika ada token+protected endpoint)│"
  );
  console.log(
    "  │ [4] Jalankan SEMUA                                           │"
  );
  console.log(
    "  │ [0] Keluar                                                   │"
  );
  console.log(
    "  └─────────────────────────────────────────────────────────────┘\n"
  );
}

async function main() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const question = (prompt) =>
    new Promise((resolve) => rl.question(prompt, resolve));

  let running = true;
  while (running) {
    showMenu();
    const choice = (await question("  Masukkan pilihan (0-4): ")).trim();
    const scenariosRun = [];

    resetTestResults();

    switch (choice) {
      case "1":
        await runScenario1();
        scenariosRun.push(1);
        printResults(scenariosRun);
        break;
      case "2":
        await runScenario2();
        scenariosRun.push(2);
        printResults(scenariosRun);
        break;
      case "3":
        await runScenario3();
        scenariosRun.push(3);
        printResults(scenariosRun);
        break;
      case "4":
        console.log("\n▶ MENJALANKAN SEMUA SKENARIO...\n");
        await runScenario1();
        scenariosRun.push(1);
        await runScenario2();
        scenariosRun.push(2);
        await runScenario3();
        scenariosRun.push(3);
        printResults(scenariosRun);
        break;
      case "0":
        console.log("\n  Keluar dari program. Terima kasih!\n");
        running = false;
        break;
      default:
        console.log("\n  ⚠ Pilihan tidak valid. Silakan pilih 0-4.\n");
    }

    if (running && choice !== "0") {
      await question("\n  Tekan ENTER untuk kembali ke menu...");
    }
  }

  rl.close();
}

if (require.main === module) {
  main().catch(console.error);
}

module.exports = { main };
