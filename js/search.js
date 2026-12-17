/* =========================================================
   search.js — Pencarian lanjutan sisi klien.
   Kata kunci + kategori + daerah + jenis hasil, diurutkan
   berdasarkan skor relevansi Db.search(), kata kunci disorot.

   Filter tersimpan di URL: search.html?q=...&category=...&region=...&type=...
   ========================================================= */

"use strict";

const Search = {

  state: { q: "", category: "", region: "", type: "all" },
  tokens: [],

  async init() {
    await Db.init();

    /* Baca filter dari URL bila ada (bisa dibagikan / dari beranda). */
    const params = UI.getUrlParams();
    this.state.q = params.get("q") || "";
    this.state.category = params.get("category") || "";
    this.state.region = params.get("region") || "";
    this.state.type = params.get("type") || "all";

    this.renderFilters();
    this.wireForm();

    if (this.state.q || this.state.category || this.state.region || this.state.type !== "all") {
      this.render();
    } else {
      document.getElementById("result-count").textContent =
        "Masukkan kata kunci atau pilih filter untuk mulai mencari.";
    }
  },

  /* ---------- Isi dropdown filter ---------- */
  renderFilters() {
    const categorySelect = document.getElementById("category-select");
    categorySelect.append(UI.el("option", { value: "", text: "Semua kategori" }));
    for (const category of Db.list("categories")) {
      categorySelect.append(UI.el("option", { value: category.id, text: category.name }));
    }
    categorySelect.value = this.state.category;

    const regionSelect = document.getElementById("region-select");
    regionSelect.append(UI.el("option", { value: "", text: "Semua daerah" }));
    const regions = [...Db.list("regions")].sort((a, b) => a.name.localeCompare(b.name));
    for (const region of regions) {
      regionSelect.append(UI.el("option", { value: region.id, text: region.name }));
    }
    regionSelect.value = this.state.region;

    document.getElementById("type-select").value = this.state.type;
    document.getElementById("q-input").value = this.state.q;
  },

  /* ---------- Form ---------- */
  wireForm() {
    document.getElementById("search-form").addEventListener("submit", (event) => {
      event.preventDefault();
      this.readForm();
      this.render();
    });

    /* Perubahan filter langsung mencari ulang (tanpa perlu tekan Cari). */
    for (const id of ["category-select", "region-select", "type-select"]) {
      document.getElementById(id).addEventListener("change", () => {
        this.readForm();
        this.render();
      });
    }
  },

  readForm() {
    this.state.q = document.getElementById("q-input").value.trim();
    this.state.category = document.getElementById("category-select").value;
    this.state.region = document.getElementById("region-select").value;
    this.state.type = document.getElementById("type-select").value;
  },

  /* ---------- Pencarian ---------- */
  findResults() {
    this.tokens = Db.tokenize(this.state.q);

    const filters = {};
    if (this.state.category) filters.categoryId = this.state.category;
    if (this.state.region) filters.regionId = this.state.region;

    let results;

    if (this.tokens.length === 0) {
      /* Tanpa kata kunci: tampilkan semua yang lolos filter. */
      const entities = this.state.type === "all" ? ["cultures", "heritage", "media"]
        : ["cultures", "heritage", "media"].includes(this.state.type) ? [this.state.type]
        : ["media"];
      results = [];
      for (const entity of entities) {
        for (const record of Db.list(entity, filters)) {
          results.push({ entity, record, score: 0 });
        }
      }
      results.sort((a, b) => a.record.title.localeCompare(b.record.title));
    } else {
      /* Dengan kata kunci: pakai pencarian berbayar skor. */
      results = Db.search(this.state.q, filters);
    }

    /* Filter jenis media (foto/video/audio). */
    if (["image", "video", "audio"].includes(this.state.type)) {
      results = results.filter((item) => item.entity === "media" && item.record.type === this.state.type);
    } else if (this.state.type !== "all") {
      results = results.filter((item) => item.entity === this.state.type);
    }

    return results;
  },

  render() {
    /* Simpan filter ke URL agar bisa dibagikan / di-bookmark. */
    const params = new URLSearchParams();
    if (this.state.q) params.set("q", this.state.q);
    if (this.state.category) params.set("category", this.state.category);
    if (this.state.region) params.set("region", this.state.region);
    if (this.state.type !== "all") params.set("type", this.state.type);
    UI.setUrlParams(params);

    const results = this.findResults();
    const list = document.getElementById("result-list");
    const empty = document.getElementById("empty-state");
    const count = document.getElementById("result-count");

    list.replaceChildren();
    document.getElementById("suggestion-chips").replaceChildren();

    if (results.length === 0) {
      empty.hidden = false;
      count.textContent = "0 hasil";
      this.renderSuggestions();
      return;
    }

    empty.hidden = true;
    count.textContent = `${results.length} hasil ditemukan` +
      (this.tokens.length ? ` untuk “${this.state.q}”` : "");

    for (const { entity, record, score } of results) {
      list.append(this.renderResult(entity, record, score));
    }
  },

  /* ---------- Satu baris hasil ---------- */
  renderResult(entity, record, score) {
    /* Thumbnail: foto pertama entri, atau inisial judul. */
    const image = entity === "media"
      ? (record.type === "image" && record.url ? record : null)
      : UI.firstImage(record);
    const thumb = UI.el("div", { class: "result-item__thumb" });
    if (image) {
      thumb.append(UI.el("img", { src: image.url, alt: image.title || record.title, loading: "lazy", decoding: "async" }));
    } else {
      thumb.append(UI.el("span", { text: (record.title || "?").slice(0, 2) }));
    }

    /* Judul dengan kata kunci tersorot. innerHTML dipakai karena teks
       sudah di-escape dulu (UI.highlight), jadi aman dari XSS. */
    const title = UI.el("h3", { class: "result-item__title" });
    const inner = UI.highlight(UI.escapeHtml(record.title), this.tokens);

    if (entity === "media") {
      /* Media tidak punya halaman detail sendiri. Kalau foto/audio ini
         dipakai oleh sebuah entri budaya/warisan, tautkan judulnya ke
         entri itu; kalau berdiri sendiri, judul tampil polos
         (galeri media menyusul di Fase 4). */
      const parent = this.findMediaParent(record.id);
      title.innerHTML = parent
        ? `<a href="${UI.detailUrl(parent.entity, parent.record.id)}">${inner}</a>`
        : inner;
    } else {
      title.innerHTML = `<a href="${UI.detailUrl(entity, record.id)}">${inner}</a>`;
    }

    /* Potongan teks: ringkasan / caption, disorot juga. */
    const snippetText = record.summary || record.caption || record.content || "";
    const snippet = UI.el("p", { class: "result-item__snippet" });
    snippet.innerHTML = UI.highlight(UI.escapeHtml(snippetText.slice(0, 220)), this.tokens);

    /* Baris meta: jenis, kategori, daerah, skor. */
    const meta = UI.el("div", { class: "result-item__meta" }, [
      UI.el("span", { class: "badge", text: UI.entryTypeLabel(entity) }),
    ]);
    const categoryLabel = Db.categoryLabel(record);
    if (categoryLabel) meta.append(UI.el("span", { class: "badge badge--category", text: categoryLabel }));
    const regions = Db.regionNames(record);
    if (regions.length) meta.append(UI.el("span", { class: "badge", text: regions.slice(0, 3).join(", ") }));
    if (score > 0) meta.append(UI.el("span", { class: "badge badge--verified", text: `kecocokan ${score}` }));
    if (record.isSample) meta.append(UI.el("span", { class: "badge badge--draft", text: "data contoh" }));

    return UI.el("article", { class: "result-item" }, [thumb, UI.el("div", {}, [title, snippet, meta])]);
  },

  /* ---------- Cari entri induk yang memakai media ini ---------- */
  findMediaParent(mediaId) {
    for (const entity of ["cultures", "heritage"]) {
      const parent = Db.list(entity)
        .find((record) => (record.mediaIds || []).includes(mediaId));
      if (parent) return { entity, record: parent };
    }
    return null;
  },

  /* ---------- Saran saat tidak ada hasil ---------- */
  renderSuggestions() {
    const message = document.getElementById("empty-message");
    message.textContent = this.state.q
      ? `Tidak ada entri yang cocok dengan “${this.state.q}”. Coba kata kunci yang lebih umum, atau longgarkan filter daerah/kategori.`
      : "Tidak ada entri yang cocok dengan filter ini. Coba longgarkan pilihan filter Anda.";

    /* Saran kata kunci populer. */
    const suggestions = ["tari", "rumah adat", "pinisi", "coto", "lontara", "toraja", "tenun"];
    const host = document.getElementById("suggestion-chips");
    for (const word of suggestions) {
      const chip = UI.el("button", { class: "chip", type: "button", text: word });
      chip.addEventListener("click", () => {
        document.getElementById("q-input").value = word;
        this.readForm();
        this.render();
      });
      host.append(chip);
    }
  },
};

document.addEventListener("DOMContentLoaded", () => Search.init());
