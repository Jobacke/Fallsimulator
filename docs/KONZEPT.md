# Fallsimulator – „Fall des Tages“ · Konzept

**Ziel:** Jeden Tag ein realistischer Rettungsdienst-Einsatz, der sich Schritt für Schritt aufbaut –
Meldebild → Ersteindruck → Vitalwerte → Rückfragen → Maßnahmen → Verlauf → Übergabe.
Du antwortest per Tippen oder Diktat, am Ende gibt es eine Auswertung mit Verweis auf den
passenden ÄLRD-Eintrag in Wissen RD. Was du falsch hattest, kommt später wieder dran.

Adresse: **simulator.vjbackhaus.de** · Stand dieses Konzepts: 30.11.2026, Entwurf 1

---

## 1. Fachliche Grundregel (nicht verhandelbar)

| Regel | Umsetzung in der App |
|---|---|
| Inhalte und Bewertung nur nach aktuell gültigen Vorgaben des **ÄLRD Bayern** | Jede bewertete Erwartung im Fall trägt einen Verweis auf einen Wissen-RD-Eintrag mit ÄLRD-Quelle (`quelle.eintrag` + `quelle.abschnitt`). Ohne Quelle keine Bewertung. |
| Keine Ergänzungen aus anderen Bundesländern | Fälle werden nur aus den ÄLRD-Einträgen in Wissen RD gebaut. |
| Themen ohne ÄLRD-Leitlinie nur auf deinen ausdrücklichen Wunsch | Feld `grundlage: "fremd"` + Pflichtanzeige **„keine Leitlinie des ÄLRD in Bayern“** und Nennung der Quelle (AWMF, ERC, ESC, DGK). |
| Keine erfundenen Dosierungen oder Algorithmen | Dosierungen stehen nur im Fall, wenn sie wörtlich aus dem verlinkten Eintrag stammen. |
| Unsicheres kennzeichnen | Erwartungen ohne eindeutige Vorgabe werden **nicht bewertet** und als „nicht bewertet – keine Vorgabe hinterlegt“ angezeigt. |
| Szenario-Daten | Patient, Umgebung und Vitalwerte sind **fiktiv** und dienen nur dem Szenario – sie sind keine Normwerte. |

**Freigabe (geändert am 30.11.2026):** Die Fälle sollen für dich unbekannt sein. Claude prüft deshalb jeden Fall selbst
in fünf Stufen (Grundlage, Quellenprüfung, Abgleich mit den ÄLRD-Originalen, Gegenprüfung, Spieltest – siehe
`docs/PRUEFPROZESS.md`) und gibt ihn dann frei. Nur geprüfte Fälle erscheinen in der App. Fällt dir beim Spielen ein Fehler auf,
meldest du ihn in der Auswertung („⚑ melden“); Claude prüft dann gezielt nach.

**Keine Spoiler:** Titel und Thema eines Falls werden erst angezeigt, wenn du ihn begonnen hast.

**Änderungen an den Vorgaben:** Jeder Fall speichert, auf welchem Stand der Wissen-RD-Einträge er beruht
(`grundlagen[].stand`). Ändert die monatliche Aufgabe „ÄLRD-Leitlinien-Check Wissen RD“ einen Eintrag,
wird jeder betroffene Fall automatisch auf **„neu prüfen“** gesetzt und nicht mehr als Pflichtfall gestellt.

---

## 2. Architektur

```
 iPhone (Siri / Automation)                    Mac / iPhone / iPad
 ┌──────────────────────────┐                  ┌──────────────────────────┐
 │ Kurzbefehl               │  öffnet          │ PWA „Fallsimulator“      │
 │ „Fall des Tages“         │ ───────────────▶ │ simulator.vjbackhaus.de  │
 │ prüft Kalender „Familie“ │                  │ (GitHub Pages)           │
 └──────────────────────────┘                  └────────────┬─────────────┘
                                                            │ Firebase-SDK
                                               ┌────────────▼─────────────┐
                                               │ Firebase-Projekt         │
                                               │ „wissen-rd“ (EU)         │
                                               │  eintraege   (Wissen RD) │◀─ nur lesen
                                               │  sim_nutzer/{uid}        │
                                               │   Verlauf, Wiederholung, │
                                               │   laufende Fälle         │
                                               └──────────────────────────┘
```

