#!/bin/sh
# Remplace SheetJS par la version 0.20.3 du site officiel (à lancer une fois, avec Internet).
cd "$(dirname "$0")" && curl -fL -o vendor/xlsx.tmp https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js && mv vendor/xlsx.tmp vendor/xlsx.full.min.js && echo "SheetJS 0.20.3 installé"
