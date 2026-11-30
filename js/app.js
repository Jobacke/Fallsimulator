// Fallsimulator – Hauptlogik (v0.1: Fall spielbar, Auflösung je Schritt, noch ohne Punktebewertung)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.4/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail,
  setPersistence, browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js";
import { firebaseConfig } from "./firebase-config.js";
import { trifft, esc } from "./text.js";

const WISSEN = "https://wissen.vjbackhaus.de/#/e/";
const PHASEN = {
  meldebild: "Meldebild", ersteindruck: "Ersteindruck", vitalwerte: "Einschätzung",
  rueckfragen: "Rückfragen", massnahmen: "Maßnahmen", verlauf: "Verlauf", uebergabe: "Übergabe"
};
const ART = {
  pflicht: ["✅", "Pflicht"], vertretbar: ["⚖️", "Vertretbar"], plus: ["➕", "Plus"], fehler: ["❌", "Typischer Fehler"]
};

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

$("#version").textContent = `Version ${self.APP_VERSION} (Build ${self.APP_BUILD})`;

// ---------------- Anmeldung ----------------
// Wie bei Wissen RD: Standard ist Direktstart. In v0.1 liegen die Fälle in der App selbst,
// das Konto wird erst für Verlauf und Wiederholung (v0.3) gebraucht.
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

// ---------------- Spielstand (lokal) ----------------
const leererLauf = () => ({ schritt: 0, antworten: {}, erhoben: {}, gefragt: {}, aufgeloest: {}, start: new Date().toISOString() });
function lauf(id) {
  try { return JSON.parse(localStorage.getItem("sim-lauf-" + id)) || null; } catch { return null; }
}
function speichere(id, l) {
  try { localStorage.setItem("sim-lauf-" + id, JSON.stringify(l)); } catch { /* egal */ }
}

// ---------------- Routing ----------------
window.addEventListener("hashchange", route);
function route() {
  if (!st.user) return;
  const [, teil, id] = decodeURIComponent(location.hash.slice(1) || "/").split("/");
  window.scrollTo(0, 0);
  if (teil === "heute") {
    // v0.1: der erste Fall. Auswahl nach Wiederholung und Dienstplan folgt in v0.3.
    const f = st.faelle[0];
    if (f) { location.replace("#/fall/" + f.id); return; }
  }
  if (teil === "fall" && id) return zeigeFall(id);
  if (teil === "einstellungen") return zeigeEinstellungen();
  zeigeStart();
}

// ---------------- Startseite ----------------
function statusChip(f) {
  if (f.status === "geprueft") return `<span class="chip gruen">geprüft</span>`;
  if (f.status === "neu-pruefen") return `<span class="chip rot">neu prüfen</span>`;
  return `<span class="chip gelb">Entwurf – noch nicht freigegeben</span>`;
}
function fortschritt(f) {
  const l = lauf(f.id);
  if (!l) return "";
  if (l.schritt >= f.schritte.length) return `<span class="leise klein">✔︎ durchgespielt</span>`;
  return `<span class="leise klein">Schritt ${l.schritt + 1} von ${f.schritte.length}</span>`;
}

function zeigeStart() {
  const f = st.faelle[0];
  if (!f) { inhalt.innerHTML = `<p class="leise mitte">Keine Fälle vorhanden.</p>`; return; }
  const l = lauf(f.id);
  const knopf = !l ? "▶︎ Fall starten" : (l.schritt >= f.schritte.length ? "↻ Nochmal spielen" : "▶︎ Fortsetzen");
  inhalt.innerHTML = `
    <section class="karte held">
      <div class="ueber">Fall des Tages</div>
      <h2>${esc(f.titel)}</h2>
      <div class="zeile-chips">${statusChip(f)}<span class="chip">${esc(f.schwierigkeit)}</span><span class="chip">Notfallsanitäter</span></div>
      <p class="leise klein">Rev. ${f.revision} · ${f.schritte.length} Schritte ${fortschritt(f) ? "· " + fortschritt(f) : ""}</p>
      <button class="primaer breit" id="start">${knopf}</button>
    </section>

    <h3>Alle Fälle</h3>
    <div class="liste">
      ${st.faelle.map(x => `
        <a class="karte zeile" href="#/fall/${esc(x.id)}">
          <div><strong>${esc(x.titel)}</strong><div class="leise klein">${esc(x.id)} · Rev. ${x.revision}</div></div>
          <div class="rechts">${statusChip(x)}${fortschritt(x)}</div>
        </a>`).join("")}
    </div>

    <section class="karte hinweisbox">
      <strong>Fachliche Grundlage</strong>
      <p class="klein">Bewertet wird nur, was in Wissen RD mit einer ÄLRD-Bayern-Quelle belegt ist. Patienten, Umgebung und Werte sind erfunden.
      Maßgeblich im Einsatz bleiben die gültigen Originalvorgaben des ÄLRD Bayern.</p>
    </section>`;
  $("#start").onclick = () => {
    if (l && l.schritt >= f.schritte.length) speichere(f.id, leererLauf());
    location.hash = "#/fall/" + f.id;
  };
}

