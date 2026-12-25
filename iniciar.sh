#!/bin/sh
# Construye e inicia Prefabricados con Docker y abre el navegador.
set -e
cd "$(dirname "$0")"
mkdir -p datos
docker compose up -d --build
echo ""
echo "Prefabricados está corriendo en: http://localhost:8080"
echo "Tus proyectos se guardan en: $(pwd)/datos"
if command -v open >/dev/null 2>&1; then sleep 2; open http://localhost:8080; fi
