// Fallsimulator – Hauptlogik
// v0.2: Bewertung je Schritt (Abgleich, Fehler-Nachfrage, „Hatte ich“, Punkte)
// v0.3: Verlauf, Wiederholung (2 · 7 · 21 · 60 Tage), Auswahl „Fall des Tages“ – vorerst auf dem Gerät gespeichert
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.4/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail,
  setPersistence, browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js";
import { firebaseConfig } from "./firebase-config.js";
import { erstelleSync } from "./sync.js";
import { trifft, erfuellt, erstePosition, esc, heute, plusTage } from "./text.js";
import { diktatKnopf, diktatLaeuft, pruefeSchluessel } from "./diktat.js";

const WISSEN = "https://wissen.vjbackhaus.de/#/e/";
const PHASEN = {
  meldebild: "Meldebild", ersteindruck: "Ersteindruck", vitalwerte: "Einschätzung",
  rueckfragen: "Rückfragen", massnahmen: "Maßnahmen", verlauf: "Verlauf", uebergabe: "Übergabe"
};
const ART = { pflicht: "Pflicht", vertretbar: "Vertretbar", plus: "Plus", fehler: "Typischer Fehler" };
const PUNKTE = { pflicht: 2, vertretbar: 2, plus: 1, fehler: -2 };
const INTERVALLE = [2, 7, 21, 60];   // Tage bis zur Wiederholung je Stufe

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const $ = s => document.querySelector(s);
const inhalt = $("#inhalt");
const st = { user: null, faelle: [], geladen: false };

function hinweis(text, fehler = false) {
  const t = $("#toast");
  t.textContent = text;
  t.className = "toast sichtbar" + (fehler ? " fehler" : "");
  clearTimeout(hinweis._t);
  hinweis._t = setTimeout(() => (t.className = "toast"), 3500);
}
const datumKurz = d => new Date(d + "T12:00:00").toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });

const checkFallUpdate = async () => {
  const applyReload = async () => {
    try {
      if ("caches" in window) {
        const ks = await caches.keys();
        await Promise.all(ks.map(k => caches.delete(k)));
      }
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.update().catch(() => {})));
      }
    } catch {}
    const u = new URL(location.href);
    u.searchParams.set("_r", String(Date.now()));
    location.replace(u.toString());
  };
  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const d = await res.json();
    const remoteVer = d && typeof d.version === "string" ? d.version.trim() : "";
    const remoteBuild = d && d.build ? Number(d.build) : null;
    if ((remoteVer && remoteVer !== String(self.APP_VERSION)) || (remoteBuild && remoteBuild > Number(self.APP_BUILD))) {
      hinweis(`Neue Version v${remoteVer || self.APP_VERSION} gefunden – wird geladen…`);
      setTimeout(applyReload, 500);
    } else {
      hinweis(`✓ Fallsimulator v${self.APP_VERSION} ist aktuell!`);
    }
  } catch {
    hinweis(`Installiert: v${self.APP_VERSION} (Update-Check offline nicht möglich)`);
  }
};
const verBadge = $("#version-badge");
if (verBadge) {
  verBadge.textContent = `v${self.APP_VERSION}`;
  verBadge.addEventListener("click", checkFallUpdate);
}
const verEl = $("#version");
if (verEl) {
  verEl.textContent = `v${self.APP_VERSION} (Build ${self.APP_BUILD})`;
  verEl.style.cursor = "pointer";
  verEl.title = "Tippen zum Prüfen & Laden neuer Versionen";
  verEl.addEventListener("click", checkFallUpdate);
}

// ---------------- Lokaler Speicher (+ Abgleich, wenn angemeldet) ----------------
const lies = (k, standard) => { try { return JSON.parse(localStorage.getItem(k)) ?? standard; } catch { return standard; } };
const schreibLokal = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* egal */ } };
const schreib = (k, v) => { schreibLokal(k, v); sync.gespeichert(k, v); };

const sync = erstelleSync(app, {
  lies, schreibLokal,
  entferneLokal: k => localStorage.removeItem(k),
  beiAenderung: (art, id) => {
    zeigeSyncStatus();
    if (art === "status" || !st.user || diktatLaeuft()) return;
    const [, teil, fallId] = decodeURIComponent(location.hash.slice(1) || "/").split("/");
    if (!teil) zeigeStart();
    else if (teil === "verlauf") zeigeVerlauf();
    else if (teil === "fall" && art === "lauf" && id === fallId && !document.activeElement?.matches("textarea, input")) zeigeFall(fallId);
  }
});
function zeigeSyncStatus() {
  const el = $("#sync");
  if (!el) return;
  const s = sync.status;
  if (!s.aktiv) { el.textContent = ""; return; }
  el.textContent = s.fehler ? " · ☁︎ Abgleich gestört" : s.offline || !navigator.onLine ? " · ☁︎ offline"
    : s.zuletzt ? " · ☁︎ abgeglichen " + s.zuletzt.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) : " · ☁︎ verbinde …";
  el.classList.toggle("stoerung", !!s.fehler);
}
window.addEventListener("online", zeigeSyncStatus);
window.addEventListener("offline", zeigeSyncStatus);
const verlauf = () => lies("sim-verlauf", []);
const groqSchluessel = () => lies("sim-groq", {}).key || "";
const diktatOptionen = { schluessel: groqSchluessel, hinweis, einrichten: () => { location.hash = "#/einstellungen"; } };
const wdh = () => lies("sim-wdh", {});

// ---------------- Anmeldung ----------------
// Standard ist Direktstart (wie Wissen RD). Das Konto wird für den Abgleich zwischen Geräten gebraucht (folgt).
const lokal = { email: "", displayName: "Johannes", localMode: true };
const passwortSchutzAn = () => localStorage.getItem("sim-passwort-schutz") === "an";

setPersistence(auth, browserLocalPersistence).catch(() => {});
onAuthStateChanged(auth, async user => {
  if (!user && (passwortSchutzAn() || st.forceLogin)) {
    st.user = null;
    document.body.classList.remove("angemeldet");
    return zeigeLogin();
  }
  st.forceLogin = false;
  st.user = user || lokal;
  document.body.classList.add("angemeldet");
  if (user) sync.start(user.uid); else sync.stop();
  zeigeSyncStatus();
  await ladeFaelle();
  route();
});

