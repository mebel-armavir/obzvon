#!/bin/bash
# Запуск NEXUS AI на Mac. Двойной щелчок по файлу. Нужен Python 3.11+ с python.org.
cd "$(dirname "$0")"
PY=python3
for c in python3.13 python3.12 python3.11 python3; do
  if command -v "$c" >/dev/null 2>&1 && "$c" -c 'import sys; sys.exit(sys.version_info < (3, 11))' 2>/dev/null; then PY="$c"; break; fi
done
"$PY" nexus.py "$@"
echo
read -n 1 -s -r -p "Нажмите любую клавишу, чтобы закрыть окно…"
