/* =========================================================
   ui.js — Komponen & helper yang dipakai semua halaman.

   Navbar dan footer dirender lewat JS supaya markupnya cukup
   ditulis SEKALI (kalau di-copy ke tiap HTML, 1 perubahan menu
   harus diedit di 10 file).
   ========================================================= */

"use strict";

const UI = {

  /* ---------- Helper 1: escapeHtml ----------
     Mengubah karakter berbahaya menjadi teks biasa.
     DIPAKAI SETIAP KALI menampilkan DATA (dari JSON / admin /
     pengguna) ke halaman, agar sisipan kode jahat tidak
     dijalankan browser (serangan XSS). */
  escapeHtml(text) {
    const map = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return String(text ?? "").replace(/[&<>"']/g, (ch) => map[ch]);
  },

  /* ---------- Helper 2: el() — pembuat elemen DOM ----------
     Cara aman bikin elemen: isi teks lewat textContent
     (bukan innerHTML), jadi data apa pun aman. */
  el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key.startsWith("on") && typeof value === "function") {
        node.addEventListener(key.slice(2), value);
      } else if (value !== null && value !== undefined) {
        node.setAttribute(key, value);
      }
    }
    for (const child of [].concat(children)) {
      if (child === null || child === undefined) continue;
      node.append(child.nodeType ? child : document.createTextNode(child));
    }
    return node;
  },

  /* ---------- Helper 3: tanggal & status ---------- */
  formatDateTime(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString("id-ID", {
      day: "numeric", month: "long", year: "numeric",
    });
  },

  statusInfo(status) {
    const info = {
      draft: { label: "Draft", className: "badge--draft" },
      pending: { label: "Menunggu verifikasi", className: "badge--pending" },
      verified: { label: "Terverifikasi", className: "badge--verified" },
      rejected: { label: "Ditolak", className: "badge--rejected" },
      archived: { label: "Diarsipkan", className: "badge--archived" },
    };
    return info[status] || info.draft;
  },

  renderStatusBadge(status) {
    const info = this.statusInfo(status);
    return this.el("span", { class: `badge ${info.className}`, text: info.label });
  },

  /* ---------- Sesi pengguna (demo, disimpan di localStorage) ---------- */
  getPublicSession() {
    try {
      return JSON.parse(localStorage.getItem(CONFIG.storageKeys.publicSession));
    } catch {
      return null;
    }
  },

  getAdminSession() {
    /* Sesi admin disimpan di sessionStorage, bukan localStorage:
       hanya berlaku untuk tab yang sedang dipakai dan hilang saat
       browser ditutup, sehingga panel tidak terbuka sendiri. */
    try {
      return JSON.parse(sessionStorage.getItem(CONFIG.storageKeys.adminSession));
    } catch {
      return null;
    }
  },

  /* Akun yang sedang aktif: admin diprioritaskan di atas pengunjung. */
  currentAccount() {
    const admin = this.getAdminSession();
    if (admin) return { ...admin, role: "admin", label: admin.user || "admin" };
    const visitor = this.getPublicSession();
    if (visitor) return { ...visitor, role: "publik", label: visitor.name || "Pengunjung" };
    return null;
  },

  logoutPublic() {
    localStorage.removeItem(CONFIG.storageKeys.publicSession);
  },

  /* ---------- Navbar ---------- */
  mountNavbar() {
    const host = document.getElementById("main-nav");
    if (!host) return;

    const account = this.currentAccount();
    const accountLabel = account
      ? `Akun · ${this.escapeHtml(account.label)}`
      : "Masuk";

    /* Catatan: markup di bawah adalah milik kita sendiri
       (bukan data pengguna), jadi aman memakai innerHTML.
       Untuk DATA, selalu pakai escapeHtml() atau el(). */
    host.innerHTML = `
      <header class="navbar">
        <div class="container navbar-inner">
          <a class="brand" href="index.html">
            <svg class="brand-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
              <path d="M3 21c3 4 8 6 13 6s10-2 13-6H3z" fill="var(--color-primary)"></path>
              <path d="M15 6v13h-5l5-13z" fill="var(--color-gold-dark)"></path>
              <path d="M18 10v9h-3l3-9z" fill="var(--color-gold)"></path>
              <path d="M15.6 4v16" stroke="var(--color-ink)" stroke-width="1.4"></path>
            </svg>
            <span class="brand-name">Sulsel <em>Culture</em> AI</span>
          </a>
          <button class="nav-toggle" aria-expanded="false" aria-controls="nav-menu" aria-label="Buka menu navigasi">
            <span class="nav-toggle-bar"></span>
            <span class="nav-toggle-bar"></span>
            <span class="nav-toggle-bar"></span>
          </button>
          <nav id="nav-menu" class="nav-menu" aria-label="Navigasi utama">
            <ul class="nav-list">
              <li><a class="nav-link" data-nav="index" href="index.html">Beranda</a></li>
              <li><a class="nav-link" data-nav="encyclopedia" href="encyclopedia.html">Ensiklopedia</a></li>
              <li><a class="nav-link" data-nav="heritage" href="heritage.html">Warisan</a></li>
              <li><a class="nav-link" data-nav="map" href="map.html">Peta</a></li>
              <li><a class="nav-link" data-nav="gallery" href="gallery.html">Galeri</a></li>
              <li><a class="nav-link" data-nav="lontara" href="lontara.html">Lontara</a></li>
              <li><a class="nav-link nav-link--ai" data-nav="assistant" href="assistant.html">Asisten AI</a></li>
              <li><a class="nav-link nav-link--account${account ? " is-logged" : ""}" data-nav="login" href="login.html">${accountLabel}</a></li>
            </ul>
          </nav>
        </div>
      </header>`;

    this._wireNavbar(host);
  },

  /* Pasang perilaku navbar: buka/tutup menu di HP,
     tombol Esc menutup, dan tandai tautan halaman aktif. */
  _wireNavbar(host) {
    const header = host.querySelector(".navbar");
    const toggle = host.querySelector(".nav-toggle");
    const menu = host.querySelector(".nav-menu");
    if (!header || !toggle || !menu) return;

    const setMenu = (open) => {
      header.classList.toggle("nav-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Tutup menu navigasi" : "Buka menu navigasi");
    };

    toggle.addEventListener("click", () => {
      setMenu(!header.classList.contains("nav-open"));
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && header.classList.contains("nav-open")) setMenu(false);
    });

    /* Klik tautan apa pun menutup menu (khusus layar HP) */
    menu.addEventListener("click", (event) => {
      if (event.target.closest("a")) setMenu(false);
    });

    /* Sorot tautan halaman yang sedang dibuka.
       <body data-page="..."> di tiap HTML menentukan halaman aktif. */
    const alias = { detail: "encyclopedia", search: "encyclopedia" };
    const current = alias[document.body.dataset.page] || document.body.dataset.page || "";
    menu.querySelectorAll(".nav-link").forEach((link) => {
      if (link.dataset.nav === current) {
        link.classList.add("active");
        link.setAttribute("aria-current", "page");
      }
    });
  },

  /* ---------- Footer ---------- */
  mountFooter() {
    const host = document.getElementById("main-footer");
    if (!host) return;

    const year = new Date().getFullYear();
    host.innerHTML = `
      <footer class="site-footer">
        <div class="ornament-strip" aria-hidden="true"></div>
        <div class="container footer-inner">
          <div>
            <p class="footer-brand">${this.escapeHtml(CONFIG.siteName)}</p>
            <p class="footer-tagline">Portal digital eksplorasi budaya Sulawesi Selatan — ensiklopedia, peta, galeri, dan asisten AI yang jawabannya bisa ditelusuri ke sumbernya.</p>
            <p class="footer-note">Proyek tugas UAS Kelompok 2 — Portal Eksplorasi Digital Budaya dan Kearifan Lokal Sulawesi Selatan.</p>
          </div>
          <div>
            <h2 class="footer-heading">Jelajahi</h2>
            <a class="footer-link" href="encyclopedia.html">Ensiklopedia Budaya</a>
            <a class="footer-link" href="heritage.html">Warisan &amp; Sejarah</a>
            <a class="footer-link" href="map.html">Peta Budaya</a>
            <a class="footer-link" href="gallery.html">Galeri Digital</a>
          </div>
          <div>
            <h2 class="footer-heading">Lainnya</h2>
            <a class="footer-link" href="lontara.html">Aksara Lontara</a>
            <a class="footer-link" href="assistant.html">Asisten AI</a>
            <a class="footer-link" href="search.html">Pencarian Lanjutan</a>
            <a class="footer-link" href="login.html">Masuk / Akun</a>
          </div>
        </div>
        <div class="container footer-bottom">
          <span>&copy; ${year} Kelompok 2 — Portal Budaya Sulawesi Selatan.</span>
          <span>Seluruh konten dan media terverifikasi.</span>
        </div>
      </footer>`;
  },

  /* ---------- Helper 4: kartu entri & alat halaman publik ---------- */

  /* Tautan ke halaman detail (type memakai bentuk tunggal untuk URL). */
  detailUrl(entity, id) {
    const type = entity === "heritage" ? "heritage" : "culture";
    return `detail.html?type=${type}&id=${encodeURIComponent(id)}`;
  },

  entryTypeLabel(entity) {
    return { cultures: "Budaya", heritage: "Warisan", media: "Media" }[entity] || "Entri";
  },

  /* Cari media gambar pertama dari daftar media sebuah entri. */
  firstImage(record) {
    for (const id of record.mediaIds || []) {
      const media = Db.getMedia(id);
      if (media && media.type === "image" && media.url) return media;
    }
    return null;
  },

  /* Tautan Google Maps: pakai koordinat bila ada, kalau tidak pakai
     kata kunci nama tempat/wilayah. */
  gmapsUrl({ lat, lng, query } = {}) {
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
    }
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query || "Sulawesi Selatan")}`;
  },

  gmapsEmbed(lat, lng, zoom = 10) {
    return `https://maps.google.com/maps?q=${lat},${lng}&z=${zoom}&output=embed`;
  },

  /* Kartu entri seragam — dipakai beranda, ensiklopedia, warisan,
     dan hasil pencarian, supaya tampilan konsisten di semua halaman. */
  renderEntryCard(entity, record, extraBadges = []) {
    const image = this.firstImage(record);
    const mediaNode = image
      ? this.el("img", { src: image.url, alt: image.title || record.title, loading: "lazy", decoding: "async" })
      : this.el("span", { class: "card__media-text", text: (record.title || "?").slice(0, 2) });

    /* Kalau file foto gagal dimuat, ganti dengan inisial agar kartu tidak
       menunjukkan kotak putih/ikon rusak. */
    if (image) {
      mediaNode.addEventListener("error", () => {
        mediaNode.replaceWith(this.el("span", {
          class: "card__media-text",
          text: (record.title || "?").slice(0, 2),
        }));
      }, { once: true });
    }

    const badges = [this.el("span", { class: "badge badge--category", text: Db.categoryLabel(record) || this.entryTypeLabel(entity) })];
    for (const badge of extraBadges) badges.push(badge);
    if (record.isSample) badges.push(this.el("span", { class: "badge badge--draft", text: "data contoh" }));

    const regions = Db.regionNames(record);
    if (regions.length) {
      badges.push(this.el("span", { class: "badge", text: regions.slice(0, 2).join(" · ") + (regions.length > 2 ? " +" : "") }));
    }

    /* Seluruh kartu dibungkus <a> supaya bisa diklik di bagian mana pun
       (gambar, judul, ringkasan), bukan hanya teks judulnya. Tombol
       "Pelajari" dibuat <span> karena tidak boleh ada tautan di dalam
       tautan. */
    return this.el("a", { class: "card card--link", href: this.detailUrl(entity, record.id) }, [
      this.el("div", { class: "card__media" }, [mediaNode]),
      this.el("div", { class: "card__body" }, [
        this.el("h3", { class: "card__title", text: record.title }),
        this.el("div", { class: "card__meta" }, badges),
        this.el("p", { class: "card__summary", text: record.summary || "" }),
        this.el("span", { class: "btn btn--gold btn--sm card__cta", text: "Pelajari →" }),
      ]),
    ]);
  },

  /* Paginasi seragam. onChange dipanggil dengan nomor halaman baru. */
  renderPagination(host, page, totalPages, onChange) {
    host.replaceChildren();
    if (totalPages <= 1) return;

    /* Susun daftar nomor: 1 … (page-1) page (page+1) … totalPages */
    const numbers = [];
    for (let i = 1; i <= totalPages; i += 1) {
      if (i === 1 || i === totalPages || Math.abs(i - page) <= 1) numbers.push(i);
      else if (numbers[numbers.length - 1] !== "…") numbers.push("…");
    }

    const list = this.el("ul");
    const makeItem = (label, targetPage, disabled = false) => {
      const button = this.el("button", {
        class: "page-link", type: "button", text: String(label), "aria-disabled": String(disabled),
      });
      if (!disabled) button.addEventListener("click", () => onChange(targetPage));
      return this.el("li", {}, [button]);
    };

    list.append(makeItem("‹ Sebelumnya", page - 1, page <= 1));
    for (const item of numbers) {
      if (item === "…") list.append(this.el("li", { class: "page-ellipsis", text: "…" }));
      else {
        const li = makeItem(item, item);
        if (item === page) li.firstChild.setAttribute("aria-current", "page");
        list.append(li);
      }
    }
    list.append(makeItem("Berikutnya ›", page + 1, page >= totalPages));

    host.append(this.el("nav", { class: "pagination", "aria-label": "Navigasi halaman" }, [list]));
  },

  /* Sorot kata kunci pada teks yang SUDAH di-escape.
     Urutkan token panjang dulu supaya tidak ada penyorongan ganda. */
  highlight(escapedText, tokens) {
    let html = escapedText;
    const sorted = [...(tokens || [])].sort((a, b) => b.length - a.length);
    for (const token of sorted) {
      if (!token) continue;
      const safe = this.escapeHtml(token).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      html = html.replace(new RegExp(`(${safe})`, "gi"), "<mark>$1</mark>");
    }
    return html;
  },

  /* Baca & tulis parameter URL tanpa memuat ulang halaman. */
  getUrlParams() {
    return new URLSearchParams(location.search);
  },

  setUrlParams(params) {
    const query = params.toString();
    history.replaceState(null, "", query ? `?${query}` : location.pathname);
  },

  init() {
    /* Halaman publik sengaja TIDAK dipagari login: pengunjung harus bisa
       membuka detail entri langsung dari tautan mana pun. Login bersifat
       opsional (lihat halaman login.html). */

    /* Bersihkan sesi admin lama yang dulu tersimpan permanen di
       localStorage. Tanpa ini, panel admin bisa terbuka sendiri
       tanpa melewati halaman login. */
    try {
      localStorage.removeItem(CONFIG.storageKeys.adminSession);
    } catch {
      /* localStorage bisa diblokir browser; abaikan. */
    }

    this.mountNavbar();
    this.mountFooter();
  },
};

/* Jalankan otomatis saat seluruh HTML selesai dimuat */
document.addEventListener("DOMContentLoaded", () => UI.init());
