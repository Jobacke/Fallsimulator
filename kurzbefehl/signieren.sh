#!/bin/bash
# Signiert die Kurzbefehle auf dem Mac, damit sie importiert werden können.
# Aufruf im Terminal:  cd ~/Fallsimulator/kurzbefehl && bash signieren.sh
set -e
cd "$(dirname "$0")"
for n in "Fall des Tages" "Fall des Tages – Morgen"; do
  rm -f "$n.shortcut"
  shortcuts sign --mode anyone --input "$n.unsigned.shortcut" --output "$n.shortcut"
  echo "✅ $n.shortcut signiert"
done
open .
echo "Jetzt im Finder doppelt auf beide .shortcut-Dateien klicken → „Kurzbefehl hinzufügen“."
