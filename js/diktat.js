// Fallsimulator – Diktat-Taste 🎙 (v1.0.2)
//
// Weg 1 (bevorzugt): Aufnahme im Browser (MediaRecorder) → Groq Whisper large-v3, Deutsch, mit RD-Fachwortschatz.
//                    Braucht den Groq-Schlüssel (⚙️ Einstellungen → Diktat), derselbe wie im Board.
// Weg 2 (Rückfall):  Spracherkennung des Browsers (Safari/Chrome, Web Speech API) – ohne Schlüssel,
//                    wenn kein Schlüssel hinterlegt ist, keine Verbindung besteht oder Groq nicht erreichbar ist.
//
// Bedienung: 🎙 antippen → sprechen → nochmal antippen. Der Text wird an der Schreibstelle eingefügt.

const GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
const MAX_SEKUNDEN = 180;

// Kontext für Whisper: allgemeiner Fachwortschatz (kein Bezug zu einzelnen Fällen)
const PROMPT = "Notfallsanitäter im Einsatz, Arbeitsdiagnose und Maßnahmen: Notarzt nachfordern, xABCDE, SpO2, " +
  "Sauerstoff über Maske, Blutzucker, Blutdruck, Herzfrequenz, Atemfrequenz, GCS, NEWS-2, 12-Kanal-EKG, " +
  "i.v.-Zugang, Vollelektrolytlösung, Salbutamol, Ipratropium, Epinephrin, Prednison, Piritramid, Fentanyl, " +
  "Morphin, Naloxon, Midazolam, Glukose, Thiamin, Atropin, Analgesie, NRS, Übergabe nach SINNHAFT.";

const ERSETZEN = [
  [/\bS\s?P\s?O\s?2\b/gi, "SpO2"], [/\bsp\s?o2\b/gi, "SpO2"], [/\bspo zwei\b/gi, "SpO2"],
  [/\bx\s?A\s?B\s?C\s?D\s?E\b/gi, "xABCDE"], [/\bnews ?2\b/gi, "NEWS-2"], [/\bnews zwei\b/gi, "NEWS-2"],
  [/\bG\s?C\s?S\b/g, "GCS"], [/\bE\s?K\s?G\b/g, "EKG"]
];
const HALLUZINATION = /(untertitel|amara\.org|vielen dank fürs zuschauen|vielen dank für ihre aufmerksamkeit|abonnier|copyright|www\.|https?:|notfallsanitäter im einsatz, arbeitsdiagnose|^\s*(tschüss|danke|musik|applaus)\s*[.!?]*\s*$)/i;

let aktiv = null;                 // laufendes Diktat (nur eines zur Zeit)
let groqGestoert = false;         // nach Netzfehler in dieser Sitzung auf Weg 2 bleiben

export const diktatLaeuft = () => !!aktiv;

const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
const kannAufnehmen = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

/**
 * Hängt eine 🎙-Taste an ein Textfeld oder Eingabefeld.
 * opt.schluessel()  → Groq-Schlüssel oder ""
 * opt.hinweis(text, fehler)
 * opt.einrichten()  → öffnet die Einstellungen (wenn weder Weg 1 noch Weg 2 möglich ist)
 */
export function diktatKnopf(feld, opt) {
  if (!feld || feld.dataset.diktat) return;
  feld.dataset.diktat = "1";
  const istTextfeld = feld.tagName === "TEXTAREA";
  const huelle = document.createElement("div");
  huelle.className = "diktat-feld" + (istTextfeld ? " gross" : "");
  feld.parentNode.insertBefore(huelle, feld);
  huelle.appendChild(feld);

  const knopf = document.createElement("button");
  knopf.type = "button";
  knopf.className = "diktat-knopf";
  knopf.setAttribute("aria-label", "Diktieren");
  knopf.title = "Diktieren (nochmal tippen beendet)";
  knopf.innerHTML = `
    <svg class="mic" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/></svg>
    <svg class="stopp" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2.5"/></svg>
    <span class="kreisel" aria-hidden="true"></span>
    <span class="zeit"></span>`;
  huelle.appendChild(knopf);

  // Schreibstelle merken – beim Antippen der Taste verliert das Feld den Fokus
  feld.addEventListener("blur", () => { feld._stelle = feld.selectionStart; });
  feld.addEventListener("input", () => { if (document.activeElement !== feld) feld._stelle = null; });

  // Tastatur: Ctrl + M (Mac und iPad mit Tastatur)
  feld.addEventListener("keydown", ev => {
    if (ev.ctrlKey && !ev.metaKey && (ev.key === "m" || ev.key === "M")) { ev.preventDefault(); knopf.click(); }
  });

  knopf.addEventListener("click", async () => {
    if (aktiv && aktiv.knopf === knopf) { aktiv.stopp(); return; }
    if (aktiv) aktiv.stopp();
    const schluessel = (opt.schluessel() || "").trim();
    const weg1 = schluessel && kannAufnehmen() && navigator.onLine && !groqGestoert;
    if (weg1) return starteWhisper(feld, knopf, huelle, schluessel, opt);
    if (SpeechRec) {
      if (schluessel && groqGestoert) opt.hinweis("Whisper gerade nicht erreichbar – Spracherkennung des Browsers aktiv");
      return starteBrowser(feld, knopf, huelle, opt);
    }
    if (!schluessel) {
      opt.hinweis("Für die 🎙-Taste bitte unter ⚙️ → Diktat den Groq-Schlüssel hinterlegen", true);
      opt.einrichten?.();
    } else opt.hinweis("Aufnahme ist in diesem Browser nicht möglich – Diktat über die Tastatur nutzen", true);
  });
}

