/* =========================================================
   detail.js — Halaman detail satu entri (budaya atau warisan).
   URL: detail.html?type=culture|heritage&id=...

   Isi: judul, nama lokal, badge, ringkasan, isi lengkap, info
   daerah/khusus warisan, galeri media (dengan kredit & lisensi),
   daftar sumber referensi, dan entri terkait.
   ========================================================= */

"use strict";

const Detail = {

  async init() {
    await Db.init();

    /* assistant.js ikut dimuat untuk askGemini() dan collectSources().
       Bagian chat-nya dilewati karena halaman ini tidak punya DOM chat. */
    if (window.Assistant) Assistant.settings = Assistant.loadSettings();

    const params = UI.getUrlParams();
    const entity = params.get("type") === "heritage" ? "heritage" : "cultures";
    const id = params.get("id");
    const record = id ? Db.get(entity, id) : null;

    /* Entri mungkin ada di data tapi belum boleh tampil di publik. */
    const visible = record && Db.isPublicVisible(record).visible;

    if (!visible) {
      this.renderNotFound(entity);
      return;
    }

    this.renderBreadcrumb(entity, record);
    this.renderRecord(entity, record);
  },

  /* ---------- 1. Breadcrumb ---------- */
  renderBreadcrumb(entity, record) {
    const list = document.getElementById("breadcrumb-list");
    const parent = entity === "heritage"
      ? { label: "Warisan & Peninggalan", href: "heritage.html" }
      : { label: "Ensiklopedia", href: "encyclopedia.html" };

    list.replaceChildren(
      UI.el("li", {}, [UI.el("a", { href: "index.html", text: "Beranda" })]),
      UI.el("li", {}, [UI.el("a", { href: parent.href, text: parent.label })]),
      UI.el("li", {}, [UI.el("span", { "aria-current": "page", text: record.title })])
    );
  },

  /* ---------- 2. Entri tidak ditemukan / tidak tampil ---------- */
  renderNotFound() {
    document.getElementById("breadcrumb-list").replaceChildren(
      UI.el("li", {}, [UI.el("a", { href: "index.html", text: "Beranda" })]),
      UI.el("li", {}, [UI.el("span", { "aria-current": "page", text: "Entri" })])
    );

    document.getElementById("detail-root").append(UI.el("div", { class: "empty-state" }, [
      UI.el("h2", { text: "Entri tidak ditemukan" }),
      UI.el("p", { text: "Entri ini mungkin belum ada, sudah dihapus, atau belum terverifikasi untuk ditampilkan di publik." }),
      UI.el("p", {}, [
        "Coba ",
        UI.el("a", { href: "encyclopedia.html", text: "jelajahi ensiklopedia" }),
        " atau ",
        UI.el("a", { href: "search.html", text: "cari dengan kata kunci lain" }),
        ".",
      ]),
    ]));
  },

  /* ---------- 3. Render utama ---------- */
  renderRecord(entity, record) {
    const root = document.getElementById("detail-root");
    const isHeritage = entity === "heritage";

    /* Judul + badge. */
    const titleRow = UI.el("div", { class: "detail-title-row" }, [
      UI.el("h1", { text: record.title }),
      UI.el("span", { class: "badge badge--category", text: Db.categoryLabel(record) || UI.entryTypeLabel(entity) }),
    ]);
    if (isHeritage && record.kind) {
      const kindLabels = {
        "situs-sejarah": "Situs sejarah",
        "situs-prasejarah": "Situs prasejarah",
        "warisan-takbenda": "Warisan takbenda",
        "perkampungan-adat": "Perkampungan adat",
      };
      titleRow.append(UI.el("span", { class: "badge badge--kind", text: kindLabels[record.kind] || record.kind }));
    }
    if (record.isSample) {
      titleRow.append(UI.el("span", { class: "badge badge--draft", text: "data contoh — perlu verifikasi" }));
    }

    const header = UI.el("header", {}, [titleRow]);
    if (record.localName) {
      header.append(UI.el("p", { class: "detail-local-name", text: `Nama lokal: ${record.localName}` }));
    }

    /* Peringatan data contoh. */
    if (record.isSample) {
      header.append(UI.el("div", { class: "notice notice--warning", style: "margin-top:1rem" }, [
        UI.el("span", { "aria-hidden": "true", text: "⚠️" }),
        UI.el("span", { text: "Entri ini masih berupa data contoh dan belum diverifikasi ke sumber asli — jangan dikutip sebagai fakta." }),
      ]));
    }

    /* Ringkasan + fitur AI + isi (dipecah per baris kosong jadi paragraf). */
    const article = UI.el("article", { class: "detail-content" }, [
      UI.el("p", { class: "detail-summary", text: record.summary || "" }),
      this.buildAiBox(entity, record),
    ]);
    const paragraphs = String(record.content || "").split(/\n+/).filter(Boolean);
    for (const text of paragraphs) {
      article.append(UI.el("p", { text }));
    }
    article.append(this.buildQuickFacts(entity, record));

    /* Kolom kiri: judul + isi + galeri + sumber. */
    const mainCol = UI.el("div", {}, [header, article]);
    mainCol.append(this.buildGallery(record));
    mainCol.append(this.buildSources(record));

    /* Kolom kanan: info daerah + lokasi peta + info khusus warisan + penanda. */
    const aside = UI.el("aside", { class: "detail-aside" });
    aside.append(this.buildRegionBox(record));
    const locationBox = this.buildLocationBox(record, isHeritage);
    if (locationBox) aside.append(locationBox);
    if (isHeritage) aside.append(this.buildHeritageBox(record));
    aside.append(this.buildFlagsBox(record));

    root.append(UI.el("div", { class: "detail-layout" }, [mainCol, aside]));

    /* Entri terkait: kategori sama, bukan entri ini. */
    root.append(this.buildRelated(entity, record));
  },

  /* ---------- 3a. Fakta singkat (semua dari field yang sudah ada) ---------- */
  buildQuickFacts(entity, record) {
    const rows = [
      ["Nama lokal", record.localName],
      ["Kategori", Db.categoryLabel(record)],
      ["Daerah", Db.regionNames(record).join(", ")],
    ];
    if (entity === "heritage") {
      const kindLabels = {
        "situs-sejarah": "Situs sejarah",
        "situs-prasejarah": "Situs prasejarah",
        "warisan-takbenda": "Warisan takbenda",
        "perkampungan-adat": "Perkampungan adat",
      };
      rows.push(
        ["Jenis", kindLabels[record.kind] || record.kind],
        ["Periode", record.period],
        ["Pelestarian", record.preservationStatus]
      );
    }

    const filled = rows.filter(([, value]) => value);
    if (filled.length === 0) return document.createDocumentFragment();

    const box = UI.el("aside", { class: "quick-facts", "aria-label": "Fakta singkat entri" }, [
      UI.el("h2", { class: "quick-facts__title", text: "Fakta Singkat" }),
    ]);
    const grid = UI.el("dl", { class: "quick-facts__grid" });
    for (const [label, value] of filled) {
      grid.append(
        UI.el("div", {}, [
          UI.el("dt", { text: label }),
          UI.el("dd", { text: value }),
        ])
      );
    }
    box.append(grid);
    return box;
  },

  /* ---------- 3b. Fitur AI di bawah deskripsi entri ----------
     Memakai entri yang sedang dibuka sebagai konteks utama, jadi
     jawabannya tetap terpaut pada halaman ini. Tanpa API key, jawaban
     disusun dari basis data + entri terkait (hasil Db.search). */
  buildAiBox(entity, record) {
    const box = UI.el("section", { class: "ai-inline", "aria-labelledby": "ai-inline-title" }, [
      UI.el("div", { class: "ai-inline__head" }, [
        UI.el("h2", { class: "ai-inline__title", id: "ai-inline-title", text: "✦ Tanya AI tentang entri ini" }),
        UI.el("span", {
          class: "badge badge--verified",
          id: "ai-inline-mode",
          text: window.Assistant && Assistant.settings.key ? "Mode Gemini siap" : "Mode basis data",
        }),
      ]),
    ]);

    /* Kalimat pembuka HANYa memakai field yang memang ada di data. */
    const labels = [Db.categoryLabel(record), ...Db.regionNames(record)].filter(Boolean);
    box.append(UI.el("p", { class: "ai-inline__intro", text:
      `Bertanya seputar ${record.title}${labels.length ? ` (${labels.join(" · ")})` : ""}. ` +
      "Jawaban mengacu pada entri ini dan entri lain di basis data situs."
    }));

    const input = UI.el("input", {
      class: "input",
      type: "text",
      placeholder: "Mis. Apa yang menarik dari entri ini?",
      "aria-label": "Pertanyaan untuk asisten AI tentang entri ini",
    });
    const button = UI.el("button", { class: "btn btn--primary btn--sm", type: "submit", text: "Tanya AI" });
    const form = UI.el("form", { class: "ai-inline__form" }, [input, button]);
    const answer = UI.el("div", { class: "ai-inline__answer", "aria-live": "polite" });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const question = input.value.trim();
      if (!question) {
        input.focus();
        return;
      }

      button.disabled = true;
      answer.replaceChildren(UI.el("p", { class: "text-soft", text: "Mencari jawaban…" }));

      /* Entri saat ini jadi konteks pertama (paling penting). */
      const context = [{ entity, record, score: 100 }];
      if (window.Assistant) {
        const related = Assistant.findContext(question).top.filter(
          (item) => !(item.entity === entity && item.record.id === record.id)
        );
        context.push(...related.slice(0, 2));
      } else {
        const related = Db.search(question).filter(
          (item) => !(item.entity === entity && item.record.id === record.id)
        );
        context.push(...related.slice(0, 2));
      }

      let aiText = null;
      let aiError = "";
      if (window.Assistant && Assistant.settings.key) {
        const result = await Assistant.askGemini(question, context);
        aiText = result.text;
        aiError = result.error;
      }

      answer.replaceChildren();
      if (aiText) {
        for (const paragraph of aiText.split(/\n{2,}/).filter(Boolean)) {
          answer.append(UI.el("p", { text: paragraph }));
        }
      } else {
        if (aiError) {
          answer.append(UI.el("p", { class: "help-text", text: `Mode AI gagal (${aiError}); jawaban diambil dari basis data.` }));
        }
        answer.append(UI.el("p", { text: `${record.title}: ${record.summary || "Lihat isi entri ini untuk keterangan lengkap."}` }));
        if (context.length > 1) {
          answer.append(UI.el("p", { text: "Entri lain yang ikut menjadi konteks:" }));
          const list = UI.el("ul");
          for (const item of context.slice(1)) {
            list.append(UI.el("li", {}, [
              UI.el("a", { href: UI.detailUrl(item.entity, item.record.id), text: item.record.title }),
            ]));
          }
          answer.append(list);
        }
      }

      /* Sumber tetap ditampilkan supaya jawaban bisa ditelusuri. */
      const sources = window.Assistant ? Assistant.collectSources(context) : [];
      if (sources.length) {
        const sourceBox = UI.el("div", { class: "chat-sources" }, [UI.el("strong", { text: "Sumber: " })]);
        sources.forEach((source, index) => {
          if (index > 0) sourceBox.append(document.createTextNode("; "));
          sourceBox.append(source.url
            ? UI.el("a", { href: source.url, target: "_blank", rel: "noopener noreferrer", text: source.title })
            : document.createTextNode(source.title));
        });
        answer.append(sourceBox);
      }

      button.disabled = false;
      input.value = "";
    });

    box.append(form, answer);
    box.append(UI.el("p", { class: "help-text" }, [
      "Ingin bertanya lebih bebas? ",
      UI.el("a", { href: `assistant.html?q=${encodeURIComponent(`Jelaskan ${record.title}`)}`, text: "Buka asisten lengkap →" }),
    ]));
    return box;
  },

  /* ---------- 4. Kotak daerah terkait ---------- */
  buildRegionBox(record) {
    const box = UI.el("section", { class: "aside-box" }, [
      UI.el("h2", { text: "Daerah terkait" }),
    ]);
    const regions = Db.regionNames(record);

    if (regions.length === 0) {
      box.append(UI.el("p", { class: "text-soft", text: "Belum ada wilayah terkait." }));
      return box;
    }

    const list = UI.el("ul", { class: "aside-list" });
    for (const regionId of record.regionIds || []) {
      const region = Db.getRegion(regionId);
      if (!region) continue;
      list.append(UI.el("li", {}, [
        UI.el("a", {
          href: `map.html#region=${encodeURIComponent(region.id)}`,
          text: region.name,
        }),
        UI.el("small", { class: "text-soft", text: " · peta" }),
      ]));
    }
    box.append(list);
    return box;
  },

  /* ---------- 4b. Kotak lokasi & Google Maps ---------- */
  buildLocationBox(record, isHeritage) {
    let lat = null;
    let lng = null;
    let label = "";

    if (isHeritage && Number.isFinite(record.lat) && Number.isFinite(record.lng)) {
      lat = record.lat;
      lng = record.lng;
      label = record.mapNote || record.title;
    } else {
      const region = (record.regionIds || []).map((id) => Db.getRegion(id)).find(Boolean);
      if (region) {
        lat = region.mapLat ?? region.lat;
        lng = region.mapLng ?? region.lng;
        label = region.name;
      }
    }

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

    const box = UI.el("section", { class: "aside-box" }, [
      UI.el("h2", { text: "Lokasi & Peta" }),
      UI.el("p", { class: "help-text", text: label }),
      UI.el("div", { style: "display:flex;flex-wrap:wrap;gap:0.4rem;margin:0.6rem 0" }, [
        UI.el("a", {
          class: "btn btn--primary btn--sm",
          href: UI.gmapsUrl({ lat, lng }),
          target: "_blank",
          rel: "noopener noreferrer",
          text: "Google Maps ↗",
        }),
        UI.el("a", {
          class: "btn btn--outline btn--sm",
          href: "map.html#region=" + encodeURIComponent((record.regionIds || [])[0] || ""),
          text: "Peta situs",
        }),
      ]),
    ]);

    const frame = UI.el("iframe", {
      class: "map-embed",
      src: UI.gmapsEmbed(lat, lng, isHeritage ? 13 : 10),
      title: `Peta lokasi ${record.title}`,
      loading: "lazy",
      referrerpolicy: "no-referrer-when-downgrade",
    });
    frame.setAttribute("allowfullscreen", "");
    box.append(frame);
    return box;
  },

  /* ---------- 5. Kotak info khusus warisan ---------- */
  buildHeritageBox(record) {
    const box = UI.el("section", { class: "aside-box" }, [UI.el("h2", { text: "Informasi warisan" })]);
    const rows = [
      ["Jenis", record.kind],
      ["Periode", record.period],
      ["Status pelestarian", record.preservationStatus],
    ].filter(([, value]) => value);

    if (rows.length === 0) {
      box.append(UI.el("p", { class: "text-soft", text: "Informasi belum tersedia." }));
      return box;
    }

    const dl = UI.el("dl", {});
    for (const [label, value] of rows) {
      dl.append(
        UI.el("div", { class: "meta-row" }, [
          UI.el("dt", { text: label }),
          UI.el("dd", { text: value }),
        ])
      );
    }
    box.append(dl);
    return box;
  },

  /* ---------- 6. Kotak penanda & riwayat verifikasi ---------- */
  buildFlagsBox(record) {
    const box = UI.el("section", { class: "aside-box" }, [UI.el("h2", { text: "Status entri" })]);
    const dl = UI.el("dl", {});

    const rows = [
      ["Status", UI.statusInfo(record.status).label],
      ["Dibuat oleh", record.createdBy || "—"],
      ["Waktu dibuat", UI.formatDateTime(record.createdAt) || "—"],
    ];
    if (record.status === "verified") {
      rows.push(["Diverifikasi oleh", record.verifiedBy || "—"]);
      rows.push(["Waktu verifikasi", UI.formatDateTime(record.verifiedAt) || "—"]);
    }

    for (const [label, value] of rows) {
      dl.append(UI.el("div", { class: "meta-row" }, [
        UI.el("dt", { text: label }),
        UI.el("dd", { text: value }),
      ]));
    }
    box.append(dl);
    return box;
  },

  /* ---------- 7. Galeri media ---------- */
  buildGallery(record) {
    const section = UI.el("section", { class: "section", "aria-labelledby": "gallery-title" }, [
      UI.el("h2", { class: "section-title", id: "gallery-title", text: "Galeri" }),
    ]);

    const mediaRecords = (record.mediaIds || [])
      .map((id) => Db.getMedia(id))
      .filter(Boolean);

    if (mediaRecords.length === 0) {
      section.append(UI.el("p", { class: "text-soft", text: "Belum ada media untuk entri ini." }));
      return section;
    }

    const grid = UI.el("div", { class: "gallery-grid" });
    for (const media of mediaRecords) {
      const body = UI.el("div", { class: "gallery-item__body" }, [
        UI.el("p", { style: "margin:0", text: media.caption || media.title }),
        UI.el("p", { class: "gallery-item__credit", text: `Kredit: ${media.credit || "—"} · Lisensi: ${media.license || "—"}` }),
      ]);

      let visual;
      if (media.type === "image" && media.url) {
        visual = UI.el("img", { src: media.url, alt: media.title, loading: "lazy", decoding: "async" });
        visual.addEventListener("error", () => {
          visual.replaceWith(UI.el("p", { class: "gallery-item__credit", text: "Gambar belum dapat dimuat." }));
        }, { once: true });
      } else if (media.type === "audio" && media.url) {
        visual = UI.el("audio", { controls: "", src: media.url });
        visual.setAttribute("controls", "");
      } else {
        /* Media slot yang belum diisi URL (video/audio placeholder). */
        body.append(UI.el("p", { class: "gallery-item__credit", text: "Media belum tersedia." }));
      }

      grid.append(UI.el("figure", { class: "gallery-item", style: "margin:0" }, [visual, body].filter(Boolean)));
    }
    section.append(grid);
    return section;
  },

  /* ---------- 8. Daftar sumber referensi ---------- */
  buildSources(record) {
    const section = UI.el("section", { class: "section", "aria-labelledby": "sources-title" }, [
      UI.el("h2", { class: "section-title", id: "sources-title", text: "Sumber Referensi" }),
    ]);

    const sources = (record.sourceIds || [])
      .map((id) => Db.getSource(id))
      .filter(Boolean);

    if (sources.length === 0) {
      section.append(UI.el("p", { class: "text-soft", text: "Belum ada sumber tercatat untuk entri ini." }));
      return section;
    }

    const list = UI.el("ul", { class: "source-list" });
    for (const source of sources) {
      const item = UI.el("li", { class: "source-item" }, [
        UI.el("div", { class: "source-title", text: source.title }),
        UI.el("div", { class: "source-meta", text: [
          source.author, source.year, source.publisher,
        ].filter(Boolean).join(" · ") || "—" }),
      ]);
      if (source.url) {
        item.append(UI.el("a", { href: source.url, target: "_blank", rel: "noopener noreferrer", text: "Kunjungi sumber ↗" }));
      }
      list.append(item);
    }
    section.append(list);

    if (sources.some((source) => source.title.startsWith("[Contoh]") || !source.url)) {
      section.append(UI.el("p", {
        class: "help-text",
        text: "Sumber bertanda [Contoh] masih placeholder — perlu diganti dengan referensi asli oleh kelompok sebelum presentasi akhir.",
      }));
    }
    return section;
  },

  /* ---------- 9. Entri terkait ---------- */
  buildRelated(entity, record) {
    /* Entri terkait = kategori sama ATAU berbagi daerah, bukan diri sendiri. */
    const sameCategory = Db.list(entity, { categoryId: record.categoryId })
      .filter((item) => item.id !== record.id);

    const regionIds = new Set(record.regionIds || []);
    const sameRegion = Db.list(entity)
      .filter((item) => item.id !== record.id && (item.regionIds || []).some((id) => regionIds.has(id)))
      .filter((item) => !sameCategory.includes(item));

    const related = [...sameCategory, ...sameRegion].slice(0, 6);
    if (related.length === 0) return UI.el("div", {});

    const grid = UI.el("div", { class: "card-grid" });
    for (const item of related) {
      grid.append(UI.renderEntryCard(entity, item));
    }

    return UI.el("section", { class: "section", "aria-labelledby": "related-title" }, [
      UI.el("h2", { class: "section-title", id: "related-title", text: "Entri Terkait" }),
      grid,
    ]);
  },
};

document.addEventListener("DOMContentLoaded", () => Detail.init());
