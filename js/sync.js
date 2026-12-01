// Fallsimulator – Abgleich über Firestore (Projekt „wissen-rd“), nur wenn angemeldet.
//
// Die App arbeitet weiter mit dem lokalen Speicher (schnell, offline). Dieses Modul spiegelt ihn nach
// Firestore und führt Änderungen anderer Geräte zusammen:
//
//   sim_nutzer/{uid}                 wdh (Wiederholungen je Fall), heute (Fall des Tages), meldungen, groq (Diktat-Schlüssel),
//                                    verlaufGeloeschtAm, laeufeGeloeschtAm
//   sim_nutzer/{uid}/verlauf/{id}    je gespieltem Fall ein Eintrag (wird nur ergänzt)
//   sim_nutzer/{uid}/laeufe/{fall}   laufender Fall als JSON-Text + geaendert (ms)
//
// Zusammenführen: Verlauf = Vereinigung · Wiederholung je Fall = neuerer „stand“ · laufender Fall = neueres „geaendert“
// Löschen setzt eine Löschmarke, damit andere Geräte gelöschte Einträge nicht wieder hochladen.
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, getFirestore,
  doc, collection, setDoc, onSnapshot, getDocs, writeBatch
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js";

const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const verlaufId = e => (e.zeit + "_" + e.fallId).replace(/[^0-9A-Za-z_-]/g, "");
const ms = iso => (iso ? Date.parse(iso) || 0 : 0);

