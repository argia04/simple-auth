// ╔════════════════════════════════════════════════════════════════════════════╗
// ║           SCRIPT PENGUJIAN PERFORMA - SISTEM KONVENSIONAL (USER+PASS)     ║
// ║                     100 Iterasi per Operasi                                ║
// ╠════════════════════════════════════════════════════════════════════════════╣
// ║  Tujuan Script:                                                            ║
// ║  Mengukur waktu respons (response time) operasi registrasi dan login       ║
// ║  pada sistem autentikasi konvensional (username + password) untuk          ║
// ║  analisis performa di Bab 4 skripsi (sebagai sistem pembanding).           ║
// ║                                                                            ║
// ║  Output yang Dihasilkan:                                                   ║
// ║  - Tabel 4.x: Hasil Pengukuran Waktu Respons (n=100)                       ║
// ║  - Tabel 4.y: Hasil Pengujian Konkurensi (100 users)                       ║
// ║  - Tabel 4.z: Estimasi Distribusi Overhead (Network vs Server)             ║
// ║                                                                            ║
// ║  Metrik yang Diukur:                                                       ║
// ║  - Mean (rata-rata)                                                        ║
// ║  - Min                                                                      ║
// ║  - Max                                                                      ║
// ║  - Median                                                                   ║
// ║  - P95                                                                      ║
// ╚════════════════════════════════════════════════════════════════════════════╝

// ============================================================================
// BAGIAN 1: IMPORT DEPENDENCIES
// ============================================================================

const axios = require("axios"); // HTTP client
const fs = require("fs"); // simpan hasil JSON

// ============================================================================
// BAGIAN 2: KONFIGURASI
// ============================================================================

const API_URL = "http://localhost:3001/api";
// GANTI sesuai target kamu (Railway):
// const API_URL = "https://<domain-railway-kamu>.up.railway.app/api";

const ITERATIONS = 100; // n=100 per operasi
const CONCURRENT_USERS = 100; // uji beban 100 user serentak

// ============================================================================
// BAGIAN 3: FUNGSI STATISTIK
// ============================================================================

function stats(arr) {
  const sorted = [...arr].sort((a, b) => a - b);
  const sum = arr.reduce((a, b) => a + b, 0);

  return {
    mean: (sum / arr.length).toFixed(2),
    min: Math.min(...arr).toFixed(2),
    max: Math.max(...arr).toFixed(2),
    median: sorted[Math.floor(sorted.length / 2)].toFixed(2),
    p95: sorted[Math.floor(sorted.length * 0.95)].toFixed(2),
  };
}

// ============================================================================
// BAGIAN 4: HELPER - SETUP USER & UTIL
// ============================================================================

async function setupUser(suffix) {
  const username = `conv_${Date.now()}_${suffix}`;
  const password = "TestPass123!";

  await axios.post(`${API_URL}/register`, { username, password });

  return { username, password };
}

/**
 * pingNetworkBaseline()
 * Mengukur baseline network roundtrip (estimasi) dengan request yang ringan.
 *
 * Prefer: GET /api/ping (kalau ada)
 * Fallback: GET / (root server) -> biasanya ringan (serve static / index).
 *
 * Catatan:
 * - Ini hanya estimasi, tapi cukup untuk membahas “network vs server processing”.
 */
async function pingNetworkBaseline() {
  const times = [];

  for (let i = 0; i < ITERATIONS; i++) {
    const start = performance.now();
    try {
      // prefer endpoint ringan kalau ada
      await axios.get(`${API_URL}/ping`, { timeout: 10000 });
    } catch {
      // fallback ke root
      await axios.get(API_URL.replace(/\/api$/, ""), { timeout: 10000 });
    }
    times.push(performance.now() - start);
    process.stdout.write(`\r  Progress: ${i + 1}/${ITERATIONS}`);
  }

  const r = stats(times);
  console.log(`\n  Mean: ${r.mean} ms | Min: ${r.min} ms | Max: ${r.max} ms`);
  return r;
}

// ============================================================================
// BAGIAN 5: TEST FUNCTIONS (PERF-01 sampai PERF-04)
// ============================================================================