| Baustein | Entscheidung | Warum |
|---|---|---|
| Eigene PWA | Repo `Jobacke/Fallsimulator`, GitHub Pages, CNAME `simulator.vjbackhaus.de` | Fall-Logik passt nicht in ein Nachschlagewerk |
| Firebase | **gleiches Projekt `wissen-rd`**, Sammlung `sim_nutzer/{uid}` für deinen Stand; die Fälle selbst liegen als JSON im Repo | Ein Login, nichts doppelt gepflegt |
| Verweise | Auswertung verlinkt auf `https://wissen.vjbackhaus.de/#/e/<eintrag-id>` | Ein Tipp – und du bist im Algorithmus |
| Board | neue Kachel „Simulator“ | wie die anderen Apps |

**Wichtig – Firestore-Regeln:** Regeln gelten pro Firebase-Projekt, nicht pro App. Die Regeln werden
deshalb weiter **nur im Repo WissenRD** (`firestore.rules`) gepflegt und dort um die zwei neuen Sammlungen
ergänzt – sonst überschreibt beim nächsten Veröffentlichen die eine App die Regeln der anderen.
`sim_nutzer/{uid}/…`: lesen + schreiben nur dein Konto (und nur im eigenen Pfad).
Das Siri-Lesekonto bekommt keinen Zugriff (der Kurzbefehl öffnet nur die App).

---

## 3. Ablauf eines Falls

| Phase | Was du siehst | Was du tust |
|---|---|---|
| 1 Meldebild | Alarmierungstext der ILS | Einstimmen – meist unbewertet |
| 2 Ersteindruck | Lage, Patient, Umgebung | Ersteinschätzung beschreiben |
| 3 Vitalwerte | **nur was du erhebst** – du nennst „BZ“, „RR“, „Temperatur“ … und bekommst den Wert | Arbeitsdiagnose, Notarzt ja/nein |
| 4 Rückfragen | Antworten von Patient/Angehörigen auf deine Fragen | gezielt nachfragen |
| 5 Maßnahmen | – | Maßnahmen mit Reihenfolge und Dosis |
| 6 Verlauf | Reaktion des Patienten, neue Werte | weiteres Vorgehen |
| 7 Übergabe | – | Übergabe formulieren |
| Auswertung | ✅ erfüllt · ⚠️ fehlt · ❌ Fehler · ➖ nicht bewertet – je mit Quelle und Link | ggf. „Hatte ich“ abhaken |

Was du in einer Phase **nicht** erhoben oder gefragt hast, wird am Ende angezeigt („nicht erhoben: Temperatur 35,2 °C“).

**Eingabe:** Textfeld pro Phase, Tippen oder Diktat. Ab v1.0.2 hat jedes Antwort-, Frage- und Erhebungsfeld eine
**🎙-Taste** (antippen → sprechen → nochmal antippen; am Mac auch `ctrl` + `M`). Der Text wird an der Schreibstelle eingefügt.
1. **Groq Whisper large-v3** (bevorzugt): Aufnahme im Browser, Erkennung mit deutschem Rettungsdienst-Fachwortschatz.
   Schlüssel unter ⚙️ → Diktat (derselbe wie im Board), wird mit dem Konto zwischen den Geräten abgeglichen (`sim_nutzer/{uid}.groq`).
2. **Spracherkennung des Browsers** (Rückfall): ohne Schlüssel, ohne Verbindung oder wenn Groq nicht erreichbar ist.
Das Diktat der iOS-/macOS-Tastatur funktioniert weiterhin. Test: `python3 werkzeug/diktattest.py`.

---

## 4. Bewertung

