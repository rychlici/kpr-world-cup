#!/bin/bash
# Spustí KPR World Cup z disku. Okno Terminálu nechte otevřené po celou soutěž.
cd "$(dirname "$0")" || exit 1
ADRESA="http://127.0.0.1:8765/index.html"

echo ""
echo "  KPR WORLD CUP, Rychlíci"
echo "  ------------------------"

# Už běží? Jen otevřít prohlížeč.
if curl -s -o /dev/null --max-time 1 "$ADRESA"; then
  echo "  Aplikace už běží. Otevírám prohlížeč."
  open -a "Google Chrome" "$ADRESA" 2>/dev/null || open "$ADRESA"
  exit 0
fi

if ! /usr/bin/env python3 -c "import http.server" >/dev/null 2>&1; then
  echo ""
  echo "  CHYBÍ PYTHON 3."
  echo "  macOS nabídne instalaci nástrojů pro vývojáře (Command Line Tools)."
  echo "  Potvrďte instalaci, počkejte na dokončení a spusťte tento soubor znovu."
  echo "  Jinak použijte aplikaci nainstalovanou z webu (viz NAVOD.txt)."
  osascript -e 'display dialog "Chybí Python 3. Potvrďte instalaci nástrojů pro vývojáře a spusťte soubor znovu." buttons {"OK"} default button 1 with title "KPR World Cup"' >/dev/null 2>&1
  read -r -p "  Stiskněte Enter pro zavření." _
  exit 1
fi

python3 server.py &
SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT INT TERM

for _ in $(seq 1 50); do
  curl -s -o /dev/null --max-time 1 "$ADRESA" && break
  sleep 0.1
done

open -a "Google Chrome" "$ADRESA" 2>/dev/null || open "$ADRESA"
echo ""
echo "  Aplikace běží na $ADRESA"
echo "  TOTO OKNO NEZAVÍREJTE, dokud soutěž neskončí."
echo "  Ukončení: zavřete okno nebo stiskněte Ctrl+C."
wait $SERVER