// ---------------- Fall spielen ----------------
function quelleHtml(f, q) {
  const titel = (f.quellenTitel || {})[q.eintrag] || q.eintrag;
  return `<a class="quelle" href="${WISSEN}${encodeURIComponent(q.eintrag)}" target="_blank" rel="noopener">📖 ${esc(titel)} → ${esc(q.abschnitt)}</a>`;
}

function zeigeFall(id) {
  const f = st.faelle.find(x => x.id === id);
  if (!f) { inhalt.innerHTML = `<p class="leise mitte">Fall „${esc(id)}“ nicht gefunden.</p>`; return; }
  let l = lauf(id);
  if (!l) { l = leererLauf(); speichere(id, l); }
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
          : `<textarea id="antwort" rows="5" placeholder="Tippen oder 🎙 Diktat über die Tastatur …">${esc(l.antworten[i] || "")}</textarea>
             <button id="festhalten" class="primaer breit">Antwort festhalten & Auflösung zeigen</button>`}
      </div>
    </section>
    ${aufgeloest ? aufloesungHtml(f, s, erhoben) : ""}
    ${aufgeloest ? `<button id="weiter" class="primaer breit">${i + 1 < f.schritte.length ? "Weiter →" : "Zum Abschluss →"}</button>` : ""}`;

  // Antwortentwurf mitschreiben, damit nichts verloren geht
  const ta = $("#antwort");
  if (ta) ta.oninput = () => { l.antworten[i] = ta.value; speichere(id, l); };

  const erh = $("#erheben");
  if (erh) {
    const go = () => {
      const neu = s.werte.filter(w => !erhoben.includes(w.name) && trifft(erh.value, w.begriffe));
      if (!erh.value.trim()) return;
      if (!neu.length) {
        const schon = s.werte.some(w => erhoben.includes(w.name) && trifft(erh.value, w.begriffe));
        hinweis(schon ? "Schon erhoben" : "Nichts Passendes erkannt – anders formulieren?", !schon);
        return;
      }
      l.erhoben[i] = [...erhoben, ...neu.map(w => w.name)];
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
    if (!text && !confirm("Ohne Antwort weiter zur Auflösung?")) return;
    l.antworten[i] = text;
    // Was in der Antwort genannt wurde, gilt als erhoben bzw. gefragt
    if (s.werte) l.erhoben[i] = [...new Set([...erhoben, ...s.werte.filter(w => trifft(text, w.begriffe)).map(w => w.name)])];
    l.aufgeloest[i] = true;
    speichere(id, l);
    zeigeFall(id);
  };

  const we = $("#weiter");
  if (we) we.onclick = () => {
    l.schritt = i + 1;
    if (l.schritt >= f.schritte.length) l.ende = new Date().toISOString();
    speichere(id, l);
    zeigeFall(id);
  };
}

function aufloesungHtml(f, s, erhoben) {
  const nichtErhoben = (s.werte || []).filter(w => !erhoben.includes(w.name));
  const erwartet = s.erwartet || [];
  return `
    <section class="karte aufloesung">
      <div class="ueber">Auflösung</div>
      ${s.hinweisBewertung ? `<p class="klein hinweis-zeile">ℹ️ ${esc(s.hinweisBewertung)}</p>` : ""}
      ${s.bewertung ? `<p class="leise klein">Bewertung: ${esc(s.bewertung)}</p>` : ""}
      ${erwartet.map(e => `
        <div class="soll ${e.art}">
          <div class="soll-kopf"><span class="art">${ART[e.art][0]} ${ART[e.art][1]}</span></div>
          <div class="soll-text">${esc(e.text)}</div>
          <div class="soll-erkl">${esc(e.erklaerung)}</div>
          ${quelleHtml(f, e.quelle)}
        </div>`).join("")}
      ${nichtErhoben.length ? `
        <div class="block">
          <div class="block-titel">Nicht erhoben</div>
          <table class="werte leise">${nichtErhoben.map(w => `<tr><th>${esc(w.name)}</th><td>${esc(w.wert)}</td></tr>`).join("")}</table>
        </div>` : ""}
      ${s.aufloesung ? `<p class="weiter-im-fall">➜ ${esc(s.aufloesung)}</p>` : ""}
    </section>`;
}

function zeigeAbschluss(f, l) {
  inhalt.innerHTML = `
    <div class="fall-kopf"><a href="#/" class="link">‹ Übersicht</a><span class="leise klein">${esc(f.titel)} · Rev. ${f.revision}</span></div>
    <section class="karte held">
      <div class="ueber">Fall abgeschlossen</div>
      <h2>${esc(f.titel)}</h2>
      <p class="leise klein">Die Bewertung mit Punkten kommt in Version 0.2.</p>
    </section>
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
        <div class="rueckblick"><div class="leise klein">${n + 1}. ${esc(PHASEN[s.phase] || s.phase)}</div>