// ╔═══════════════════════════════════════════════════════════════════════════╗
// ║ PERF-01: Registration Total                                               ║
// ╠═══════════════════════════════════════════════════════════════════════════╣
// ║ MENGUKUR: Waktu total proses registrasi (client → server → client)         ║
// ║ OPERASI: POST /api/register { username, password }                         ║
// ║ CATATAN: Termasuk network + proses server (hash password, simpan user)     ║
// ╚═══════════════════════════════════════════════════════════════════════════╝
async function testRegistration() {
  console.log("\n[PERF-01] Registration Total");

  const times = [];

  for (let i = 0; i < ITERATIONS; i++) {
    const username = `reg_${Date.now()}_${i}`;
    const password = "TestPass123!";

    const start = performance.now();
    await axios.post(`${API_URL}/register`, { username, password });
    times.push(performance.now() - start);

    process.stdout.write(`\r  Progress: ${i + 1}/${ITERATIONS}`);
  }

  const r = stats(times);
  console.log(`\n  Mean: ${r.mean} ms | Min: ${r.min} ms | Max: ${r.max} ms`);
  return r;
}

// ╔═══════════════════════════════════════════════════════════════════════════╗
// ║ PERF-02: Login (Server Authentication)                                    ║
// ╠═══════════════════════════════════════════════════════════════════════════╣
// ║ MENGUKUR: Waktu proses login (client → server → client)                    ║
// ║ OPERASI: POST /api/login { username, password }                            ║
// ║ CATATAN: Termasuk network + verifikasi password di server                  ║
// ╚═══════════════════════════════════════════════════════════════════════════╝
async function testLogin() {
  console.log("\n[PERF-02] Login Total");

  const user = await setupUser("login"); // setup sekali
  const times = [];

  for (let i = 0; i < ITERATIONS; i++) {
    const start = performance.now();
    await axios.post(`${API_URL}/login`, {
      username: user.username,
      password: user.password,
    });
    times.push(performance.now() - start);

    process.stdout.write(`\r  Progress: ${i + 1}/${ITERATIONS}`);
  }

  const r = stats(times);
  console.log(`\n  Mean: ${r.mean} ms | Min: ${r.min} ms | Max: ${r.max} ms`);
  return r;
}

// ╔═══════════════════════════════════════════════════════════════════════════╗
// ║ PERF-03: Complete Flow (Register + Login)                                 ║
// ╠═══════════════════════════════════════════════════════════════════════════╣
// ║ MENGUKUR: Waktu total perspektif user untuk “daftar lalu login”            ║
// ║ OPERASI: 1) POST /register  2) POST /login                                 ║
// ║ CATATAN: Ini end-to-end minimal (tanpa ZKP/TOTP)                            ║
// ╚═══════════════════════════════════════════════════════════════════════════╝
async function testCompleteFlow() {
  console.log("\n[PERF-03] Complete Flow (register + login)");

  const times = [];

  for (let i = 0; i < ITERATIONS; i++) {
    const username = `flow_${Date.now()}_${i}`;
    const password = "TestPass123!";

    const start = performance.now();

    await axios.post(`${API_URL}/register`, { username, password });
    await axios.post(`${API_URL}/login`, { username, password });

    times.push(performance.now() - start);
    process.stdout.write(`\r  Progress: ${i + 1}/${ITERATIONS}`);
  }

  const r = stats(times);
  console.log(`\n  Mean: ${r.mean} ms | Min: ${r.min} ms | Max: ${r.max} ms`);
  return r;
}

// ╔═══════════════════════════════════════════════════════════════════════════╗
// ║ PERF-04: Concurrent Login (100 Users Simultaneously)                      ║
// ╠═══════════════════════════════════════════════════════════════════════════╣
// ║ MENGUKUR: Performa server saat banyak user login bersamaan                 ║
// ║ SKENARIO:                                                                  ║
// ║ 1) Setup 100 user                                                         ║
// ║ 2) Login paralel (Promise.all)                                            ║
// ║ 3) Statistik response time per request                                    ║
// ╚═══════════════════════════════════════════════════════════════════════════╝
async function testConcurrentLogin() {
  console.log("\n[PERF-04] Concurrent Login (100 users simultaneously)");
  console.log(`  Setting up ${CONCURRENT_USERS} users...`);

  const users = [];
  for (let i = 0; i < CONCURRENT_USERS; i++) {
    users.push(await setupUser(`con_${i}`));
    process.stdout.write(`\r  Setup: ${i + 1}/${CONCURRENT_USERS}`);
  }

  console.log("\n  Running concurrent login...\n");

  const promises = users.map(async (user, index) => {
    const requestStart = performance.now();
    try {
      const res = await axios.post(`${API_URL}/login`, {
        username: user.username,
        password: user.password,
      });

      const requestTime = performance.now() - requestStart;

      return {
        user: index + 1,
        success: !!res.data?.success,
        responseTime: requestTime,
      };
    } catch (error) {
      const requestTime = performance.now() - requestStart;
      return {
        user: index + 1,
        success: false,
        responseTime: requestTime,
        error: error.message,
      };
    }
  });

  const results = await Promise.all(promises);

  const responseTimes = results.map((r) => r.responseTime);
  const successCount = results.filter((r) => r.success).length;

  const r = stats(responseTimes);

  console.log("  ─────────────────────────────────────────────────");
  console.log(`  Total Users:         ${CONCURRENT_USERS}`);
  console.log(`  Success Rate:        ${successCount}/${CONCURRENT_USERS}`);
  console.log("  ─────────────────────────────────────────────────");
  console.log(`  Avg Response Time:   ${r.mean} ms`);
  console.log(`  Min Response Time:   ${r.min} ms`);
  console.log(`  Max Response Time:   ${r.max} ms`);
  console.log(`  Median:              ${r.median} ms`);
  console.log(`  95th Percentile:     ${r.p95} ms`);
  console.log("  ─────────────────────────────────────────────────");

  return {
    totalUsers: CONCURRENT_USERS,
    success: successCount,
    failed: CONCURRENT_USERS - successCount,
    responseTime: r,
  };
}

