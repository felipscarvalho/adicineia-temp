#!/bin/sh
# CTN007 (RNF007): abre as saídas exportadas no ensaio ponta a ponta em leitores desktop e confere o
# conteúdo com o gabarito de atendimentos.csv. O XLSX é aberto pelo LibreOffice Calc (contêiner
# Debian descartável) e convertido em CSV por aba; os PDFs são lidos com pdftotext (poppler).
# Uso (depois de npm run test:e2e): sh e2e/conferir_saidas.sh [test-results/saidas]
set -eu
SAIDAS="$(cd "${1:-test-results/saidas}" && pwd)"
falhas=0

confere() { # arquivo, padrão, descrição
    if grep -Eq -- "$2" "$1"; then
        echo "  ok    $3"
    else
        echo "  FALHA $3 (padrão: $2)"
        falhas=$((falhas + 1))
    fi
}

docker run --rm -e DONO="$(id -u):$(id -g)" -v "$SAIDAS:/saidas" debian:bookworm-slim sh -c '
    apt-get update -qq >/dev/null &&
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends libreoffice-calc-nogui >/dev/null 2>&1 &&
    soffice --version | head -1 &&
    for dir in /saidas/*/; do
        cd "$dir" && soffice --headless --convert-to "csv:Text - txt - csv (StarCalc):44,34,76,1,,0,false,true,false,false,false,-1" diagnostico.xlsx >/dev/null 2>&1
    done
    chown -R "$DONO" /saidas'

for dir in "$SAIDAS"/*/; do
    navegador="$(basename "$dir")"
    echo "== $navegador"
    planilha="$(ls "$dir"diagnostico-Diagn*.csv)"
    confere "$planilha" "^Unicidade,Avaliada,91.67,22,24,2," "XLSX (LibreOffice): unicidade 91,67% (22 de 24)"
    confere "$planilha" "^Completude,Avaliada,87.50,21,24,3," "XLSX (LibreOffice): completude 87,50% (21 de 24)"
    confere "$planilha" "^Validade,Avaliada,87.50,21,24,3," "XLSX (LibreOffice): validade 87,50% (21 de 24)"
    confere "$planilha" "^Cobertura,COMPLETA" "XLSX (LibreOffice): cobertura completa"
    confere "$planilha" "^Versão avaliada,1," "XLSX (LibreOffice): versão avaliada 1"
    confere "${dir}diagnostico-Regras.csv" "^Unicidade,Atendimento sem repetição" "XLSX (LibreOffice): aba de regras"
    pdftotext -layout "${dir}diagnostico.pdf" "${dir}diagnostico.txt"
    confere "${dir}diagnostico.txt" "Unicidade — 91.67%" "PDF do diagnóstico: unicidade"
    confere "${dir}diagnostico.txt" "Completude — 87.50%" "PDF do diagnóstico: completude"
    confere "${dir}diagnostico.txt" "Validade — 87.50%" "PDF do diagnóstico: validade"
    confere "${dir}diagnostico.txt" "Versão avaliada: v1" "PDF do diagnóstico: versão"
    pdftotext -layout "${dir}extrato-auditoria.pdf" "${dir}extrato.txt"
    confere "${dir}extrato.txt" "Operação: TRATAMENTO" "PDF do extrato: operação"
    confere "${dir}extrato.txt" "Entrada: v1" "PDF do extrato: versão de entrada"
    confere "${dir}extrato.txt" "Saída: v2" "PDF do extrato: versão de saída"
    confere "${dir}extrato.txt" "Linhas removidas: 2" "PDF do extrato: linhas removidas"
done

if [ "$falhas" -gt 0 ]; then
    echo "$falhas conferência(s) falharam."
    exit 1
fi
echo "Todas as saídas conferem com o gabarito."