function zeigeLogin() {
  inhalt.innerHTML = `
    <section class="karte login">
      <h2>Anmelden</h2>
      <p class="leise">Gleiches Konto wie bei Wissen RD.</p>
      <label>E-Mail<input id="l-mail" type="email" autocomplete="username"></label>
      <label>Passwort<input id="l-pw" type="password" autocomplete="current-password"></label>
      <button id="l-go" class="primaer">Anmelden</button>
      <button id="l-skip" class="link">Ohne Anmeldung starten</button>
      <button id="l-reset" class="link">Passwort vergessen?</button>
    </section>`;
  $("#l-go").onclick = async () => {
    try {
      await signInWithEmailAndPassword(auth, $("#l-mail").value.trim(), $("#l-pw").value);
      localStorage.setItem("sim-passwort-schutz", "an");
    } catch { hinweis("Anmeldung fehlgeschlagen", true); }
  };
  $("#l-pw").onkeydown = ev => { if (ev.key === "Enter") $("#l-go").click(); };
  $("#l-skip").onclick = async () => {
    localStorage.setItem("sim-passwort-schutz", "aus");
    st.forceLogin = false;
    st.user = lokal;
    document.body.classList.add("angemeldet");
    await ladeFaelle();
    location.hash = "#/";
    route();
  };
  $("#l-reset").onclick = async () => {
    const m = $("#l-mail").value.trim();
    if (!m) return hinweis("Bitte zuerst E-Mail eintragen", true);
    await sendPasswordResetEmail(auth, m).catch(() => {});
    hinweis("Falls die Adresse existiert, kommt eine E-Mail.");
  };
}

// ---------------- Fälle laden ----------------
async function ladeFaelle() {
  if (st.geladen) return;
  try {
    const liste = await fetch("daten/faelle/index.json").then(r => r.json());
    st.faelle = (await Promise.all(liste.faelle.map(f =>
      fetch("daten/faelle/" + f).then(r => r.ok ? r.json() : null).catch(() => null)))).filter(Boolean);
    st.geladen = true;
  } catch (e) {
    hinweis("Fälle konnten nicht geladen werden", true);
    console.error(e);
  }
}

// ---------------- Spielstand je Fall ----------------
const leererLauf = () => ({
  schritt: 0, antworten: {}, eingaben: {}, erhoben: {}, gefragt: {}, aufgeloest: {},
  treffer: {}, selbst: {}, fehlerAntwort: {}, start: new Date().toISOString()
});
const lauf = id => lies("sim-lauf-" + id, null);
const speichere = (id, l) => { l.geaendert = Date.now(); schreib("sim-lauf-" + id, l); };

// ---------------- Fall des Tages ----------------
// Nur Fälle, die den Prüfprozess durchlaufen haben (docs/PRUEFPROZESS.md)
const zugelassen = f => f.status === "geprueft";
const sichtbareFaelle = () => st.faelle.filter(zugelassen);
const bekannt = f => !!letztesErgebnis(f.id) || (lauf(f.id)?.schritt > 0);
function letztesErgebnis(id) {
  return verlauf().filter(v => v.fallId === id).at(-1) || null;
}
function fallDesTages() {
  const t = heute();
  const gemerkt = lies("sim-heute", null);
  if (gemerkt?.datum === t) {
    const f = st.faelle.find(x => x.id === gemerkt.id);
    if (f) return f;
  }
  const kand = st.faelle.filter(zugelassen);
  if (!kand.length) return null;
  const w = wdh();
  const faellig = kand.filter(f => w[f.id] && w[f.id].faellig <= t).sort((a, b) => w[a.id].faellig.localeCompare(w[b.id].faellig));
  const neu = kand.filter(f => !letztesErgebnis(f.id));
  const rest = [...kand].sort((a, b) => (w[a.id]?.faellig || "").localeCompare(w[b.id]?.faellig || ""));
  const f = faellig[0] || neu[0] || rest[0];
  schreib("sim-heute", { datum: t, id: f.id });
  return f;
}
const faelligAnzahl = () => {
  const w = wdh(), t = heute();
  return sichtbareFaelle().filter(f => w[f.id] && w[f.id].faellig <= t).length;
};

// ---------------- Routing ----------------
window.addEventListener("hashchange", route);
function route() {
  if (!st.user) return;
  const [, teil, id] = decodeURIComponent(location.hash.slice(1) || "/").split("/");
  window.scrollTo(0, 0);
  if (teil === "heute") {
    const f = fallDesTages();
    if (f) { location.replace("#/fall/" + f.id); return; }
  }
  if (teil === "fall" && id) return zeigeFall(id);
  if (teil === "verlauf") return zeigeVerlauf();
  if (teil === "einstellungen") return zeigeEinstellungen();
  zeigeStart();
}

// ---------------- Startseite ----------------
const PHASE_SCHWER = { leicht: "leicht", mittel: "mittel", schwer: "schwer" };
function fallZeile(f) {
  const e = letztesErgebnis(f.id), w = wdh()[f.id], l = lauf(f.id);
  const laufend = l && l.schritt > 0 && l.schritt < f.schritte.length;
  const info = laufend ? `Schritt ${l.schritt + 1} von ${f.schritte.length}`
    : e ? `zuletzt ${datumKurz(e.datum)} · ${e.prozent}&nbsp;%` : "noch nicht gespielt";
  const wieder = w ? (w.faellig <= heute() ? `<span class="chip rubin">fällig</span>` : `<span class="leise klein">wieder&nbsp;${datumKurz(w.faellig)}</span>`) : "";
  // Ungespielte Fälle verraten weder Titel noch Thema
  const titel = bekannt(f) ? esc(f.titel) : "Unbekannter Fall";
  const thema = bekannt(f) ? esc(f.thema || f.leitbild) + " · " : esc(PHASE_SCHWER[f.schwierigkeit] || "") + " · ";
  return `
    <a class="karte zeile" href="#/fall/${esc(f.id)}" data-neu="${f.id}">
      <div><strong>${titel}</strong><div class="leise klein">${thema}${info}</div></div>
      <div class="rechts">${wieder}</div>
    </a>`;
}

