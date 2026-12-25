#!/bin/sh
# Detiene Prefabricados (tus proyectos quedan guardados en ./datos)
cd "$(dirname "$0")"
docker compose down
