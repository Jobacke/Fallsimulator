# Prüfprozess für Fälle

Festgelegt am 30.11.2026: Die Fälle sind für dich unbekannt, bis du sie spielst. Deshalb prüft Claude jeden Fall
vor der Freigabe selbst und mehrstufig. Du meldest Fehler, die dir beim Spielen auffallen; Claude prüft sie dann gezielt nach.
Der Simulator ersetzt keine Ausbildung und erhebt keinen Anspruch auf absolute Richtigkeit.

## Die fünf Stufen

| Stufe | Was | Wie |
|---|---|---|
| 1 Grundlage | Fall wird nur aus Wissen-RD-Einträgen mit ÄLRD-Bayern-Quelle gebaut | Jede bewertete Erwartung trägt `quelle.eintrag` + `quelle.abschnitt`. Was keine ÄLRD-Vorgabe hat, wird **nicht bewertet** und im Fall so gekennzeichnet. Symptome aus Fachliteratur höchstens als „Plus“. |
| 2 Quellenprüfung | Gibt es Eintrag, Abschnitt und Stand in Wissen RD? | `python3 daten/pruefe_fall.py daten/faelle/<fall>.json <WissenRD>/daten/aelrd-bayern-import.json` |
| 3 Originalabgleich | Stimmen Dosierungen, Grenzwerte und Abläufe mit den aktuellen ÄLRD-Dokumenten überein? | Abgleich mit den Originalen auf aelrd-bayern.de (2c-Algorithmen, Medizinische Erläuterungen, Medikamente 2c, Medikamente § 2a, Checklisten). Abweichungen werden korrigiert und im Fall vermerkt. |
| 4 Gegenprüfung | Ist der Fall in sich stimmig und eindeutig bewertbar? | Zweiter Durchgang als Prüfer: Passen die Werte zum Bild? Kein verstecktes Ausschluss- oder Notarztkriterium? Rechnungen (z. B. NEWS-2) nachgerechnet? Ist eine „Pflicht“ wirklich die einzige zulässige Lösung (sonst „vertretbar“)? Erkennen die Begriffslisten natürlich formulierte Antworten, ohne bei Verneinungen Fehler auszulösen? |
| 5 Spieltest | Funktioniert die Bewertung? | `python3 werkzeug/spieltest.py` spielt jeden Fall mit der Musterlösung (muss 100 % ergeben) und mit typischen Fehlern (jeder Fehler muss als Nachfrage erscheinen). Antworten in `daten/spieltests/<fall>.json`. |

Erst wenn alle fünf Stufen bestanden sind, bekommt der Fall `status: "geprueft"` und das Feld `pruefung`
(Freigabe, Stufen, abgeglichene Originaldokumente, Korrekturen). Nur geprüfte Fälle erscheinen in der App.

## Wenn sich Vorgaben ändern

Jeder Fall speichert den Stand der verwendeten Wissen-RD-Einträge (`grundlagen[].stand`). Meldet der monatliche
ÄLRD-Leitlinien-Check eine Änderung, wird jeder betroffene Fall erneut durch die Stufen 2–5 geschickt.
Bis dahin bekommt er `status: "neu-pruefen"` und erscheint nicht als Fall des Tages.

## Wenn dir ein Fehler auffällt

In der Auswertung jedes Schritts: **⚑ melden** – bei einer einzelnen Erwartung oder für den ganzen Schritt.
Die Meldungen werden zwischen deinen Geräten abgeglichen und stehen unter ⚙️ → **Gemeldete Fehler**.
Mit **„📋 Offene Meldungen für Claude kopieren“** fügst du sie in den Chat ein; Claude prüft jeden Punkt gegen die Quellen,
korrigiert den Fall (Revision +1) und lässt die Stufen 2–5 erneut laufen.

## Was bewusst draußen bleibt
- Themen, deren ÄLRD-Originaldokument nicht abrufbar oder nicht eindeutig zuzuordnen war (Stand v1.0.1: ACS), werden nicht gebaut.
- Einzelne Schritte, die sich nicht gegen das Original prüfen lassen, werden aus einem Fall herausgelassen und im Prüfprotokoll
  des Falls unter „Korrekturen“ vermerkt – der Fall bleibt dann so angelegt, dass er ohne diesen Schritt fachlich stimmt.