function zeigeStart() {
  const f = fallDesTages();
  const v = verlauf();
  const schnitt = v.length ? Math.round(v.reduce((s, x) => s + x.prozent, 0) / v.length) : null;
  let held;
  if (!f) {
    held = `<section class="karte held"><div class="ueber">Fall des Tages</div>
      <p>Noch kein geprüfter Fall vorhanden.</p></section>`;
  } else {
    const erledigt = v.find(x => x.datum === heute() && x.fallId === f.id);
    const l = lauf(f.id);
    const laufend = l && l.schritt > 0 && l.schritt < f.schritte.length;
    const knopf = erledigt ? "↻ Nochmal spielen" : laufend ? "▶︎ Fortsetzen" : "▶︎ Fall starten";
    const grund = wdh()[f.id] && wdh()[f.id].faellig <= heute() && !erledigt ? "Wiederholung – beim letzten Mal fehlte etwas" : "";
    held = `
      <section class="karte held">
        <div class="ueber">Fall des Tages · ${new Date().toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}</div>
        <h2>${bekannt(f) ? esc(f.titel) : "Neuer Einsatz"}</h2>
        <div class="zeile-chips">${bekannt(f) ? `<span class="chip">${esc(f.thema || f.leitbild)}</span>` : `<span class="chip">❓ Thema unbekannt</span>`}<span class="chip">${esc(f.schwierigkeit)}</span></div>
        ${grund ? `<p class="klein rubin-text">↻ ${grund}</p>` : ""}
        ${erledigt ? `<p class="erledigt">✔︎ Heute erledigt – ${erledigt.prozent} %</p>` : ""}
        <button class="${erledigt ? "sekundaer" : "primaer"} breit" id="start">${knopf}</button>
      </section>`;
  }
  inhalt.innerHTML = `
    ${held}
    <div class="kennzahlen">
      <a class="kz" href="#/verlauf"><strong>${v.length}</strong><span>gespielt</span></a>
      <a class="kz" href="#/verlauf"><strong>${schnitt ?? "–"}${schnitt != null ? " %" : ""}</strong><span>Durchschnitt</span></a>
      <a class="kz" href="#/verlauf"><strong>${faelligAnzahl()}</strong><span>fällig</span></a>
    </div>
    ${st.user.localMode ? `<section class="karte anmelde-hinweis">
      <strong>☁︎ Überall der gleiche Stand</strong>
      <p class="klein">Melde dich mit deinem Wissen-RD-Konto an – dann sind Verlauf, Wiederholungen und laufende Fälle auf iPhone, Mac und beim Siri-Kurzbefehl gleich.</p>
      <button id="anmelden-start" class="sekundaer">Anmelden</button></section>` : ""}
    <h3>Alle Fälle (${sichtbareFaelle().length})</h3>
    ${sichtbareFaelle().some(x => !bekannt(x)) ? `<button id="zufall" class="sekundaer breit">🎲 Zufälliger neuer Fall</button>` : ""}
    <div class="liste">${sichtbareFaelle().map(fallZeile).join("")}</div>
    <section class="karte hinweisbox">
      <strong>Fachliche Grundlage</strong>
      <p class="klein">Bewertet wird nur, was in Wissen RD mit einer ÄLRD-Bayern-Quelle belegt ist. Patienten, Umgebung und Werte sind erfunden.
      Jeder Fall ist vor der Freigabe mehrstufig geprüft (Wissen RD, ÄLRD-Originaldokumente, Gegenprüfung, Spieltest) – ersetzt aber keine Ausbildung.
      Maßgeblich im Einsatz bleiben die gültigen Originalvorgaben des ÄLRD Bayern. Fällt dir ein Fehler auf: in der Auswertung „⚑ melden“.</p>
    </section>`;
  if (f) $("#start").onclick = () => starte(f);
  if ($("#anmelden-start")) $("#anmelden-start").onclick = () => { st.user = null; zeigeLogin(); };
  if ($("#zufall")) $("#zufall").onclick = () => {
    const neu = sichtbareFaelle().filter(x => !bekannt(x) && x.id !== f?.id);
    const auswahl = neu.length ? neu : sichtbareFaelle().filter(x => !bekannt(x));
    if (auswahl.length) starte(auswahl[Math.floor(Math.random() * auswahl.length)]);
  };
  inhalt.querySelectorAll("[data-neu]").forEach(a => a.onclick = ev => {
    ev.preventDefault();
    starte(st.faelle.find(x => x.id === a.dataset.neu));
  });
}

function starte(f) {
  const l = lauf(f.id);
  if (!l || l.schritt >= f.schritte.length || l.revision !== f.revision) speichere(f.id, { ...leererLauf(), revision: f.revision });
  location.hash = "#/fall/" + f.id;
}

// ---------------- Bewertung ----------------
function bewerteSchritt(s, l, i) {
  const antwort = l.antworten[i] || "";
  const alles = [antwort, ...(l.eingaben[i] || []), ...(l.gefragt[i] || []).map(g => g.frage)].join(" \n ");
  const t = {};
  for (const e of s.erwartet || []) {
    if (e.art !== "fehler") { t[e.id] = erfuellt(alles, e); continue; }
    const m = /^reihenfolge:([\w-]+)<([\w-]+)$/.exec(e.pruefung || "");
    if (m) {
      const a = s.erwartet.find(x => x.id === m[1]), b = s.erwartet.find(x => x.id === m[2]);
      const pa = erstePosition(antwort, a?.begriffe), pb = erstePosition(antwort, b?.begriffe);
      t[e.id] = pa >= 0 && pb >= 0 && pa < pb;
    } else {
      t[e.id] = trifft(antwort, e.begriffe);
    }
  }
  l.treffer[i] = t;
}