Keine KI zur Laufzeit. Jede Erwartung hat eine **Begriffsliste**; deine Antwort wird mit derselben
Normalisierung und Klangsuche (Kölner Phonetik) wie in Wissen RD abgeglichen.

| Art | Bedeutung | Wertung |
|---|---|---|
| `pflicht` | muss genannt werden | Punkte; fehlt → Wiederholung |
| `vertretbar` | mehrere Entscheidungen sind nach Vorgabe zulässig (z. B. Notarzt sofort oder zurückgestellt) | zählt, wenn eine zulässige Variante begründet genannt ist |
| `plus` | sinnvoll, aber nicht zwingend | Zusatzpunkt, keine Wiederholung |
| `fehler` | Abweichung von der Vorgabe | wird **nicht automatisch abgezogen**: Werden Begriffe erkannt, fragt die App nach („Hast du Glukose oral gegeben?“) – so führt „**kein** Gel, weil …“ nicht zu Abzug |

Punkte: Pflicht und Vertretbar je 2, bestätigter Fehler −2 (hebt ein Fehler eine Pflicht auf, z. B. Thiamin nach statt vor der
Glukose, zählt nur die aufgehobene Pflicht). Plus-Punkte werden angezeigt, zählen aber nicht in die Prozent.

Nicht erkannte Pflicht-Erwartungen kannst du in der Auswertung selbst als „Hatte ich“ abhaken
(wird gekennzeichnet). Grenze dieses Verfahrens: Freie Formulierungen ohne passenden Begriff werden nicht
verstanden – die Begriffslisten wachsen deshalb mit (wie die Lernschleife bei Wissen RD).

---

## 5. Wiederholung

- Fehlende `pflicht`- oder bestätigte `fehler`-Punkte → der Fall kommt wieder: nach **2 · 7 · 21 · 60 Tagen**
  (jede fehlerfreie Runde schiebt eine Stufe weiter, ein Fehler setzt auf Stufe 1 zurück).
- Gespeichert wird pro Fall und pro Erwartung (`sim_verlauf`) – so lassen sich später auch
  „deine häufigsten Lücken“ anzeigen.

---

## 6. Fall des Tages & Dienstplan

**Auswahl:** fällige Wiederholung zuerst, sonst ein noch nicht gespielter `geprüft`-Fall.

**Ruhetage (kein Pflichtfall):** der Tag, an dem ein Dienst **RNM** oder **RNH** beginnt, und der Folgetag.

| Weg | Funktion |
|---|---|
| Automation **9:30 Uhr** (iPhone, Persönliche Automation „Tageszeit“) | Kurzbefehl sucht im Kalender „Familie“ nach Einträgen „RNM“/„RNH“ mit Beginn heute oder gestern. Kein Treffer → Mitteilung „Fall des Tages wartet“. Treffer → nichts. |
| „Hey Siri, Fall des Tages“ | öffnet `simulator.vjbackhaus.de/#/heute` – auch an Ruhetagen (dann freiwillig) |

Kein Push-Server und keine Mail nötig (Web-Push bräuchte Cloud Functions → kostenpflichtiger Blaze-Tarif).
**Voraussetzung:** Der Google-Kalender „Familie“ ist in der iPhone-Kalender-App eingebunden.

---

## 7. Fallsammlung

- Fälle liegen als JSON im Repo (`daten/faelle/*.json`), Import in der App über ⚙️ (wie bei Wissen RD).
- Vor jeder Freigabe läuft `daten/pruefe_fall.py`: Es prüft jede Quelle gegen `aelrd-bayern-import.json`
  aus Wissen RD (Eintrag, Abschnitt, Stand) und erzeugt eine lesbare Prüfansicht `docs/pruefung-<fall>.md`.
