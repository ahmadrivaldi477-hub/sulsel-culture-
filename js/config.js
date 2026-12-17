/* =========================================================
   config.js — Pengaturan global situs & AI (satu tempat)
   ========================================================= */

"use strict";

const CONFIG = {
  siteName: "Sulsel Culture AI Explorer",
  tagline: "Portal Digital Eksplorasi Budaya Sulawesi Selatan",

  /* ---- Pengaturan Asisten AI ----
     Endpoint & nama model ditulis di sini agar gampang diganti
     tanpa menyentuh file lain.
     PENTING: API key TIDAK ditulis di file ini.
     Cara memasukkan key (Fase 6):
       1) lewat panel "Pengaturan AI" di halaman asisten
          (disimpan di localStorage), atau
       2) lewat file js/config.local.js (otomatis di-gitignore). */
  ai: {
    provider: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    model: "gemini-2.5-flash", // cek nama model terbaru di Google AI Studio
    timeoutMs: 20000,         // batas waktu menunggu jawaban AI
    maxContextEntries: 5,     // jumlah entri teratas yang dikirim sebagai konteks
  },

  /* ---- Nama kunci localStorage ----
     Ditulis satu tempat agar tidak salah ketik saat dipakai
     db.js, admin, dan asisten AI. */
  storageKeys: {
    overlay: "sulsel_overlay",        // perubahan data dari admin
    history: "sulsel_history",        // riwayat perubahan
    demoMode: "sulsel_demo_mode",     // saklar mode demo
    aiSettings: "sulsel_ai_settings", // pengaturan AI (termasuk API key)
    aiUnanswered: "sulsel_ai_unanswered", // log pertanyaan tak terjawab
    adminSession: "sulsel_admin",     // sesi login admin (demo)
    publicSession: "sulsel_public",   // sesi login pengunjung (demo)
    chatSession: "sulsel_chat",      // riwayat chat (sessionStorage)
  },
};