// Zustand einer Erwartung: erkannt · selbst · fehlt · nein (Plus nicht genannt) · nachfrage · fehler · ok
function zustand(e, l, i) {
  const tr = l.treffer[i]?.[e.id];
  if (e.art === "fehler") {
    if (!tr) return "ok";
    const a = l.fehlerAntwort[i]?.[e.id];
    return a === "ja" ? "fehler" : a === "nein" ? "ok" : "nachfrage";
  }
  // Ein bestätigter Fehler kann eine Pflicht aufheben (z. B. Thiamin genannt, aber nach der Glukose)
  const s = l._schritte?.[i];
  if (s && (s.erwartet || []).some(x => x.art === "fehler" && x.betrifft === e.id && l.fehlerAntwort[i]?.[x.id] === "ja" && l.treffer[i]?.[x.id])) {
    return l.selbst[i]?.[e.id] ? "selbst" : "fehlt";
  }
  if (tr) return "erkannt";
  if (e.art === "plus") return "nein";
  return l.selbst[i]?.[e.id] ? "selbst" : "fehlt";
}
function punkteSchritt(s, l, i) {
  let erreicht = 0, max = 0, offen = 0, plus = 0;
  for (const e of s.erwartet || []) {
    const z = zustand(e, l, i);
    if (e.art === "pflicht" || e.art === "vertretbar") { max += PUNKTE[e.art]; if (z === "erkannt" || z === "selbst") erreicht += PUNKTE[e.art]; }
    if (e.art === "plus" && z === "erkannt") plus += PUNKTE.plus;   // Pluspunkte zählen nicht in die Prozent
    if (e.art === "fehler" && z === "fehler" && !e.betrifft) erreicht += PUNKTE.fehler;   // mit „betrifft“ zählt nur die aufgehobene Pflicht
    if (z === "nachfrage") offen++;
  }
  return { erreicht, max, offen, plus };
}
function gesamt(f, l) {
  let erreicht = 0, max = 0, plus = 0;
  const fehlend = [], fehler = [];
  let selbst = 0;
  f.schritte.forEach((s, i) => {
    const p = punkteSchritt(s, l, i);
    erreicht += p.erreicht; max += p.max; plus += p.plus;
    for (const e of s.erwartet || []) {
      const z = zustand(e, l, i);
      if (z === "fehlt") fehlend.push(e);
      if (z === "fehler") fehler.push(e);
      if (z === "selbst") selbst++;
    }
  });
  const prozent = max ? Math.max(0, Math.min(100, Math.round(100 * erreicht / max))) : 100;
  return { erreicht: Math.max(0, erreicht), max, prozent, fehlend, fehler, selbst, plus };
}

function speichereErgebnis(f, l) {
  if (l.gespeichert) return;
  const g = gesamt(f, l);
  const v = verlauf();
  v.push({
    datum: heute(), zeit: new Date().toISOString(), fallId: f.id, titel: f.titel, revision: f.revision,
    erreicht: g.erreicht, max: g.max, prozent: g.prozent, selbst: g.selbst,
    fehlend: g.fehlend.map(e => ({ id: e.id, text: e.text })), fehler: g.fehler.map(e => ({ id: e.id, text: e.text }))
  });
  schreib("sim-verlauf", v.slice(-500));
  const w = wdh();
  const fehlerhaft = g.fehlend.length > 0 || g.fehler.length > 0;
  const stufe = fehlerhaft ? 0 : Math.min((w[f.id]?.stufe ?? 0) + 1, INTERVALLE.length - 1);
  w[f.id] = { stufe, faellig: plusTage(heute(), INTERVALLE[stufe]), stand: new Date().toISOString() };
  schreib("sim-wdh", w);
  l.gespeichert = true;
  speichere(f.id, l);
}

// ---------------- Fall spielen ----------------
function quelleHtml(f, q) {
  const titel = (f.quellenTitel || {})[q.eintrag] || q.eintrag;
  return `<a class="quelle" href="${WISSEN}${encodeURIComponent(q.eintrag)}" target="_blank" rel="noopener">📖 ${esc(titel)}${q.abschnitt ? " → " + esc(q.abschnitt) : ""}</a>`;
}