- Grundlage nur die ÄLRD-Einträge in Wissen RD. Damit sind zunächst diese Leitbilder abgedeckt:
  ACS · Hypoglykämie · Sepsis · Anaphylaxie · Kreislaufstillstand · lebensbedrohliche Bradykardie ·
  instabile Tachykardie · Status epilepticus · Pseudokrupp · kritische Bronchospastik · hypertensiver Notfall ·
  kritische Hypotension/Volumenmangel · Opiat- und Benzodiazepin-Intoxikation · kritische Epistaxis ·
  postpartale Blutung · Schmerz/Analgesie · Hypoxie · akuter Abdominalschmerz · Spannungspneumothorax ·
  sichere Todeszeichen · Trauma-Delegationen (Schmerz, Blutung, Beckenschlinge …).
- **Nicht** abgedeckt (kein ÄLRD-Eintrag in Wissen RD), z. B. Schlaganfall, Polytrauma als Gesamtbild:
  nur auf deinen Wunsch, mit Kennzeichnung „keine Leitlinie des ÄLRD in Bayern“.
- Pro Leitbild mehrere Varianten (z. B. Hypoglykämie: schluckfähig / nicht schluckfähig / mit Mangelernährung /
  Transportverweigerung) – genau dort liegen die Verzweigungen der Algorithmen.

---

## 8. Rolle

Start mit **Notfallsanitäter**. Die Auswertung unterscheidet dabei eigene Heilkunde nach **§ 2a NotSanG**,
**2c-Delegation** und **Notarzt**. Ein RS-Modus kommt erst, wenn geklärt ist, ob es dafür eine
ÄLRD-Bayern-Grundlage gibt (noch nicht geprüft).

---

## 9. Quiz (Phase 2)

Im Repo `Jobacke/Rettungsdienstquiz` (Zweig `main`, einziger Zweig) stehen **264 Fragen**
(31 RS, 233 NotSan) ohne Quellenangabe – nicht 500+.
Vorgehen: Fragen nach Thema taggen → gegen ÄLRD-Einträge prüfen → geprüfte Fragen als Zwischenfragen
in Fällen und in der Wiederholung nutzen; nicht belegbare Fragen bleiben draußen oder werden gekennzeichnet.

---

## 10. Datenmodell

**Fälle:** `daten/faelle/*.json` im Repo (Aufbau siehe `hypo-001.json`) – Felder `id`, `titel`, `thema`, `leitbild`, `rolle`,
`schwierigkeit`, `grundlage`, `status` (`entwurf` · `geprueft` · `neu-pruefen`), `revision`, `geprueftAm`, `grundlagen[]`
(`{eintrag, stand}`), `schritte[]` (`{phase, titel, text, frage, werte[], antworten[], erwartet[], aufloesung}`),
`erwartet[]` (`{id, art, text, begriffe[] | begriffsgruppen[][], quelle{eintrag, abschnitt}, erklaerung, nachfrage, betrifft}`),
`lernpunkte[]`, `einordnung`, `quellenTitel` (vom Prüfskript gesetzt).

**Dein Stand (ab v0.5, nur wenn angemeldet) – Firestore `sim_nutzer/{uid}`:**

| Ort | Inhalt | Zusammenführen |
|---|---|---|
| Dokument `sim_nutzer/{uid}` | `wdh` (je Fall Stufe, fällig, stand), `heute` (Fall des Tages), `entwuerfe`, Löschmarken | Wiederholung: neuerer `stand` gewinnt · Fall des Tages: zuerst festgelegter gilt |
| `…/verlauf/{zeit_fall}` | je gespieltem Fall Datum, Punkte, Prozent, Gefehlt, Fehler | Vereinigung (wird nur ergänzt) |
| `…/laeufe/{fall}` | laufender Fall (JSON) + `geaendert` | neuere Änderung gewinnt |

Löschen (Verlauf bzw. laufende Fälle) setzt eine Löschmarke, damit andere Geräte nichts wieder hochladen.
Ohne Anmeldung liegt alles nur im Speicher des Geräts. Safari und Home-Bildschirm-App gelten als zwei Geräte.

