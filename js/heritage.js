/* =========================================================
   heritage.js — Daftar warisan budaya & peninggalan sejarah.
   Filter jenis (chip) + daerah (select), paginasi, URL params.
   ========================================================= */

"use strict";

const Heritage = {

  PAGE_SIZE: 9,

  KIND_LABELS: {
    "situs-sejarah": "Situs sejarah",
    "situs-prasejarah": "Situs prasejarah",
    "warisan-takbenda": "Warisan takbenda",
    "perkampungan-adat": "Perkampungan adat",
  },

  state: { kind: "", region: "", page: 1 },

  async init() {
    await Db.init();

    const params = UI.getUrlParams();
    this.state.kind = params.get("kind") || "";
    this.state.region = params.get("region") || "";
    this.state.page = Math.max(1, Number(params.get("page")) || 1);

    this.renderKindChips();
    this.renderRegionFilter();
    this.render();
  },

  /* ---------- Chip jenis warisan ---------- */
  renderKindChips() {
    const host = document.getElementById("kind-chips");
    host.replaceChildren();

    const allChip = UI.el("button", {
      class: "chip", type: "button",
      "aria-pressed": String(this.state.kind === ""),
      text: "Semua jenis",
    });
    allChip.addEventListener("click", () => {
      this.state.kind = "";
      this.state.page = 1;
      this.renderKindChips();
      this.render();
    });
    host.append(allChip);

    /* Hanya tampilkan jenis yang benar-benar ada datanya. */
    const usedKinds = new Set(Db.list("heritage").map((record) => record.kind).filter(Boolean));
    for (const [kind, label] of Object.entries(this.KIND_LABELS)) {
      if (!usedKinds.has(kind)) continue;
      const chip = UI.el("button", {
        class: "chip", type: "button",
        "aria-pressed": String(this.state.kind === kind),
        text: label,
      });
      chip.addEventListener("click", () => {
        this.state.kind = kind;
        this.state.page = 1;
        this.renderKindChips();
        this.render();
      });
      host.append(chip);
    }
  },

  renderRegionFilter() {
    const select = document.getElementById("region-filter");
    select.append(UI.el("option", { value: "", text: "Semua daerah" }));

    const regions = [...Db.list("regions")].sort((a, b) => a.name.localeCompare(b.name));
    for (const region of regions) {
      select.append(UI.el("option", { value: region.id, text: region.name }));
    }
    select.value = this.state.region;

    select.addEventListener("change", () => {
      this.state.region = select.value;
      this.state.page = 1;
      this.render();
    });
  },

  /* ---------- Render utama ---------- */
  render() {
    /* Simpan filter ke URL. */
    const params = new URLSearchParams();
    if (this.state.kind) params.set("kind", this.state.kind);
    if (this.state.region) params.set("region", this.state.region);
    if (this.state.page > 1) params.set("page", String(this.state.page));
    UI.setUrlParams(params);

    let records = Db.list("heritage", {
      regionId: this.state.region || undefined,
    });
    if (this.state.kind) {
      records = records.filter((record) => record.kind === this.state.kind);
    }
    records = [...records].sort((a, b) => a.title.localeCompare(b.title));

    const totalPages = Math.max(1, Math.ceil(records.length / this.PAGE_SIZE));
    if (this.state.page > totalPages) this.state.page = totalPages;
    const start = (this.state.page - 1) * this.PAGE_SIZE;
    const pageRecords = records.slice(start, start + this.PAGE_SIZE);

    const grid = document.getElementById("heritage-grid");
    const empty = document.getElementById("empty-state");
    grid.replaceChildren();

    if (records.length === 0) {
      empty.hidden = false;
      document.getElementById("empty-message").textContent =
        "Belum ada warisan yang cocok dengan filter ini. Coba pilih jenis atau daerah lain.";
    } else {
      empty.hidden = true;
      for (const record of pageRecords) {
        /* Badge tambahan khusus warisan: jenis + periode. */
        const extraBadges = [];
        if (record.kind) {
          extraBadges.push(UI.el("span", { class: "badge badge--kind", text: this.KIND_LABELS[record.kind] || record.kind }));
        }
        grid.append(UI.renderEntryCard("heritage", record, extraBadges));
      }
    }

    document.getElementById("result-count").textContent =
      records.length === 0
        ? "0 warisan"
        : `Menampilkan ${start + 1}–${start + pageRecords.length} dari ${records.length} warisan`;

    UI.renderPagination(
      document.getElementById("pagination-host"),
      this.state.page,
      totalPages,
      (newPage) => {
        this.state.page = newPage;
        this.render();
        grid.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    );
  },
};

document.addEventListener("DOMContentLoaded", () => Heritage.init());