function zeigeFall(id) {
  const f = sichtbareFaelle().find(x => x.id === id);
  if (!f) { inhalt.innerHTML = `<p class="leise mitte">Diesen Fall gibt es nicht (mehr).</p>`; return; }
  let l = lauf(id);
  if (!l || l.revision !== f.revision) { l = { ...leererLauf(), revision: f.revision }; speichere(id, l); }
  for (const k of ["eingaben", "treffer", "selbst", "fehlerAntwort"]) l[k] = l[k] || {};
  Object.defineProperty(l, "_schritte", { value: f.schritte, enumerable: false });
  if (l.schritt >= f.schritte.length) return zeigeAbschluss(f, l);

  const i = l.schritt;
  const s = f.schritte[i];
  const aufgeloest = !!l.aufgeloest[i];
  const erhoben = l.erhoben[i] || [];
  const gefragt = l.gefragt[i] || [];

  const leiste = f.schritte.map((x, n) =>
    `<span class="punkt ${n < i ? "fertig" : n === i ? "aktiv" : ""}" title="${esc(PHASEN[x.phase] || x.phase)}"></span>`).join("");

  const werteHtml = s.werte ? `
    <div class="block">
      <div class="block-titel">🩺 Erheben</div>
      ${aufgeloest ? "" : `
        <div class="eingabe-zeile">
          <input id="erheben" placeholder="z. B. BZ, RR, SpO2, Temperatur …" autocomplete="off" enterkeyhint="go">
          <button id="erheben-go" class="sekundaer">Erheben</button>
        </div>`}
      <table class="werte">${s.werte.filter(w => erhoben.includes(w.name))
        .map(w => `<tr><th>${esc(w.name)}</th><td>${esc(w.wert)}</td></tr>`).join("") || `<tr><td class="leise">Noch nichts erhoben.</td></tr>`}</table>
    </div>` : "";

  const fragenHtml = s.antworten ? `
    <div class="block">
      <div class="block-titel">💬 Nachfragen</div>
      <div class="chat">${gefragt.map(g => `
        <div class="frage">${esc(g.frage)}</div>
        <div class="antwort">${esc(g.antwort)}</div>`).join("") || `<p class="leise klein">Stell deine Fragen – eine nach der anderen.</p>`}</div>
      ${aufgeloest ? "" : `
        <div class="eingabe-zeile">
          <input id="fragen" placeholder="Deine Frage …" autocomplete="off" enterkeyhint="send">
          <button id="fragen-go" class="sekundaer">Fragen</button>
        </div>`}
    </div>` : "";

  const p = aufgeloest ? punkteSchritt(s, l, i) : null;

  inhalt.innerHTML = `
    <div class="fall-kopf">
      <a href="#/" class="link">‹ Übersicht</a>
      <span class="leise klein">${esc(f.titel)} · Rev. ${f.revision}</span>
    </div>
    <div class="leiste">${leiste}</div>
    <section class="karte schritt">
      <div class="ueber">Schritt ${i + 1} von ${f.schritte.length} · ${esc(PHASEN[s.phase] || s.phase)}</div>
      <h2>${esc(s.titel)}</h2>
      <p class="lage">${esc(s.text)}</p>
      ${werteHtml}
      ${fragenHtml}
      <div class="block">
        <div class="block-titel">❓ ${esc(s.frage)}</div>
        ${aufgeloest
          ? `<div class="meine">${esc(l.antworten[i] || "– keine Antwort –")}</div>`
          : `<textarea id="antwort" rows="5" placeholder="Tippen oder diktieren …">${esc(l.antworten[i] || "")}</textarea>
             <button id="festhalten" class="primaer breit">Antwort festhalten & auswerten</button>`}
      </div>
    </section>
    ${aufgeloest ? aufloesungHtml(f, s, l, i, p) : ""}
    ${aufgeloest ? `<button id="weiter" class="primaer breit" ${p.offen ? "disabled" : ""}>${p.offen ? "Bitte zuerst die Nachfrage beantworten" : i + 1 < f.schritte.length ? "Weiter →" : "Zur Auswertung →"}</button>` : ""}`;

  const ta = $("#antwort");
  const wachsen = () => { ta.style.height = "auto"; ta.style.height = Math.max(128, ta.scrollHeight + 2) + "px"; };
  if (ta) { ta.oninput = () => { l.antworten[i] = ta.value; speichere(id, l); wachsen(); }; requestAnimationFrame(wachsen); }
  ["#antwort", "#fragen", "#erheben"].forEach(sel => diktatKnopf($(sel), diktatOptionen));

  const erh = $("#erheben");
  if (erh) {
    const go = () => {
      const text = erh.value.trim();
      if (!text) return;
      const neu = s.werte.filter(w => !erhoben.includes(w.name) && trifft(text, w.begriffe));
      if (!neu.length) {
        const schon = s.werte.some(w => erhoben.includes(w.name) && trifft(text, w.begriffe));
        hinweis(schon ? "Schon erhoben" : "Nichts Passendes erkannt – anders formulieren?", !schon);
        return;
      }
      l.erhoben[i] = [...erhoben, ...neu.map(w => w.name)];
      l.eingaben[i] = [...(l.eingaben[i] || []), text];
      speichere(id, l);
      zeigeFall(id);
      $("#erheben")?.focus();
    };
    $("#erheben-go").onclick = go;
    erh.onkeydown = ev => { if (ev.key === "Enter") go(); };
  }

  const fr = $("#fragen");
  if (fr) {
    const go = () => {
      const frage = fr.value.trim();
      if (!frage) return;
      const treffer = s.antworten.find(a => trifft(frage, a.begriffe));
      l.gefragt[i] = [...gefragt, { frage, antwort: treffer ? treffer.antwort : "„Da weiß ich leider nichts.“" }];
      speichere(id, l);
      zeigeFall(id);
      $("#fragen")?.focus();
    };
    $("#fragen-go").onclick = go;
    fr.onkeydown = ev => { if (ev.key === "Enter") go(); };
  }

  const fh = $("#festhalten");
  if (fh) fh.onclick = () => {
    const text = $("#antwort").value.trim();
    if (!text && !confirm("Ohne Antwort weiter zur Auswertung?")) return;
    l.antworten[i] = text;
    if (s.werte) l.erhoben[i] = [...new Set([...erhoben, ...s.werte.filter(w => trifft(text, w.begriffe)).map(w => w.name)])];
    l.aufgeloest[i] = true;
    bewerteSchritt(s, l, i);
    speichere(id, l);
    zeigeFall(id);
  };

  // „Hatte ich“ und Fehler-Nachfragen
  inhalt.querySelectorAll("[data-selbst]").forEach(b => b.onclick = () => {
    l.selbst[i] = { ...(l.selbst[i] || {}), [b.dataset.selbst]: !l.selbst[i]?.[b.dataset.selbst] };
    speichere(id, l); zeigeFall(id);
  });
  inhalt.querySelectorAll("[data-melden]").forEach(b => b.onclick = () =>
    melde(f, i, (s.erwartet || []).find(e => e.id === b.dataset.melden) || null));
  inhalt.querySelectorAll("[data-fehler]").forEach(b => b.onclick = () => {
    l.fehlerAntwort[i] = { ...(l.fehlerAntwort[i] || {}), [b.dataset.fehler]: b.dataset.wert };
    speichere(id, l); zeigeFall(id);
  });

  const we = $("#weiter");
  if (we) we.onclick = () => {
    l.schritt = i + 1;
    if (l.schritt >= f.schritte.length) l.ende = new Date().toISOString();
    speichere(id, l);
    zeigeFall(id);
  };
}

const SYMBOL = { erkannt: "✅", selbst: "☑️", fehlt: "⚠️", nein: "➖", nachfrage: "❓", fehler: "❌", ok: "✔︎" };
const ZUSTANDTEXT = {
  erkannt: "erkannt", selbst: "selbst abgehakt", fehlt: "fehlt", nein: "nicht genannt",
  nachfrage: "Nachfrage", fehler: "Fehler", ok: "kein Fehler"
};

