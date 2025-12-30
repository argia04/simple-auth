const express = require("express");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3001;

// In-memory DB (demo)
const users = new Map(); // username -> { salt, hash, createdAt }

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function hashPassword(password, salt) {
  // PBKDF2 sederhana (demo). Untuk produksi: pakai bcrypt/argon2.
  const hash = crypto.pbkdf2Sync(password, salt, 120000, 32, "sha256");
  return hash.toString("hex");
}

app.post("/api/register", (req, res) => {
  const { username, password } = req.body || {};

  if (!username || !password) {
    return res
      .status(400)
      .json({ success: false, error: "Username & password wajib diisi." });
  }
  if (typeof username !== "string" || typeof password !== "string") {
    return res
      .status(400)
      .json({ success: false, error: "Format input tidak valid." });
  }
  if (username.length < 3) {
    return res
      .status(400)
      .json({ success: false, error: "Username minimal 3 karakter." });
  }
  if (password.length < 6) {
    return res
      .status(400)
      .json({ success: false, error: "Password minimal 6 karakter." });
  }
  if (users.has(username)) {
    return res
      .status(409)
      .json({ success: false, error: "Username sudah terdaftar." });
  }

  const salt = crypto.randomBytes(16).toString("hex");
  const hash = hashPassword(password, salt);

  users.set(username, { salt, hash, createdAt: Date.now() });

  return res.json({ success: true, message: "Registrasi berhasil." });
});

app.post("/api/login", (req, res) => {
  const { username, password } = req.body || {};

  if (!username || !password) {
    return res
      .status(400)
      .json({ success: false, error: "Username & password wajib diisi." });
  }

  const user = users.get(username);
  if (!user) {
    return res
      .status(401)
      .json({ success: false, error: "Username atau password salah." });
  }

  const inputHash = hashPassword(password, user.salt);
  const ok = crypto.timingSafeEqual(
    Buffer.from(inputHash, "hex"),
    Buffer.from(user.hash, "hex")
  );

  if (!ok) {
    return res
      .status(401)
      .json({ success: false, error: "Username atau password salah." });
  }

  // Demo: session/token tidak dibuat (biar simpel)
  return res.json({
    success: true,
    message: "Login berhasil.",
    user: { username },
  });
});

// Fallback route (serve index) — pakai REGEX, bukan "*"
app.get(/.*/, (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
