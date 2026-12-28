#!/bin/bash
# Prépare l export web Expo (output static) pour Cloudflare Pages :
# - chaque route dynamique (annonce/[id].html…) est copiée en __param.html et servie par une réécriture
#   (_redirects, statut 200) : /annonce/7d11q3pc38 affiche la page annonce ;
# - +not-found.html devient 404.html ;
# - assets/node_modules (polices, icônes) devient assets/nm : Cloudflare Pages n envoie jamais un dossier
#   nommé node_modules, et ces fichiers manquaient (404) sur le site.
# Usage : scripts/cloudflare-pages-prep.sh app/dist
set -e
D="$1"
if [ -d "$D/assets/node_modules" ]; then
  mv "$D/assets/node_modules" "$D/assets/nm"
  grep -rlZ --include=*.js --include=*.html --include=*.css --include=*.json "assets/node_modules/" "$D" | xargs -0 -r sed -i "s#assets/node_modules/#assets/nm/#g"
fi
: > "$D/_redirects"
while IFS= read -r f; do
  rel="${f#$D/}"; dir="$(dirname "$rel")"; base="$(basename "$rel" .html)"; param="${base#[}"; param="${param%]}"
  cp "$f" "$D/$dir/__${param}.html"
  echo "/$dir/:$param /$dir/__${param} 200" >> "$D/_redirects"
done < <(find "$D" -name '\[*\].html' -not -path '*/_expo/*')
[ -f "$D/+not-found.html" ] && cp "$D/+not-found.html" "$D/404.html"
cat "$D/_redirects"
# Aperçu WhatsApp / Facebook de la page vendeurs (refripe.ci/vendeurs) : titre et texte à elle.
if [ -f "$D/vendeurs.html" ]; then
  sed -i -E \
    -e 's#(property="og:title" content=")[^"]*#\1Vendez votre fripe à Abidjan avec ReFripe#' \
    -e 's#(property="og:description" content=")[^"]*#\1L’acheteur paie avant la remise. Vous recevez votre argent par Mobile Money une fois l’article reçu.#' \
    "$D/vendeurs.html"
fi
# Liens qui ouvrent l'appli : le fichier d'association Apple (sans extension) doit être servi en JSON.
if [ -f "$D/.well-known/apple-app-site-association" ]; then
  cat >> "$D/_headers" <<'H'
/.well-known/apple-app-site-association
  Content-Type: application/json
/.well-known/assetlinks.json
  Content-Type: application/json
H
fi