function aufloesungHtml(f, s, l, i, p) {
  const erhoben = l.erhoben[i] || [];
  const nichtErhoben = (s.werte || []).filter(w => !erhoben.includes(w.name));
  const erwartet = s.erwartet || [];
  const zeilen = erwartet.map(e => {
    const z = zustand(e, l, i);
    // Fehler, die nicht ausgelöst wurden, nur als Merksatz unten zeigen
    if (e.art === "fehler" && !l.treffer[i]?.[e.id]) return "";
    let aktion = "";
    if ((e.art === "pflicht" || e.art === "vertretbar") && (z === "fehlt" || z === "selbst"))
      aktion = `<button class="mini ${z === "selbst" ? "an" : ""}" data-selbst="${e.id}">${z === "selbst" ? "☑️ Hatte ich (zurücknehmen)" : "Hatte ich"}</button>`;
    if (e.art === "fehler" && z !== "ok" || (e.art === "fehler" && l.fehlerAntwort[i]?.[e.id] === "nein")) {
      const a = l.fehlerAntwort[i]?.[e.id];
      aktion = `<div class="nachfrage"><span>${esc(e.nachfrage || "Hast du das so gemacht?")}</span>
        <button class="mini ${a === "ja" ? "an rot" : ""}" data-fehler="${e.id}" data-wert="ja">Ja</button>
        <button class="mini ${a === "nein" ? "an" : ""}" data-fehler="${e.id}" data-wert="nein">Nein</button></div>`;
    }
    return `
      <div class="soll ${e.art} z-${z}">
        <div class="soll-kopf"><span class="art">${ART[e.art]}</span><span class="zustand">${SYMBOL[z]} ${ZUSTANDTEXT[z]}</span></div>
        <div class="soll-text">${esc(e.text)}</div>
        <div class="soll-erkl">${esc(e.erklaerung)}</div>
        ${quelleHtml(f, e.quelle)}
        ${aktion}
        <button class="melden" data-melden="${e.id}" title="Fehler melden">⚑ melden</button>
      </div>`;
  }).join("");
  const merk = erwartet.filter(e => e.art === "fehler" && !l.treffer[i]?.[e.id]);
  return `
    <section class="karte aufloesung">
      <div class="aufl-kopf"><div class="ueber">Auswertung</div>
        ${p.max || erwartet.length ? `<div class="punkte">${p.erreicht} / ${p.max} Punkte${p.plus ? ` <span class="plus">+${p.plus} Plus</span>` : ""}</div>` : ""}</div>
      ${s.hinweisBewertung ? `<p class="klein hinweis-zeile">ℹ️ ${esc(s.hinweisBewertung)}</p>` : ""}
      ${s.bewertung ? `<p class="leise klein">Bewertung: ${esc(s.bewertung)}</p>` : ""}
      ${zeilen}
      ${merk.length ? `<div class="block"><div class="block-titel">Typische Fehler – hier vermieden</div>
        ${merk.map(e => `<div class="merk">✔︎ ${esc(e.text)} <span class="leise">– ${esc(e.erklaerung)}</span></div>`).join("")}</div>` : ""}
      ${nichtErhoben.length ? `
        <div class="block">
          <div class="block-titel">Nicht erhoben</div>
          <table class="werte leise">${nichtErhoben.map(w => `<tr><th>${esc(w.name)}</th><td>${esc(w.wert)}</td></tr>`).join("")}</table>
        </div>` : ""}
      ${s.aufloesung ? `<p class="weiter-im-fall">➜ ${esc(s.aufloesung)}</p>` : ""}
      <button class="melden" data-melden="" title="Fehler in diesem Schritt melden">⚑ Fehler in diesem Schritt melden</button>
    </section>`;
}

function zeigeAbschluss(f, l) {
  speichereErgebnis(f, l);
  const g = gesamt(f, l);
  const w = wdh()[f.id];
  const quelleVon = e => quelleHtml(f, e.quelle);
  inhalt.innerHTML = `
    <div class="fall-kopf"><a href="#/" class="link">‹ Übersicht</a><span class="leise klein">${esc(f.titel)} · Rev. ${f.revision}</span></div>
    <section class="karte held ergebnis">
      <div class="ueber">Auswertung</div>
      <h2>${esc(f.titel)}</h2>
      <div class="ring" style="--p:${g.prozent}"><span>${g.prozent} %</span></div>
      <p class="mitte-text">${g.erreicht} von ${g.max} Punkten${g.plus ? ` · +${g.plus} Plus` : ""}${g.selbst ? ` · davon ${g.selbst}× selbst abgehakt` : ""}</p>
      <p class="mitte-text klein ${g.fehlend.length || g.fehler.length ? "rubin-text" : "gruen-text"}">
        ${g.fehlend.length || g.fehler.length ? `↻ Kommt wieder am ${datumKurz(w.faellig)}` : `✔︎ Alles Wesentliche dabei – nächste Wiederholung am ${datumKurz(w.faellig)}`}</p>
    </section>
    ${g.fehler.length ? `<h3>Fehler</h3><section class="karte">${g.fehler.map(e => `
      <div class="lernpunkt"><strong>❌ ${esc(e.text)}</strong><div class="soll-erkl">${esc(e.erklaerung)}</div>${quelleVon(e)}</div>`).join("")}</section>` : ""}
    ${g.fehlend.length ? `<h3>Gefehlt</h3><section class="karte">${g.fehlend.map(e => `
      <div class="lernpunkt"><strong>⚠️ ${esc(e.text)}</strong><div class="soll-erkl">${esc(e.erklaerung)}</div>${quelleVon(e)}</div>`).join("")}</section>` : ""}
    <h3>Lernpunkte</h3>
    <section class="karte">
      ${f.lernpunkte.map(p => `
        <div class="lernpunkt">${esc(p.text)}
          <a class="quelle" href="${WISSEN}${encodeURIComponent(p.eintrag)}" target="_blank" rel="noopener">📖 ${esc((f.quellenTitel || {})[p.eintrag] || p.eintrag)}</a>
        </div>`).join("")}
    </section>
    <h3>Einordnung</h3>
    <section class="karte"><p class="klein">${esc(f.einordnung)}</p></section>
    <h3>Deine Antworten</h3>
    <section class="karte">
      ${f.schritte.map((s, n) => `
        <div class="rueckblick"><div class="leise klein">${n + 1}. ${esc(PHASEN[s.phase] || s.phase)}</div><div class="rb-text">${esc(l.antworten[n] || "–")}</div></div>`).join("")}
    </section>
    <button class="melden" id="melden-fall">⚑ Fehler im Fall melden</button>
    <button id="nochmal" class="sekundaer breit">↻ Nochmal spielen</button>
    <a href="#/" class="primaer breit knopf-link">Zur Übersicht</a>`;
  $("#melden-fall").onclick = () => melde(f, -1, null);
  $("#nochmal").onclick = () => { speichere(f.id, { ...leererLauf(), revision: f.revision }); zeigeFall(f.id); };
}

