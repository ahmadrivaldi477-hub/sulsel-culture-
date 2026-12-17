/* =========================================================
   admin-form.js — Formulir tambah/ubah data (modal).
   Dipakai panel admin lewat AdminForms.open("cultures") untuk
   menambah, atau AdminForms.open("cultures", id) untuk mengubah.

   Ide utama: setiap tabel punya DAFTAR FIELD (konfigurasi),
   satu mesin yang sama yang menggambar, memeriksa, dan
   menyimpan semuanya. Menambah field = tambah 1 baris config.
   ========================================================= */

"use strict";

const AdminForms = {

  openEntity: null,  // tabel yang sedang diedit
  editingId: null,   // id entri (null = tambah baru)
  modal: null,
  fields: [],        // daftar { descriptor, getValue, setError }
  _escHandler: null,

  /* ---------- 1. DAFTAR FIELD per tabel ----------
     type: text | number | textarea | select | checkbox | regions | sources | media
     (regions/sources/media = kelompok kotak centang; required bisa diberi
     pesan khusus untuk kasus "pilih minimal satu".) */
  FIELDSETS: {
    cultures: [
      { key: "title", type: "text", label: "Judul entri", required: true, placeholder: "mis. Tari Pakarena" },
      { key: "localName", type: "text", label: "Nama lokal", placeholder: "mis. Pakkarena" },
      { key: "categoryId", type: "select", label: "Kategori", required: true, options: () => AdminForms.categoryOptions() },
      { key: "summary", type: "textarea", label: "Ringkasan", required: true, help: "1–2 kalimat untuk kartu & hasil pencarian." },
      { key: "content", type: "textarea", label: "Isi lengkap", required: true, rows: 8 },
      { key: "regionIds", type: "regions", label: "Daerah terkait", required: true, requiredMessage: "Pilih minimal satu wilayah." },
      { key: "mediaIds", type: "media", label: "Media galeri", help: "Kosongkan bila belum ada." },
      { key: "sourceIds", type: "sources", label: "Sumber referensi", required: true, requiredMessage: "Entri wajib punya minimal satu sumber." },
      { key: "featured", type: "checkbox", label: "Tampilkan sebagai entri unggulan di beranda" },
    ],
    heritage: [
      { key: "title", type: "text", label: "Judul", required: true },
      { key: "localName", type: "text", label: "Nama lokal" },
      { key: "kind", type: "select", label: "Jenis", required: true, options: () => [
        { value: "situs-sejarah", label: "Situs sejarah" },
        { value: "situs-prasejarah", label: "Situs prasejarah" },
        { value: "warisan-takbenda", label: "Warisan takbenda" },
        { value: "perkampungan-adat", label: "Perkampungan adat" },
      ] },
      { key: "period", type: "text", label: "Periode / masa", placeholder: "mis. abad ke-17 (isi sesuai sumber)" },
      { key: "preservationStatus", type: "text", label: "Status pelestarian", placeholder: "mis. cagar budaya (isi sesuai sumber)" },
      { key: "categoryId", type: "select", label: "Kategori", options: () => AdminForms.categoryOptions(true) },
      { key: "summary", type: "textarea", label: "Ringkasan", required: true },
      { key: "content", type: "textarea", label: "Sejarah singkat / isi", required: true, rows: 8 },
      { key: "regionIds", type: "regions", label: "Lokasi (daerah)", required: true, requiredMessage: "Pilih minimal satu wilayah." },
      { key: "mediaIds", type: "media", label: "Media galeri" },
      { key: "sourceIds", type: "sources", label: "Sumber referensi", required: true, requiredMessage: "Wajib punya minimal satu sumber." },
      { key: "featured", type: "checkbox", label: "Tampilkan sebagai unggulan" },
    ],
    media: [
      { key: "type", type: "select", label: "Jenis media", required: true, options: () => [
        { value: "image", label: "Foto" },
        { value: "video", label: "Video" },
        { value: "audio", label: "Audio" },
      ] },
      { key: "title", type: "text", label: "Judul media", required: true },
      { key: "url", type: "text", label: "Path / URL file", required: true, placeholder: "assets/img/foto.jpg atau https://…", help: "Path di folder assets/ atau URL lengkap. Upload file tidak memungkinkan karena situs ini statis (tanpa server)." },
      { key: "caption", type: "textarea", label: "Keterangan", rows: 2 },
      { key: "credit", type: "text", label: "Kredit (pembuat)", required: true, placeholder: "mis. Nama fotografer — Wikimedia Commons" },
      { key: "license", type: "text", label: "Lisensi", required: true, placeholder: "mis. CC BY-SA 4.0" },
      { key: "categoryId", type: "select", label: "Kategori", options: () => AdminForms.categoryOptions(true) },
      { key: "regionIds", type: "regions", label: "Daerah terkait" },
      { key: "note", type: "text", label: "Catatan tambahan" },
    ],
    sources: [
      { key: "title", type: "text", label: "Judul sumber", required: true },
      { key: "author", type: "text", label: "Penulis" },
      { key: "year", type: "text", label: "Tahun", placeholder: "mis. 2019" },
      { key: "publisher", type: "text", label: "Penerbit" },
      { key: "url", type: "text", label: "URL (bila ada)", placeholder: "https://…" },
      { key: "type", type: "select", label: "Jenis sumber", required: true, options: () => [
        { value: "buku", label: "Buku" },
        { value: "jurnal", label: "Artikel jurnal" },
        { value: "situs-web", label: "Situs web resmi" },
        { value: "wawancara", label: "Wawancara" },
        { value: "dokumentasi", label: "Dokumentasi lapangan" },
        { value: "arsip", label: "Koleksi museum / arsip" },
        { value: "lainnya", label: "Lainnya" },
      ] },
      { key: "note", type: "textarea", label: "Catatan", rows: 2 },
    ],
    regions: [
      { key: "name", type: "text", label: "Nama wilayah", required: true, placeholder: "mis. Kabupaten Wajo" },
      { key: "type", type: "select", label: "Jenis", required: true, options: () => [
        { value: "kabupaten", label: "Kabupaten" },
        { value: "kota", label: "Kota" },
      ] },
      { key: "capital", type: "text", label: "Ibu kota" },
      { key: "code", type: "text", label: "Kode wilayah", placeholder: "mis. 73.13" },
      { key: "lat", type: "number", label: "Lintang (lat)", required: true, help: "Koordinat Sulsel kira-kira: lintang -9 sampai 0, bujur 116 sampai 123." },
      { key: "lng", type: "number", label: "Bujur (lng)", required: true },
      { key: "coordinateAccuracy", type: "select", label: "Akurasi koordinat", options: () => [
        { value: "approximate", label: "Perkiraan (perlu dicek)" },
        { value: "verified", label: "Sudah diverifikasi" },
      ] },
    ],
    categories: [
      { key: "name", type: "text", label: "Nama kategori", required: true },
      { key: "description", type: "textarea", label: "Deskripsi singkat", rows: 3 },
    ],
  },

  categoryOptions(optional = false) {
    const options = Db.list("categories").map((category) => ({
      value: category.id, label: category.name,
    }));
    if (optional) options.unshift({ value: "", label: "— tidak ada —" });
    return options;
  },

  /* ---------- 2. BUKA MODAL ---------- */

  open(entity, recordId = null) {
    const fieldset = this.FIELDSETS[entity];
    if (!fieldset) return;

    this.openEntity = entity;
    this.editingId = recordId;
    const record = recordId ? Db.get(entity, recordId) : null;

    const heading = record
      ? `Ubah: ${record.title || record.name || record.id}`
      : `Tambah ${Admin.entityName(entity)} baru`;

    const form = UI.el("form", { novalidate: true });
    const grid = UI.el("div", { class: "form-grid" });
    this.fields = [];

    for (const descriptor of fieldset) {
      const field = this.buildField(descriptor, record);
      this.fields.push(field);
      grid.append(field.wrap);
    }
    form.append(grid);

    /* Tombol simpan/batal */
    const cancelButton = UI.el("button", { class: "btn btn--ghost", type: "button", text: "Batal" });
    cancelButton.addEventListener("click", () => this.close());

    const saveButton = UI.el("button", { class: "btn btn--primary", type: "submit", text: "Simpan" });

    const actions = UI.el("div", { class: "modal-actions" }, [cancelButton, saveButton]);
    form.append(actions);

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.save();
    });

    /* Rangka modal */
    const closeButton = UI.el("button", {
      class: "modal-close", type: "button", "aria-label": "Tutup formulir", text: "×",
    });
    closeButton.addEventListener("click", () => this.close());

    const modal = UI.el("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-labelledby": "modal-heading" }, [
      UI.el("div", { class: "modal-head" }, [
        UI.el("h2", { id: "modal-heading", text: heading }),
        closeButton,
      ]),
      form,
    ]);

    const overlay = UI.el("div", { class: "modal-overlay" }, [modal]);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) this.close(); /* klik area gelap = tutup */
    });

    document.body.append(overlay);
    document.body.classList.add("modal-open"); /* cegah scroll di belakangnya */
    this.modal = overlay;

    this._escHandler = (event) => { if (event.key === "Escape") this.close(); };
    document.addEventListener("keydown", this._escHandler);

    /* Fokuskan elemen pertama yang bisa diisi (aksesibilitas keyboard) */
    const firstInput = modal.querySelector("input, select, textarea");
    if (firstInput) firstInput.focus();
  },

  close() {
    if (!this.modal) return;
    this.modal.remove();
    this.modal = null;
    document.body.classList.remove("modal-open");
    document.removeEventListener("keydown", this._escHandler);
    this._escHandler = null;
  },

  /* ---------- 3. GAMBAR SATU FIELD ---------- */

  buildField(descriptor, record) {
    const value = record ? record[descriptor.key] : null;

    const label = UI.el("label", { class: "label", text: descriptor.label });
    let control;
    let getValue;
    let inputNode; /* untuk memasang pesan error */

    if (descriptor.type === "regions" || descriptor.type === "sources" || descriptor.type === "media") {
      /* Kelompok kotak centang: daftar wilayah / sumber / media */
      const options =
        descriptor.type === "regions" ? Db.list("regions").map((region) => ({ value: region.id, label: region.name }))
        : descriptor.type === "sources" ? Db.list("sources").map((source) => ({ value: source.id, label: source.title }))
        : Db.list("media", { includeAll: true }).map((media) => ({
            value: media.id,
            label: `${media.title || media.id} (${Admin.MEDIA_TYPE_LABELS[media.type] || media.type || "?"})`,
          }));

      const boxes = [];
      const group = UI.el("div", { class: "check-grid" });
      if (options.length === 0) {
        group.append(UI.el("p", { class: "help-text", text: "(belum ada pilihan — tambahkan dulu lewat tab terkait)" }));
      }
      const selected = new Set(value || []);
      for (const option of options) {
        const box = UI.el("input", { type: "checkbox", value: option.value, id: `chk-${descriptor.key}-${option.value}` });
        if (selected.has(option.value)) box.checked = true;
        boxes.push(box);
        group.append(UI.el("label", { class: "check-item", for: box.id }, [
          box, ` ${option.label}`,
        ]));
      }
      control = group;
      getValue = () => boxes.filter((box) => box.checked).map((box) => box.value);
      inputNode = group;
    } else if (descriptor.type === "select") {
      const select = UI.el("select", { class: "select" });
      for (const option of descriptor.options()) {
        select.append(UI.el("option", { value: option.value, text: option.label }));
      }
      if (value !== null && value !== undefined) select.value = String(value);
      control = select;
      getValue = () => select.value;
      inputNode = select;
    } else if (descriptor.type === "textarea") {
      const textarea = UI.el("textarea", { class: "textarea", rows: String(descriptor.rows || 4) });
      textarea.value = value || "";
      control = textarea;
      getValue = () => textarea.value.trim();
      inputNode = textarea;
    } else if (descriptor.type === "checkbox") {
      const box = UI.el("input", { type: "checkbox", id: `chk-${descriptor.key}` });
      box.checked = Boolean(value);
      const single = UI.el("label", { class: "check-single", for: box.id }, [box, ` ${descriptor.label}`]);
      control = single;
      getValue = () => box.checked;
      inputNode = box;
      /* checkbox tunggal tidak butuh label terpisah */
      const error = UI.el("p", { class: "error-text", hidden: true });
      const help = descriptor.help ? UI.el("p", { class: "help-text", text: descriptor.help }) : null;
      const field = { wrap: UI.el("div", { class: "field field-full" }, [single, error].concat(help ? [help] : [])),
                      getValue, setError: (message) => this._showError(error, field, inputNode, message) };
      return field;
    } else {
      /* text | number */
      const input = UI.el("input", {
        class: "input",
        type: descriptor.type === "number" ? "number" : "text",
        step: "any",
      });
      input.value = value === null || value === undefined ? "" : String(value);
      if (descriptor.placeholder) input.setAttribute("placeholder", descriptor.placeholder);
      control = input;
      getValue = () => input.value.trim();
      inputNode = input;
    }

    const error = UI.el("p", { class: "error-text", hidden: true });
    const parts = [label, control, error];
    if (descriptor.help) parts.splice(2, 0, UI.el("p", { class: "help-text", text: descriptor.help }));

    const wrap = UI.el("div", {
      class: `field ${descriptor.type === "textarea" || ["regionIds", "sourceIds", "mediaIds", "content", "summary"].includes(descriptor.key) ? "field-full" : ""}`,
    }, parts);

    return {
      wrap,
      getValue,
      setError: (message) => this._showError(error, { wrap }, inputNode, message),
    };
  },

  _showError(errorNode, fieldRef, inputNode, message) {
    errorNode.textContent = message || "";
    errorNode.hidden = !message;
    fieldRef.wrap.classList.toggle("field--invalid", Boolean(message));
    if (message && inputNode && inputNode.focus) inputNode.focus();
  },

  /* ---------- 4. PERIKSA & SIMPAN ---------- */

  validate(descriptor, value) {
    const isEmpty = Array.isArray(value) ? value.length === 0 : String(value ?? "") === "";

    if (descriptor.required && isEmpty) {
      return descriptor.requiredMessage || "Kolom ini wajib diisi.";
    }
    if (isEmpty) return null; /* tidak wajib dan kosong -> oke */

    if (descriptor.type === "number") {
      const number = Number(value);
      if (!Number.isFinite(number)) return "Harus berupa angka.";
      if (descriptor.key === "lat" && (number < -10 || number > 0)) return "Lintang Sulsel sekitar -9 sampai 0.";
      if (descriptor.key === "lng" && (number < 116 || number > 123)) return "Bujur Sulsel sekitar 116 sampai 123.";
    }
    if (descriptor.key === "year" && !/^\d{4}$/.test(value)) return "Tulis 4 digit tahun, mis. 2019.";
    if (descriptor.key === "url" && !/^(https?:\/\/|assets\/|data\/)/.test(value)) {
      return "Harus path di folder assets/ (mis. assets/img/foto.jpg) atau URL lengkap berawalan http.";
    }
    return null;
  },

  save() {
    const fieldset = this.FIELDSETS[this.openEntity];
    const data = {};
    let firstError = null;

    /* Kumpulkan nilai + periksa satu per satu */
    for (let index = 0; index < this.fields.length; index += 1) {
      const field = this.fields[index];
      const descriptor = fieldset[index];
      const value = field.getValue();
      const error = this.validate(descriptor, value);
      field.setError(error || "");
      if (error && !firstError) firstError = { error, field };
      data[descriptor.key] = value;
    }

    if (firstError) {
      firstError.field.setError(firstError.error);
      return; /* ada yang salah -> jangan simpan */
    }

    /* Ubah tipe angka untuk koordinat */
    for (const key of ["lat", "lng"]) {
      if (key in data && data[key] !== "") data[key] = Number(data[key]);
    }

    if (this.editingId) {
      const updated = Db.update(this.openEntity, this.editingId, data);
      Admin.notify(`"${updated.title || updated.name}" berhasil diubah.`);
    } else {
      const created = Db.add(this.openEntity, data);
      Admin.notify(`"${created.title || created.name}" berhasil ditambahkan (status: draft).`);
    }

    this.close();
    Admin.refresh();
  },
};
