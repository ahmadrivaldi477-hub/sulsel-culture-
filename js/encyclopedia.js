/* =========================================================
   encyclopedia.js — Daftar entri ensiklopedia budaya.
   Filter kategori (chip) + daerah (select) + urutan,
   paginasi 9 entri per halaman, filter tersimpan di URL.
   ========================================================= */

"use strict";

const Encyclopedia = {

  PAGE_SIZE: 9,

  state: {
    category: "",   // id kategori terpilih
    region: "",     // id wilayah terpilih
    sort: "title",  // title | newest
    page: 1,        // halaman aktif (mulai dari 1)
  },

  async init() {
    await Db.init();

    /* Baca filter dari URL (mis. encyclopedia.html?category=kesenian&page=2)
       supaya tautan bisa dibagikan dan tombol back tetap masuk akal. */
    const params = UI.getUrlParams();
    this.state.category = params.get("category") || "";
    this.state.region = params.get("region") || "";
    this.state.sort = params.get("sort") === "newest" ? "newest" : "title";
    this.state.page = Math.max(1, Number(params.get("page")) || 1);

    this.renderDemoHint();
    this.renderRegionFilter();
    this.renderSortFilter();
    this.renderChips();
    this.render();
  },

  renderDemoHint() {
    if (Db.isDemoMode()) {
      document.getElementById("demo-hint").textContent =
        "(mode demo: entri contoh ikut tampil dengan label)";
    }
  },

  /* ---------- Filter daerah ---------- */
  renderRegionFilter() {
    const select = document.getElementById("region-filter");
    select.append(UI.el("option", { value: "", text: "Semua daerah" }));

    const sorted = [...Db.list("regions")].sort((a, b) => a.name.localeCompare(b.name));
    for (const region of sorted) {
      select.append(UI.el("option", { value: region.id, text: region.name }));
    }
    select.value = this.state.region;

    select.addEventListener("change", () => {
      this.state.region = select.value;
      this.state.page = 1;
      this.render();
    });
  },

  renderSortFilter() {
    const select = document.getElementById("sort-filter");
    select.value = this.state.sort;
    select.addEventListener("change", () => {
      this.state.sort = select.value;
      this.state.page = 1;
      this.render();
    });
  },

  /* ---------- Chip kategori ---------- */
  renderChips() {
    const host = document.getElementById("category-chips");
    host.replaceChildren();

    const allChip = UI.el("button", {
      class: "chip", type: "button",
      "aria-pressed": String(this.state.category === ""),
      text: "Semua kategori",
    });
    allChip.addEventListener("click", () => {
      this.state.category = "";
      this.state.page = 1;
      this.renderChips();
      this.render();
    });
    host.append(allChip);

    for (const category of Db.list("categories")) {
      const chip = UI.el("button", {
        class: "chip", type: "button",
        "aria-pressed": String(this.state.category === category.id),
        text: category.name,
      });
      chip.addEventListener("click", () => {
        this.state.category = category.id;
        this.state.page = 1;
        this.renderChips();
        this.render();
      });
      host.append(chip);
    }
  },

  /* ---------- Render utama ---------- */
  render() {
    /* Simpan filter ke URL tanpa memuat ulang halaman. */
    const params = new URLSearchParams();
    if (this.state.category) params.set("category", this.state.category);
    if (this.state.region) params.set("region", this.state.region);
    if (this.state.sort === "newest") params.set("sort", "newest");
    if (this.state.page > 1) params.set("page", String(this.state.page));
    UI.setUrlParams(params);

    /* Ambil data sesuai filter. */
    let records = Db.list("cultures", {
      categoryId: this.state.category || undefined,
      regionId: this.state.region || undefined,
    });

    if (this.state.sort === "newest") {
      records = [...records].sort((a, b) =>
        String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
      );
    } else {
      records = [...records].sort((a, b) => a.title.localeCompare(b.title));
    }

    /* Paginasi. */
    const totalPages = Math.max(1, Math.ceil(records.length / this.PAGE_SIZE));
    if (this.state.page > totalPages) this.state.page = totalPages;
    const start = (this.state.page - 1) * this.PAGE_SIZE;
    const pageRecords = records.slice(start, start + this.PAGE_SIZE);

    /* Gambar hasil. */
    const grid = document.getElementById("entry-grid");
    const empty = document.getElementById("empty-state");
    grid.replaceChildren();

    if (records.length === 0) {
      empty.hidden = false;
      document.getElementById("empty-message").textContent =
        "Belum ada entri untuk kombinasi kategori dan daerah ini. Coba longgarkan filter atau kunjungi lagi nanti.";
    } else {
      empty.hidden = true;
      for (const record of pageRecords) {
        grid.append(UI.renderEntryCard("cultures", record));
      }
    }

    document.getElementById("result-count").textContent =
      records.length === 0
        ? "0 entri"
        : `Menampilkan ${start + 1}–${start + pageRecords.length} dari ${records.length} entri`;

    UI.renderPagination(
      document.getElementById("pagination-host"),
      this.state.page,
      totalPages,
      (newPage) => {
        this.state.page = newPage;
        this.render();
        /* Angkat tampilan ke atas daftar agar pengguna tidak "hilang". */
        document.getElementById("entry-grid").scrollIntoView({ behavior: "smooth", block: "start" });
      }
    );
  },
};

document.addEventListener("DOMContentLoaded", () => Encyclopedia.init());
