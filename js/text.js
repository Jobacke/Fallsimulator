// Text-Hilfsfunktionen – ohne Firebase, damit sie einzeln testbar sind.

// Normalisiert einen Text in Wörter: Kleinbuchstaben, ä/ö/ü/ß ersetzen,
// alles außer a–z und 0–9 wird zu Leerzeichen.
export function woerter(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Position eines Begriffs in der Antwort (−1 = kommt nicht vor).
// Kurze Begriffe (≤ 3 Zeichen, z. B. „bz“, „rr“, „ekg“) nur als ganzes Wort,
// längere auch als Wortanfang („blutzucker“ trifft „blutzuckermessung“).
// Mehrwortbegriffe („per os“) als Wortfolge.
export function position(antwort, begriff) {
  const a = " " + woerter(antwort) + " ";
  const b = woerter(begriff);
  if (!b) return -1;
  if (b.includes(" ")) {
    // Wortfolge; Wörter ab 4 Zeichen dürfen weitergehen („kein kritisch“ trifft „kein kritisches“)
    const muster = b.split(" ").map(w => w.length <= 3 ? w : w + "[a-z0-9]*").join(" ");
    const m = new RegExp(" " + muster + " ").exec(a);
    return m ? m.index : -1;
  }
  if (b.length <= 3) return a.indexOf(" " + b + " ");
  return a.indexOf(" " + b);
}

export const enthaelt = (antwort, begriff) => position(antwort, begriff) >= 0;

export function trifft(antwort, begriffe = []) {
  return begriffe.some(b => enthaelt(antwort, b));
}

// Früheste Fundstelle irgendeines Begriffs (−1 = keiner gefunden)
export function erstePosition(antwort, begriffe = []) {
  const p = begriffe.map(b => position(antwort, b)).filter(x => x >= 0);
  return p.length ? Math.min(...p) : -1;
}

// Erwartung erfüllt? Entweder Begriffsliste (einer genügt) oder Begriffsgruppen (aus jeder Gruppe einer).
export function erfuellt(antwort, e) {
  if (e.begriffsgruppen) return e.begriffsgruppen.every(g => trifft(antwort, g));
  return trifft(antwort, e.begriffe || []);
}

export const esc = s => String(s ?? "").replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Datum als JJJJ-MM-TT in Ortszeit
export const heute = (d = new Date()) => d.toLocaleDateString("sv-SE");
export function plusTage(datum, n) {
  const d = new Date(datum + "T12:00:00");
  d.setDate(d.getDate() + n);
  return heute(d);
}