// ============================================================================
// BAGIAN 6: ESTIMASI OVERHEAD (NETWORK vs SERVER)
// ============================================================================

/**
 * calculateOverhead(results)
 *
 * Karena sistem konvensional tidak punya komputasi client-side signifikan
 * (dibanding modPow/ZKP), maka:
 * - Client computation ≈ 0 ms (diabaikan)
 * - Total Login = Network + Server verification
 * - Network diestimasi dari ping baseline
 * - Server computation ≈ max(0, loginMean - networkMean)
 */
function calculateOverhead(results) {
  console.log("\n[OVERHEAD] Estimasi Network vs Server Processing");

  const networkRoundtrip = parseFloat(results.networkBaseline.mean);
  const loginTotal = parseFloat(results.login.mean);

  const serverComputation = Math.max(0, loginTotal - networkRoundtrip);

  const total = networkRoundtrip + serverComputation;
  const networkPercent =
    total > 0 ? ((networkRoundtrip / total) * 100).toFixed(1) : "0.0";
  const serverPercent =
    total > 0 ? ((serverComputation / total) * 100).toFixed(1) : "0.0";

  console.log("  ─────────────────────────────────────────────────");
  console.log(
    `  Network (baseline):  ${networkRoundtrip.toFixed(
      2
    )} ms (${networkPercent}%)`
  );
  console.log(
    `  Server (estimated):  ${serverComputation.toFixed(
      2
    )} ms (${serverPercent}%)`
  );
  console.log("  ─────────────────────────────────────────────────");
  console.log(`  Total (login mean):  ${loginTotal.toFixed(2)} ms`);
  console.log("  ─────────────────────────────────────────────────");

  return {
    network: { total: networkRoundtrip.toFixed(2), percent: networkPercent },
    server: { total: serverComputation.toFixed(2), percent: serverPercent },
    grandTotal: loginTotal.toFixed(2),
  };
}

// ============================================================================
// BAGIAN 7: MAIN FUNCTION
// ============================================================================

