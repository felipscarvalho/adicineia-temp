# Implantação no EasyPanel

O DataQualiSUS sobe no EasyPanel como um único serviço do tipo **Compose**, a partir do arquivo
`docker-compose.easypanel.yml`. Esse arquivo é o `docker-compose.yml` de produção sem o nginx e o
certbot, porque o Traefik do EasyPanel já termina o HTTPS e emite o certificado.

```
navegador ──HTTPS──> Traefik (EasyPanel) ──> front:3001 (nginx: SPA e /api) ──> back:3000 ──> db:5432
                                                                   manutencao ──┘   (sessões e órfãos)
              migracao: roda uma vez a cada implantação (migrações, papel restrito, CID-10, contas demo)
```

| Serviço      | Papel                                                                                  |
| ------------ | -------------------------------------------------------------------------------------- |
| `db`         | PostgreSQL 16 com volume `pgdata`                                                      |
| `migracao`   | Migrações, papel `dataqualisus_app` (ADR-006), CID-10 e contas de demonstração; sai    |
| `back`       | API NestJS com o usuário de banco restrito e volume `armazenamento` (CSVs imutáveis)   |
| `manutencao` | Limpeza de sessões vencidas e coleta de CSVs órfãos a cada `MANUTENCAO_INTERVALO_HORAS` |
| `front`      | nginx com a SPA; encaminha `/api` ao `back`. É o único serviço ligado a um domínio     |

Nenhuma porta é publicada no servidor: todo o tráfego entra pelo domínio configurado no EasyPanel.

## Pré-requisitos

- Servidor com o EasyPanel instalado. Recomendado: 2 vCPU e 4 GB de RAM. O build das imagens usa
  bastante memória, e cada simulação roda numa worker thread.
- Um domínio, por exemplo `es.felipscarvalho.com.br`, com registro **A** (e **AAAA**, se houver
  IPv6) apontando para o IP do servidor.
- Acesso do EasyPanel ao repositório. Para repositório privado, use uma destas opções:
  - token do GitHub em **Settings > GitHub**;
  - chave de implantação (deploy key) somente leitura, indicada na tela do serviço.

## Passo a passo

### 1. Criar o projeto

No painel, clique em **Create Project** e dê o nome `dataqualisus`.

### 2. Criar o serviço Compose

Dentro do projeto, clique em **+ Service > Compose** e dê o nome `app`. Em **Source**, escolha
**Git** e preencha:

| Campo                   | Valor                                                     |
| ----------------------- | --------------------------------------------------------- |
| Repository URL          | `git@github.com:felipscarvalho/adicineia-temp.git` (ou HTTPS) |
| Branch                  | `main`                                                    |
| Build Path              | `/`                                                       |
| Docker Compose File     | `docker-compose.easypanel.yml`                            |

Salve. O Build Path precisa ser a raiz, porque a imagem do back copia `database/`, que fica na raiz.

### 3. Variáveis de ambiente

Na aba **Environment**:

1. Cole o conteúdo de `.env.easypanel.example`.
2. Preencha os valores:
   - `DOMINIO`: o domínio sem `https://`.
   - `POSTGRES_PASSWORD`: senha do dono do esquema. Use só letras e números.
   - `SENHA_BANCO_APP`: senha do usuário restrito da API. Mínimo de 12 caracteres, só letras e
     números.
   - `SEED_SENHA_ANALISTA`, `SEED_SENHA_GESTOR`, `SEED_SENHA_EQUIPE_TECNICA`: opcionais, mínimo
     de 8 caracteres. Criam as contas `analista@`, `gestor@` e `equipe.tecnica@dataqualisus.local`.
     Deixe em branco para não criar.
3. Marque **Create .env file**. O compose lê as variáveis desse arquivo.
4. Salve.

> Atenção: `POSTGRES_PASSWORD` só é aplicada quando o volume do banco é criado, na primeira
> implantação. Se você trocar depois, o banco recusa a conexão (veja o diagnóstico de problemas).

### 4. Implantar

Clique em **Deploy**. O EasyPanel executa `docker compose up --build -d`. O primeiro build leva
alguns minutos.

A ordem de subida é esta:

1. `db` fica saudável.
2. `migracao` roda e termina com código 0.
3. `back` e `manutencao` sobem.
4. `front` sobe quando o `back` responde `/api/saude` com o banco disponível.

Em **Logs**, o `migracao` deve terminar com
`Papel dataqualisus_app configurado com privilégios mínimos.` e, se preenchidas, com
`Conta provisionada: ...`.

### 5. Domínio e HTTPS

Na aba **Domains**, clique em **Add Domain** e preencha:

| Campo       | Valor                      |
| ----------- | -------------------------- |
| Host        | o mesmo valor de `DOMINIO` |
| HTTPS       | ligado                     |
| Path        | `/`                        |
| Service     | `front`                    |
| Port        | `3001`                     |

Salve. O Traefik emite o certificado do Let's Encrypt quando o DNS já aponta para o servidor.

Não crie um domínio para o `back`. O `/api` chega a ele pelo nginx do `front`, no mesmo domínio,
e isso é necessário para o cookie de sessão (`Secure`, `SameSite=Lax`) e a proteção CSRF.

### 6. Conferir

- `https://SEU_DOMINIO/api/saude` deve responder `{"status":"ok","banco":"disponivel",...}`.
- `https://SEU_DOMINIO/` deve abrir a tela inicial. Entre com uma das contas de demonstração.

## Atualizar

Envie as mudanças para a branch `main` e clique em **Deploy**. Para implantar a cada push, ative
o deploy automático na aba **Deployments**, com o webhook indicado nela. A cada implantação:

- o `migracao` aplica só as migrações novas, que só avançam (veja `deploy/README.md`);
- se `SEED_SENHA_*` estiverem preenchidas, as senhas das contas de demonstração são redefinidas
  para esses valores. Esvazie essas variáveis depois da primeira subida, se não quiser isso.

## Operação pelo terminal do servidor

Os comandos abaixo rodam por SSH no servidor. Os nomes dos contêineres dependem dos nomes do
projeto e do serviço no EasyPanel. Encontre-os com:

```bash
docker ps --format '{{.Names}}' | grep -E 'db|back|manutencao'
DB=<nome do contêiner db>; BACK=<nome do contêiner back>; MAN=<nome do contêiner manutencao>
```

### Cópia de segurança

```bash
DESTINO=backups/$(date -u +%Y%m%dT%H%M%SZ); mkdir -p "$DESTINO"
docker exec "$DB" sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$DESTINO/banco.dump"
docker exec "$BACK" tar czf - -C /dados/armazenamento . > "$DESTINO/armazenamento.tar.gz"
(cd "$DESTINO" && sha256sum banco.dump armazenamento.tar.gz > SHA256SUMS)
```

Leve a cópia para fora do servidor. Para restaurar, siga a mesma lógica de
`deploy/scripts/restaurar.sh`:

1. Pare o `back` e o `manutencao`.
2. Rode `pg_restore --clean --if-exists --single-transaction` no `db`.
3. Extraia o tar no volume `armazenamento`.
4. Faça um **Deploy**.

### Importar a CID-10 oficial (ADR-009, BK02)

A tabela de subcategorias do DATASUS (`deploy/CID-10-SUBCATEGORIAS.CSV`) vai na imagem do back e
é convertida e importada pelo serviço `migracao` a cada implantação; com `--se-ausente`, a mesma
versão já importada é ignorada. Os metadados vêm de `CID10_ORIGEM`, `CID10_VERSAO` e
`CID10_LICENCA` (opcionais, com padrões no compose). No log do `migracao` deve aparecer
`Vocabulário importado: CID-10 2008 (12451 códigos, ...)` na primeira vez e
`O vocabulário CID-10 versão 2008 já foi importado.` nas seguintes.

Para importar outra versão manualmente, copie o arquivo para o contêiner de manutenção, que tem a
URL do dono do esquema, e importe:

```bash
docker cp CID-10-SUBCATEGORIAS.CSV "$MAN":/tmp/cid10-datasus.csv
docker exec "$MAN" sh -c 'DATABASE_URL="$DATABASE_URL_MIGRACAO" && export DATABASE_URL && \
  node dist/cli/converter-cid10-datasus.js --entrada=/tmp/cid10-datasus.csv --saida=/tmp/cid10.csv && \
  node dist/cli/importar-vocabulario.js --arquivo=/tmp/cid10.csv --nome=CID-10 \
  --origem="DATASUS - CID-10 (V2008)" --versao="<versão/data do arquivo>" --licenca="<condições de uso confirmadas>"'
```

### Rodar a manutenção na hora

```bash
docker exec "$MAN" node dist/cli/limpar-sessoes.js
docker exec "$MAN" node dist/cli/coletar-orfaos.js
```

## Problemas comuns

| Sintoma | Causa e correção |
| ------- | ---------------- |
| `migracao` sai com erro e nada mais sobe | Leia o log do `migracao`. Os casos mais comuns são `SENHA_BANCO_APP` com menos de 12 caracteres e `SEED_SENHA_*` com menos de 8. |
| `password authentication failed for user "dataqualisus"` | `POSTGRES_PASSWORD` foi trocada depois da criação do volume. Volte ao valor antigo, ou altere a senha dentro do Postgres com `ALTER ROLE`. |
| `required variable ... is missing a value` no deploy | Falta uma variável obrigatória (`DOMINIO`, `POSTGRES_PASSWORD` ou `SENHA_BANCO_APP`), ou **Create .env file** não foi marcado. |
| 502/504 no domínio | O `front` ainda não subiu (ele espera o `back` ficar saudável), ou o domínio aponta para o serviço ou a porta errada. Deve ser `front` e `3001`. |
| Login funciona, mas a sessão "cai" logo em seguida | O site está sendo acessado por HTTP ou por outro domínio. O cookie é `Secure`, então use sempre `https://DOMINIO`. |
| Upload de CSV recusado com 413 | O arquivo passa de 10.000.000 bytes, o limite da P1, seção 8.3. |
| Bloqueio de login para todos os usuários ao mesmo tempo | O IP do cliente não está chegando ao `back`. O compose usa `PROXY_SALTOS_CONFIAVEIS=2` (Traefik e nginx do front). Se houver outro proxy à frente, como o Cloudflare com proxy ativo, aumente para `3`. |

## O que foi conferido

A pilha foi testada localmente com `docker-compose.easypanel.yml`, publicando o `front` numa
porta de teste e simulando os cabeçalhos `X-Forwarded-*` do Traefik. Foram conferidos:

- saúde da API pelo nginx do `front`;
- fallback de rotas da SPA;
- cabeçalhos de segurança;
- 404 de `/api` vindo do back;
- entrada com cookie `Secure` e sessão;
- importação de um CSV pequeno e de outro com cerca de 9,9 MB;
- o IP real do cliente no bloqueio por excesso de tentativas;
- reexecução idempotente do `migracao`.

A tela do EasyPanel em si não foi exercitada. Os nomes dos campos acima seguem a documentação do
EasyPanel e podem variar entre versões.
