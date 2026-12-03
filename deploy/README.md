# Implantação em produção

`docker-compose.yml` (raiz) sobe o DataQualiSUS completo em um servidor com Docker:

| Serviço | Função |
|---------|--------|
| `db` | PostgreSQL 16 (volume `pgdata`) |
| `migracao` | Execução única a cada subida: migrações, papel `dataqualisus_app` com privilégios mínimos (ADR-006) e contas de demonstração, se as senhas forem informadas |
| `back` | API NestJS, conectada como `dataqualisus_app`; CSVs imutáveis no volume `armazenamento` |
| `manutencao` | A cada `MANUTENCAO_INTERVALO_HORAS` (padrão 6 h): remove sessões vencidas ou encerradas há mais de `SESSOES_RETENCAO_HORAS` e CSVs órfãos com mais de `ORFAOS_CARENCIA_MINUTOS` |
| `front` | SPA React compilada pelo Vite, servida como arquivos estáticos (também encaminha `/api` ao back, usado no EasyPanel) |
| `nginx` | HTTPS em 443, redirecionamento de 80, `/api/` para o back e o resto para o front |
| `certbot` | Emite o certificado do Let's Encrypt (HTTP-01) e renova a cada 12 h |

O ambiente de desenvolvimento e testes continua em `docker-compose.hml.yml`.

No EasyPanel, use `docker-compose.easypanel.yml` como serviço Compose: o Traefik do painel
assume o papel do `nginx` e do `certbot`. Passo a passo em
[`docs/deploy-easypanel.md`](../docs/deploy-easypanel.md).

## Pré-requisitos

1. Registro DNS `A` (e `AAAA`, se houver IPv6) de `es.felipscarvalho.com.br` apontando para o servidor.
2. Portas 80 e 443 liberadas no firewall.
3. Docker com o plugin Compose.

## Subida

```bash
cp .env.producao.example .env      # preencha senhas e LETSENCRYPT_EMAIL; não versione o .env
docker compose up -d --build
docker compose ps                  # migracao deve terminar com "Exited (0)"
docker compose logs -f certbot     # acompanha a emissão do certificado
```

Enquanto o certificado real não é emitido, o nginx usa um certificado provisório autoassinado. O
certbot o substitui e o nginx recarrega sozinho em até 1 minuto. Para ensaiar sem gastar o limite de
emissões do Let's Encrypt, use `CERTBOT_STAGING=1` na primeira subida e, depois de validar, apague o
volume de certificados (`docker compose down && docker volume rm dataqualisus_letsencrypt`) e suba
de novo com `CERTBOT_STAGING=0`.

## Imagens versionadas

O workflow `imagens` constrói as imagens da API, da SPA e do nginx a cada push na `main`. Quando a
equipe publica uma tag de versão (`git tag v0.2.0 && git push origin v0.2.0`), as imagens são
enviadas ao GitHub Container Registry como `ghcr.io/<dono>/dataqualisus-{back,front,nginx}:0.2.0`.
No servidor, basta apontar `image:` do compose para essa versão em vez de construir localmente.

## Operação

```bash
# Atualizar após um git pull (as migrações novas são aplicadas pelo serviço migracao)
docker compose up -d --build

# CID-10 oficial (ADR-009, BK02): a tabela de subcategorias do DATASUS
# (deploy/CID-10-SUBCATEGORIAS.CSV, de http://www2.datasus.gov.br/cid10/V2008/) vai na imagem do
# back e é convertida e importada pelo serviço migracao a cada subida, inclusive no Easypanel
# (--se-ausente: a mesma versão já importada é ignorada). Metadados em CID10_ORIGEM, CID10_VERSAO
# e CID10_LICENCA. Para importar outra versão manualmente, coloque o arquivo em ./dados/
# (montado em /dados/importacao) e rode:
docker compose run --rm migracao sh -c 'node dist/cli/converter-cid10-datasus.js \
  --entrada=/dados/importacao/CID-10-SUBCATEGORIAS.CSV --saida=/tmp/cid10.csv && \
  node dist/cli/importar-vocabulario.js --arquivo=/tmp/cid10.csv --nome=CID-10 \
  --origem="DATASUS - CID-10 (V2008)" --versao="<versão/data do arquivo>" --licenca="<condições de uso confirmadas>"'
# Sem origem, versão e licença registradas, a regra de vocabulário fica bloqueada (RN02).

# Rodar as rotinas de manutenção na hora (o serviço manutencao já as repete sozinho)
docker compose exec manutencao node dist/cli/limpar-sessoes.js
docker compose exec manutencao node dist/cli/coletar-orfaos.js
docker compose logs manutencao     # resultado de cada execução
```