async function main() {
  console.log("═".repeat(60));
  console.log("  PERFORMANCE TESTING - CONVENTIONAL AUTH (USER+PASS)");
  console.log("═".repeat(60));
  console.log(`  Target: ${API_URL}`);
  console.log(`  Iterations per test: ${ITERATIONS}`);
  console.log(`  Concurrent Users: ${CONCURRENT_USERS}`);
  console.log("═".repeat(60));

  const results = {
    registration: await testRegistration(), // PERF-01
    login: await testLogin(), // PERF-02
    completeFlow: await testCompleteFlow(), // PERF-03
    concurrent: await testConcurrentLogin(), // PERF-04
    networkBaseline: await pingNetworkBaseline(), // baseline estimasi network
  };

  const overhead = calculateOverhead(results);

  // ==========================
  // SUMMARY - Format tabel
  // ==========================
  console.log("\n" + "═".repeat(60));
  console.log("  SUMMARY");
  console.log("═".repeat(60));

  // TABEL 4.x: Waktu respons (n=100)
  console.log(
    "\n  [Tabel 4.x] Hasil Pengukuran Waktu Respons (n=100) - Konvensional"
  );
  console.log("  ─────────────────────────────────────────────────");
  console.log(
    `  | Operasi              | Mean (ms) | Min    | Max    | Median | P95    |`
  );
  console.log(
    `  |----------------------|-----------|--------|--------|--------|--------|`
  );
  console.log(
    `  | Registration total   | ${results.registration.mean.padStart(
      9
    )} | ${results.registration.min.padStart(
      6
    )} | ${results.registration.max.padStart(
      6
    )} | ${results.registration.median.padStart(
      6
    )} | ${results.registration.p95.padStart(6)} |`
  );
  console.log(
    `  | Login total          | ${results.login.mean.padStart(
      9
    )} | ${results.login.min.padStart(6)} | ${results.login.max.padStart(
      6
    )} | ${results.login.median.padStart(6)} | ${results.login.p95.padStart(
      6
    )} |`
  );
  console.log(
    `  | Complete flow        | ${results.completeFlow.mean.padStart(
      9
    )} | ${results.completeFlow.min.padStart(
      6
    )} | ${results.completeFlow.max.padStart(
      6
    )} | ${results.completeFlow.median.padStart(
      6
    )} | ${results.completeFlow.p95.padStart(6)} |`
  );
  console.log(
    `  | Network baseline     | ${results.networkBaseline.mean.padStart(
      9
    )} | ${results.networkBaseline.min.padStart(
      6
    )} | ${results.networkBaseline.max.padStart(
      6
    )} | ${results.networkBaseline.median.padStart(
      6
    )} | ${results.networkBaseline.p95.padStart(6)} |`
  );
  console.log("  ─────────────────────────────────────────────────");

  // TABEL 4.y: Konkurensi (100 users)
  console.log(
    "\n  [Tabel 4.y] Hasil Pengujian Konkurensi (100 users) - Konvensional"
  );
  console.log("  ─────────────────────────────────────────────────");
  console.log(`  | Metrik               | Hasil                    |`);
  console.log(`  |----------------------|--------------------------|`);
  console.log(
    `  | Success Rate         | ${results.concurrent.success}/${results.concurrent.totalUsers}                    |`
  );
  console.log(
    `  | Avg Response Time    | ${results.concurrent.responseTime.mean} ms                 |`
  );
  console.log(
    `  | Min Response Time    | ${results.concurrent.responseTime.min} ms                 |`
  );
  console.log(
    `  | Max Response Time    | ${results.concurrent.responseTime.max} ms                 |`
  );
  console.log(
    `  | Median               | ${results.concurrent.responseTime.median} ms                 |`
  );
  console.log(
    `  | P95                  | ${results.concurrent.responseTime.p95} ms                 |`
  );
  console.log("  ─────────────────────────────────────────────────");

  // TABEL 4.z: Overhead
  console.log(
    "\n  [Tabel 4.z] Estimasi Distribusi Overhead (Network vs Server)"
  );
  console.log("  ─────────────────────────────────────────────────");
  console.log(`  | Komponen             | Waktu (ms) | Persentase |`);
  console.log(`  |----------------------|------------|------------|`);
  console.log(
    `  | Network              | ${overhead.network.total.padStart(
      10
    )} | ${overhead.network.percent.padStart(9)}% |`
  );
  console.log(
    `  | Server               | ${overhead.server.total.padStart(
      10
    )} | ${overhead.server.percent.padStart(9)}% |`
  );
  console.log(
    `  | Total (Login Mean)   | ${overhead.grandTotal.padStart(
      10
    )} |      100%  |`
  );
  console.log("  ─────────────────────────────────────────────────");

  console.log("\n" + "═".repeat(60));

  // ==========================
  // Simpan JSON
  // ==========================
  const outputData = {
    date: new Date().toISOString(),
    config: {
      apiUrl: API_URL,
      iterations: ITERATIONS,
      concurrentUsers: CONCURRENT_USERS,
    },
    results: {
      responseTimeTable: {
        registration: results.registration,
        login: results.login,
        completeFlow: results.completeFlow,
        networkBaseline: results.networkBaseline,
      },
      concurrencyTable: {
        successRate: `${results.concurrent.success}/${results.concurrent.totalUsers}`,
        responseTime: results.concurrent.responseTime,
      },
      overheadTable: overhead,
    },
  };

  fs.writeFileSync(
    "performance-results-conventional.json",
    JSON.stringify(outputData, null, 2)
  );
  console.log("\n✓ Results saved to performance-results-conventional.json");
}

main().catch(console.error);
