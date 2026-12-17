/* =========================================================
   map.js — Peta sebaran budaya interaktif.
   - Batas 24 kabupaten/kota dari data/sulsel-regions.geojson
   - Warna wilayah = jumlah entri (choropleth)
   - Titik situs warisan + tautan/embed Google Maps
   - Filter kategori, jenis wilayah, dan pencarian nama
   ========================================================= */

"use strict";

const MapPage = {

  KIND_LABELS: {
    "situs-sejarah": "Situs sejarah",
    "situs-prasejarah": "Situs prasejarah",
    "warisan-takbenda": "Warisan takbenda",
    "perkampungan-adat": "Perkampungan adat",
  },

  /* Nama pendek untuk label peta agar tidak bertumpuk. */
  SHORT_LABELS: {
    pangkep: "Pangkep",
    tanatoraja: "Tana Toraja",
    torautara: "Toraja Utara",
    luwuutara: "Luwu Utara",
    luwutimur: "Luwu Timur",
    sidrap: "Sidenreng Rappang",
  },

  /* Geser label (dalam satuan SVG) agar wilayah yang berdekatan
     tidak saling menimpa. */
  LABEL_DY: {
    tanatoraja: 17,
    selayar: 15,
    pangkep: -4,
  },

  state: {
    selected: "",
    heritage: "",
    category: "",
    type: "all",
    q: "",
    showHeritage: true,
  },

  async init() {
    await Db.init();
    const geo = await Geo.load();
    if (!geo.regions) {
      document.getElementById("map-svg-wrap").innerHTML =
        '<div class="map-empty-embed">Data peta tidak dapat dimuat. Jalankan situs lewat server lokal (bukan membuka file HTML langsung) lalu muat ulang.</div>';
      return;
    }

    const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
    const params = UI.getUrlParams();
    this.state.selected = hash.get("region") || params.get("region") || "";
    this.state.heritage = hash.get("heritage") || "";

    this.renderCategoryFilter();
    this.wireToolbar();
    this.render();
  },

  /* ---------- Data ---------- */

  recordsFor(regionId) {
    const filter = { regionId };
    if (this.state.category) filter.categoryId = this.state.category;
    return {
      cultures: Db.list("cultures", filter),
      heritage: Db.list("heritage", filter),
    };
  },

  countFor(regionId) {
    const { cultures, heritage } = this.recordsFor(regionId);
    return cultures.length + heritage.length;
  },

  allRegions() {
    return [...Db.list("regions")].sort((a, b) => a.name.localeCompare(b.name));
  },

  visibleHeritage() {
    return Db.list("heritage").filter((item) =>
      Number.isFinite(item.lat) && Number.isFinite(item.lng) &&
      (!this.state.category || item.categoryId === this.state.category)
    );
  },

  matchesQuery(region) {
    if (!this.state.q) return true;
    return `${region.name} ${region.capital || ""}`.toLowerCase().includes(this.state.q);
  },

  /* ---------- Toolbar ---------- */

  renderCategoryFilter() {
    const select = document.getElementById("map-category");
    select.append(UI.el("option", { value: "", text: "Semua kategori" }));
    for (const category of Db.list("categories")) {
      select.append(UI.el("option", { value: category.id, text: category.name }));
    }
    select.value = this.state.category;
  },

  wireToolbar() {
    const search = document.getElementById("map-search");
    search.addEventListener("input", () => {
      this.state.q = search.value.trim().toLowerCase();
      this.renderMap();
      this.renderIndex();
      this.renderSummary();
    });
    search.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      const first = this.allRegions()
        .filter((region) => region.type !== "kota" || this.state.type !== "kabupaten")
        .filter((region) => region.type !== "kabupaten" || this.state.type !== "kota")
        .find((region) => this.matchesQuery(region));
      if (first) this.selectRegion(first.id, { scroll: true });
    });

    document.getElementById("map-category").addEventListener("change", (event) => {
      this.state.category = event.target.value;
      this.render();
    });

    document.getElementById("map-type").addEventListener("change", (event) => {
      this.state.type = event.target.value;
      this.render();
    });

    document.getElementById("map-heritage-toggle").addEventListener("change", (event) => {
      this.state.showHeritage = event.target.checked;
      this.renderMap();
      this.renderLegendNote();
    });

    /* Delegasi klik untuk wilayah & titik warisan. */
    const svg = document.getElementById("map-svg");
    svg.addEventListener("click", (event) => {
      const site = event.target.closest("[data-heritage]");
      if (site) {
        this.selectHeritage(site.dataset.heritage);
        return;
      }
      const region = event.target.closest("[data-region]");
      if (region) this.selectRegion(region.dataset.region);
    });

    svg.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const region = event.target.closest("[data-region]");
      if (!region) return;
      event.preventDefault();
      this.selectRegion(region.dataset.region);
    });

    /* Tooltip mengikuti kursor. */
    const wrap = document.getElementById("map-svg-wrap");
    const tooltip = document.getElementById("map-tooltip");
    const showTip = (event) => {
      const target = event.target.closest("[data-tip]");
      if (!target) { tooltip.hidden = true; return; }
      const box = wrap.getBoundingClientRect();
      tooltip.textContent = target.dataset.tip;
      tooltip.style.left = `${event.clientX - box.left}px`;
      tooltip.style.top = `${event.clientY - box.top}px`;
      tooltip.hidden = false;
    };
    wrap.addEventListener("mousemove", showTip);
    wrap.addEventListener("mouseleave", () => { tooltip.hidden = true; });
  },

  /* ---------- Render ---------- */

  render() {
    this.renderMap();
    this.renderPanel();
    this.renderIndex();
    this.renderSummary();
  },

  renderSummary() {
    const count = document.getElementById("map-count");
    if (!count) return;
    const cultureTotal = Db.list("cultures", { categoryId: this.state.category || undefined }).length;
    const heritageTotal = Db.list("heritage", { categoryId: this.state.category || undefined }).length;
    count.textContent = `${Db.list("regions").length} wilayah · ${cultureTotal} budaya · ${heritageTotal} warisan`;
  },

  renderMap() {
    const svg = document.getElementById("map-svg");
    const { province, regions } = Geo._cache;
    const paths = [];

    if (province && province.features && province.features[0]) {
      paths.push(`<path class="geo-province" d="${Geo.path(province.features[0].geometry, { minArea: 0.003 })}"></path>`);
    }

    /* Wilayah digambar sesuai urutan data; wilayah kecil tetap
       berada di atas karena elemen SVG belakangan menimpa yang awal. */
    const features = regions.features;

    for (const feature of features) {
      const id = feature.properties.id;
      const region = Db.getRegion(id);
      if (!region) continue;
      const { cultures, heritage } = this.recordsFor(id);
      const total = cultures.length + heritage.length;
      const dim = !this.matchesQuery(region) ||
        (this.state.type !== "all" && region.type !== this.state.type);
      const active = this.state.selected === id && !this.state.heritage;
      const classes = ["geo-region", Geo.tone(total)];
      if (dim) classes.push("is-dim");
      if (active) classes.push("is-active");

      const tip = `${region.name} — ${cultures.length} budaya, ${heritage.length} warisan`;
      paths.push(`<path class="${classes.join(" ")}" d="${Geo.path(feature.geometry, { minArea: 0.0016 })}" data-region="${UI.escapeHtml(id)}" data-tip="${UI.escapeHtml(tip)}" tabindex="0" role="button" aria-label="${UI.escapeHtml(tip)}"><title>${UI.escapeHtml(tip)}</title></path>`);
    }

    /* Label wilayah besar + titik semua wilayah. */
    for (const region of this.allRegions()) {
      if (!region.mapLat || !region.mapLng) continue;
      const point = Geo.project(region.mapLng, region.mapLat);
      const isKota = region.type === "kota";
      const dim = !this.matchesQuery(region) ||
        (this.state.type !== "all" && region.type !== this.state.type);

      if (Geo.LABEL_IDS.has(region.id)) {
        const name = this.SHORT_LABELS[region.id] || region.name
          .replace(/^Kabupaten /, "")
          .replace(/^Kota /, "")
          .replace("Kepulauan ", "");
        const labelY = Math.max(16, point.y - 11 + (this.LABEL_DY[region.id] || 0));
        paths.push(`<text class="geo-label" x="${point.x.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" opacity="${dim ? "0.35" : "1"}">${UI.escapeHtml(name)}</text>`);
      }

      paths.push(`<circle class="geo-dot ${isKota ? "geo-dot--kota" : ""}" cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="${isKota ? 5 : 4}" opacity="${dim ? "0.4" : "1"}" pointer-events="none"></circle>`);
    }

    /* Titik situs warisan. */
    if (this.state.showHeritage) {
      for (const site of this.visibleHeritage()) {
        const point = Geo.project(site.lng, site.lat);
        const isActive = this.state.heritage === site.id;
        paths.push(`<g class="geo-heritage-pin" data-heritage="${UI.escapeHtml(site.id)}" data-tip="${UI.escapeHtml(site.title)}" transform="translate(${point.x.toFixed(1)} ${point.y.toFixed(1)})" role="button" tabindex="0" aria-label="${UI.escapeHtml(site.title)}">
          <circle r="${isActive ? 10 : 8}"></circle>
          <text y="3.5" text-anchor="middle">◆</text>
          <title>${UI.escapeHtml(site.title)}</title>
        </g>`);
      }
    }

    svg.innerHTML = paths.join("");
  },

  renderIndex() {
    const host = document.getElementById("region-index");
    const regions = this.allRegions().filter((region) => this.matchesQuery(region));
    host.replaceChildren();

    for (const region of regions) {
      const { cultures, heritage } = this.recordsFor(region.id);
      const total = cultures.length + heritage.length;
      const button = UI.el("button", { type: "button", "data-index-region": region.id }, [
        UI.el("span", { text: region.name }),
        UI.el("span", { class: "idx-count", text: `${total} entri` }),
      ]);
      button.addEventListener("click", () => this.selectRegion(region.id, { scroll: true }));
      host.append(UI.el("li", {}, [button]));
    }

    const note = document.getElementById("index-note");
    if (note) note.textContent = regions.length === 24 ? "" : `${regions.length} wilayah cocok`;
  },

  /* ---------- Panel detail ---------- */

  renderPanel() {
    const panel = document.getElementById("map-panel");
    if (this.state.heritage) {
      this.renderHeritagePanel(panel);
    } else if (this.state.selected) {
      this.renderRegionPanel(panel);
    } else {
      this.renderDefaultPanel(panel);
    }
  },

  renderDefaultPanel(panel) {
    const top = this.allRegions()
      .map((region) => ({ region, total: this.countFor(region.id) }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);

    panel.innerHTML = `
      <div class="map-panel__card">
        <h2 class="map-panel__title">Mulai dari wilayah mana?</h2>
        <p class="map-panel__sub">Klik salah satu wilayah pada peta, atau pilih dari indeks di bawah.</p>
        <ol class="map-entry-list">
          ${top.map(({ region, total }) => `
            <li>
              <span class="entry-dot" aria-hidden="true"></span>
              <span><a href="#region=${encodeURIComponent(region.id)}" data-jump-region="${UI.escapeHtml(region.id)}">${UI.escapeHtml(region.name)}</a>
              <small> · ${total} entri</small></span>
            </li>`).join("")}
        </ol>
      </div>
      <div class="map-panel__card">
        <h2 class="map-panel__title">Tentang peta ini</h2>
        <p class="map-panel__sub">Satu titik mewakili satu situs warisan yang punya koordinat. Wilayah berwarna gelap memiliki lebih banyak entri budaya.</p>
        <p class="map-note">Data batas wilayah: geoBoundaries/OpenStreetMap (ODbL). Koordinat situs masih perkiraan, jadi gunakan tautan Google Maps untuk pengecekan akhir.</p>
      </div>`;

    panel.querySelectorAll("[data-jump-region]").forEach((link) => {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        this.selectRegion(link.dataset.jumpRegion);
      });
    });
  },

  renderRegionPanel(panel) {
    const region = Db.getRegion(this.state.selected);
    if (!region) { this.renderDefaultPanel(panel); return; }

    const { cultures, heritage } = this.recordsFor(region.id);
    const lat = region.mapLat ?? region.lat;
    const lng = region.mapLng ?? region.lng;
    const categoryCounts = {};
    for (const record of cultures) {
      const label = Db.categoryLabel(record) || "Lainnya";
      categoryCounts[label] = (categoryCounts[label] || 0) + 1;
    }

    const cultureItems = cultures.slice(0, 8).map((record) => `
      <li><span class="entry-dot" aria-hidden="true"></span>
        <span><a href="${UI.detailUrl("cultures", record.id)}">${UI.escapeHtml(record.title)}</a>
        <small> · ${UI.escapeHtml(Db.categoryLabel(record) || "Budaya")}</small></span>
      </li>`).join("");

    const heritageItems = heritage.slice(0, 8).map((record) => `
      <li><span class="entry-dot" aria-hidden="true"></span>
        <span><a href="${UI.detailUrl("heritage", record.id)}">${UI.escapeHtml(record.title)}</a>
        <small> · ${UI.escapeHtml(this.KIND_LABELS[record.kind] || "Warisan")}</small></span>
      </li>`).join("");

    const categoryLine = Object.entries(categoryCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([label, count]) => `${UI.escapeHtml(label)} (${count})`)
      .join(" · ");

    panel.innerHTML = `
      <div class="map-panel__card">
        <div class="map-panel__title">
          <h2 style="margin:0;font-size:1.35rem">${UI.escapeHtml(region.name)}</h2>
          <span class="badge badge--category">${region.type === "kota" ? "Kota" : "Kabupaten"}</span>
        </div>
        <p class="map-panel__sub">
          ${region.capital && region.capital !== "—" ? `Ibu kota: ${UI.escapeHtml(region.capital)} · ` : ""}
          Kode wilayah ${UI.escapeHtml(region.code || "—")}
        </p>
        <div class="map-stats">
          <div class="map-stat"><strong>${cultures.length}</strong><span>entri budaya</span></div>
          <div class="map-stat"><strong>${heritage.length}</strong><span>warisan</span></div>
          <div class="map-stat"><strong>${cultures.length + heritage.length}</strong><span>total</span></div>
        </div>
        ${categoryLine ? `<p class="help-text" style="margin-bottom:0.8rem">Kategori: ${categoryLine}</p>` : ""}
        <div class="map-actions">
          <a class="btn btn--primary btn--sm" href="${UI.gmapsUrl({ lat, lng })}" target="_blank" rel="noopener noreferrer">Buka di Google Maps ↗</a>
          <a class="btn btn--outline btn--sm" href="https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}" target="_blank" rel="noopener noreferrer">Rute</a>
          <a class="btn btn--ghost btn--sm" href="encyclopedia.html?region=${encodeURIComponent(region.id)}">Lihat entri</a>
        </div>
        <iframe class="map-embed" title="Peta Google untuk ${UI.escapeHtml(region.name)}" src="${UI.gmapsEmbed(lat, lng, 9)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
        <p class="map-note">Peta Google di atas memakai koordinat pusat wilayah (${Number(lat).toFixed(3)}, ${Number(lng).toFixed(3)}).</p>
      </div>

      <div class="map-panel__card">
        <h2 class="map-panel__title" style="font-size:1.05rem">Budaya di wilayah ini</h2>
        ${cultures.length ? `<ul class="map-entry-list">${cultureItems}</ul>
          ${cultures.length > 8 ? `<p class="help-text" style="margin-top:0.5rem">+${cultures.length - 8} entri lainnya di ensiklopedia.</p>` : ""}` :
          '<p class="help-text">Belum ada entri budaya untuk wilayah ini.</p>'}
      </div>

      ${heritage.length ? `<div class="map-panel__card">
        <h2 class="map-panel__title" style="font-size:1.05rem">Warisan &amp; situs</h2>
        <ul class="map-entry-list">${heritageItems}</ul>
      </div>` : ""}`;
  },

  renderHeritagePanel(panel) {
    const site = Db.get("heritage", this.state.heritage);
    if (!site) { this.state.heritage = ""; this.renderDefaultPanel(panel); return; }

    const regionLinks = (site.regionIds || [])
      .map((id) => Db.getRegion(id))
      .filter(Boolean)
      .map((region) => `<a href="#region=${encodeURIComponent(region.id)}" data-jump-region="${UI.escapeHtml(region.id)}">${UI.escapeHtml(region.name)}</a>`)
      .join(" · ");

    panel.innerHTML = `
      <div class="map-panel__card">
        <p class="help-text" style="margin-bottom:0.2rem">Situs warisan</p>
        <h2 class="map-panel__title" style="font-size:1.3rem">${UI.escapeHtml(site.title)}</h2>
        <p class="map-panel__sub">${UI.escapeHtml(this.KIND_LABELS[site.kind] || "Warisan")} · ${regionLinks || "Wilayah belum tercatat"}</p>
        <p style="font-size:0.9rem">${UI.escapeHtml(site.summary || "")}</p>
        <div class="map-actions">
          <a class="btn btn--primary btn--sm" href="${UI.gmapsUrl({ lat: site.lat, lng: site.lng })}" target="_blank" rel="noopener noreferrer">Lacak di Google Maps ↗</a>
          <a class="btn btn--outline btn--sm" href="${UI.detailUrl("heritage", site.id)}">Buka detail</a>
          <button class="btn btn--ghost btn--sm" type="button" id="back-to-region">Kembali</button>
        </div>
        <iframe class="map-embed" title="Peta Google untuk ${UI.escapeHtml(site.title)}" src="${UI.gmapsEmbed(site.lat, site.lng, 13)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
        <p class="map-note">${UI.escapeHtml(site.mapNote || "Koordinat situs masih perkiraan.")}</p>
      </div>`;

    panel.querySelectorAll("[data-jump-region]").forEach((link) => {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        this.selectRegion(link.dataset.jumpRegion);
      });
    });
    panel.querySelector("#back-to-region").addEventListener("click", () => {
      this.state.heritage = "";
      this.updateHash();
      this.renderMap();
      this.renderPanel();
    });
  },

  renderLegendNote() {
    this.renderMap();
  },

  /* ---------- Aksi ---------- */

  selectRegion(id, { scroll = false } = {}) {
    this.state.selected = id;
    this.state.heritage = "";
    this.updateHash();
    this.renderMap();
    this.renderPanel();
    if (scroll) {
      document.getElementById("map-svg-wrap").scrollIntoView({ behavior: "smooth", block: "center" });
    }
  },

  selectHeritage(id) {
    const site = Db.get("heritage", id);
    if (!site) return;
    this.state.heritage = id;
    if (site.regionIds && site.regionIds.length) this.state.selected = site.regionIds[0];
    this.updateHash();
    this.renderMap();
    this.renderPanel();
  },

  updateHash() {
    const params = new URLSearchParams();
    if (this.state.selected && !this.state.heritage) params.set("region", this.state.selected);
    if (this.state.heritage) {
      params.set("region", this.state.selected);
      params.set("heritage", this.state.heritage);
    }
    const hash = params.toString();
    history.replaceState(null, "", hash ? `#${hash}` : location.pathname + location.search);
  },
};

document.addEventListener("DOMContentLoaded", () => MapPage.init());
