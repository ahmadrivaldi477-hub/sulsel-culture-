/* =========================================================
   assistant.js — Asisten tanya jawab budaya.
   Alur: pertanyaan -> kata kunci -> pencarian entri (RAG) ->
   jawaban lokal + sumber. Bila API key Gemini diisi, jawaban
   dapat disusun oleh model dengan konteks entri yang sama.
   ========================================================= */

"use strict";

const Assistant = {

  SUGGESTIONS: [
    "Apa itu Tari Pakarena?",
    "Di mana Benteng Rotterdam?",
    "Makanan khas Makassar apa saja?",
    "Jelaskan aksara Lontara",
    "Rumah adat Toraja",
    "Warisan budaya di Bulukumba",
  ],

  settings: {},
  busy: false,
  _botAvatar: "✦",

  async init() {
    /* detail.js juga memuat file ini hanya untuk askGemini()/sumber;
       tanpa kotak chat, inisialisasi halaman asisten dilewati. */
    if (!document.getElementById("chat-log")) return;

    await Db.init();
    this.settings = this.loadSettings();

    this.renderSuggestions();
    this.wireChat();
    this.wireSettings();
    this.updateSettingsUI();
    this.updateUnanswered();

    this.appendBot(this.greetingNode());

    /* Datang dari tombol "Buka asisten lengkap" di halaman detail:
       assistant.html?q=... langsung mengirim pertanyaan yang dibawa. */
    const prefill = UI.getUrlParams().get("q");
    if (prefill) {
      document.getElementById("chat-input").value = "";
      await this.send(prefill);
    }
  },

  /* ---------- Utilitas pesan ---------- */

  appendUser(text) {
    const log = document.getElementById("chat-log");
    const bubble = UI.el("div", { class: "chat-bubble", text });
    const message = UI.el("div", { class: "chat-msg chat-msg--user" }, [
      UI.el("div", { class: "chat-msg__avatar", text: "Anda" }),
      bubble,
    ]);
    log.append(message);
    log.scrollTop = log.scrollHeight;
  },

  appendBot(content, { typing = false } = {}) {
    const log = document.getElementById("chat-log");
    const bubble = UI.el("div", { class: "chat-bubble" });
    if (typing) {
      const indicator = UI.el("span", { class: "typing", "aria-label": "Asisten sedang mengetik" }, [
        UI.el("span"), UI.el("span"), UI.el("span"),
      ]);
      bubble.append(indicator);
    } else if (content) {
      bubble.append(content);
    }

    const message = UI.el("div", { class: "chat-msg chat-msg--bot" }, [
      UI.el("div", { class: "chat-msg__avatar", text: this._botAvatar }),
      bubble,
    ]);
    log.append(message);
    log.scrollTop = log.scrollHeight;
    return message;
  },

  greetingNode() {
    const box = UI.el("div", {});
    box.append(UI.el("p", {
      text: "Selamat datang! Saya asisten budaya Sulawesi Selatan. Saya menjawab dari basis data situs ini dan menyertakan sumbernya.",
    }));
    box.append(UI.el("p", {
      text: "Coba tanyakan tentang tari, rumah adat, kuliner, bahasa, aksara Lontara, atau lokasi situs warisan. Contoh: “Di mana Benteng Rotterdam?”",
    }));
    return box;
  },

  renderSuggestions() {
    const host = document.getElementById("chat-suggestions");
    for (const question of this.SUGGESTIONS) {
      const chip = UI.el("button", { class: "chip", type: "button", text: question });
      chip.addEventListener("click", () => this.send(question));
      host.append(chip);
    }
  },

  wireChat() {
    const form = document.getElementById("chat-form");
    const input = document.getElementById("chat-input");
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const question = input.value.trim();
      if (!question) return;
      input.value = "";
      this.send(question);
    });
  },

  /* ---------- Alur tanya jawab ---------- */

  async send(question) {
    if (this.busy) return;
    this.busy = true;
    document.getElementById("chat-send").disabled = true;

    this.appendUser(question);
    const result = this.findContext(question);

    if (result.top.length === 0 && !result.stats) {
      Db.logUnanswered(question);
      this.updateUnanswered();
    }

    const typing = this.appendBot(null, { typing: true });
    await new Promise((resolve) => setTimeout(resolve, 350));
    typing.remove();

    let aiText = null;
    let aiError = "";
    if (this.settings.key && result.top.length > 0) {
      const ai = await this.askGemini(question, result.top);
      aiText = ai.text;
      aiError = ai.error;
    }

    const node = this.answerNode(question, result, aiText, aiError);
    this.appendBot(node);

    this.busy = false;
    document.getElementById("chat-send").disabled = false;
    document.getElementById("chat-input").focus();
  },

  findContext(question) {
    const lower = question.toLowerCase();
    const tokens = Db.tokenize(question);
    let results = [];

    if (tokens.length > 0) {
      results = Db.search(question).filter((item) => item.entity !== "media");
    }

    /* Bila pertanyaan menyebut nama kategori, tampilkan isi kategori itu. */
    const category = Db.list("categories").find((item) =>
      lower.includes(item.name.toLowerCase().split(" ")[0]) ||
      lower.includes(item.id.replace(/-/g, " "))
    );
    if (category && results.length === 0) {
      const records = Db.list("cultures", { categoryId: category.id }).slice(0, 6);
      results = records.map((record) => ({ entity: "cultures", record, score: 1 }));
    }

    const top = results.slice(0, 3).map((item) => ({
      entity: item.entity,
      record: item.record,
      score: item.score,
    }));

    const wantsStats = /berapa|jumlah|statistik|total/.test(lower);
    return { top, category, wantsStats };
  },

  /* ---------- Penyusun jawaban lokal ---------- */

  answerNode(question, result, aiText, aiError) {
    const lower = question.toLowerCase();
    const box = UI.el("div", {});
    const { top, category, wantsStats } = result;

    if (aiError) {
      box.append(UI.el("p", { class: "help-text", text: `Mode AI gagal (${aiError}); jawaban disusun dari basis data.` }));
    }

    if (aiText) {
      for (const paragraph of aiText.split(/\n{2,}/).filter(Boolean)) {
        box.append(UI.el("p", { text: paragraph }));
      }
    } else if (wantsStats) {
      box.append(this.statsParagraph());
    } else if (top.length === 0) {
      box.append(UI.el("p", {
        text: "Maaf, saya belum menemukan entri yang cocok di basis data. Pertanyaan ini sudah saya catat agar admin bisa menambah kontennya.",
      }));
      box.append(UI.el("p", {
        text: "Coba kata kunci yang lebih umum (mis. “tari”, “rumah adat”, “kuliner Makassar”, “lontara”), atau jelajahi ensiklopedia dan peta.",
      }));
    } else {
      box.append(UI.el("p", {
        text: top.length === 1
          ? "Saya menemukan satu entri yang relevan:"
          : `Saya menemukan ${top.length} entri yang paling relevan:`,
      }));

      const list = UI.el("ul");
      for (const { entity, record } of top) {
        const li = UI.el("li");
        li.append(UI.el("a", {
          href: UI.detailUrl(entity, record.id),
          text: record.title,
        }));
        if (record.localName) li.append(document.createTextNode(` (${record.localName})`));
        li.append(document.createTextNode(` — ${record.summary || ""}`));

        const categoryLabel = Db.categoryLabel(record);
        const regions = Db.regionNames(record);
        if (categoryLabel || regions.length) {
          li.append(UI.el("div", {
            class: "help-text",
            text: [categoryLabel, regions.join(", ")].filter(Boolean).join(" · "),
          }));
        }
        list.append(li);
      }
      box.append(list);
    }

    /* Info khusus: lontara, peta/lokasi, galeri. */
    if (lower.includes("lontara") || lower.includes("aksara")) {
      box.append(UI.el("p", {
        text: "Aksara Lontara dipakai untuk menulis bahasa Bugis, Makassar, dan Mandar. Setiap huruf punya vokal bawaan /a/, dan vokal lain ditandai diakritik. Halaman Lontara di situs ini memuat tabel huruf dan alat transliterasi.",
      }));
    }

    if (/peta|lokasi|alamat|di mana|dimana/.test(lower) && top.length > 0) {
      const locations = [];
      for (const { entity, record } of top) {
        if (entity === "heritage" && Number.isFinite(record.lat)) {
          locations.push({ label: record.title, lat: record.lat, lng: record.lng });
        } else {
          const region = (record.regionIds || []).map((id) => Db.getRegion(id)).find(Boolean);
          if (region) {
            locations.push({
              label: region.name,
              lat: region.mapLat ?? region.lat,
              lng: region.mapLng ?? region.lng,
            });
          }
        }
      }
      if (locations.length) {
        const first = locations[0];
        box.append(UI.el("p", {
          text: `Lokasi yang bisa dilacak: ${locations.map((item) => item.label).join(", ")}. Buka tautan Google Maps di bawah untuk melihat titiknya.`,
        }));
        const links = UI.el("div", { class: "chat-links" });
        links.append(UI.el("a", {
          href: UI.gmapsUrl({ lat: first.lat, lng: first.lng }),
          target: "_blank",
          rel: "noopener noreferrer",
          text: `Google Maps: ${first.label} ↗`,
        }));
        box.append(links);
      }
    }

    if (lower.includes("galeri") || lower.includes("foto") || lower.includes("gambar")) {
      box.append(UI.el("p", {
        text: "Galeri adalah arsip visual situs: semua foto dokumentasi dikumpulkan di satu tempat lengkap dengan kredit, lisensi, sumber, dan entri yang memakainya.",
      }));
    }

    /* Sumber referensi. */
    const sources = this.collectSources(top);
    if (sources.length) {
      const sourceBox = UI.el("div", { class: "chat-sources" }, [
        UI.el("strong", { text: "Sumber: " }),
      ]);
      sources.forEach((source, index) => {
        if (index > 0) sourceBox.append(document.createTextNode("; "));
        if (source.url) {
          sourceBox.append(UI.el("a", {
            href: source.url,
            target: "_blank",
            rel: "noopener noreferrer",
            text: source.title,
          }));
        } else {
          sourceBox.append(document.createTextNode(source.title));
        }
      });
      box.append(sourceBox);
    }

    /* Tautan tindakan. */
    const links = UI.el("div", { class: "chat-links" });
    if (top.length > 0) {
      links.append(UI.el("a", { href: UI.detailUrl(top[0].entity, top[0].record.id), text: "Buka entri" }));
      const region = (top[0].record.regionIds || [])[0];
      if (region) links.append(UI.el("a", { href: `map.html#region=${encodeURIComponent(region)}`, text: "Lihat di peta" }));
    }
    if (lower.includes("lontara") || lower.includes("aksara")) {
      links.append(UI.el("a", { href: "lontara.html", text: "Halaman Lontara" }));
    }
    if (lower.includes("galeri") || lower.includes("foto")) {
      links.append(UI.el("a", { href: "gallery.html", text: "Buka galeri" }));
    }
    links.append(UI.el("a", { href: "search.html?q=" + encodeURIComponent(question), text: "Cari kata kunci ini" }));

    if (links.children.length) box.append(links);
    return box;
  },

  statsParagraph() {
    const box = UI.el("div", {});
    const cultures = Db.list("cultures").length;
    const heritage = Db.list("heritage").length;
    const media = Db.list("media", { type: "image" }).length;
    box.append(UI.el("p", {
      text: `Saat ini situs memuat ${cultures} entri budaya, ${heritage} warisan, ${media} foto galeri terverifikasi, dan 24 kabupaten/kota di Sulawesi Selatan.`,
    }));
    return box;
  },

  collectSources(top) {
    const seen = new Set();
    const sources = [];
    for (const { record } of top) {
      for (const id of record.sourceIds || []) {
        if (seen.has(id)) continue;
        seen.add(id);
        const source = Db.getSource(id);
        if (source) sources.push(source);
      }
    }
    return sources.slice(0, 4);
  },

  /* ---------- Mode Gemini opsional ---------- */

  async askGemini(question, top) {
    const key = this.settings.key;
    if (!key) return { text: null, error: "" };

    const context = top.map(({ entity, record }, index) => {
      const regions = Db.regionNames(record).join(", ");
      const sources = (record.sourceIds || []).map((id) => Db.getSource(id)).filter(Boolean)
        .map((source) => source.title).join("; ");
      return [
        `Entri ${index + 1}: ${record.title}`,
        `Jenis: ${entity === "heritage" ? "Warisan" : "Budaya"}`,
        `Nama lokal: ${record.localName || "-"}`,
        `Kategori: ${Db.categoryLabel(record) || "-"}`,
        `Daerah: ${regions || "-"}`,
        `Ringkasan: ${record.summary || "-"}`,
        `Isi: ${String(record.content || "").slice(0, 900)}`,
        `Sumber tercatat: ${sources || "-"}`,
      ].join("\n");
    }).join("\n\n");

    const body = {
      system_instruction: {
        parts: [{
          text: "Anda asisten budaya Sulawesi Selatan. Jawab dalam bahasa Indonesia yang ringkas, jelas, dan ramah. Gunakan HANYA konteks entri terverifikasi yang diberikan. Jangan mengarang fakta di luar konteks.",
        }],
      },
      contents: [{
        role: "user",
        parts: [{ text: `Konteks:\n${context}\n\nPertanyaan: ${question}` }],
      }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 700 },
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CONFIG.ai.timeoutMs);
    try {
      const response = await fetch(
        `${CONFIG.ai.baseUrl}/models/${CONFIG.ai.model}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        }
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const text = (data.candidates?.[0]?.content?.parts || [])
        .map((part) => part.text || "")
        .join("\n")
        .trim();
      return { text: text || null, error: text ? "" : "jawaban kosong" };
    } catch (error) {
      return { text: null, error: error.name === "AbortError" ? "waktu habis" : "koneksi/API gagal" };
    } finally {
      clearTimeout(timer);
    }
  },

  /* ---------- Pengaturan API key ---------- */

  loadSettings() {
    try {
      return JSON.parse(localStorage.getItem(CONFIG.storageKeys.aiSettings)) || {};
    } catch {
      return {};
    }
  },

  saveSettings(settings) {
    this.settings = settings;
    localStorage.setItem(CONFIG.storageKeys.aiSettings, JSON.stringify(settings));
  },

  wireSettings() {
    document.getElementById("ai-save").addEventListener("click", () => {
      const key = document.getElementById("ai-key").value.trim();
      if (!key) {
        document.getElementById("ai-status").textContent = "API key masih kosong.";
        return;
      }
      this.saveSettings({ key, savedAt: new Date().toISOString() });
      document.getElementById("ai-key").value = "";
      this.updateSettingsUI();
    });

    document.getElementById("ai-clear").addEventListener("click", () => {
      this.saveSettings({});
      document.getElementById("ai-key").value = "";
      this.updateSettingsUI();
    });
  },

  updateSettingsUI() {
    const status = document.getElementById("ai-status");
    const badge = document.getElementById("chat-mode-badge");
    if (!status) return;

    if (this.settings.key) {
      const tail = this.settings.key.slice(-4);
      status.textContent = `API key tersimpan (berakhiran ${tail}). Jawaban akan mencoba mode Gemini.`;
      badge.textContent = "Mode Gemini siap";
      badge.className = "badge badge--pending";
    } else {
      status.textContent = "Belum ada API key. Asisten memakai jawaban lokal dari basis data.";
      badge.textContent = "Mode basis data";
      badge.className = "badge badge--verified";
    }
  },

  updateUnanswered() {
    const count = Db.getUnansweredLogs().length;
    document.getElementById("unanswered-count").textContent =
      count === 0 ? "Belum ada pertanyaan yang gagal dijawab." : `${count} pertanyaan tercatat belum terjawab.`;
  },
};

document.addEventListener("DOMContentLoaded", () => Assistant.init());