// ---------------- Fehler melden ----------------
const meldungen = () => lies("sim-meldungen", []);
function melde(f, i, e) {
  const s = f.schritte[i];
  const text = prompt(`Was stimmt hier nicht?\n${e ? "„" + e.text + "“" : (i >= 0 ? "Schritt " + (i + 1) + ": " + s.titel : "Fall allgemein")}`);
  if (!text || !text.trim()) return;
  const m = meldungen();
  m.push({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), datum: new Date().toISOString(),
    fallId: f.id, titel: f.titel, revision: f.revision, schritt: i >= 0 ? i + 1 : null,
    phase: i >= 0 ? (PHASEN[s.phase] || s.phase) : null, erwartung: e ? e.id : null, erwartungText: e ? e.text : null,
    text: text.trim(), erledigt: false
  });
  schreib("sim-meldungen", m);
  hinweis("Danke – gemeldet. Zu finden unter ⚙️ → Gemeldete Fehler.");
}
function meldungsText(liste) {
  return "Fallsimulator – gemeldete Fehler (bitte prüfen):\n\n" + liste.map((m, n) =>
    `${n + 1}. ${m.fallId} (Rev. ${m.revision}) – ${m.schritt ? "Schritt " + m.schritt + " " + m.phase : "allgemein"}` +
    `${m.erwartung ? " – Erwartung „" + m.erwartungText + "“ [" + m.erwartung + "]" : ""}\n   ${m.text}\n   (gemeldet ${new Date(m.datum).toLocaleString("de-DE")})`).join("\n\n");
}
function meldungenHtml() {
  const offen = meldungen().filter(m => !m.erledigt);
  if (!offen.length) return `<p class="leise klein">Keine offenen Meldungen. In jeder Auswertung kannst du mit „⚑ melden“ einen Fehler festhalten.</p>`;
  return `${offen.map(m => `
    <div class="meldung"><div class="klein"><strong>${esc(m.titel)}</strong> · ${m.schritt ? "Schritt " + m.schritt : "allgemein"}${m.erwartungText ? " · " + esc(m.erwartungText) : ""}</div>
      <div>${esc(m.text)}</div>
      <button class="mini" data-erledigt="${m.id}">✔︎ erledigt</button></div>`).join("")}
    <button id="meldungen-kopieren" class="sekundaer breit">📋 Offene Meldungen für Claude kopieren</button>`;
}
function verdrahteMeldungen() {
  inhalt.querySelectorAll("[data-erledigt]").forEach(b => b.onclick = () => {
    schreib("sim-meldungen", meldungen().map(m => m.id === b.dataset.erledigt ? { ...m, erledigt: true } : m));
    zeigeEinstellungen();
  });
  const k = $("#meldungen-kopieren");
  if (k) k.onclick = async () => {
    const t = meldungsText(meldungen().filter(m => !m.erledigt));
    try { await navigator.clipboard.writeText(t); hinweis("Kopiert – einfach in den Chat mit Claude einfügen."); }
    catch { prompt("Zum Kopieren markieren:", t); }
  };
}

// ---------------- Verlauf ----------------
function zeigeVerlauf() {
  const v = verlauf();
  const luecken = {};
  for (const x of v) for (const e of [...x.fehlend, ...x.fehler]) {
    luecken[e.text] = (luecken[e.text] || 0) + 1;
  }
  const top = Object.entries(luecken).sort((a, b) => b[1] - a[1]).slice(0, 8);
  inhalt.innerHTML = `
    <div class="fall-kopf"><a href="#/" class="link">‹ Übersicht</a></div>
    <h2>Verlauf</h2>
    ${top.length ? `<h3>Deine häufigsten Lücken</h3><section class="karte">${top.map(([t, n]) =>
      `<div class="zeile-info"><span>${esc(t)}</span><strong>${n}×</strong></div>`).join("")}</section>` : ""}
    <h3>Gespielte Fälle</h3>
    <section class="karte">${v.length ? [...v].reverse().map(x => `
      <div class="zeile-info"><span>${datumKurz(x.datum)} · ${esc(x.titel)}</span><strong>${x.prozent} %</strong></div>`).join("")
      : `<p class="leise klein">Noch nichts gespielt.</p>`}</section>
    <p class="leise klein">${st.user.localMode ? "Ohne Anmeldung liegen Verlauf und Wiederholungen nur auf diesem Gerät." : "Verlauf und Wiederholungen werden zwischen deinen Geräten abgeglichen."}</p>`;
}

