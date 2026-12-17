/* =========================================================
   admin.js — Panel Admin CMS (Bagian A)
   Isi: dasbor statistik, tabel semua data (cari + filter),
   alur status verifikasi, hapus, riwayat perubahan,
   log pertanyaan AI, ekspor/impor JSON, mode demo.
   Login TIDAK ada di sini: panel hanya terbuka bila sudah
   masuk lewat formulir pengunjung di login.html.
   Formulir tambah/ubah menyusul di Bagian B (admin-form.js).
   ========================================================= */

"use strict";

const Admin = {

  /* Tab panel; type menentukan cara menggambar isinya. */
  TABS: [
    { id: "cultures", label: "Budaya", type: "entity" },
    { id: "heritage", label: "Warisan", type: "entity" },
    { id: "media", label: "Media", type: "entity" },
    { id: "sources", label: "Sumber", type: "entity" },
    { id: "regions", label: "Wilayah", type: "entity" },
    { id: "categories", label: "Kategori", type: "entity" },
    { id: "history", label: "Riwayat", type: "history" },
    { id: "ailog", label: "Log AI", type: "ailog" },
    { id: "tools", label: "Alat", type: "tools" },
  ],

  /* Tabel yang isinya konten dengan alur verifikasi. */
  CONTENT_ENTITIES: ["cultures", "heritage", "media"],

  /* Tombol alur status yang tersedia untuk tiap status. */
  STATUS_ACTIONS: {
    draft: [{ to: "pending", label: "Kirim verifikasi" }],
    pending: [
      { to: "verified", label: "Verifikasi" },
      { to: "rejected", label: "Tolak" },
    ],
    rejected: [{ to: "draft", label: "Jadikan draft" }],
    verified: [{ to: "archived", label: "Arsipkan" }],
    archived: [{ to: "verified", label: "Aktifkan" }],
  },

  MEDIA_TYPE_LABELS: { image: "Foto", video: "Video", audio: "Audio" },

  HERITAGE_KIND_LABELS: {
    "situs-sejarah": "Situs sejarah",
    "situs-prasejarah": "Situs prasejarah",
    "warisan-takbenda": "Warisan takbenda",
    "perkampungan-adat": "Perkampungan adat",
  },

  activeTab: "cultures",
  filters: {},  // pencarian & filter terakhir per tabel
  session: null,
  _noticeTimer: null,

  /* ---------- 1. Inisialisasi ---------- */

  init() {
    const session = this.getSession();

    /* Tanda #auth hanya dipasang oleh login.js tepat setelah email dan
       kata sandi benar. Tanpa tanda itu — misalnya admin.html dibuka langsung,
       di-bookmark, atau di-refresh — panel TIDAK boleh terbuka. */
    const justLoggedIn = location.hash === "#auth";

    if (!session || !justLoggedIn) {
      sessionStorage.removeItem(CONFIG.storageKeys.adminSession);
      localStorage.removeItem(CONFIG.storageKeys.adminSession);
      location.replace("login.html#admin");
      return;
    }

    this.session = session;

    /* Buang #auth dari address bar supaya refresh/kunjungan berikutnya
       kembali meminta login. */
    history.replaceState(null, "", "admin.html");

    document.getElementById("logout-btn").addEventListener("click", () => this.logout());

    document.getElementById("demo-toggle").addEventListener("change", (event) => {
      Db.setDemoMode(event.target.checked);
      this.updateDemoBanner();
      this.notify(`Mode demo ${event.target.checked ? "diaktifkan" : "dimatikan"}.`, "warning");
    });

    this.openPanel();
  },

  getSession() {
    try {
      return JSON.parse(sessionStorage.getItem(CONFIG.storageKeys.adminSession));
    } catch {
      return null;
    }
  },

  logout() {
    sessionStorage.removeItem(CONFIG.storageKeys.adminSession);
    localStorage.removeItem(CONFIG.storageKeys.adminSession);
    this.session = null;
    location.replace("login.html");
  },

  async openPanel() {
    await Db.init(); /* pastikan semua JSON sudah termuat */
    document.getElementById("admin-view").hidden = false;

    document.getElementById("admin-welcome").textContent =
      `Masuk sebagai ${this.session.user} — ${UI.formatDateTime(this.session.loginAt)}`;

    document.getElementById("demo-toggle").checked = Db.isDemoMode();
    this.updateDemoBanner();
    this.renderStats();
    this.renderTabs();
    this.renderTab();
  },

  refresh() {
    this.renderStats();
    this.renderTab();
  },

  /* ---------- 2. Notifikasi singkat & banner mode demo ---------- */

  notify(message, type = "success") {
    const box = document.getElementById("admin-notice");
    box.className = `admin-notice notice notice--${type}`;
    box.textContent = message;
    box.hidden = false;
    clearTimeout(this._noticeTimer);
    this._noticeTimer = setTimeout(() => { box.hidden = true; }, 4000);
  },

  updateDemoBanner() {
    document.getElementById("demo-banner").hidden = !Db.isDemoMode();
  },

  /* ---------- 3. Statistik dasbor ---------- */

  renderStats() {
    const grid = document.getElementById("stat-grid");
    const stats = [
      { label: "Entri budaya", value: Db.list("cultures", { includeAll: true }).length },
      { label: "Warisan", value: Db.list("heritage", { includeAll: true }).length },
      { label: "Media", value: Db.list("media", { includeAll: true }).length },
      { label: "Sumber rujukan", value: Db.list("sources", { includeAll: true }).length },
      { label: "Menunggu verifikasi", value: this.countPending() },
      { label: "Pertanyaan AI tanpa jawaban", value: Db.getUnansweredLogs().length },
    ];

    grid.replaceChildren();
    for (const stat of stats) {
      grid.append(UI.el("div", { class: "stat-card" }, [
        UI.el("div", { class: "stat-card__value", text: String(stat.value) }),
        UI.el("div", { class: "stat-card__label", text: stat.label }),
      ]));
    }
  },

  countPending() {
    let count = 0;
    for (const entity of this.CONTENT_ENTITIES) {
      count += Db.list(entity, { includeAll: true, status: "pending" }).length;
    }
    return count;
  },

  /* ---------- 4. Tab ---------- */

  renderTabs() {
    const nav = document.getElementById("admin-tabs");
    nav.replaceChildren();

    for (const tab of this.TABS) {
      const button = UI.el("button", {
        class: "tab-button",
        type: "button",
        role: "tab",
        "aria-selected": String(tab.id === this.activeTab),
        text: tab.label,
      });
      button.addEventListener("click", () => {
        this.activeTab = tab.id;
        this.renderTabs();
        this.renderTab();
      });
      nav.append(button);
    }
  },

  renderTab() {
    const host = document.getElementById("tab-content");
    host.replaceChildren();

    const tab = this.TABS.find((item) => item.id === this.activeTab);
    if (!tab) return;

    if (tab.type === "entity") host.append(this.buildEntitySection(tab.id));
    else if (tab.type === "history") host.append(this.buildHistorySection());
    else if (tab.type === "ailog") host.append(this.buildAiLogSection());
    else if (tab.type === "tools") host.append(this.buildToolsSection());
  },

  /* ---------- 5. Tabel data per entitas ---------- */

  getFilter(entity) {
    if (!this.filters[entity]) this.filters[entity] = { q: "", categoryId: "", status: "" };
    return this.filters[entity];
  },

  entityName(entity) {
    if (entity === "all") return "semua tabel";
    const tab = this.TABS.find((item) => item.id === entity);
    return tab ? tab.label.toLowerCase() : entity;
  },

  buildEntitySection(entity) {
    const filter = this.getFilter(entity);
    const columns = this.getColumns(entity);

    /* Bilah alat: kotak pencarian */
    const searchInput = UI.el("input", {
      class: "input",
      type: "search",
      placeholder: `Cari di ${this.entityName(entity)}…`,
      value: filter.q,
      "aria-label": "Kata kunci pencarian",
    });
    searchInput.addEventListener("input", () => {
      filter.q = searchInput.value.toLowerCase();
      this.renderRows(tbody, countLabel, entity, filter, columns);
    });

    const toolbar = UI.el("div", { class: "admin-toolbar" }, [searchInput]);

    /* Filter kategori (untuk tabel yang punya kategori) */
    if (["cultures", "heritage", "media"].includes(entity)) {
      const categorySelect = UI.el("select", { class: "select", "aria-label": "Filter kategori" },
        [UI.el("option", { value: "", text: "Semua kategori" })]);
      for (const category of Db.list("categories")) {
        categorySelect.append(UI.el("option", { value: category.id, text: category.name }));
      }
      categorySelect.value = filter.categoryId;
      categorySelect.addEventListener("change", () => {
        filter.categoryId = categorySelect.value;
        this.renderRows(tbody, countLabel, entity, filter, columns);
      });
      toolbar.append(categorySelect);
    }

    /* Filter status (untuk tabel konten) */
    if (this.CONTENT_ENTITIES.includes(entity)) {
      const statusSelect = UI.el("select", { class: "select", "aria-label": "Filter status" },
        [UI.el("option", { value: "", text: "Semua status" })]);
      for (const value of ["draft", "pending", "verified", "rejected", "archived"]) {
        statusSelect.append(UI.el("option", { value, text: UI.statusInfo(value).label }));
      }
      statusSelect.value = filter.status;
      statusSelect.addEventListener("change", () => {
        filter.status = statusSelect.value;
        this.renderRows(tbody, countLabel, entity, filter, columns);
      });
      toolbar.append(statusSelect);
    }

    const countLabel = UI.el("span", { class: "toolbar-count" });
    const addButton = UI.el("button", { class: "btn btn--primary btn--sm", type: "button", text: "+ Tambah" });
    addButton.addEventListener("click", () => {
      AdminForms.open(entity);
    });

    toolbar.append(countLabel, UI.el("span", { class: "spacer" }), addButton);

    /* Tabel */
    const thead = UI.el("thead", {}, [
      UI.el("tr", {}, columns.map((column) => UI.el("th", { text: column.label }))),
    ]);
    const tbody = UI.el("tbody");
    const table = UI.el("table", { class: "table" }, [thead, tbody]);
    const wrap = UI.el("div", { class: "table-wrap" }, [table]);

    this.renderRows(tbody, countLabel, entity, filter, columns);

    return UI.el("section", { "aria-label": `Tabel ${this.entityName(entity)}` }, [toolbar, wrap]);
  },

  getColumns(entity) {
    if (entity === "cultures") {
      return [
        { label: "Judul", render: (r) => this.titleCell(r) },
        { label: "Kategori", render: (r) => this.categoryBadge(r) },
        { label: "Daerah", render: (r) => UI.el("span", { text: this.joinRegions(r) }) },
        { label: "Status", render: (r) => UI.renderStatusBadge(r.status) },
        { label: "Aksi", render: (r) => this.actionsCell(entity, r) },
      ];
    }
    if (entity === "heritage") {
      return [
        { label: "Judul", render: (r) => this.titleCell(r) },
        { label: "Jenis", render: (r) => UI.el("span", { text: this.HERITAGE_KIND_LABELS[r.kind] || r.kind || "—" }) },
        { label: "Periode", render: (r) => UI.el("span", { text: r.period || "—" }) },
        { label: "Daerah", render: (r) => UI.el("span", { text: this.joinRegions(r) }) },
        { label: "Status", render: (r) => UI.renderStatusBadge(r.status) },
        { label: "Aksi", render: (r) => this.actionsCell(entity, r) },
      ];
    }
    if (entity === "media") {
      return [
        { label: "Judul", render: (r) => this.titleCell(r) },
        { label: "Jenis", render: (r) => UI.el("span", { text: this.MEDIA_TYPE_LABELS[r.type] || r.type || "—" }) },
        { label: "Kategori", render: (r) => this.categoryBadge(r) },
        { label: "Kredit", render: (r) => UI.el("span", { class: "cell-sub", text: (r.credit || "—").slice(0, 40) }) },
        { label: "Status", render: (r) => UI.renderStatusBadge(r.status) },
        { label: "Aksi", render: (r) => this.actionsCell(entity, r) },
      ];
    }
    if (entity === "sources") {
      return [
        { label: "Judul", render: (r) => UI.el("span", { class: "cell-title", text: r.title }) },
        { label: "Penulis", render: (r) => UI.el("span", { text: r.author || "—" }) },
        { label: "Tahun", render: (r) => UI.el("span", { text: r.year || "—" }) },
        { label: "Tipe", render: (r) => UI.el("span", { text: r.type || "—" }) },
        { label: "Aksi", render: (r) => this.actionsCell(entity, r) },
      ];
    }
    if (entity === "regions") {
      return [
        { label: "Nama", render: (r) => UI.el("span", { class: "cell-title", text: r.name }) },
        { label: "Jenis", render: (r) => UI.el("span", { text: r.type === "kota" ? "Kota" : "Kabupaten" }) },
        { label: "Ibu kota", render: (r) => UI.el("span", { text: r.capital || "—" }) },
        { label: "Kode", render: (r) => UI.el("span", { text: r.code || "—" }) },
        { label: "Aksi", render: (r) => this.actionsCell(entity, r) },
      ];
    }
    /* categories */
    return [
      { label: "Nama", render: (r) => UI.el("span", { class: "cell-title", text: r.name }) },
      { label: "Deskripsi", render: (r) => UI.el("span", { class: "cell-sub", text: r.description || "" }) },
      { label: "Aksi", render: (r) => this.actionsCell(entity, r) },
    ];
  },

  titleCell(record) {
    const title = UI.el("div", { class: "cell-title", text: record.title || record.name || record.id });
    if (!record.isSample) return title;
    return UI.el("div", {}, [title, " ", UI.el("span", { class: "badge badge--sample", text: "data contoh" })]);
  },

  categoryBadge(record) {
    const label = Db.categoryLabel(record);
    return UI.el("span", { class: "badge badge--category", text: label || "—" });
  },

  joinRegions(record) {
    const names = Db.regionNames(record);
    return names.length ? names.join(", ") : "—";
  },

  /* Tombol-tombol di kolom "Aksi". */
  actionsCell(entity, record) {
    const wrap = UI.el("div", { class: "row-actions" });

    if (this.CONTENT_ENTITIES.includes(entity)) {
      for (const action of this.STATUS_ACTIONS[record.status] || []) {
        const button = UI.el("button", {
          class: `btn-row ${action.to === "verified" ? "btn-row--verify" : ""}`,
          type: "button",
          text: action.label,
        });
        button.addEventListener("click", () => this.applyStatus(entity, record.id, action.to));
        wrap.append(button);
      }
    }

    const editButton = UI.el("button", { class: "btn-row", type: "button", text: "Ubah" });
    editButton.addEventListener("click", () => {
      AdminForms.open(entity, record.id);
    });
    wrap.append(editButton);

    const deleteButton = UI.el("button", { class: "btn-row btn-row--danger", type: "button", text: "Hapus" });
    deleteButton.addEventListener("click", () => this.removeRecord(entity, record));
    wrap.append(deleteButton);

    return wrap;
  },

  renderRows(tbody, countLabel, entity, filter, columns) {
    let records = Db.list(entity, { includeAll: true });

    if (filter.categoryId) {
      records = records.filter((record) => record.categoryId === filter.categoryId);
    }
    if (filter.status) {
      records = records.filter((record) => record.status === filter.status);
    }
    if (filter.q) {
      records = records.filter((record) => {
        const haystack = [record.title, record.localName, record.summary, record.name, record.author, record.caption]
          .filter(Boolean).join(" ").toLowerCase();
        return haystack.includes(filter.q);
      });
    }

    records.sort((a, b) =>
      String(a.title || a.name || "").localeCompare(String(b.title || b.name || ""))
    );

    tbody.replaceChildren();
    if (records.length === 0) {
      tbody.append(UI.el("tr", {}, [
        UI.el("td", { colspan: String(columns.length), text: "Tidak ada data yang cocok dengan pencarian/filter." }),
      ]));
    } else {
      for (const record of records) {
        tbody.append(UI.el("tr", {}, columns.map((column) =>
          UI.el("td", {}, [column.render(record)])
        )));
      }
    }
    countLabel.textContent = `${records.length} entri`;
  },

  /* ---------- 6. Aksi data: status & hapus ---------- */

  applyStatus(entity, id, to) {
    const updated = Db.setStatus(entity, id, to, this.session ? this.session.user : "admin");
    if (updated) {
      this.notify(`Status "${updated.title}" kini: ${UI.statusInfo(to).label}.`);
      this.refresh();
    }
  },

  removeRecord(entity, record) {
    const name = record.title || record.name || record.id;
    let message = `Hapus "${name}"?\n\nPerubahan tersimpan di browser ini dan bisa `;
    message += `dikembalikan lewat tab Alat > Reset ke data awal.`;
    if (entity === "regions" || entity === "categories") {
      message += "\n\nPerhatian: entri yang masih memakai wilayah/kategori ini akan kehilangan tautannya.";
    }
    if (!window.confirm(message)) return;

    Db.remove(entity, record.id);
    this.notify(`"${name}" dihapus.`, "warning");
    this.refresh();
  },

  /* ---------- 7. Tab Riwayat perubahan ---------- */

  buildHistorySection() {
    const logs = Db.getHistory();
    const actionLabels = { add: "Tambah", update: "Ubah", remove: "Hapus", import: "Impor", reset: "Reset" };

    const clearButton = UI.el("button", { class: "btn btn--outline btn--sm", type: "button", text: "Hapus riwayat" });
    clearButton.addEventListener("click", () => {
      if (window.confirm("Hapus semua catatan riwayat perubahan?")) {
        Db.clearHistory();
        this.renderTab();
        this.notify("Riwayat perubahan dihapus.", "warning");
      }
    });

    if (logs.length === 0) {
      return UI.el("section", {}, [
        UI.el("h2", { text: "Riwayat Perubahan" }),
        UI.el("div", { class: "empty-state" }, [
          UI.el("h3", { text: "Belum ada perubahan" }),
          UI.el("p", { text: "Setiap tambah, ubah, atau hapus lewat panel ini akan tercatat di sini." }),
        ]),
      ]);
    }

    const tbody = UI.el("tbody");
    for (const log of logs) {
      tbody.append(UI.el("tr", {}, [
        UI.el("td", {}, [UI.el("span", { class: "cell-sub", text: UI.formatDateTime(log.time) })]),
        UI.el("td", {}, [UI.el("span", { class: "badge", text: actionLabels[log.action] || log.action })]),
        UI.el("td", { text: this.entityName(log.entity) }),
        UI.el("td", { text: log.recordTitle }),
        UI.el("td", {}, [UI.el("span", { class: "cell-sub", text: log.detail })]),
      ]));
    }

    const table = UI.el("table", { class: "table" }, [
      UI.el("thead", {}, [UI.el("tr", {}, [
        UI.el("th", { text: "Waktu" }), UI.el("th", { text: "Aksi" }),
        UI.el("th", { text: "Tabel" }), UI.el("th", { text: "Entri" }), UI.el("th", { text: "Detail" }),
      ])]),
      tbody,
    ]);

    return UI.el("section", {}, [
      UI.el("div", { class: "section-head" }, [
        UI.el("h2", { class: "section-title", text: "Riwayat Perubahan" }),
        clearButton,
      ]),
      UI.el("div", { class: "table-wrap" }, [table]),
    ]);
  },

  /* ---------- 8. Tab Log pertanyaan AI ---------- */

  buildAiLogSection() {
    const logs = Db.getUnansweredLogs();

    const clearButton = UI.el("button", { class: "btn btn--outline btn--sm", type: "button", text: "Bersihkan log" });
    clearButton.addEventListener("click", () => {
      if (window.confirm("Hapus semua catatan pertanyaan yang tidak terjawab?")) {
        Db.clearUnansweredLogs();
        this.refresh();
        this.notify("Log pertanyaan AI dibersihkan.", "warning");
      }
    });

    const section = UI.el("section", {}, [
      UI.el("div", { class: "section-head" }, [
        UI.el("h2", { class: "section-title", text: "Pertanyaan AI Tanpa Jawaban" }),
        clearButton,
      ]),
      UI.el("p", { class: "text-soft", text: "Daftar pertanyaan pengunjung yang belum bisa dijawab asisten AI karena tidak ada entri yang cocok — gunakan sebagai ide konten yang perlu ditambahkan." }),
    ]);

    if (logs.length === 0) {
      section.append(UI.el("div", { class: "empty-state" }, [
        UI.el("h3", { text: "Belum ada pertanyaan tanpa jawaban" }),
        UI.el("p", { text: "Log akan terisi otomatis saat asisten AI mulai dipakai (Fase 6)." }),
      ]));
      return section;
    }

    for (const log of logs) {
      section.append(UI.el("article", { class: "log-item" }, [
        UI.el("p", { class: "log-item__question", text: `“${log.question}”` }),
        UI.el("p", { class: "log-item__meta", text: `${UI.formatDateTime(log.time)} — halaman ${log.url || "-"}` }),
      ]));
    }
    return section;
  },

  /* ---------- 9. Tab Alat: ekspor, impor, reset ---------- */

  buildToolsSection() {
    /* -- Ekspor -- */
    const exportButton = UI.el("button", { class: "btn btn--primary", type: "button", text: "Unduh data (JSON)" });
    exportButton.addEventListener("click", () => this.exportData());

    const exportCard = UI.el("div", { class: "tool-card" }, [
      UI.el("h2", { text: "Ekspor Data" }),
      UI.el("p", { text: "Unduh seluruh data saat ini (JSON awal + semua perubahan admin di browser ini) sebagai satu file JSON. Gunakan sebagai cadangan atau untuk memindahkan data antar-komputer." }),
      UI.el("div", { class: "tool-actions" }, [exportButton]),
    ]);

    /* -- Impor -- */
    const fileInput = UI.el("input", {
      class: "input", type: "file", accept: "application/json,.json",
      "aria-label": "Pilih file JSON hasil ekspor",
    });
    const importButton = UI.el("button", { class: "btn btn--gold", type: "button", text: "Impor file terpilih" });
    importButton.addEventListener("click", () => this.importData(fileInput.files[0]));

    const importCard = UI.el("div", { class: "tool-card" }, [
      UI.el("h2", { text: "Impor Data" }),
      UI.el("p", { text: "Pilih file JSON hasil ekspor, lalu tekan impor. Seluruh perubahan admin di browser ini akan DIGANTI dengan isi file — data JSON asli tidak tersentuh, jadi ini bisa dibatalkan lewat Reset." }),
      UI.el("div", { class: "tool-actions" }, [fileInput, importButton]),
    ]);

    /* -- Reset -- */
    const resetButton = UI.el("button", { class: "btn btn--danger", type: "button", text: "Reset ke data awal" });
    resetButton.addEventListener("click", () => {
      if (window.confirm("Kembalikan semua data ke isi file JSON awal? Semua perubahan admin di browser ini akan hilang.")) {
        Db.resetOverlay();
        this.refresh();
        this.notify("Data dikembalikan ke JSON awal.", "warning");
      }
    });

    const resetCard = UI.el("div", { class: "tool-card" }, [
      UI.el("h2", { text: "Reset Data" }),
      UI.el("p", { text: "Lepas semua perubahan admin (overlay di localStorage) dan kembali ke isi folder data/ murni." }),
      UI.el("div", { class: "tool-actions" }, [resetButton]),
    ]);

    /* -- Catatan batasan -- */
    const securityCard = UI.el("div", { class: "tool-card" }, [
      UI.el("h2", { text: "Catatan Batasan (penting untuk laporan)" }),
      UI.el("ul", { class: "text-soft" }, [
        UI.el("li", { text: "Login admin hanya simulasi demo — kredensialnya terbaca di kode, bukan keamanan sungguhan." }),
        UI.el("li", { text: "Perubahan tersimpan di localStorage browser ini saja; pengunjung lain tidak melihatnya." }),
        UI.el("li", { text: "Untuk menerapkan perubahan secara permanen, ekspor JSON lalu perbarui file di folder data/ secara manual." }),
        UI.el("li", { text: "Verifikasi konten di sini adalah alur kerja kelompok, bukan validasi keaslian sumber." }),
      ]),
    ]);

    return UI.el("div", { class: "tool-grid" }, [exportCard, importCard, resetCard, securityCard]);
  },

  exportData() {
    const payload = Db.exportJson();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = UI.el("a", {
      href: url,
      download: `sulsel-data-${new Date().toISOString().slice(0, 10)}.json`,
    });
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    this.notify("File data berhasil diunduh.");
  },

  async importData(file) {
    if (!file) {
      this.notify("Pilih file JSON terlebih dahulu.", "warning");
      return;
    }
    try {
      const text = await file.text();
      const count = Db.importJson(JSON.parse(text));
      this.notify(`Impor berhasil: ${count} entri dimuat.`);
      this.refresh();
    } catch (error) {
      this.notify(`Impor gagal: ${error.message}`, "error");
    }
  },
};

document.addEventListener("DOMContentLoaded", () => Admin.init());
