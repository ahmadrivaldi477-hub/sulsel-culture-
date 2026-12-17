/* =========================================================
   db.js — PINTU TUNGGAL akses data seluruh situs.

   Cara kerja (ingat analogi perpustakaan):
   - File JSON di data/  = buku asli di rak (tidak pernah diubah).
   - localStorage        = sticky note admin (perubahan tambahan).
   - _all()              = gabungan keduanya saat halaman minta data.
   Semua halaman HANYA memanggil lewat file ini, tidak fetch JSON
   sendiri, supaya aturan (mis. "hanya konten terverifikasi")
   berlaku konsisten di semua halaman.
   ========================================================= */

"use strict";

const Db = {
  /* Daftar "tabel" kita. Satu file JSON = satu tabel. */
  ENTITIES: ["regions", "categories", "sources", "cultures", "heritage", "media", "lontara"],

  /* Tabel yang isinya konten dan punya alur verifikasi. */
  CONTENT_ENTITIES: ["cultures", "heritage", "media"],

  /* Prefiks id per tabel, contoh: entri baru cultures -> "cul-lz3k9a" */
  ID_PREFIX: {
    regions: "reg", categories: "cat", sources: "src",
    cultures: "cul", heritage: "her", media: "med", lontara: "lon",
  },

  /* Kata umum yang diabaikan saat mencari, supaya
     "Apa itu tari Pakarena?" dicari sebagai "tari pakarena". */
  STOPWORDS: [
    "apa", "apakah", "itu", "ini", "adalah", "yang", "yg", "di", "dan",
    "atau", "dengan", "untuk", "dari", "tentang", "bagaimana", "gimana",
    "kenapa", "mengapa", "kapan", "dimana", "di", "mana", "siapa",
    "tolong", "jelaskan", "beritahu", "saya", "kami", "kita", "ada",
    "tidak", "gak", "bukan", "bisa", "mau", "ingin", "sebutkan", "daftar",
  ],

  _base: {},        // isi asli file JSON (cache di memori)
  _loaded: false,
  _initPromise: null,

  /* ---------- 1. MEMUAT DATA (dipanggil sekali per halaman) ---------- */

  /* init() mengembalikan Promise yang SAMA kalau dipanggil berkali-kali,
     jadi file JSON hanya di-fetch satu kali walau banyak script memanggil. */
  init() {
    if (this._loaded) return Promise.resolve(this);
    if (this._initPromise) return this._initPromise;

    this._initPromise = (async () => {
      const jobs = this.ENTITIES.map(async (name) => {
        try {
          /* no-store: selalu ambil salinan terbaru setelah data diedit,
             jadi browser tidak menampilkan JSON lama dari cache. */
          const response = await fetch(`data/${name}.json`, { cache: "no-store" });
          /* File belum ada (mis. tabel fase berikutnya) -> tabel kosong,
             bukan error, supaya situs tetap jalan selama dibangun bertahap. */
          if (!response.ok) {
            console.warn(`data/${name}.json belum ada — tabel "${name}" kosong dulu.`);
            return [name, []];
          }
          return [name, await response.json()];
        } catch (error) {
          console.warn(`Gagal memuat data/${name}.json:`, error.message);
          return [name, []];
        }
      });

      this._base = Object.fromEntries(await Promise.all(jobs));
      this._loaded = true;
      return this;
    })();

    return this._initPromise;
  },

  /* ---------- 2. OVERLAY (sticky note admin di localStorage) ---------- */

  _emptyOverlay() {
    return { changes: {}, deleted: {} };
  },

  _readOverlay() {
    try {
      return JSON.parse(localStorage.getItem(CONFIG.storageKeys.overlay)) || this._emptyOverlay();
    } catch {
      return this._emptyOverlay();
    }
  },

  _writeOverlay(overlay) {
    localStorage.setItem(CONFIG.storageKeys.overlay, JSON.stringify(overlay));
  },

  /* ---------- 3. GABUNGAN: JSON + overlay ---------- */

  /* _all() = seluruh isi tabel setelah digabung perubahan admin. */
  _all(entity) {
    const base = this._base[entity] || [];
    const overlay = this._readOverlay();
    const changed = overlay.changes[entity] || {};
    const deleted = new Set(overlay.deleted[entity] || []);

    const baseIds = new Set(base.map((record) => record.id));

    const records = [];
    for (const record of base) {
      if (deleted.has(record.id)) continue;                 // dihapus admin
      records.push(changed[record.id] || record);           // versi terbaru bila diubah
    }
    for (const [id, record] of Object.entries(changed)) {
      if (!baseIds.has(id) && !deleted.has(id)) records.push(record); // entri baru
    }
    return records;
  },

  /* ---------- 4. ATURAN TAMPIL DI HALAMAN PUBLIK ---------- */

  isDemoMode() {
    return localStorage.getItem(CONFIG.storageKeys.demoMode) !== "off";
  },

  setDemoMode(on) {
    localStorage.setItem(CONFIG.storageKeys.demoMode, on ? "on" : "off");
  },

  /* isPublicVisible() = penentu satu-satunya apakah konten boleh tampil.
     - verified          -> selalu tampil.
     - data contoh       -> tampil HANYA saat Mode Demo aktif
                            (dengan penanda "data contoh" di UI).
     - selain itu        -> tidak tampil di publik. */
  isPublicVisible(record) {
    if (record.status === "verified") return { visible: true, demo: false };
    if (this.isDemoMode() && record.isSample) return { visible: true, demo: true };
    return { visible: false, demo: false };
  },

  /* ---------- 5. BACA DATA (dipakai halaman publik & admin) ---------- */

  /* list() mengembalikan array tabel dengan filter.
     Contoh: Db.list("cultures", { categoryId: "kesenian", regionId: "gowa" })
     Tanpa includeAll, otomatis hanya konten yang boleh tampil di publik. */
  list(entity, filters = {}) {
    let records = this._all(entity);

    if (this.CONTENT_ENTITIES.includes(entity) && !filters.includeAll) {
      records = records.filter((record) => this.isPublicVisible(record).visible);
    }
    if (filters.status) {
      records = records.filter((record) => record.status === filters.status);
    }
    if (filters.categoryId) {
      records = records.filter((record) => record.categoryId === filters.categoryId);
    }
    if (filters.regionId) {
      records = records.filter((record) => (record.regionIds || []).includes(filters.regionId));
    }
    if (filters.type) {
      records = records.filter((record) => record.type === filters.type);
    }
    if (filters.kind) {
      records = records.filter((record) => record.kind === filters.kind);
    }
    if (filters.featured) {
      records = records.filter((record) => record.featured === true);
    }
    return records;
  },

  get(entity, id) {
    return this._all(entity).find((record) => record.id === id) || null;
  },

  getBySlug(entity, slug) {
    return this._all(entity).find((record) => record.slug === slug) || null;
  },

  /* Helper untuk menerjemahkan id relasi menjadi nama tampilan. */
  getRegion(id) { return this.get("regions", id); },
  getCategory(id) { return this.get("categories", id); },
  getSource(id) { return this.get("sources", id); },
  getMedia(id) { return this.get("media", id); },

  regionNames(record) {
    return (record.regionIds || [])
      .map((id) => this.getRegion(id))
      .filter(Boolean)
      .map((region) => region.name);
  },

  categoryLabel(record) {
    const category = record.categoryId ? this.getCategory(record.categoryId) : null;
    return category ? category.name : "";
  },

  /* ---------- 6. PENCARIAN + SKOR RELEVANSI ----------
     Dipakai oleh halaman pencarian lanjutan DAN asisten AI
     (bagian "R" dari RAG: menentukan konteks sebelum bertanya ke AI). */

  /* Versi publik dari _tokenize: potong pertanyaan jadi kata kunci. */
  tokenize(text) {
    return this._tokenize(text);
  },

  search(text, filters = {}) {
    const entities = filters.entity ? [filters.entity] : ["cultures", "heritage", "media"];
    const tokens = this._tokenize(text);
    const results = [];
    if (tokens.length === 0) return results;

    for (const entity of entities) {
      for (const record of this.list(entity, filters)) {
        const score = this._scoreRecord(record, tokens);
        if (score > 0) results.push({ entity, record, score });
      }
    }
    /* Urutkan: skor tertinggi dulu; seri -> alfabetis judul. */
    results.sort((a, b) => b.score - a.score || a.record.title.localeCompare(b.record.title));
    return results;
  },

  _tokenize(text) {
    return String(text || "")
      .toLowerCase()
      .split(/[^a-z0-9à-ÿ]+/i) // potong di tanda baca / spasi
      .filter((token) => token.length >= 2 && !this.STOPWORDS.includes(token));
  },

  /* _scoreRecord() = timbangan relevansi.
     Judul paling berat (5), nama lokal (4), kategori/daerah (3),
     ringkasan (2), isi lengkap (1). Semakin banyak kata kunci
     cocok dan semakin "penting" tempat cocoknya, semakin tinggi skor. */
  _scoreRecord(record, tokens) {
    const title = (record.title || "").toLowerCase();
    const local = (record.localName || "").toLowerCase();
    const summary = (record.summary || "").toLowerCase();
    const content = (record.content || record.caption || "").toLowerCase();
    const regions = this.regionNames(record).join(" ").toLowerCase();
    const category = this.categoryLabel(record).toLowerCase();

    let score = 0;
    for (const token of tokens) {
      if (title.includes(token)) score += 5;
      if (local.includes(token)) score += 4;
      if (category.includes(token)) score += 3;
      if (regions.includes(token)) score += 3;
      if (summary.includes(token)) score += 2;
      if (content.includes(token)) score += 1;
    }
    return score;
  },

  /* ---------- 7. TULIS DATA (dipakai admin saja) ---------- */

  slugify(text) {
    return String(text || "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-") // selain huruf/angka jadi tanda hubung
      .replace(/^-+|-+$/g, "");     // buang tanda hubung di ujung
  },

  /* id unik dari waktu pembuatan (basis 36): praktis tidak bertabrakan. */
  _newId(entity) {
    const prefix = this.ID_PREFIX[entity] || "rec";
    return `${prefix}-${Date.now().toString(36)}`;
  },

  add(entity, data) {
    const id = data.id || this._newId(entity);
    const record = {
      ...data,
      id,
      slug: data.slug || this.slugify(data.title),
      status: data.status || "draft",
      createdAt: new Date().toISOString(),
      createdBy: data.createdBy || "admin",
    };

    const overlay = this._readOverlay();
    overlay.changes[entity] = overlay.changes[entity] || {};
    overlay.changes[entity][id] = record;
    this._writeOverlay(overlay);

    this._logChange(entity, record, "add", `Entri baru "${record.title}"`);
    return record;
  },

  update(entity, id, changes) {
    const current = this.get(entity, id);
    if (!current) return null;

    const next = { ...current, ...changes, id, updatedAt: new Date().toISOString() };

    const overlay = this._readOverlay();
    overlay.changes[entity] = overlay.changes[entity] || {};
    overlay.changes[entity][id] = next;
    this._writeOverlay(overlay);

    this._logChange(entity, next, "update", `Perubahan pada "${next.title || id}"`);
    return next;
  },

  /* setStatus() = pintu khusus alur verifikasi, mencatat
     siapa dan kapan verifikasinya. */
  setStatus(entity, id, status, by) {
    const changes = { status };
    if (status === "verified") {
      changes.verifiedBy = by || "admin";
      changes.verifiedAt = new Date().toISOString();
    }
    return this.update(entity, id, changes);
  },

  remove(entity, id) {
    const current = this.get(entity, id);
    if (!current) return false;

    const overlay = this._readOverlay();
    overlay.deleted[entity] = overlay.deleted[entity] || [];
    overlay.deleted[entity].push(id);
    delete (overlay.changes[entity] || {})[id]; // batal juga kalau pernah diubah
    this._writeOverlay(overlay);

    this._logChange(entity, current, "remove", `Entri dihapus: "${current.title || id}"`);
    return true;
  },

  /* ---------- 8. RIWAYAT PERUBAHAN ---------- */

  _logChange(entity, record, action, detail) {
    const logs = JSON.parse(localStorage.getItem(CONFIG.storageKeys.history) || "[]");
    logs.unshift({
      id: `log-${Date.now().toString(36)}`,
      time: new Date().toISOString(),
      entity,
      recordId: record.id,
      recordTitle: record.title || record.name || record.id,
      action, // add | update | remove | import | ...
      by: "admin",
      detail,
    });
    /* Simpan maksimal 200 catatan supaya localStorage tidak penuh. */
    localStorage.setItem(CONFIG.storageKeys.history, JSON.stringify(logs.slice(0, 200)));
  },

  getHistory() {
    return JSON.parse(localStorage.getItem(CONFIG.storageKeys.history) || "[]");
  },

  clearHistory() {
    localStorage.removeItem(CONFIG.storageKeys.history);
  },

  /* ---------- 9. EKSPOR / IMPOR / RESET ---------- */

  /* exportJson() = foto lengkap seluruh data (gabungan JSON + overlay),
     siap diunduh sebagai file cadangan. */
  exportJson() {
    const data = {};
    for (const entity of this.ENTITIES) data[entity] = this._all(entity);
    return {
      app: CONFIG.siteName,
      exportedAt: new Date().toISOString(),
      data,
    };
  },

  /* importJson() = ganti seluruh sticky note admin dengan data hasil
     ekspor. Rak buku (file JSON) tetap tak tersentuh, jadi keputusan
     ini bisa dibatalkan lewat resetOverlay(). */
  importJson(payload) {
    const data = (payload && payload.data) ? payload.data : payload;
    if (!data || typeof data !== "object") {
      throw new Error("Format file tidak dikenali.");
    }

    const overlay = this._emptyOverlay();
    let count = 0;
    for (const entity of this.ENTITIES) {
      if (!Array.isArray(data[entity])) continue;
      overlay.changes[entity] = {};
      for (const record of data[entity]) {
        if (!record || !record.id) continue;
        overlay.changes[entity][record.id] = record;
        count += 1;
      }
    }
    if (count === 0) throw new Error("Tidak ada data yang cocok di dalam file.");

    this._writeOverlay(overlay);
    this._logChange("all", { id: "-", title: "Impor data" }, "import", `Impor ${count} entri dari file JSON`);
    return count;
  },

  /* resetOverlay() = lepas semua sticky note admin,
     kembali ke isi file JSON murni. */
  resetOverlay() {
    localStorage.removeItem(CONFIG.storageKeys.overlay);
    this._logChange("all", { id: "-", title: "Reset data" }, "reset", "Kembali ke data JSON awal");
  },

  /* ---------- 10. LOG PERTANYAAN AI YANG TIDAK TERJAWAB ----------
     Diisi asisten AI (Fase 6) saat basis data tidak punya jawaban;
     dilihat admin untuk tahu konten apa yang perlu ditambah. */

  logUnanswered(question) {
    const logs = JSON.parse(localStorage.getItem(CONFIG.storageKeys.aiUnanswered) || "[]");
    logs.unshift({
      question,
      time: new Date().toISOString(),
      url: location.pathname.split("/").pop(),
    });
    localStorage.setItem(CONFIG.storageKeys.aiUnanswered, JSON.stringify(logs.slice(0, 200)));
  },

  getUnansweredLogs() {
    return JSON.parse(localStorage.getItem(CONFIG.storageKeys.aiUnanswered) || "[]");
  },

  clearUnansweredLogs() {
    localStorage.removeItem(CONFIG.storageKeys.aiUnanswered);
  },
};
