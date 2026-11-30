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

// Kommt ein Begriff in der Antwort vor?
// Kurze Begriffe (≤ 3 Zeichen, z. B. „bz“, „rr“, „ekg“) nur als ganzes Wort,
// längere auch als Wortanfang („blutzucker“ trifft „blutzuckermessung“).
// Mehrwortbegriffe („per os“) als Wortfolge.
export function enthaelt(antwort, begriff) {
  const a = " " + woerter(antwort) + " ";
  const b = woerter(begriff);
  if (!b) return false;
  if (b.length <= 3 || b.includes(" ")) return a.includes(" " + b + " ");
  return a.includes(" " + b);
}

export function trifft(antwort, begriffe = []) {
  return begriffe.some(b => enthaelt(antwort, b));
}

export const esc = s => String(s ?? "").replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
