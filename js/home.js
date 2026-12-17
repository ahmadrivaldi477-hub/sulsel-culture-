/* =========================================================
   home.js — Halaman beranda.
   Hero sliding carousel, rekomendasi budaya terkurasi,
   kategori cepat, entri unggulan, statistik, dan mini peta.
   ========================================================= */

"use strict";

const Home = {

  async init() {
    await Db.init();
    await Geo.load();

    this.initHeroCarousel();
    this.wireHeroSearch();
    this.renderRecommendations();
    this.renderQuickCategories();
    this.renderFeatured();
    this.renderFacts();
    this.renderMiniMap();
  },

  /* ================= HERO SLIDING CAROUSEL ================= */
  initHeroCarousel() {
    const slides = [...document.querySelectorAll(".hero-slide")];
    const badge = document.getElementById("hero-slide-badge");
    const dotsContainer = document.getElementById("hero-dots");
    const prevBtn = document.getElementById("hero-prev-btn");
    const nextBtn = document.getElementById("hero-next-btn");

    if (slides.length === 0) return;

    let currentIndex = 0;
    let timer = null;

    // Build dots
    dotsContainer.replaceChildren();
    slides.forEach((_, idx) => {
      const dot = UI.el("button", {
        class: `hero-dot ${idx === 0 ? "is-active" : ""}`,
        type: "button",
        "aria-label": `Lompat ke foto ${idx + 1}`,
      });
      dot.addEventListener("click", () => {
        goTo(idx);
        restartTimer();
      });
      dotsContainer.append(dot);
    });

    const updateDisplay = () => {
      slides.forEach((s, idx) => {
        s.classList.toggle("is-active", idx === currentIndex);
      });
      const dots = dotsContainer.querySelectorAll(".hero-dot");
      dots.forEach((d, idx) => {
        d.classList.toggle("is-active", idx === currentIndex);
      });

      const current = slides[currentIndex];
      const title = current.dataset.title || "";
      const place = current.dataset.place || "";
      if (badge) {
        badge.textContent = `📍 ${title} · ${place}`;
      }
    };

    const goTo = (idx) => {
      currentIndex = (idx + slides.length) % slides.length;
      updateDisplay();
    };

    const next = () => goTo(currentIndex + 1);
    const prev = () => goTo(currentIndex - 1);

    if (nextBtn) nextBtn.addEventListener("click", () => { next(); restartTimer(); });
    if (prevBtn) prevBtn.addEventListener("click", () => { prev(); restartTimer(); });

    const startTimer = () => {
      timer = setInterval(next, 5000);
    };
    const restartTimer = () => {
      clearInterval(timer);
      startTimer();
    };

    // Pause on hover
    const heroSection = document.querySelector(".hero");
    if (heroSection) {
      heroSection.addEventListener("mouseenter", () => clearInterval(timer));
      heroSection.addEventListener("mouseleave", () => startTimer());
    }

    updateDisplay();
    startTimer();
  },

  /* ================= REKOMENDASI TERKURASI ================= */
  renderRecommendations() {
    const track = document.getElementById("rec-slider-track");
    const prevBtn = document.getElementById("rec-prev-btn");
    const nextBtn = document.getElementById("rec-next-btn");
    const tabs = [...document.querySelectorAll(".rec-tab")];
    if (!track) return;

    // Gabungkan data budaya dan warisan pilihan untuk kurasi rekomendasi
    const allCultures = Db.list("cultures");
    const allHeritage = Db.list("heritage");

    // Mapping item rekomendasi
    const getItems = (filter = "semua") => {
      let pool = [];

      if (filter === "semua") {
        pool = [
          ...allHeritage.filter((h) => ["her-001", "her-002", "her-004", "her-005"].includes(h.id)),
          ...allCultures.filter((c) => ["cul-001", "cul-003", "cul-009", "cul-010", "cul-011", "cul-013", "cul-016", "cul-019", "cul-027"].includes(c.id)),
        ];
      } else if (filter === "ikon") {
        pool = [
          ...allHeritage.filter((h) => ["her-001", "her-002"].includes(h.id)),
          ...allCultures.filter((c) => ["cul-001", "cul-002", "cul-003", "cul-009", "cul-013", "cul-019"].includes(c.id)),
        ];
      } else if (filter === "adat") {
        pool = allCultures.filter((c) => ["adat-istiadat", "kesenian"].includes(c.categoryId));
      } else if (filter === "arsitektur") {
        pool = [
          ...allHeritage.filter((h) => ["situs-sejarah", "perkampungan-adat", "situs-prasejarah"].includes(h.kind)),
          ...allCultures.filter((c) => ["rumah-adat", "sejarah"].includes(c.categoryId)),
        ];
      } else if (filter === "kuliner") {
        pool = allCultures.filter((c) => c.categoryId === "kuliner");
      }

      return pool;
    };

    const renderCards = (items) => {
      track.replaceChildren();

      for (const item of items) {
        const isHeritage = item.id.startsWith("her-");
        const entity = isHeritage ? "heritage" : "cultures";
        const primaryMedia = item.mediaIds && item.mediaIds[0] ? Db.getMedia(item.mediaIds[0]) : null;
        const imgUrl = primaryMedia && primaryMedia.url ? primaryMedia.url : "assets/img/pinisi.jpg";

        const regionName = (item.regionIds && item.regionIds[0])
          ? (Db.getRegion(item.regionIds[0])?.name || "Sulawesi Selatan")
          : "Sulawesi Selatan";

        const card = UI.el("article", { class: "rec-card" }, [
          UI.el("div", { class: "rec-card__media" }, [
            UI.el("img", {
              src: imgUrl,
              alt: item.title,
              loading: "lazy",
            }),
            UI.el("span", {
              class: `rec-card__badge badge ${isHeritage ? "badge--kind" : "badge--" + (item.categoryId || "suku")}`,
              text: isHeritage ? (item.period ? "Warisan Bersejarah" : "Warisan Takbenda") : (Db.getCategory(item.categoryId)?.name || "Budaya"),
            }),
            UI.el("span", { class: "rec-card__region", text: `📍 ${regionName}` }),
          ]),
          UI.el("div", { class: "rec-card__body" }, [
            item.localName ? UI.el("div", { class: "rec-card__local", text: item.localName }) : null,
            UI.el("h3", { class: "rec-card__title" }, [
              UI.el("a", {
                href: `detail.html?type=${entity}&id=${encodeURIComponent(item.id)}`,
                text: item.title,
              }),
            ]),
            UI.el("p", { class: "rec-card__summary", text: item.summary || "" }),
            UI.el("div", { class: "rec-card__footer" }, [
              UI.el("span", {
                class: "badge badge--status",
                text: isHeritage ? "⭐ Warisan Dunia / Cagar Budaya" : "✓ Budaya Terverifikasi",
              }),
              UI.el("a", {
                class: "btn btn--sm btn--gold",
                href: `detail.html?type=${entity}&id=${encodeURIComponent(item.id)}`,
                text: "Pelajari →",
              }),
            ]),
          ]),
        ]);

        track.append(card);
      }
    };

    // Render default tab
    renderCards(getItems("semua"));

    // Wire tabs
    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        tabs.forEach((t) => t.classList.remove("is-active"));
        tab.classList.add("is-active");
        const filter = tab.dataset.filter || "semua";
        renderCards(getItems(filter));
        track.scrollTo({ left: 0, behavior: "smooth" });
      });
    });

    // Wire slider controls
    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        track.scrollBy({ left: -330, behavior: "smooth" });
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        track.scrollBy({ left: 330, behavior: "smooth" });
      });
    }
  },

  /* Kotak pencarian hero -> menuju halaman pencarian lanjutan. */
  wireHeroSearch() {
    const form = document.getElementById("hero-search-form");
    const input = document.getElementById("hero-search-input");
    if (!form || !input) return;

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const query = input.value.trim();
      location.href = query
        ? `search.html?q=${encodeURIComponent(query)}`
        : "search.html";
    });
  },

  /* 8 kartu kategori + jumlah entrinya. */
  renderQuickCategories() {
    const host = document.getElementById("quick-categories");
    if (!host) return;
    const icons = {
      suku: "👥", bahasa: "🗣️", "rumah-adat": "🏠", pakaian: "👗",
      kuliner: "🍲", kesenian: "🎭", "adat-istiadat": "🌾", sejarah: "📜",
    };

    for (const category of Db.list("categories")) {
      const count =
        Db.list("cultures", { categoryId: category.id }).length +
        Db.list("heritage", { categoryId: category.id }).length;

      host.append(UI.el("a", {
        class: "category-tile",
        href: `encyclopedia.html?category=${encodeURIComponent(category.id)}`,
      }, [
        UI.el("span", { class: "category-tile__icon", "aria-hidden": "true", text: icons[category.id] || "◈" }),
        UI.el("span", { class: "category-tile__name", text: category.name }),
        UI.el("span", { class: "category-tile__count", text: `${count} entri` }),
      ]));
    }
  },

  /* Entri unggulan (featured) dari budaya + warisan, maksimal 6. */
  renderFeatured() {
    const host = document.getElementById("featured-grid");
    const empty = document.getElementById("featured-empty");
    if (!host) return;

    const featured = [
      ...Db.list("cultures", { featured: true }),
      ...Db.list("heritage", { featured: true }),
    ]
      .sort((a, b) => a.title.localeCompare(b.title))
      .slice(0, 6);

    if (featured.length === 0) {
      if (empty) empty.hidden = false;
      return;
    }

    for (const record of featured) {
      const entity = record.id.startsWith("her-") ? "heritage" : "cultures";
      host.append(UI.renderEntryCard(entity, record));
    }
  },

  /* Strip angka statistik. */
  renderFacts() {
    const host = document.getElementById("fact-strip");
    if (!host) return;
    const facts = [
      { value: Db.list("cultures").length, label: "Entri ensiklopedia budaya" },
      { value: Db.list("heritage").length, label: "Warisan & peninggalan" },
      { value: Db.list("media", { type: "image" }).length, label: "Foto galeri terverifikasi" },
      { value: Db.list("regions").length, label: "Kabupaten & kota" },
    ];

    for (const fact of facts) {
      host.append(UI.el("div", { class: "fact" }, [
        UI.el("div", { class: "fact__value", text: String(fact.value) }),
        UI.el("div", { class: "fact__label", text: fact.label }),
      ]));
    }
  },

  /* Mini peta: batas wilayah asli dari GeoJSON, diwarnai sesuai jumlah entri. */
  renderMiniMap() {
    const host = document.getElementById("mini-map-visual");
    const { province, regions } = Geo._cache || {};
    if (!host || !regions) return;

    const parts = [];
    if (province && province.features && province.features[0]) {
      parts.push(`<path class="geo-province" d="${Geo.path(province.features[0].geometry, { minArea: 0.003 })}"></path>`);
    }

    for (const feature of regions.features) {
      const id = feature.properties.id;
      const region = Db.getRegion(id);
      if (!region) continue;
      const total =
        Db.list("cultures", { regionId: id }).length +
        Db.list("heritage", { regionId: id }).length;
      const tip = `${region.name} — ${total} entri`;
      parts.push(`<a href="map.html#region=${encodeURIComponent(id)}"><path class="geo-region ${Geo.tone(total)}" d="${Geo.path(feature.geometry, { minArea: 0.0016 })}"><title>${UI.escapeHtml(tip)}</title></path></a>`);
    }

    const [w, h] = [Geo.WIDTH, Geo.HEIGHT];
    host.innerHTML = `<svg class="mini-map__svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Peta sebaran entri budaya per kabupaten dan kota di Sulawesi Selatan">${parts.join("")}</svg>`;
  },
};

document.addEventListener("DOMContentLoaded", () => Home.init());