<div class="rb-text">${esc(l.antworten[n] || "–")}</div></div>`).join("")}
    </section>
    <button id="nochmal" class="primaer breit">↻ Nochmal spielen</button>`;
  $("#nochmal").onclick = () => { speichere(f.id, leererLauf()); zeigeFall(f.id); };
}

// ---------------- Einstellungen ----------------
async function zeigeEinstellungen() {
  const angemeldet = st.user && !st.user.localMode;
  inhalt.innerHTML = `
    <div class="fall-kopf"><a href="#/" class="link">‹ Übersicht</a></div>
    <h2>Einstellungen</h2>
    <section class="karte">
      <div class="zeile-info"><span>Version</span><strong>${self.APP_VERSION} (Build ${self.APP_BUILD})</strong></div>
      <div class="zeile-info"><span>Stand</span><strong>${new Date(self.APP_DATUM).toLocaleDateString("de-DE")}</strong></div>
      <div class="zeile-info"><span>Fälle</span><strong>${st.faelle.length}</strong></div>
    </section>
    <h3>Konto</h3>
    <section class="karte">
      <p class="klein">${angemeldet ? "Angemeldet als <strong>" + esc(st.user.email) + "</strong>" : "Ohne Anmeldung – dein Spielstand liegt nur auf diesem Gerät."}</p>
      ${angemeldet ? `<button id="abmelden" class="sekundaer">Abmelden</button>` : `<button id="anmelden" class="sekundaer">Mit Konto anmelden</button>`}
    </section>
    <h3>Spielstand</h3>
    <section class="karte">
      <button id="zuruecksetzen" class="gefahr">Fortschritt aller Fälle zurücksetzen</button>
    </section>
    <h3>Änderungsprotokoll</h3>
    <section class="karte"><div id="changelog" class="klein leise">Lade …</div></section>`;
  if ($("#abmelden")) $("#abmelden").onclick = async () => {
    localStorage.setItem("sim-passwort-schutz", "an");
    st.forceLogin = true;
    await signOut(auth);
  };
  if ($("#anmelden")) $("#anmelden").onclick = () => { st.user = null; zeigeLogin(); };
  $("#zuruecksetzen").onclick = () => {
    if (!confirm("Fortschritt aller Fälle auf diesem Gerät löschen?")) return;
    Object.keys(localStorage).filter(k => k.startsWith("sim-lauf-")).forEach(k => localStorage.removeItem(k));
    hinweis("Fortschritt zurückgesetzt");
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
  });
  let neuGeladen = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!neuGeladen) { neuGeladen = true; location.reload(); }
  });
}
