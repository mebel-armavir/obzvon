#!/bin/sh
# Ежедневная резервная копия базы NEXUS (pg_dump, сжатый формат). Хранится KEEP_DAYS дней.
set -eu
while true; do
  f="/backups/nexus-$(date +%Y-%m-%d_%H%M).dump"
  if pg_dump -h db -U nexus -d nexus -Fc -f "$f.tmp"; then
    mv "$f.tmp" "$f"; echo "backup ok: $f"
  else
    rm -f "$f.tmp"; echo "backup FAILED" >&2
  fi
  find /backups -name 'nexus-*.dump' -mtime +"${KEEP_DAYS:-14}" -delete
  sleep 86400
done
