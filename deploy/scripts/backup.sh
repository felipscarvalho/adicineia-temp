#!/bin/sh
# Cópia de segurança da produção (P3, L04/BK10): banco em formato custom do pg_dump e os CSVs
# imutáveis do volume de armazenamento, com somas SHA-256 para conferir a restauração.
# Uso (na raiz do repositório): deploy/scripts/backup.sh [diretorio-destino]
# Com outro arquivo de ambiente: ENV_FILE=/caminho/.env deploy/scripts/backup.sh
set -eu
COMPOSE="docker compose ${ENV_FILE:+--env-file $ENV_FILE}"
DESTINO="${1:-backups}/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$DESTINO"

echo "Banco -> $DESTINO/banco.dump"
$COMPOSE exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$DESTINO/banco.dump"

echo "CSVs -> $DESTINO/armazenamento.tar.gz"
$COMPOSE exec -T back tar czf - -C /dados/armazenamento . > "$DESTINO/armazenamento.tar.gz"

(cd "$DESTINO" && sha256sum banco.dump armazenamento.tar.gz > SHA256SUMS)
echo "Cópia concluída em $DESTINO"
