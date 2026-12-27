#!/bin/sh
# Réinstalle les dépendances du conteneur si package-lock.json a changé depuis la dernière
# installation (le dossier node_modules du conteneur survit aux redémarrages).
set -e
hash=$(sha1sum package-lock.json)
if [ "$hash" != "$(cat node_modules/.lock-hash 2>/dev/null)" ]; then
  echo "package-lock.json a changé : installation des dépendances..."
  npm ci --no-audit --no-fund
  echo "$hash" > node_modules/.lock-hash
fi