export function erstelleSync(app, { lies, schreibLokal, entferneLokal, beiAenderung }) {
  let db = null, uid = null, abmelden = [], bereit = false;
  let bekannt = new Set();              // Verlauf-IDs, die schon in Firestore liegen
  const zeitgeber = {};
  const status = { aktiv: false, offline: false, zuletzt: null };

  const datenbank = () => {
    if (db) return db;
    try {
      db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
    } catch {
      db = getFirestore(app);   // z. B. privates Surfen ohne IndexedDB
    }
    return db;
  };
  const nutzer = () => doc(datenbank(), "sim_nutzer", uid);
  const geloescht = () => lies("sim-geloescht", { verlauf: 0, laeufe: 0 });
  const merkeStatus = meta => {
    status.offline = !!meta?.fromCache;
    if (!meta?.fromCache) status.zuletzt = new Date();
    beiAenderung("status");
  };
  const fehler = e => { console.warn("Abgleich:", e); status.fehler = e.code || e.message; beiAenderung("status"); };
  const setzeFelder = felder =>
    setDoc(nutzer(), felder, { mergeFields: Object.keys(felder) }).catch(fehler);

  // ---------- Nutzerdokument: Wiederholungen, Fall des Tages, Einstellungen, Löschmarken ----------
  function nutzerAngekommen(snap) {
    merkeStatus(snap.metadata);
    const r = snap.exists() ? snap.data() : {};
    const marke = geloescht();
    let geaendert = false;

    // Löschmarken anderer Geräte übernehmen
    if ((r.verlaufGeloeschtAm || 0) > marke.verlauf) {
      marke.verlauf = r.verlaufGeloeschtAm;
      const v = lies("sim-verlauf", []).filter(e => ms(e.zeit) > marke.verlauf);
      schreibLokal("sim-verlauf", v);
      geaendert = true;
    }
    if ((r.laeufeGeloeschtAm || 0) > marke.laeufe) {
      marke.laeufe = r.laeufeGeloeschtAm;
      for (const k of Object.keys(localStorage).filter(k => k.startsWith("sim-lauf-"))) {
        if ((lies(k, {}).geaendert || 0) <= marke.laeufe) entferneLokal(k);
      }
      geaendert = true;
    }
    schreibLokal("sim-geloescht", marke);

    // Wiederholungen je Fall: neuerer Stand gewinnt
    const rw = r.wdh || {}, lw = lies("sim-wdh", {}), w = {};
    for (const id of new Set([...Object.keys(rw), ...Object.keys(lw)])) {
      const a = rw[id], b = lw[id];
      const wahl = !a ? b : !b ? a : ((b.stand || "") > (a.stand || "") ? b : a);
      if (wahl && (!marke.verlauf || ms(wahl.stand) > marke.verlauf)) w[id] = wahl;
    }
    if (!gleich(w, lw)) { schreibLokal("sim-wdh", w); geaendert = true; }
    if (!gleich(w, rw)) setzeFelder({ wdh: w });

    // Fall des Tages: der zuerst festgelegte Fall gilt auf allen Geräten
    const rh = r.heute || null, lh = lies("sim-heute", null);
    if (rh && (!lh || rh.datum >= lh.datum)) {
      if (!gleich(rh, lh)) { schreibLokal("sim-heute", rh); geaendert = true; }
    } else if (lh && !gleich(lh, rh)) setzeFelder({ heute: lh });

    // Gemeldete Fehler: Vereinigung, „erledigt“ gewinnt
    const rm = r.meldungen || [], lm = lies("sim-meldungen", []), km = new Map();
    for (const m of [...rm, ...lm]) {
      const alt = km.get(m.id);
      km.set(m.id, alt ? { ...alt, erledigt: alt.erledigt || m.erledigt } : m);
    }
    const mm = [...km.values()].sort((x, y) => x.datum.localeCompare(y.datum));
    if (!gleich(mm, lm)) { schreibLokal("sim-meldungen", mm); geaendert = true; }
    if (!gleich(mm, rm)) setzeFelder({ meldungen: mm });

    // Groq-Schlüssel fürs Diktat: neuerer Stand gewinnt
    const rg = r.groq || null, lg = lies("sim-groq", null);
    if (rg && (!lg || (rg.stand || 0) > (lg.stand || 0))) schreibLokal("sim-groq", rg);
    else if (lg && (!rg || (lg.stand || 0) > (rg.stand || 0))) setzeFelder({ groq: lg });

    if (geaendert) beiAenderung("daten");
    if (!bereit) { bereit = true; abonniereRest(); }
  }

  function abonniereRest() {
    // ---------- Verlauf: Vereinigung ----------
    abmelden.push(onSnapshot(collection(nutzer(), "verlauf"), { includeMetadataChanges: false }, snap => {
      merkeStatus(snap.metadata);
      const marke = geloescht().verlauf;
      const remote = snap.docs.map(d => d.data());
      bekannt = new Set(snap.docs.map(d => d.id));
      const karte = new Map();
      for (const e of [...lies("sim-verlauf", []), ...remote]) {
        if (ms(e.zeit) > marke) karte.set(verlaufId(e), e);
      }
      const v = [...karte.values()].sort((a, b) => a.zeit.localeCompare(b.zeit));
      const lokal = lies("sim-verlauf", []);
      for (const e of v) if (!bekannt.has(verlaufId(e))) hochladenVerlauf(e);
      if (!gleich(v, lokal)) { schreibLokal("sim-verlauf", v); beiAenderung("daten"); }
    }, fehler));

    // ---------- Laufende Fälle: neuere Änderung gewinnt ----------
    abmelden.push(onSnapshot(collection(nutzer(), "laeufe"), snap => {
      merkeStatus(snap.metadata);
      const marke = geloescht().laeufe;
      const remoteIds = new Set();
      for (const d of snap.docs) {
        remoteIds.add(d.id);
        const r = d.data();
        if ((r.geaendert || 0) <= marke) continue;
        const k = "sim-lauf-" + d.id, l = lies(k, null);
        if (!l || (r.geaendert || 0) > (l.geaendert || 0)) {
          try { schreibLokal(k, JSON.parse(r.daten)); beiAenderung("lauf", d.id); } catch { /* defekter Eintrag */ }
        } else if ((l.geaendert || 0) > (r.geaendert || 0)) hochladenLauf(d.id, l);
      }
      for (const k of Object.keys(localStorage).filter(k => k.startsWith("sim-lauf-"))) {
        const id = k.slice(9), l = lies(k, null);
        if (!remoteIds.has(id) && l && (l.geaendert || 0) > marke) hochladenLauf(id, l);
      }
    }, fehler));
  }

  function hochladenVerlauf(e) {
    const id = verlaufId(e);
    bekannt.add(id);
    setDoc(doc(nutzer(), "verlauf", id), e).catch(fehler);
  }
  function hochladenLauf(id, l) {
    if (!l) return;
    setDoc(doc(nutzer(), "laeufe", id), { daten: JSON.stringify(l), geaendert: l.geaendert || Date.now() }).catch(fehler);
  }

  async function loescheSammlung(name) {
    const snap = await getDocs(collection(nutzer(), name));
    for (let i = 0; i < snap.docs.length; i += 400) {
      const b = writeBatch(datenbank());
      snap.docs.slice(i, i + 400).forEach(d => b.delete(d.ref));
      await b.commit();
    }
  }

  return {
    status,
    get aktiv() { return status.aktiv; },

    start(neueUid) {
      if (uid === neueUid && status.aktiv) return;
      this.stop();
      uid = neueUid; bereit = false; status.aktiv = true;
      abmelden.push(onSnapshot(nutzer(), { includeMetadataChanges: true }, nutzerAngekommen, fehler));
    },

    stop() {
      abmelden.forEach(f => f()); abmelden = [];
      uid = null; status.aktiv = false; bereit = false;
    },

    // Wird nach jedem lokalen Speichern aufgerufen
    gespeichert(k, v) {
      if (!status.aktiv || !bereit) return;
      if (k === "sim-verlauf") { for (const e of v) if (!bekannt.has(verlaufId(e))) hochladenVerlauf(e); }
      else if (k === "sim-wdh") setzeFelder({ wdh: v });
      else if (k === "sim-heute") setzeFelder({ heute: v });
      else if (k === "sim-meldungen") setzeFelder({ meldungen: v });
      else if (k === "sim-groq") setzeFelder({ groq: v });
      else if (k.startsWith("sim-lauf-")) {
        const id = k.slice(9);
        clearTimeout(zeitgeber[id]);
        zeitgeber[id] = setTimeout(() => hochladenLauf(id, v), 1500);   // nicht bei jedem Tastendruck
      }
    },

    async loescheVerlauf() {
      const jetzt = Date.now();
      schreibLokal("sim-geloescht", { ...geloescht(), verlauf: jetzt });
      if (!status.aktiv) return;
      await setzeFelder({ verlaufGeloeschtAm: jetzt, wdh: {}, heute: null });
      await loescheSammlung("verlauf").catch(fehler);
    },

    async loescheLaeufe() {
      const jetzt = Date.now();
      schreibLokal("sim-geloescht", { ...geloescht(), laeufe: jetzt });
      if (!status.aktiv) return;
      await setzeFelder({ laeufeGeloeschtAm: jetzt });
      await loescheSammlung("laeufe").catch(fehler);
    }
  };
}
