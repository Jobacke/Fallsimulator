#!/usr/bin/env python3
"""Prüft einen Fall gegen die ÄLRD-Daten aus Wissen RD und erzeugt eine Prüfansicht (Markdown).

Aufruf:  python3 daten/pruefe_fall.py daten/faelle/hypo-001.json <pfad>/aelrd-bayern-import.json
Ergebnis: docs/pruefung-<fall-id>.md  +  Liste aller Quellen, die es in Wissen RD nicht gibt.
Außerdem schreibt es die Titel aller verwendeten Wissen-RD-Einträge als „quellenTitel“ in die Falldatei
(die App zeigt damit lesbare Links an).
"""
import json, sys, pathlib

fall_pfad, aelrd_pfad = sys.argv[1], sys.argv[2]
fall = json.load(open(fall_pfad, encoding="utf-8"))
aelrd = {e["id"]: e for e in json.load(open(aelrd_pfad, encoding="utf-8"))["eintraege"]}

ART = {"pflicht": "✅ Pflicht", "vertretbar": "⚖️ Vertretbar", "plus": "➕ Plus", "fehler": "❌ Fehler"}
fehler = []

def quelle(q):
    e = aelrd.get(q["eintrag"])
    if not e:
        fehler.append(f"Eintrag fehlt in Wissen RD: {q['eintrag']}")
        return f"⚠️ **Eintrag `{q['eintrag']}` nicht gefunden**"
    abschnitte = {a["titel"]: a["text"] for a in e["abschnitte"]}
    if q["abschnitt"] not in abschnitte:
        fehler.append(f"Abschnitt fehlt: {q['eintrag']} → {q['abschnitt']}")
        return f"⚠️ Abschnitt „{q['abschnitt']}“ nicht in `{q['eintrag']}`"
    return f"[{e['titel']}](https://wissen.vjbackhaus.de/#/e/{e['id']}) → {q['abschnitt']} (Stand {e.get('stand','?')})"

# Stand der Grundlagen gegen Wissen RD abgleichen
for g in fall["grundlagen"]:
    e = aelrd.get(g["eintrag"])
    if e and e.get("stand") != g["stand"]:
        fehler.append(f"Stand weicht ab: {g['eintrag']} Fall {g['stand']} ≠ Wissen RD {e.get('stand')}")

z = [f"# Prüfansicht {fall['id']} – „{fall['titel']}“", "",
     f"Status: **{fall['status']}** · Revision {fall['revision']} · Rolle {fall['rolle']} · Schwierigkeit {fall['schwierigkeit']}", "",
     f"> {fall['hinweis']}", ""]
for nr, s in enumerate(fall["schritte"], 1):
    z += [f"## {nr}. {s['titel']} ({s['phase']})", "", s["text"], "", f"**Frage:** {s['frage']}", ""]
    if s.get("werte"):
        z += ["| Erhebung | Wert (fiktiv) |", "|---|---|"] + [f"| {w['name']} | {w['wert']} |" for w in s["werte"]] + [""]
    if s.get("antworten"):
        z += ["**Antworten auf Rückfragen:**", ""] + [f"- *{', '.join(a['begriffe'][:3])} …* → {a['antwort']}" for a in s["antworten"]] + [""]
    if s.get("hinweisBewertung"):
        z += [f"ℹ️ {s['hinweisBewertung']}", ""]
    if s.get("bewertung"):
        z += [f"*Bewertung: {s['bewertung']}*", ""]
    for e in s.get("erwartet", []):
        z += [f"- {ART[e['art']]} – **{e['text']}**",
              f"  - Begründung: {e['erklaerung']}",
              f"  - Quelle: {quelle(e['quelle'])}"]
        if e.get("nachfrage"):
            z += [f"  - Nachfrage bei Treffer: „{e['nachfrage']}“"]
    if s.get("aufloesung"):
        z += ["", f"*Weiter im Fall:* {s['aufloesung']}"]
    z += [""]
def link(eid):
    e = aelrd.get(eid)
    if not e:
        fehler.append(f"Lernpunkt-Eintrag fehlt: {eid}")
        return f"⚠️ `{eid}`"
    return f"[{e['titel']}](https://wissen.vjbackhaus.de/#/e/{eid})"
z += ["## Lernpunkte", ""] + [f"- {l['text']} → {link(l['eintrag'])}" for l in fall["lernpunkte"]]
if fall.get("pruefung"):
    pr = fall["pruefung"]
    z += ["", "## Prüfprotokoll", "", f"**Freigabe:** {pr['freigabe']}", "", "**Stufen:**", ""] + [f"- {x}" for x in pr["stufen"]]
    z += ["", "**Abgeglichene Originaldokumente:**", ""] + [f"- {x}" for x in pr["originale"]]
    z += ["", "**Korrekturen in der Prüfung:**", ""] + [f"- {x}" for x in pr["korrekturen"]]
z += ["", "## Einordnung", "", fall["einordnung"], "",
      "## Quellenprüfung", "", ("✅ Alle Quellen in Wissen RD gefunden, Stände stimmen überein." if not fehler else "\n".join("- ⚠️ " + f for f in fehler))]

# Titel der Quellen in den Fall schreiben (für die Links in der App)
ids = {g["eintrag"] for g in fall["grundlagen"]} | {l["eintrag"] for l in fall["lernpunkte"]}
ids |= {e["quelle"]["eintrag"] for s in fall["schritte"] for e in s.get("erwartet", [])}
titel = {i: aelrd[i]["titel"] for i in sorted(ids) if i in aelrd}
if fall.get("quellenTitel") != titel:
    fall["quellenTitel"] = titel
    pathlib.Path(fall_pfad).write_text(json.dumps(fall, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("quellenTitel in", fall_pfad, "aktualisiert")

ziel = pathlib.Path(fall_pfad).parents[2] / "docs" / f"pruefung-{fall['id']}.md"
ziel.write_text("\n".join(z) + "\n", encoding="utf-8")
print(f"→ {ziel}")
print("Quellenprüfung:", "OK" if not fehler else fehler)
