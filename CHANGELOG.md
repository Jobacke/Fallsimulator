# Änderungsprotokoll Fallsimulator

## v1.0.2 (Build 11) – 2026-12-01
- 🎙-Taste in jedem Antwort-, Frage- und Erhebungsfeld: Diktat mit Groq Whisper (Fachbegriffe), Rückfall auf die Spracherkennung des Browsers; Schlüssel unter ⚙️ → Diktat, wird zwischen den Geräten abgeglichen; am Mac auch ctrl + M

## v1.0.1 (Build 10) – 2026-11-30
- Erste reguläre Version: zwölf geprüfte Fälle, alle Spieltests bestanden, Abgleich über Firestore, Siri-Kurzbefehle, Fehler melden

## v1.0.0 (Build 9) – 2026-11-30
- Fallsammlung nach dem gleichen Prüfschema auf zwölf geprüfte Fälle erweitert (Themen bleiben bis zum Spielen verborgen); Begriffslisten für freie Formulierungen erweitert

## v0.6.0 (Build 8) – 2026-11-30
- Fälle prüft jetzt Claude selbst in fünf Stufen (docs/PRUEFPROZESS.md), nur geprüfte Fälle in der App; keine Spoiler – Titel und Thema erst nach Spielbeginn; „🎲 Zufälliger neuer Fall“; Fehler melden in jeder Auswertung (⚑, mit Abgleich und Kopieren für Claude); vier neue Fälle – zusammen sieben geprüfte Fälle (Themen bleiben bis zum Spielen verborgen)

## v0.5.0 (Build 7) – 2026-11-30
- Abgleich über Firestore (wenn angemeldet): Verlauf, Wiederholungen, Fall des Tages und laufende Fälle auf allen Geräten gleich – auch zwischen Safari (Siri) und Home-Bildschirm-App; Anmelde-Hinweis auf der Startseite, Abgleich-Status in der Fußzeile

## v0.4.0 (Build 6) – 2026-11-30
- Siri-Kurzbefehle „Fall des Tages“ und „Fall des Tages – Morgen“ (9:30 Uhr, keine Mitteilung an RNM/RNH-Ruhetagen) mit Anleitung docs/KURZBEFEHL.md; Kachel im Board

## v0.3.1 (Build 5) – 2026-11-30
- Ein Fall fachlich freigegeben

## v0.3.0 (Build 4) – 2026-11-30
- Verlauf und Wiederholung (2 · 7 · 21 · 60 Tage), Auswahl „Fall des Tages“ (fällige Wiederholung zuerst), Kennzahlen und häufigste Lücken; zwei neue Fälle

## v0.2.0 (Build 3) – 2026-11-30
- Bewertung: Abgleich je Schritt mit Punkten, Fehler-Nachfrage statt automatischem Abzug, „Hatte ich“ zum Selbstabhaken, Auswertung mit Gefehlt/Fehler-Liste; Farben an das Icon angepasst (Anthrazit, Rubin, Gold)

## v0.1.1 (Build 2) – 2026-11-30
- Neues App-Icon „Einsatzprotokoll“ im Stil der App-Familie (Chrom-Klemmbrett, Gold-Klemme, Neon-Rubin-Puls)

## v0.1.0 (Build 1) – 2026-11-30
- Erste Version: Gerüst, Anmeldung (Konto von Wissen RD, Direktstart möglich), Versionsanzeige, Icon „Blaulicht“
- Beispielfall „Der Nachbar auf dem Sofa“ (Hypoglykämie, Entwurf) Schritt für Schritt spielbar: Werte erheben, Nachfragen, Antwort festhalten, Auflösung mit Quellen-Links nach Wissen RD
- Noch ohne Punktebewertung (folgt in v0.2)
