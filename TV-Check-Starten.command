#!/bin/bash
cd "$(dirname "$0")"
U1="https://epgshare01.online""/epgshare01/epg_ripper_DE1.xml.gz"
U2="https://open-epg.com""/files/germany.xml.gz"
echo "Lade aktuelles deutsches TV-Programm..."
curl -sL -A "Mozilla/5.0" "$U1" | gunzip > epg.xml 2>/dev/null
if [ ! -s epg.xml ]; then
  curl -sL -A "Mozilla/5.0" "$U2" | gunzip > epg.xml 2>/dev/null
fi
echo "Fertig! Groesse von epg.xml: $(du -h epg.xml | cut -f1)"
open "http://localhost:8765"
lsof -ti:8765 >/dev/null || python3 -m http.server 8765
