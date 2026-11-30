# Siri-Kurzbefehle „Fall des Tages“

Im Ordner `kurzbefehl/` liegen zwei Kurzbefehle, fertig gebaut (unsigniert):

| Kurzbefehl | Wozu |
|---|---|
| **Fall des Tages** | „Hey Siri, Fall des Tages“ → öffnet `simulator.vjbackhaus.de/#/heute` |
| **Fall des Tages – Morgen** | läuft per Automation um **9:30 Uhr**: Mitteilung „Fall des Tages wartet“ – **außer** an Ruhetagen |

**Ruhetag** = am Tag, an dem ein Dienst **RNM** oder **RNH** beginnt, und am Tag danach.
Technisch: Der Kurzbefehl sucht Kalendertermine, die *heute* beginnen oder *in den letzten 24 Stunden* begonnen haben,
und prüft, ob ihr Titel „RNM“ oder „RNH“ enthält. Um 9:30 Uhr erfasst das sowohl den Nachtdienst, der heute Abend beginnt,
als auch den, der gestern Abend begonnen hat.

## 1. Signieren und importieren (Mac, einmalig)

```bash
cd ~/Fallsimulator/kurzbefehl && bash signieren.sh
```

Im Finder öffnet sich der Ordner → doppelt auf **„Fall des Tages.shortcut“** und **„Fall des Tages – Morgen.shortcut“** →
jeweils **„Kurzbefehl hinzufügen“**. Per iCloud sind beide danach auch auf dem iPhone.

Beim ersten Lauf von „Fall des Tages – Morgen“ fragt iOS einmal nach dem **Zugriff auf den Kalender** → erlauben.

✅ *Test 1:* „Hey Siri, Fall des Tages“ → der Fall öffnet sich.
✅ *Test 2:* „Fall des Tages – Morgen“ in der Kurzbefehle-App antippen → an einem normalen Tag kommt die Mitteilung,
an einem Tag mit RNM/RNH (heute oder gestern) kommt nichts.

## 2. Automation um 9:30 Uhr (iPhone, einmalig – lässt sich nicht als Datei importieren)

1. Kurzbefehle-App → unten **Automation** → **＋** (bzw. „Neue Automation“).
2. **Tageszeit** wählen → **9:30** · **Täglich**.
3. **Sofort ausführen** einschalten (sonst fragt iOS jedes Mal nach), „Bei Ausführung benachrichtigen“ aus.
4. **Weiter** → **Kurzbefehl ausführen** → **„Fall des Tages – Morgen“** wählen → **Fertig**.

✅ *Test 3:* Am nächsten Morgen um 9:30 Uhr kommt die Mitteilung (oder an einem Ruhetag nicht).

## Gut zu wissen

- **Kalender:** Geprüft werden alle Kalender auf dem iPhone. Voraussetzung ist, dass der Google-Kalender „Familie“
  in der iPhone-Kalender-App eingebunden ist. Die Titel RNM/RNH kommen nur dort vor.
- **Safari und Home-Bildschirm-App haben getrennten Speicher.** Der Siri-Kurzbefehl öffnet die Seite in Safari.
  Bis der Abgleich über Firestore kommt (v0.5), siehst du dort einen eigenen Verlauf. Wer das vermeiden will,
  öffnet den Fall bis dahin über das App-Symbol auf dem Home-Bildschirm.
- **Die Mitteilung öffnet beim Antippen die Kurzbefehle-App, nicht den Fall** – das ist eine Grenze von iOS.
  Deshalb steht im Text „Hey Siri, Fall des Tages“.
- **Nicht auf dem iPhone getestet:** Die Dateien sind maschinell erzeugt und konnten vorab nicht auf einem iPhone ausprobiert werden.
  Falls nach dem Import im Kurzbefehl „… – Morgen“ eine der beiden Aktionen „Kalenderereignisse suchen“ keinen Filter
  zeigt, stellst du ihn von Hand ein: oben **Startdatum · ist heute**, unten **Startdatum · liegt in den letzten · 1 · Tage**.

Geändert werden die Kurzbefehle über `kurzbefehl/gen_kurzbefehle.py` (neu erzeugen, signieren, neu importieren).