## Cópia de segurança e restauração

O banco e os CSVs andam juntos: cada versão do banco referencia um arquivo do volume
`dataqualisus_armazenamento` pelo SHA-256. Os scripts copiam e restauram os dois de uma vez.

```bash
deploy/scripts/backup.sh                      # cria backups/<instante UTC>/ com banco.dump,
                                              # armazenamento.tar.gz e SHA256SUMS
deploy/scripts/restaurar.sh backups/<instante> --confirmar
```

A restauração confere as somas SHA-256 e para a API e a manutenção. Em seguida, substitui o banco
(`pg_restore --clean`, numa única transação) e o conteúdo do volume de CSVs, e sobe os serviços de
novo. Gatilhos de imutabilidade e permissões do papel `dataqualisus_app` voltam junto com o banco.
O ciclo de cópia, destruição dos volumes e restauração foi ensaiado em 30/11/2026: o dataset voltou
com o mesmo SHA-256 e os registros legíveis.

Recomendações:

* Faça uma cópia antes de cada atualização (`git pull` + `docker compose up -d --build`).
* Agende a cópia diária no servidor (por exemplo, `0 3 * * * cd /srv/dataqualisus && deploy/scripts/backup.sh`).
* Guarde as cópias fora do servidor. Elas contêm os hashes das senhas e os datasets.

## Migrações: só avançam

Os scripts de `database/migrations` não têm versão de reversão (*down*). Essa é uma decisão
deliberada para o MVP (L04), porque as tabelas de versões, revisões e auditoria são imutáveis e uma
reversão automática poderia apagar rastros. Se uma migração nova causar problema:

1. Volte o código para o commit anterior (`git checkout <commit>`).
2. Restaure a cópia feita antes da atualização (`deploy/scripts/restaurar.sh ... --confirmar`).
3. Suba a pilha de novo (`docker compose up -d --build`).

Correções de esquema entram sempre como uma migração nova, nunca editando uma já aplicada.

## Acesso administrativo ao banco (Q03)

* O banco não publica porta no servidor. O acesso administrativo exige entrar no servidor por SSH e
  executar `docker compose exec db psql -U dataqualisus dataqualisus`.
* A senha do dono do esquema (`POSTGRES_PASSWORD`) fica só no `.env` do servidor, com permissão 600.
  Apenas os responsáveis pela infraestrutura da equipe têm acesso SSH.
* Alterações feitas por esse acesso não passam pela auditoria da aplicação. Use-o só para
  manutenção (cópia, restauração, diagnóstico) e registre cada intervenção, com data, responsável e
  motivo, no registro de operações da equipe.
* A API nunca usa o dono do esquema: ela se conecta como `dataqualisus_app`, sem UPDATE ou DELETE em
  versões, revisões e auditoria (ADR-006).

## HTTPS fora de localhost (Q02)

O cookie de sessão é `Secure`, então o navegador só o envia por HTTPS. Em produção, o nginx deste
diretório termina o TLS com certificado do Let's Encrypt e repassa as chamadas à API pela rede
interna do Compose. Não exponha a API por HTTP fora de `localhost`. Em outro servidor, aponte o DNS
para ele e ajuste `DOMINIO` no `.env`.

## Segurança

* O `.env` contém as senhas do dono do esquema e do papel da aplicação; mantenha-o fora do Git e com
  permissão restrita (`chmod 600 .env`).
* A entrada é limitada a 5 falhas por conta e 20 por IP a cada 15 minutos (HTTP 429 durante o
  bloqueio); ajuste com as variáveis `LOGIN_*`.
* O dono do esquema só é usado pela migração; a API usa `dataqualisus_app`, sem UPDATE/DELETE na
  auditoria e nas versões.
* As contas de demonstração têm a senha redefinida a cada subida enquanto `SEED_SENHA_*` estiver
  preenchido; esvazie essas variáveis para manter senhas alteradas.
* O banco não publica porta no servidor; acesso administrativo por `docker compose exec db psql`.
