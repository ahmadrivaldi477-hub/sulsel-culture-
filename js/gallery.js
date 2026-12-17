/* =========================================================
   gallery.js — Galeri media terpusat.
   Menampilkan semua foto/video/audio, filter kategori & daerah,
   serta lightbox dengan kredit, lisensi, sumber, entri induk,
   dan tautan Google Maps.
   ========================================================= */

"use strict";

const GalleryPage = {

  state: { type: "image", category: "", region: "" },
  _lastFocus: null,

  async init() {
    await Db.init();

    const params = UI.getUrlParams();
    this.state.type = params.get("type") || "image";
    this.state.category = params.get("category") || "";
    this.state.region = params.get("region") || "";

    this.renderFilters();
    this.wireLightbox();
    this.render();
  },

  renderFilters() {
    const type = document.getElementById("gallery-type");
    type.value = this.state.type;
    type.addEventListener("change", () => {
      this.state.type = type.value;
      this.render();
    });

    const category = document.getElementById("gallery-category");
    category.append(UI.el("option", { value: "", text: "Semua kategori" }));
    for (const item of Db.list("categories")) {
      category.append(UI.el("option", { value: item.id, text: item.name }));
    }
    category.value = this.state.category;
    category.addEventListener("change", () => {
      this.state.category = category.value;
      this.render();
    });

    const region = document.getElementById("gallery-region");
    region.append(UI.el("option", { value: "", text: "Semua daerah" }));
    const regions = [...Db.list("regions")].sort((a, b) => a.name.localeCompare(b.name));
    for (const item of regions) {
      region.append(UI.el("option", { value: item.id, text: item.name }));
    }
    region.value = this.state.region;
    region.addEventListener("change", () => {
      this.state.region = region.value;
      this.render();
    });
  },

  mediaList() {
    const filters = {};
    if (this.state.type !== "all") filters.type = this.state.type;
    if (this.state.category) filters.categoryId = this.state.category;
    if (this.state.region) filters.regionId = this.state.region;
    return Db.list("media", filters).sort((a, b) => a.title.localeCompare(b.title));
  },

  render() {
    const params = new URLSearchParams();
    if (this.state.type !== "image") params.set("type", this.state.type);
    if (this.state.category) params.set("category", this.state.category);
    if (this.state.region) params.set("region", this.state.region);
    UI.setUrlParams(params);

    const list = this.mediaList();
    const grid = document.getElementById("gallery-grid");
    const empty = document.getElementById("gallery-empty");
    grid.replaceChildren();

    document.getElementById("gallery-count").textContent =
      list.length === 1 ? "1 media" : `${list.length} media`;

    if (list.length === 0) {
      empty.hidden = false;
      return;
    }
    empty.hidden = true;

    for (const media of list) {
      grid.append(this.renderCard(media));
    }
  },

  renderCard(media) {
    const card = UI.el("button", {
      class: "gallery-card",
      type: "button",
      "data-media-id": media.id,
      "aria-label": `Buka pratinjau ${media.title}`,
    });

    const visual = UI.el("div", { class: "gallery-card__media" });
    if (media.type === "image" && media.url) {
      visual.append(UI.el("img", {
        src: media.url,
        alt: media.title,
        loading: "lazy",
        decoding: "async",
      }));
    } else {
      const icon = media.type === "video" ? "▶" : media.type === "audio" ? "♪" : "◈";
      visual.append(UI.el("span", { text: icon }));
    }

    const badges = UI.el("div", { class: "gallery-card__badges" }, [
      UI.el("span", {
        class: "badge",
        text: { image: "Foto", video: "Video", audio: "Audio" }[media.type] || "Media",
      }),
    ]);
    const category = media.categoryId ? Db.getCategory(media.categoryId) : null;
    if (category) badges.append(UI.el("span", { class: "badge badge--category", text: category.name }));

    const body = UI.el("div", { class: "gallery-card__body" }, [
      UI.el("h3", { class: "gallery-card__title", text: media.title }),
      UI.el("p", { class: "gallery-card__meta", text: media.credit || "Kredit belum dicantumkan" }),
    ]);

    card.append(visual, badges, body);
    card.addEventListener("click", () => this.openLightbox(media.id));
    return card;
  },

  /* Cari entri budaya/warisan yang memakai media ini. */
  findParents(mediaId) {
    const parents = [];
    for (const entity of ["cultures", "heritage"]) {
      for (const record of Db.list(entity)) {
        if ((record.mediaIds || []).includes(mediaId)) parents.push({ entity, record });
      }
    }
    return parents;
  },

  /* Titik Google Maps untuk media: pakai koordinat situs warisan
     bila ada, kalau tidak koordinat pusat wilayah pertama. */
  locationFor(media, parents) {
    const heritage = parents.find(({ entity, record }) => entity === "heritage" && Number.isFinite(record.lat));
    if (heritage) {
      return {
        lat: heritage.record.lat,
        lng: heritage.record.lng,
        label: heritage.record.title,
      };
    }
    const regionId = (media.regionIds || [])[0];
    const region = regionId ? Db.getRegion(regionId) : null;
    if (region) {
      return {
        lat: region.mapLat ?? region.lat,
        lng: region.mapLng ?? region.lng,
        label: region.name,
      };
    }
    return null;
  },

  wireLightbox() {
    const box = document.getElementById("lightbox");
    document.getElementById("lightbox-close").addEventListener("click", () => this.closeLightbox());
    box.addEventListener("click", (event) => {
      if (event.target === box) this.closeLightbox();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !box.hidden) this.closeLightbox();
    });
  },

  openLightbox(mediaId) {
    const media = Db.get("media", mediaId);
    if (!media) return;

    this._lastFocus = document.activeElement;
    const box = document.getElementById("lightbox");
    const mediaHost = document.getElementById("lightbox-media");
    const body = document.getElementById("lightbox-body");
    mediaHost.replaceChildren();
    body.replaceChildren();

    if (media.type === "image" && media.url) {
      const image = UI.el("img", { src: media.url, alt: media.title });
      image.addEventListener("error", () => {
        image.replaceWith(UI.el("div", { class: "map-empty-embed", text: "Gambar belum dapat dimuat." }));
      }, { once: true });
      mediaHost.append(image);
    } else if (media.type === "video" && media.url) {
      mediaHost.append(UI.el("video", { src: media.url, controls: "", playsinline: "" }));
    } else if (media.type === "audio" && media.url) {
      mediaHost.append(UI.el("audio", { src: media.url, controls: "" }));
    } else {
      mediaHost.append(UI.el("div", { class: "map-empty-embed", text: "Media ini belum punya berkas (slot data contoh)." }));
    }

    const parents = this.findParents(media.id);
    const location = this.locationFor(media, parents);

    body.append(UI.el("h2", { id: "lightbox-title", text: media.title }));
    if (media.caption) body.append(UI.el("p", { text: media.caption }));

    /* AI ringkas di bawah deskripsi foto, misalnya saat membuka
       "Tradisi Ma'Nene' Toraja" dari galeri. */
    body.append(UI.el("div", { style: "margin:0.5rem 0 0.9rem" }, [
      UI.el("a", {
        class: "btn btn--gold btn--sm",
        href: `assistant.html?q=${encodeURIComponent(`Jelaskan ${media.title}`)}`,
        text: "✦ Tanya AI tentang media ini",
      }),
    ]));

    const dl = UI.el("dl", { class: "lightbox__meta" });
    const rows = [
      ["Kredit", media.credit || "—"],
      ["Lisensi", media.license || "—"],
      ["Jenis", { image: "Foto", video: "Video", audio: "Audio" }[media.type] || "Media"],
    ];
    for (const [label, value] of rows) {
      dl.append(UI.el("div", {}, [UI.el("dt", { text: label }), UI.el("dd", { text: value })]));
    }
    body.append(dl);

    const links = UI.el("div", { class: "lightbox__links" });
    if (media.sourceUrl) {
      links.append(UI.el("a", {
        class: "btn btn--outline btn--sm",
        href: media.sourceUrl,
        target: "_blank",
        rel: "noopener noreferrer",
        text: "Sumber asli ↗",
      }));
    }
    if (location) {
      links.append(UI.el("a", {
        class: "btn btn--primary btn--sm",
        href: UI.gmapsUrl({ lat: location.lat, lng: location.lng }),
        target: "_blank",
        rel: "noopener noreferrer",
        text: "Lacak di Google Maps ↗",
      }));
    }
    body.append(links);

    if (parents.length) {
      const section = UI.el("div", { style: "margin-top:1rem" }, [
        UI.el("h3", { style: "font-size:0.95rem;margin-bottom:0.4rem", text: "Dipakai di entri" }),
      ]);
      const ul = UI.el("ul", { class: "aside-list" });
      for (const { entity, record } of parents) {
        ul.append(UI.el("li", {}, [
          UI.el("a", { href: UI.detailUrl(entity, record.id), text: record.title }),
        ]));
      }
      section.append(ul);
      body.append(section);
    }

    if (location) {
      const map = UI.el("iframe", {
        class: "map-embed",
        src: UI.gmapsEmbed(location.lat, location.lng, 12),
        title: `Lokasi ${location.label} di Google Maps`,
        loading: "lazy",
        referrerpolicy: "no-referrer-when-downgrade",
      });
      map.setAttribute("allowfullscreen", "");
      body.append(UI.el("div", { style: "margin-top:1rem" }, [
        UI.el("p", { class: "help-text", text: `Lokasi perkiraan: ${location.label}` }),
        map,
      ]));
    }

    box.hidden = false;
    document.body.style.overflow = "hidden";
    document.getElementById("lightbox-close").focus();
  },

  closeLightbox() {
    document.getElementById("lightbox").hidden = true;
    document.body.style.overflow = "";
    if (this._lastFocus && this._lastFocus.focus) this._lastFocus.focus();
  },
};

document.addEventListener("DOMContentLoaded", () => GalleryPage.init());