// ---------------- Zustand der Taste ----------------
function zustand(knopf, huelle, art, zeit = "") {
  knopf.dataset.zustand = art;                       // "" · "aufnahme" · "erkenne"
  huelle.classList.toggle("hoert", art === "aufnahme");
  knopf.querySelector(".zeit").textContent = zeit;
  knopf.setAttribute("aria-label", art === "aufnahme" ? "Diktat beenden" : art === "erkenne" ? "Text wird erkannt" : "Diktieren");
  knopf.disabled = art === "erkenne";
}
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// Text an der Schreibstelle einfügen und das normale Speichern auslösen
function einfuegen(feld, text, stelle) {
  if (!feld.isConnected && feld.id) feld = document.getElementById(feld.id) || feld;
  text = nachbearbeiten(text);
  if (!text) return false;
  const v = feld.value;
  const pos = stelle ?? v.length;
  const vor = v.slice(0, pos), nach = v.slice(pos);
  const trennVor = vor && !/[\s(]$/.test(vor) ? " " : "";
  const trennNach = nach && !/^[\s.,;:!?)]/.test(nach) ? " " : "";
  feld.value = vor + trennVor + text + trennNach + nach;
  const ende = (vor + trennVor + text).length;
  feld.dispatchEvent(new Event("input", { bubbles: true }));
  feld._stelle = ende;
  // Mit Maus/Trackpad gleich weiterschreiben können; am iPhone keine Tastatur aufklappen
  if (matchMedia("(pointer: fine)").matches) {
    try { feld.focus({ preventScroll: true }); feld.setSelectionRange(ende, ende); } catch { /* egal */ }
  }
  return true;
}
function nachbearbeiten(t) {
  t = String(t || "").replace(/\s+/g, " ").trim();
  for (const [muster, ersatz] of ERSETZEN) t = t.replace(muster, ersatz);
  return t;
}
const schreibstelle = feld => (document.activeElement === feld ? feld.selectionStart : feld._stelle) ?? feld.value.length;

