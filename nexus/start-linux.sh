#!/bin/sh
# Запуск NEXUS AI в Linux: ./start-linux.sh
cd "$(dirname "$0")" && exec python3 nexus.py "$@"
