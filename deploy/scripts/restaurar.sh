#!/bin/sh
# Restauração de uma cópia feita por backup.sh (P3, L04/BK10). Substitui o banco e os CSVs atuais:
# a API e as rotinas de manutenção ficam paradas durante a operação.
# Uso (na raiz do repositório): deploy/scripts/restaurar.sh <diretorio-da-copia> --confirmar
set -eu
COPIA="${1:?informe o diretório da cópia}"
if [ "${2:-}" != "--confirmar" ]; then
    echo "A restauração apaga o banco e os CSVs atuais. Repita com --confirmar para prosseguir." >&2
    exit 2
fi
COMPOSE="docker compose ${ENV_FILE:+--env-file $ENV_FILE}"

echo "Conferindo as somas SHA-256 da cópia"
(cd "$COPIA" && sha256sum -c SHA256SUMS)

echo "Parando a API e a manutenção"
$COMPOSE stop back manutencao

echo "Restaurando o banco"
$COMPOSE exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --single-transaction' \
    < "$COPIA/banco.dump"

echo "Restaurando os CSVs"
$COMPOSE run --rm --no-deps -T --entrypoint sh back \
    -c 'find /dados/armazenamento -mindepth 1 -delete && tar xzf - -C /dados/armazenamento' \
    < "$COPIA/armazenamento.tar.gz"

echo "Subindo a API e a manutenção (a migração confere o esquema antes)"
$COMPOSE up -d back manutencao
echo "Restauração concluída a partir de $COPIA"
