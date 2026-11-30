# Ensaio de desempenho e capacidade das simulações (BK03, L08, DA01)

Script: `tests/desempenho/ensaio-simulacoes.mjs`. Ele usa a API real, através do nginx da pilha de
produção (`docker-compose.yml`), e segue estes passos:

1. Importa um CSV sintético com 100.000 registros (limite da P1).
2. Cria uma regra de cada dimensão, com as ações de tratamento.
3. Associa o conjunto ao dataset.
4. Dispara rodadas de simulações simultâneas.

Para cada simulação, registra a duração desde o aceite (`concluidaEm − aceitaEm`, que inclui a espera
na fila) e o status final. O `docker stats` mede CPU e memória do contêiner da API durante a rodada.

```bash
docker compose --env-file <env> up -d --build db migracao back front nginx
NODE_TLS_REJECT_UNAUTHORIZED=0 node tests/desempenho/ensaio-simulacoes.mjs \
  --email=analista@dataqualisus.local --senha=<senha> \
  --rodadas=1,2,4,8,16 --registros=100000 --preenchimento=40 --conteiner=dataqualisus-back-1
```

## Ambiente (30/11/2026)

| Item | Valor |
|------|-------|
| Máquina | Intel Core Ultra 5 125H (18 threads), 15 GiB de RAM, Linux |
| Contêineres | Docker 29.1, imagens de produção (Node.js 22, PostgreSQL 16), sem limite de CPU/memória |
| Dataset | 100.000 registros, 6 colunas, 9.554.723 bytes; importação em 362 ms |
| Conjunto | Unicidade com remoção de repetições, completude com preenchimento, duas regras de validade (faixa e aparar espaços) |

## Resultados

Pool padrão (`SIMULACAO_POOL_TAMANHO=2`, limite de 60 s):

| Simultâneas | Todas concluídas em | Duração mínima | Duração máxima | Status | CPU máx. | Memória máx. |
|-------------|---------------------|----------------|----------------|--------|----------|--------------|
| 1 | 0,8 s | 0,60 s | 0,60 s | 1 concluída | 75% | 296 MiB |
| 2 | 0,8 s | 0,62 s | 0,64 s | 2 concluídas | 203% | 161 MiB |
| 4 | 1,6 s | 0,62 s | 1,30 s | 4 concluídas | 277% | 244 MiB |
| 8 | 3,2 s | 0,64 s | 2,88 s | 8 concluídas | 329% | 480 MiB |
| 16 | 5,6 s | 0,67 s | 5,42 s | 16 concluídas | 358% | 389 MiB |

Limite reduzido para 2 s (`SIMULACAO_LIMITE_MS=2000`), 16 simultâneas: 6 concluídas, até 1,91 s, e
10 encerradas como `TEMPO_ESGOTADO` em 2,000–2,002 s após o aceite. O cronômetro conta a espera na
fila, como exige a P1, seção 8.3. O CT003 já garante que um resultado expirado não pode ser
aplicado.

Pool de 4 workers (`SIMULACAO_POOL_TAMANHO=4`, limite de 60 s):

| Simultâneas | Todas concluídas em | Duração máxima | CPU máx. | Memória máx. |
|-------------|---------------------|----------------|----------|--------------|
| 1 | 0,8 s | 0,55 s | 74% | 230 MiB |
| 4 | 1,1 s | 0,88 s | 381% | 677 MiB |
| 8 | 1,7 s | 1,53 s | 587% | 621 MiB |
| 16 | 3,5 s | 3,27 s | 594% | 639 MiB |

## Análise

* **Escala:** com o pool padrão, cada simulação além das duas primeiras acrescenta cerca de 0,34 s de
  espera, de forma linear. No limite de registros da P1, o limite de 60 s só seria atingido com cerca
  de 170 simulações simultâneas. Isso está muito acima do uso acadêmico previsto, com três perfis e
  uma equipe pequena.
* **Memória:** fica abaixo de 0,5 GiB com o pool de 2. Com o pool de 4, o tempo da rodada de 16 cai
  pela metade, mas a memória passa de 0,6 GiB e a CPU satura quatro núcleos.
* **Cancelamento:** o encerramento no limite funciona sob concorrência, inclusive para tarefas que
  ainda esperavam na fila.

## Decisão sobre a fila externa (D01, DA01)

Manter o pool de worker threads no processo da API (ADR-008), sem fila externa (Redis/BullMQ) no MVP.
A capacidade medida cobre com folga o uso previsto, e uma fila externa acrescentaria serviço,
configuração e pontos de falha sem ganho observável.

O pool padrão de 2 continua adequado para um servidor de 2 vCPU. Em servidor com 4 vCPU ou mais e
memória sobrando, `SIMULACAO_POOL_TAMANHO=4` reduz pela metade a espera em picos.

Reavaliar a decisão se o ensaio no servidor de implantação mostrar espera acima de 30 s, ou se a API
passar a rodar em mais de uma instância.

## Limitações do ensaio

* A máquina do ensaio tem mais núcleos que um servidor típico de demonstração. Os números absolutos
  devem ser confirmados no servidor, com o mesmo comando.
* O CSV é sintético, com regras simples. Regras de vocabulário consultam a lista de códigos e podem
  custar mais.
* Não foi medida a importação simultânea de vários arquivos, que não faz parte do BK03.
