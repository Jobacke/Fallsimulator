# Fallsimulator – „Fall des Tages“ 🚑

Jeden Tag ein Rettungsdienst-Einsatz Schritt für Schritt – bewertet nur nach den Vorgaben des ÄLRD Bayern
(über die Einträge in Wissen RD).

- Konzept: [`docs/KONZEPT.md`](docs/KONZEPT.md)
- Änderungen: [`CHANGELOG.md`](CHANGELOG.md)
- Adresse: <https://simulator.vjbackhaus.de>

---

## Einrichtung (einmalig)

Jede Phase endet mit einem ✅-Test.

### Phase 1 – Repository anlegen und hochladen

Die Datei `Fallsimulator-v0.1.0.zip` liegt in Downloads. Im Terminal:

```bash
mkdir -p ~/Fallsimulator && cd ~/Fallsimulator && unzip -o ~/Downloads/Fallsimulator-v0.1.0.zip
git init -b main && git add -A && git commit -m "v0.1.0 – erste Version"
gh repo create Jobacke/Fallsimulator --public --source . --push
```

Ohne `gh`: auf github.com ein leeres, öffentliches Repository **Fallsimulator** anlegen (ohne README), dann:

```bash
git remote add origin https://github.com/Jobacke/Fallsimulator.git && git push -u origin main
```

✅ *Test:* Auf github.com/Jobacke/Fallsimulator sind die Dateien zu sehen.

### Phase 2 – GitHub Pages und Subdomain

1. Repository → **Settings → Pages** → *Deploy from a branch* → `main` / `(root)` → **Save**.
2. Beim Domain-Anbieter von vjbackhaus.de einen DNS-Eintrag anlegen – genauso wie für `wissen`:
   **CNAME** · Name `simulator` · Ziel `jobacke.github.io`
3. Nach einigen Minuten unter Settings → Pages: Custom domain `simulator.vjbackhaus.de` (steht schon in der Datei `CNAME`)
   → wenn verfügbar **Enforce HTTPS** anhaken.

✅ *Test:* <https://simulator.vjbackhaus.de> öffnet die App, unten steht **Version 0.1.0 (Build 1)**.

### Phase 3 – Firebase-Domain freigeben (vorsorglich)

Firebase-Konsole → Projekt **wissen-rd** → Authentication → **Einstellungen → Autorisierte Domains** →
`simulator.vjbackhaus.de` hinzufügen.

✅ *Test:* ⚙️ → „Mit Konto anmelden“ mit deinem Wissen-RD-Konto klappt.

### Phase 4 – Auf iPhone und Mac

- iPhone: Seite in Safari → Teilen → **Zum Home-Bildschirm**
- Mac: Safari → Ablage → **Zum Dock hinzufügen**

---

## Arbeiten am Projekt

| Aufgabe | Befehl |
|---|---|
| Version erhöhen (bei **jeder** Änderung) | `./version-erhoehen.sh "Was hat sich geändert"` (Zusatz `minor`/`major` für größere Schritte) |
| Hochladen | `git add -A && git commit -m "vX.Y.Z" && git push` |
| Fall prüfen (Quellen gegen Wissen RD) | `python3 daten/pruefe_fall.py daten/faelle/hypo-001.json <Pfad zu WissenRD>/daten/aelrd-bayern-import.json` |
| Icon-Vorschläge neu erzeugen | `python3 icons/gen_icons.py` |

Neuer Fall: Prüfprozess nach [`docs/PRUEFPROZESS.md`](docs/PRUEFPROZESS.md) – Datei in `daten/faelle/`, Spieltest in
`daten/spieltests/`, Prüfskript und `werkzeug/spieltest.py` laufen lassen, in `daten/faelle/index.json` und `sw.js` (SHELL) eintragen,
Version erhöhen.