// ---------------- Einstellungen ----------------
async function zeigeEinstellungen() {
  const angemeldet = st.user && !st.user.localMode;
  inhalt.innerHTML = `
    <div class="fall-kopf"><a href="#/" class="link">‹ Übersicht</a></div>
    <h2>Einstellungen</h2>
    <section class="karte">
      <div class="zeile-info"><span>Version</span><strong>${self.APP_VERSION} (Build ${self.APP_BUILD})</strong></div>
      <div class="zeile-info"><span>Stand</span><strong>${new Date(self.APP_DATUM + "T12:00:00").toLocaleDateString("de-DE")}</strong></div>
      <div class="zeile-info"><span>Fälle</span><strong>${sichtbareFaelle().length} geprüft · ${sichtbareFaelle().filter(bekannt).length} gespielt</strong></div>
    </section>
    <h3>Diktat 🎙</h3>
    <section class="karte">
      <p class="klein">Die 🎙-Taste in jedem Antwortfeld nimmt auf und erkennt den Text mit <strong>Groq Whisper</strong> (gut bei Fachbegriffen).
        Ohne Schlüssel oder ohne Verbindung übernimmt die Spracherkennung des Browsers. Kurzbefehl am Mac: <kbd>ctrl</kbd> + <kbd>M</kbd>.</p>
      <div class="zeile-info"><span>Groq Whisper</span><strong id="groq-status" class="${groqSchluessel() ? "an" : "leise"}">${groqSchluessel() ? "● aktiv" : "nicht eingerichtet"}</strong></div>
      <div class="eingabe-zeile">
        <input id="groq-key" type="password" placeholder="Groq-Schlüssel gsk_… (derselbe wie im Board)" autocomplete="off" spellcheck="false" value="${esc(groqSchluessel())}">
        <button id="groq-speichern" class="sekundaer">Prüfen & speichern</button>
      </div>
      <p class="klein leise">Den Schlüssel bekommst du kostenlos unter console.groq.com → API Keys.
        ${angemeldet ? "Er wird mit deinem Konto zwischen deinen Geräten abgeglichen." : "Ohne Anmeldung bleibt er nur auf diesem Gerät."}</p>
      ${groqSchluessel() ? `<button id="groq-weg" class="mini">Schlüssel entfernen</button>` : ""}
    </section>
    <h3>Gemeldete Fehler</h3>
    <section class="karte">${meldungenHtml()}</section>
    <h3>Konto</h3>
    <section class="karte">
      <p class="klein">${angemeldet ? "Angemeldet als <strong>" + esc(st.user.email) + "</strong>. Verlauf, Wiederholungen und laufende Fälle werden zwischen deinen Geräten abgeglichen." : "Ohne Anmeldung – Verlauf und Wiederholungen liegen nur auf diesem Gerät."}</p>
      ${angemeldet ? `<p class="klein leise" id="sync-detail"></p>` : ""}
      ${angemeldet ? `<button id="abmelden" class="sekundaer">Abmelden</button>` : `<button id="anmelden" class="sekundaer">Mit Konto anmelden</button>`}
    </section>
    <h3>Daten</h3>
    <section class="karte knopfreihe">
      <button id="zuruecksetzen" class="gefahr">Laufende Fälle zurücksetzen</button>
      <button id="verlauf-weg" class="gefahr">Verlauf und Wiederholungen löschen</button>
    </section>
    <h3>Änderungsprotokoll</h3>
    <section class="karte"><div id="changelog" class="klein leise">Lade …</div></section>`;
  verdrahteMeldungen();
  $("#groq-speichern").onclick = async () => {
    const key = $("#groq-key").value.trim();
    if (!key) { hinweis("Bitte zuerst den Schlüssel einfügen", true); return; }
    const b = $("#groq-speichern");
    b.disabled = true; b.textContent = "Prüfe …";
    try {
      await pruefeSchluessel(key);
      schreib("sim-groq", { key, stand: Date.now() });
      hinweis("✅ Groq Whisper aktiv – die 🎙-Taste ist bereit");
      zeigeEinstellungen();
    } catch (e) {
      hinweis("❌ " + (e.message || "Prüfung fehlgeschlagen"), true);
      b.disabled = false; b.textContent = "Prüfen & speichern";
    }
  };
  if ($("#groq-weg")) $("#groq-weg").onclick = () => {
    if (!confirm("Groq-Schlüssel entfernen? Die 🎙-Taste nutzt dann die Spracherkennung des Browsers.")) return;
    schreib("sim-groq", { key: "", stand: Date.now() });
    zeigeEinstellungen();
  };
  if ($("#abmelden")) $("#abmelden").onclick = async () => {
    localStorage.setItem("sim-passwort-schutz", "an");
    st.forceLogin = true;
    sync.stop();
    await signOut(auth);
  };
  if ($("#sync-detail")) {
    const s = sync.status;
    $("#sync-detail").textContent = s.fehler ? `Abgleich gestört (${s.fehler}). Sind die Firestore-Regeln veröffentlicht?`
      : s.zuletzt ? `Zuletzt abgeglichen: ${s.zuletzt.toLocaleString("de-DE")}` : "Abgleich verbindet …";
  }
  if ($("#anmelden")) $("#anmelden").onclick = () => { st.user = null; zeigeLogin(); };
  $("#zuruecksetzen").onclick = () => {
    if (!confirm("Laufende Fälle zurücksetzen (auf allen Geräten, wenn angemeldet)? Verlauf bleibt erhalten.")) return;
    Object.keys(localStorage).filter(k => k.startsWith("sim-lauf-")).forEach(k => localStorage.removeItem(k));
    sync.loescheLaeufe();
    hinweis("Laufende Fälle zurückgesetzt");
  };
  $("#verlauf-weg").onclick = () => {
    if (!confirm("Verlauf und alle Wiederholungstermine endgültig löschen (auf allen Geräten, wenn angemeldet)?")) return;
    ["sim-verlauf", "sim-wdh", "sim-heute"].forEach(k => localStorage.removeItem(k));
    sync.loescheVerlauf();
    hinweis("Verlauf gelöscht");
  };
  try {
    const md = await fetch("CHANGELOG.md").then(r => r.text());
    $("#changelog").innerHTML = md.split("\n").slice(2).filter(Boolean).map(z =>
      z.startsWith("## ") ? `<div class="cl-kopf">${esc(z.slice(3))}</div>` : `<div>${esc(z)}</div>`).join("");
  } catch { $("#changelog").textContent = "Nicht verfügbar (offline)."; }
}

// ---------------- Service Worker & Updates ----------------
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").then(reg => {
    const zeigeUpdate = w => {
      const leiste = $("#update");
      leiste.hidden = false;
      leiste.onclick = () => w.postMessage("skipWaiting");
    };
    if (reg.waiting) zeigeUpdate(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const w = reg.installing;
      w.addEventListener("statechange", () => {
        if (w.state === "installed" && navigator.serviceWorker.controller) zeigeUpdate(w);
      });
    });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) reg.update(); });
  }).catch(() => {});
  let neuGeladen = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!neuGeladen) { neuGeladen = true; location.reload(); }
  });
}
