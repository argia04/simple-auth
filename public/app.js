const regUsername = document.getElementById("regUsername");
const regPassword = document.getElementById("regPassword");
const btnRegister = document.getElementById("btnRegister");
const regResult = document.getElementById("regResult");

const loginUsername = document.getElementById("loginUsername");
const loginPassword = document.getElementById("loginPassword");
const btnLogin = document.getElementById("btnLogin");
const loginResult = document.getElementById("loginResult");

const statusBox = document.getElementById("statusBox");
const btnLogout = document.getElementById("btnLogout");

let loggedInUser = null;

function showResult(el, ok, msg) {
  el.className = "result " + (ok ? "ok" : "err");
  el.textContent = msg;
}

function setStatus() {
  if (loggedInUser) {
    statusBox.className = "status";
    statusBox.textContent = `Login sebagai: ${loggedInUser}`;
  } else {
    statusBox.className = "status muted";
    statusBox.textContent = "Belum login.";
  }
}

btnRegister.addEventListener("click", async () => {
  showResult(regResult, true, "Memproses...");
  try {
    const res = await fetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: regUsername.value.trim(),
        password: regPassword.value,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Registrasi gagal");
    showResult(regResult, true, data.message || "Registrasi berhasil");
  } catch (e) {
    showResult(regResult, false, e.message);
  }
});

btnLogin.addEventListener("click", async () => {
  showResult(loginResult, true, "Memproses...");
  try {
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: loginUsername.value.trim(),
        password: loginPassword.value,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Login gagal");

    loggedInUser = data.user?.username || loginUsername.value.trim();
    showResult(loginResult, true, data.message || "Login berhasil");
    setStatus();
  } catch (e) {
    loggedInUser = null;
    setStatus();
    showResult(loginResult, false, e.message);
  }
});

btnLogout.addEventListener("click", () => {
  loggedInUser = null;
  setStatus();
  showResult(loginResult, true, "Logout (UI saja).");
});

setStatus();