---|---|
| `id`, `titel`, `leitbild` | `hypo-001`, Fallname, Wissen-RD-ID des Leitbilds |
| `rolle`, `schwierigkeit` | `notsan`, `leicht`/`mittel`/`schwer` |
| `grundlage` | `aelrd` oder `fremd` (dann Pflichtfeld `fremdquelle`) |
| `status` | `entwurf` · `geprueft` · `neu-pruefen` |
| `revision`, `geprueftAm` | zählt bei jeder Änderung hoch |
| `grundlagen[]` | `{eintrag, stand}` – für die Änderungserkennung |
| `schritte[]` | `{phase, titel, text, frage, werte[], antworten[], erwartet[], verlauf}` |
| `erwartet[]` | `{id, art, text, begriffe[], quelle{eintrag, abschnitt}, erklaerung}` |
| `lernpunkte[]` | Kernaussagen für die Auswertung |

**`sim_verlauf/<datum>_<fallId>`**: Datum, Fall, Revision, Antworttexte, Ergebnis je Erwartung,
Wiederholungsstufe, nächster Termin.

---

## 11. Versionierung

| Was | Wo sichtbar | Wie |
|---|---|---|
| App-Version (z. B. `v1.0.1 (Build 10)`) | Fußzeile, Einstellungen | `./version-erhoehen.sh "Beschreibung"` – wie bei Wissen RD, bei **jeder** Änderung |
| Fall-Revision `Rev. 2` | im Fall und in der Auswertung | automatisch |
| Kurzbefehl-Version | Kommentar oben im Kurzbefehl | bei jeder Änderung |

---

## 12. Icon

**„Einsatzprotokoll“** (entschieden 30.11.2026): Chrom-Klemmbrett mit goldener Klemme, Neon-Rubin-Puls quer darüber –
das Gegenstück zum Buch von Wissen RD. Hintergrund, Silber, Rubin-Puls und Gold aus den Icons von Schichtbuch, ZNA-Navi
und Wissen RD übernommen. Quelle: `icons/gen_icons.py` (Vorschlag 1) → `icons/icon.svg` + PNG 512/192/180.

---

## 13. Ausbaustufen

| Version | Inhalt |
|---|---|
| 0.1 ✅ | Gerüst, Login, Icon, Version, ein Fall spielbar (ohne Bewertung) |
| 0.2 ✅ | Bewertung + Auswertung mit Links nach Wissen RD, Farben Anthrazit/Rubin/Gold |
| 0.3 ✅ | Verlauf + Wiederholung, Fall des Tages (vorerst nur auf dem Gerät), Fälle Trauma-Schmerz und Anaphylaxie |

| 0.4 ✅ | Kurzbefehle (Siri + Automation 9:30 Uhr mit RNM/RNH-Prüfung), Board-Kachel (Board 2.4.5) |
| 0.5 ✅ | Abgleich über Firestore zwischen Geräten (und Safari ↔ Home-Bildschirm); Regel-Ergänzung im Repo WissenRD |
| 0.6 ✅ | Prüfprozess durch Claude, keine Spoiler, „⚑ melden“, sieben geprüfte Fälle |
| 1.0 ✅ | **Erste reguläre Version (v1.0.1):** zwölf geprüfte Fälle (Themen bleiben bis zum Spielen verborgen), alle Spieltests bestanden |
| 1.0.2 ✅ | 🎙-Taste: Groq Whisper mit Rückfall auf die Spracherkennung des Browsers |
| 1.1 | Weitere Fälle nach demselben Prüfprozess; Themen, die sich nicht vollständig gegen das ÄLRD-Original prüfen lassen, bleiben draußen |
| später | Quiz-Einbindung, RS-Modus, optional KI-gestützte Bewertung freier Antworten |

---

## 14. Datenschutz

Keine Patientendaten – alle Fälle sind erfunden. Gespeichert werden nur deine Übungsantworten in deinem Konto.
Maßgeblich im Einsatz bleiben die gültigen Originalvorgaben des ÄLRD Bayern.