// ---------------- Weg 1: Groq Whisper ----------------
async function starteWhisper(feld, knopf, huelle, schluessel, opt) {
  const stelle = schreibstelle(feld);
  let strom;
  try {
    strom = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (e) {
    opt.hinweis(e?.name === "NotAllowedError" ? "Mikrofon nicht erlaubt – bitte in den Browser-Einstellungen freigeben" : "Mikrofon nicht verfügbar", true);
    return;
  }
  const typ = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"]
    .find(m => MediaRecorder.isTypeSupported?.(m)) || "";
  const rec = typ ? new MediaRecorder(strom, { mimeType: typ }) : new MediaRecorder(strom);
  const teile = [];
  rec.ondataavailable = ev => { if (ev.data?.size) teile.push(ev.data); };
  const start = Date.now();
  let uhr;
  const freigeben = () => { clearInterval(uhr); strom.getTracks().forEach(t => t.stop()); };

  aktiv = {
    knopf,
    stopp: () => { if (rec.state !== "inactive") rec.stop(); }
  };
  rec.onstop = async () => {
    freigeben();
    zustand(knopf, huelle, "erkenne");
    const blob = new Blob(teile, { type: rec.mimeType || typ || "audio/mp4" });
    try {
      const text = await whisper(blob, schluessel);
      if (text && einfuegen(feld, text, stelle)) opt.hinweis("🎙 Text eingefügt");
      else opt.hinweis("Keine Sprache erkannt – bitte nochmal", true);
    } catch (e) {
      if (e.status === 401) opt.hinweis("Groq-Schlüssel ungültig – bitte unter ⚙️ → Diktat prüfen", true);
      else {
        groqGestoert = true;
        setTimeout(() => (groqGestoert = false), 5 * 60 * 1000);
        opt.hinweis(SpeechRec ? "Whisper nicht erreichbar – bitte nochmal diktieren, jetzt mit der Spracherkennung des Browsers" : "Whisper nicht erreichbar – Internet prüfen", true);
      }
    } finally {
      aktiv = null;
      zustand(knopf, huelle, "");
    }
  };
  rec.start(1000);
  zustand(knopf, huelle, "aufnahme", "0:00");
  uhr = setInterval(() => {
    const s = Math.round((Date.now() - start) / 1000);
    zustand(knopf, huelle, "aufnahme", mmss(s));
    if (s >= MAX_SEKUNDEN) aktiv?.stopp();
  }, 500);
}

async function whisper(blob, schluessel) {
  if (!blob || blob.size < 800) return "";
  const mime = (blob.type || "audio/mp4").split(";")[0];
  const endung = /mp4|m4a/.test(mime) ? "m4a" : /ogg/.test(mime) ? "ogg" : /wav/.test(mime) ? "wav" : "webm";
  const fd = new FormData();
  fd.append("file", blob, "diktat." + endung);
  fd.append("model", "whisper-large-v3");
  fd.append("language", "de");
  fd.append("response_format", "verbose_json");
  fd.append("temperature", "0");
  fd.append("prompt", PROMPT);
  const ctrl = new AbortController();
  const frist = setTimeout(() => ctrl.abort(), 25000);
  let res;
  try {
    res = await fetch(GROQ_URL, { method: "POST", headers: { Authorization: "Bearer " + schluessel }, body: fd, signal: ctrl.signal });
  } finally { clearTimeout(frist); }
  if (!res.ok) { const e = new Error("Groq " + res.status); e.status = res.status; throw e; }
  const d = await res.json();
  const segmente = Array.isArray(d.segments) && d.segments.length ? d.segments : [{ text: d.text }];
  const gut = segmente.filter(s => {
    const t = String(s.text || "").trim();
    if (!t || !/[A-Za-zÄÖÜäöüß0-9]/.test(t) || HALLUZINATION.test(t)) return false;
    if (typeof s.no_speech_prob === "number" && s.no_speech_prob > 0.6) return false;
    if (typeof s.compression_ratio === "number" && s.compression_ratio > 2.4) return false;
    return true;
  }).map(s => s.text.trim());
  return gut.filter((t, n) => n === 0 || t.toLowerCase() !== gut[n - 1].toLowerCase()).join(" ");
}

// ---------------- Weg 2: Spracherkennung des Browsers ----------------
function starteBrowser(feld, knopf, huelle, opt) {
  const stelle = schreibstelle(feld);
  const vorher = feld.value;
  const r = new SpeechRec();
  r.lang = "de-DE";
  r.continuous = true;
  r.interimResults = true;
  let endgueltig = "", fehler = null, beendet = false;
  const start = Date.now();
  const zeige = vorlaeufig => {
    // Zwischenstand sichtbar im Feld, endgültig eingefügt wird erst am Ende
    const vor = vorher.slice(0, stelle), nach = vorher.slice(stelle);
    const neu = (endgueltig + " " + vorlaeufig).trim();
    feld.value = vor + (vor && neu && !/\s$/.test(vor) ? " " : "") + neu + (nach && neu && !/^\s/.test(nach) ? " " : "") + nach;
  };
  r.onresult = ev => {
    let vorl = "";
    for (let k = ev.resultIndex; k < ev.results.length; k++) {
      const t = ev.results[k][0].transcript;
      if (ev.results[k].isFinal) endgueltig += " " + t; else vorl += t;
    }
    zeige(vorl);
  };
  r.onerror = ev => { fehler = ev.error; };
  const uhr = setInterval(() => {
    const s = Math.round((Date.now() - start) / 1000);
    if (!beendet) zustand(knopf, huelle, "aufnahme", mmss(s));
    if (s >= MAX_SEKUNDEN) r.stop();
  }, 500);
  r.onend = () => {
    beendet = true;
    clearInterval(uhr);
    feld.value = vorher;
    if (endgueltig.trim()) {
      einfuegen(feld, endgueltig, stelle);
      opt.hinweis("🎙 Text eingefügt (Spracherkennung des Browsers)");
    } else if (fehler === "not-allowed" || fehler === "service-not-allowed") {
      opt.hinweis("Spracherkennung nicht erlaubt – Mikrofon freigeben (am Mac: Diktat/Siri in den Systemeinstellungen einschalten)", true);
    } else if (fehler && fehler !== "aborted" && fehler !== "no-speech") {
      opt.hinweis("Spracherkennung gestört (" + fehler + ")", true);
    } else opt.hinweis("Keine Sprache erkannt – bitte nochmal", true);
    aktiv = null;
    zustand(knopf, huelle, "");
  };
  aktiv = { knopf, stopp: () => { try { r.stop(); } catch { /* egal */ } } };
  try { r.start(); } catch { aktiv = null; clearInterval(uhr); opt.hinweis("Spracherkennung konnte nicht starten", true); return; }
  zustand(knopf, huelle, "aufnahme", "0:00");
}

// Prüft einen Groq-Schlüssel (für die Einstellungen)
export async function pruefeSchluessel(schluessel) {
  const res = await fetch("https://api.groq.com/openai/v1/models", { headers: { Authorization: "Bearer " + schluessel } });
  if (res.status === 401) throw new Error("Schlüssel ungültig");
  if (!res.ok) throw new Error("Groq antwortet nicht (HTTP " + res.status + ")");
  return true;
}
