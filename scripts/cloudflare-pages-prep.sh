#!/bin/bash
# Prépare l export web Expo (output static) pour Cloudflare Pages :
# - chaque route dynamique (annonce/[id].html…) est copiée en __param.html et servie par une réécriture
#   (_redirects, statut 200) : /annonce/7d11q3pc38 affiche la page annonce ;
# - +not-found.html devient 404.html.
# Usage : scripts/cloudflare-pages-prep.sh app/dist
set -e
D="$1"
: > "$D/_redirects"
while IFS= read -r f; do
  rel="${f#$D/}"; dir="$(dirname "$rel")"; base="$(basename "$rel" .html)"; param="${base#[}"; param="${param%]}"
  cp "$f" "$D/$dir/__${param}.html"
  echo "/$dir/:$param /$dir/__${param} 200" >> "$D/_redirects"
done < <(find "$D" -name '\[*\].html' -not -path '*/_expo/*')
[ -f "$D/+not-found.html" ] && cp "$D/+not-found.html" "$D/404.html"
cat "$D/_redirects"
