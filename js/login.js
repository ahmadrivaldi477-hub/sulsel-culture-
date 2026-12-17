/* =========================================================
   login.js — Satu formulir masuk untuk pengunjung dan pengelola.
   Formulir hanya berisi email + kata sandi. Pengelola memakai email
   khusus demo, lalu diarahkan ke panel. Sesi pengelola disimpan di
   sessionStorage dan menjadi satu-satunya pintu ke admin.html.

   Catatan: ini LOGIN SIMULASI untuk tugas — kredensialnya terbaca di
   kode, BUKAN sistem autentikasi yang aman untuk situs nyata.
   ========================================================= */
"use strict";

const LoginPage = {
  ADMIN_EMAIL: "admin@sulselculture.id",
  ADMIN_PASS: "sulsel123",

  init() {
    this.wirePublicForm();
    this.wireGoogleBtn();
    this.renderSession();
    const logoutBtn = document.getElementById("logout-btn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", () => {
        UI.logoutPublic();
        sessionStorage.removeItem(CONFIG.storageKeys.adminSession);
        localStorage.removeItem(CONFIG.storageKeys.adminSession);
        location.reload();
      });
    }
  },

  wirePublicForm() {
    const form = document.getElementById("public-form");
    const error = document.getElementById("public-error");
    if (!form) return;

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const email = document.getElementById("public-email").value.trim();
      const password = document.getElementById("public-password").value;

      /* Pengelola dikenali dari email khusus demo + kata sandi benar. */
      if (email.toLowerCase() === this.ADMIN_EMAIL) {
        if (password !== this.ADMIN_PASS) {
          error.textContent = "Email atau kata sandi pengelola salah.";
          error.hidden = false;
          document.getElementById("public-password").focus();
          return;
        }
        error.hidden = true;
        this._saveAdmin();
        location.href = "admin.html#auth";
        return;
      }

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        error.textContent = "Format email tidak valid.";
        error.hidden = false;
        document.getElementById("public-email").focus();
        return;
      }
      if (!password) {
        error.textContent = "Kata sandi wajib diisi.";
        error.hidden = false;
        document.getElementById("public-password").focus();
        return;
      }
      if (password.length < 6) {
        error.textContent = "Kata sandi minimal 6 karakter.";
        error.hidden = false;
        document.getElementById("public-password").focus();
        return;
      }
      error.hidden = true;
      /* Nama tampilan pengunjung diambil otomatis dari bagian sebelum @,
         jadi pengguna tidak perlu mengetik nama lagi. */
      this._savePublic(email.split("@")[0], email);
      location.href = "index.html";
    });
  },

  /* Sesi pengelola hanya berlaku di tab ini (sessionStorage) supaya
     panel tidak terbuka otomatis di kunjungan berikutnya. */
  _saveAdmin() {
    sessionStorage.setItem(CONFIG.storageKeys.adminSession, JSON.stringify({
      user: "Pengelola",
      role: "admin",
      loginAt: new Date().toISOString(),
    }));
    localStorage.removeItem(CONFIG.storageKeys.adminSession);
  },

  wireGoogleBtn() {
    const btn = document.getElementById("btn-google");
    if (!btn) return;
    btn.addEventListener("click", () => {
      /* Simulasi: tampilkan prompt nama/email tanpa server nyata */
      const email = prompt("Masukkan alamat Gmail Anda:");
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
      const name = email.split("@")[0];
      this._savePublic(name, email, "google");
      location.href = "index.html";
    });
  },

  _savePublic(name, email, provider = "email") {
    localStorage.setItem(CONFIG.storageKeys.publicSession, JSON.stringify({
      name, email, provider, role: "publik", loginAt: new Date().toISOString(),
    }));
  },

  renderSession() {
    const account = UI.currentAccount();
    if (!account) return;
    const box = document.getElementById("session-box");
    if (!box) return;
    const isAdmin = account.role === "admin";
    box.hidden = false;
    document.getElementById("session-name").textContent = isAdmin ? "Pengelola" : account.label;
    document.getElementById("session-role").textContent = isAdmin ? "pengelola" : "pengunjung";
  },
};

document.addEventListener("DOMContentLoaded", () => LoginPage.init());
