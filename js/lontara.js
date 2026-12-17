/* =========================================================
   lontara.js — Halaman aksara Lontara.
   Menampilkan huruf dasar, tanda vokal, contoh, frasa 4 bahasa
   (Bugis, Makassar, Mandar, Toraja), transliterasi Latin -> Lontara,
   dan fitur pelafalan audio (SpeechSynthesis).
   ========================================================= */

"use strict";

const LontaraPage = {

  BASE: {
    ka: "ᨀ", ga: "ᨁ", nga: "ᨂ", ngka: "ᨃ",
    pa: "ᨄ", ba: "ᨅ", ma: "ᨆ", mpa: "ᨇ",
    ta: "ᨈ", da: "ᨉ", na: "ᨊ", nra: "ᨋ",
    ca: "ᨌ", ja: "ᨍ", nya: "ᨎ", nca: "ᨏ",
    ya: "ᨐ", ra: "ᨑ", la: "ᨒ", wa: "ᨓ",
    sa: "ᨔ", a: "ᨕ", ha: "ᨖ",
  },

  VOWEL_MARK: {
    a: "",
    i: "ᨗ",
    u: "ᨘ",
    e: "ᨙ",
    "é": "ᨙ",
    o: "ᨚ",
    "ê": "ᨛ",
    "ə": "ᨛ",
  },

  CONSONANT_KEYS: {
    ngk: "ngka", mp: "mpa", nr: "nra", nc: "nca",
    ng: "nga", ny: "nya",
    b: "ba", c: "ca", d: "da", f: "pa", g: "ga", h: "ha",
    j: "ja", k: "ka", l: "la", m: "ma", n: "na", p: "pa",
    q: "ka", r: "ra", s: "sa", t: "ta", v: "wa", w: "wa",
    x: "ka", y: "ya", z: "ja",
  },

  /* Frasa sehari-hari mencakup 4 suku utama: Bugis, Makassar, Mandar, Toraja */
  PHRASES: [
    { language: "Bugis", latin: "Aga kareba?", meaning: "Apa kabar?", lontara: "ᨕᨁ ᨀᨑᨙᨅ" },
    { language: "Bugis", latin: "Tabe'", meaning: "Permisi / Mohon maaf", lontara: "ᨈᨅᨙ" },
    { language: "Bugis", latin: "Kurru' sumange'", meaning: "Terima kasih (penuh berkah)", lontara: "ᨀᨘᨑᨘ ᨔᨘᨆᨂᨙ" },
    { language: "Bugis", latin: "Maturrekasih", meaning: "Terima kasih", lontara: "ᨆᨈᨘᨑᨙᨀᨔᨗ" },
    { language: "Makassar", latin: "Apa kareba?", meaning: "Apa kabar?", lontara: "ᨕᨄ ᨀᨑᨙᨅ" },
    { language: "Makassar", latin: "Tabe'", meaning: "Permisi", lontara: "ᨈᨅᨙ" },
    { language: "Makassar", latin: "Tarima kasih", meaning: "Terima kasih", lontara: "ᨈᨑᨗᨆ ᨀᨔᨗ" },
    { language: "Makassar", latin: "Baji'-baji' ji", meaning: "Kabar baik-baik saja", lontara: "ᨅᨍᨗ ᨅᨍᨗ ᨍᨗ" },
    { language: "Mandar", latin: "Apa kareba?", meaning: "Apa kabar?", lontara: "ᨕᨄ ᨀᨑᨙᨅ" },
    { language: "Mandar", latin: "Tarima kasi", meaning: "Terima kasih", lontara: "ᨈᨑᨗᨆ ᨀᨔᨗ" },
    { language: "Mandar", latin: "Iyo'", meaning: "Ya / Baiklah", lontara: "ᨕᨗᨐᨚ" },
    { language: "Toraja", latin: "Apa kareba?", meaning: "Apa kabar?", lontara: "— (Tradisi lisan)" },
    { language: "Toraja", latin: "Kurre sumanga'", meaning: "Terima kasih banyak", lontara: "— (Tradisi lisan)" },
    { language: "Toraja", latin: "Salama' sitammu", meaning: "Selamat berjumpa", lontara: "— (Tradisi lisan)" },
    { language: "Toraja", latin: "Maelo-melo bangri", meaning: "Kabar baik-baik saja", lontara: "— (Tradisi lisan)" },
  ],

  data: null,

  async init() {
    await Db.init();
    this.data = Db._base.lontara;
    if (!this.data || !this.data.letters) {
      try {
        const response = await fetch("data/lontara.json");
        this.data = await response.json();
      } catch {
        this.data = { letters: [], vowelSigns: [], punctuation: [], examples: [], limitations: [], sources: [] };
      }
    }

    this.renderIntro();
    this.renderLetters();
    this.renderSigns();
    this.renderExamples();
    this.renderPhrases();
    this.renderLimitations();
    this.wireTranslator();
  },

  /* ---------- Audio pelafalan: rekaman Bugis, lalu Web Speech sebagai fallback ---------- */
  speak(text) {
    const cleanText = String(text)
      .replace(/[ᨀ-᨟]/g, "")
      .replace(/['`’]/g, "")
      .replace(/\?/g, "")
      .trim();
    const syllable = cleanText.toLowerCase();
    const recordings = new Set([
      "ka", "ga", "nga", "ngka", "pa", "ba", "ma", "mpa", "ta", "da", "na", "nra",
      "ca", "ja", "nya", "nca", "ya", "ra", "la", "wa", "sa", "a", "ha",
    ]);

    if (recordings.has(syllable)) {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      this.audio ||= new Audio();
      this.audio.src = `assets/audio/lontara/${syllable}.mp3`;
      this.audio.play().catch(() => this.speakWithBrowser(cleanText || text));
      return;
    }
    this.speakWithBrowser(cleanText || text);
  },

  speakWithBrowser(text) {
    if (!("speechSynthesis" in window)) {
      alert("Browser Anda belum mendukung pemutaran suara langsung.");
      return;
    }
    window.speechSynthesis.cancel();
    this.audio?.pause();
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    utterance.voice = voices.find((voice) => voice.lang.toLowerCase() === "id-id") || null;
    utterance.lang = "id-ID";
    utterance.rate = 0.85;
    utterance.pitch = 1.0;
    window.speechSynthesis.speak(utterance);
  },

  /* ---------- Transliterasi ---------- */

  _units(word) {
    const text = String(word).toLowerCase();
    const units = [];
    let index = 0;

    const digraphs = ["ngk", "mp", "nr", "nc", "ng", "ny"];
    const vowels = new Set(["a", "i", "u", "e", "é", "o", "ê", "ə"]);

    while (index < text.length) {
      const match = digraphs.find((dg) => text.startsWith(dg, index));
      if (match) {
        units.push({ type: "c", value: match });
        index += match.length;
        continue;
      }

      const ch = text[index];
      if (vowels.has(ch)) {
        units.push({ type: "v", value: ch });
      } else if (/[a-z]/.test(ch)) {
        units.push({ type: "c", value: ch });
      } else {
        units.push({ type: "other", value: ch });
      }
      index += 1;
    }
    return units;
  },

  _syllables(units) {
    const syllables = [];
    let i = 0;

    while (i < units.length) {
      const curr = units[i];
      if (curr.type === "other") {
        syllables.push({ text: curr.value, isLetter: false });
        i += 1;
        continue;
      }

      if (curr.type === "c") {
        const next = units[i + 1];
        if (next && next.type === "v") {
          syllables.push({ consonant: curr.value, vowel: next.value, text: curr.value + next.value, isLetter: true });
          i += 2;
        } else {
          syllables.push({ consonant: curr.value, vowel: "a", text: curr.value + "a", isLetter: true, inferred: true });
          i += 1;
        }
        continue;
      }

      if (curr.type === "v") {
        syllables.push({ consonant: "a", vowel: curr.value, text: curr.value, isLetter: true });
        i += 1;
      }
    }

    return syllables;
  },

  transliterate(text) {
    const words = String(text || "").split(/(\s+)/);
    const out = [];
    const syllables = [];

    for (const token of words) {
      if (/^\s+$/.test(token)) {
        out.push(token);
        continue;
      }
      const units = this._units(token);
      const syls = this._syllables(units);
      for (const syl of syls) {
        if (!syl.isLetter) {
          out.push(syl.text);
          continue;
        }
        const baseKey = this.CONSONANT_KEYS[syl.consonant] || "a";
        const baseChar = this.BASE[baseKey] || "ᨕ";
        const vowelMark = this.VOWEL_MARK[syl.vowel] ?? "";
        const char = baseChar + vowelMark;
        out.push(char);
        syllables.push({ latin: syl.text, script: char });
      }
    }

    return { script: out.join("").replace(/\s+/g, " ").trim(), syllables };
  },

  /* ---------- Render ---------- */

  renderIntro() {
    const intro = this.data.intro || {};
    document.getElementById("lontara-intro").textContent = intro.description || "";
    document.title = `${intro.title || "Aksara Lontara"} — Sulsel Culture AI Explorer`;
  },

  renderLetters() {
    const grid = document.getElementById("letter-grid");
    const detail = document.getElementById("letter-detail");
    grid.replaceChildren();

    for (const letter of this.data.letters || []) {
      const button = UI.el("button", {
        class: "lontara-letter",
        type: "button",
        "aria-label": `Huruf ${letter.transliteration}, ${letter.unicode}. Klik untuk dengarkan suara.`,
      }, [
        UI.el("span", { class: "lontara-letter__char", text: letter.char }),
        UI.el("span", { class: "lontara-letter__latin", text: letter.transliteration }),
        UI.el("span", { class: "lontara-letter__unicode", text: letter.unicode }),
      ]);

      button.addEventListener("click", () => {
        detail.hidden = false;
        detail.replaceChildren();

        const titleRow = UI.el("div", { style: "display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-bottom:0.4rem" }, [
          UI.el("span", { style: "font-size:1.1rem;font-weight:700" }, [
            UI.el("span", { style: "font-family:var(--font-lontara,'serif');font-size:1.6rem;margin-right:0.4rem", text: letter.char }),
            document.createTextNode(`Huruf “${letter.transliteration}” (${letter.unicode})`),
          ]),
          UI.el("button", {
            class: "btn btn--sm btn--gold",
            type: "button",
            title: `Putar pelafalan ${letter.transliteration}`,
            onClick: () => this.speak(letter.transliteration),
          }, [
            document.createTextNode(`🔊 Dengarkan “${letter.transliteration}”`),
          ]),
        ]);

        const desc = UI.el("p", { style: "margin:0;font-size:0.92rem;color:var(--color-ink-soft)" }, [
          document.createTextNode(`Melambangkan suku kata dasar “${letter.transliteration}” dengan vokal bawaan /a/.`),
          letter.note ? document.createTextNode(` Catatan: ${letter.note}.`) : document.createTextNode(""),
        ]);

        detail.append(titleRow, desc);
        this.speak(letter.transliteration);
      });

      grid.append(button);
    }
  },

  renderSigns() {
    const vowelHost = document.getElementById("vowel-grid");
    const punctHost = document.getElementById("punctuation-grid");
    vowelHost.replaceChildren();
    punctHost.replaceChildren();

    for (const sign of this.data.vowelSigns || []) {
      const card = UI.el("div", {
        class: "lontara-sign",
        style: "cursor:pointer",
        title: `Klik untuk mendengar bunyi vokal ${sign.sound}`,
      }, [
        UI.el("span", { class: "sign-char", text: sign.char }),
        UI.el("strong", { text: `${sign.sound} 🔊` }),
        UI.el("div", { class: "help-text", text: `${sign.localName || ""}` }),
      ]);
      card.addEventListener("click", () => this.speak(sign.sound.replace(/[^a-zA-Z]/g, "")));
      vowelHost.append(card);
    }

    for (const sign of this.data.punctuation || []) {
      punctHost.append(UI.el("div", { class: "lontara-sign" }, [
        UI.el("span", { class: "sign-char", text: sign.char }),
        UI.el("strong", { text: sign.name }),
        UI.el("div", { class: "help-text", text: sign.function || "" }),
      ]));
    }
  },

  renderExamples() {
    const host = document.getElementById("example-list");
    host.replaceChildren();

    for (const example of this.data.examples || []) {
      const article = UI.el("article", { class: "lontara-example", style: "position:relative" }, [
        UI.el("div", { class: "lontara-example__script", text: example.lontara }),
        UI.el("div", { class: "lontara-example__latin", text: example.latin }),
        UI.el("p", { class: "lontara-example__note", text: example.note || "" }),
      ]);
      host.append(article);
    }
  },

  renderPhrases() {
    const body = document.getElementById("phrase-body");
    body.replaceChildren();

    for (const phrase of this.PHRASES) {
      const scriptText = phrase.lontara || this.transliterate(phrase.latin).script;
      body.append(UI.el("tr", {}, [
        UI.el("td", {}, [
          UI.el("span", {
            class: `badge ${phrase.language === "Bugis" ? "badge--suku" : phrase.language === "Makassar" ? "badge--sejarah" : phrase.language === "Toraja" ? "badge--rumah" : "badge--kind"}`,
            text: phrase.language,
          }),
        ]),
        UI.el("td", { style: "font-weight:600", text: phrase.latin }),
        UI.el("td", { text: phrase.meaning }),
        UI.el("td", { class: "script", style: "font-size:1.15rem", text: scriptText }),
      ]));
    }
  },

  renderLimitations() {
    const list = document.getElementById("limits-list");
    for (const note of this.data.limitations || []) {
      list.append(UI.el("li", { text: note }));
    }

    const sources = document.getElementById("source-list");
    for (const source of this.data.sources || []) {
      sources.append(UI.el("li", { class: "source-item" }, [
        UI.el("div", { class: "source-title", text: source.replace(/\s+—\s+https?:\/\/\S+$/, "") }),
      ]));
    }
  },

  /* ---------- Translator interaktif ---------- */

  wireTranslator() {
    const input = document.getElementById("latin-input");
    const output = document.getElementById("lontara-output");
    const detail = document.getElementById("syllable-detail");
    const speakBtn = document.getElementById("speak-output-btn");

    const run = () => {
      const text = input.value.trim();
      if (!text) {
        output.textContent = "";
        detail.hidden = true;
        return;
      }
      const result = this.transliterate(text);
      output.textContent = result.script;
      detail.hidden = false;
      detail.replaceChildren(
        UI.el("strong", { text: "Per suku kata: " }),
        document.createTextNode(result.syllables.map((item) => `${item.latin} → ${item.script}`).join("  ·  "))
      );
    };

    document.getElementById("transliterate-btn").addEventListener("click", run);
    if (speakBtn) {
      speakBtn.addEventListener("click", () => {
        const text = input.value.trim();
        if (text) this.speak(text);
      });
    }

    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        run();
      }
    });

    document.getElementById("example-btn").addEventListener("click", () => {
      input.value = "Makassar";
      run();
    });

    document.getElementById("clear-btn").addEventListener("click", () => {
      input.value = "";
      output.textContent = "";
      detail.hidden = true;
      input.focus();
    });

    run();
  },
};

document.addEventListener("DOMContentLoaded", () => LontaraPage.init());
