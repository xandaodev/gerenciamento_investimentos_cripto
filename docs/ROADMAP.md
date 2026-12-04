# Roadmap para produção

Este roadmap organiza em fases o que falta para publicar o CriptoVision para usuários reais. Ele nasceu de uma auditoria de segurança, autenticação, testes, tratamento de erros, performance e infraestrutura, e incorpora as dívidas técnicas de `docs/ARCHITECTURE.md` (§15).

A numeração dos itens (#1 a #28) é a da auditoria original. Ela é mantida para facilitar referências em issues, branches e commits. Itens que surgiram depois continuam a partir do #29. As etapas do produto (0 a 3) têm numeração própria. Marque o checkbox quando o item estiver concluído e documentado.

Prioridade das fases:

| Fase | Objetivo | Quando |
|------|----------|--------|
| 1 | Confiabilidade financeira | Antes de qualquer outra coisa |
| 2 | Pacote de deploy | Bloqueia o lançamento |
| 3 | Antes de abrir para usuários | Antes de convidar usuários reais |
| Etapas 0 a 3 | Produto usável: frontend novo e 5 funcionalidades | Depois da Fase 3 e antes da Fase 4 |
| 4 | Qualidade e escala | Depois das etapas do produto |
| 5 | Evolução do produto | Contínuo |
| Próximas | Funcionalidades futuras, ainda sem ordem | Depois da Fase 4 |
| — | Processos contínuos | A cada funcionalidade nova |

---

## Fase 1 — Confiabilidade financeira

- [x] **#1 — O preço médio perde precisão e o erro se acumula**
  - **Problema:** o preço médio é arredondado para 8 casas e esse valor arredondado volta para o cálculo da compra seguinte (`saldo × precoMedio`). Em moedas de preço baixo isso distorce o resultado: PEPE a `0.0000012345` vira `0.00000123`, um erro de cerca de 0,4% no custo, que cresce a cada compra. O banco guarda 18 casas, mas o cálculo usa 8.
  - **Arquivo:** `backend/src/main/java/br/com/criptovision/service/CarteiraService.java` (`processarTransacao`), `backend/src/main/java/br/com/criptovision/model/Moeda.java`
  - **Correção:** acumular o custo total em `BigDecimal` sem arredondar e calcular o preço médio só na hora de exibir. Cobrir com testes de moedas de preço muito baixo e de várias compras seguidas.

- [x] **#6 — As migrations não são testadas, e a garantia de concorrência também não é testada no banco real**
  - **Problema:** os testes rodam em H2 com `create-drop` e Flyway desligado. Por isso:
    - divergências entre as migrations e as entidades só aparecem no boot em produção (o `ddl-auto=validate` derruba a aplicação);
    - o `ConcorrenciaTransacoesTest` prova o lock no H2, mas a premissa do lock (`SELECT ... FOR UPDATE` sob REPEATABLE READ do MySQL) nunca é exercitada;
    - a futura migration `NOT NULL` (#18) vai rodar sobre dados reais sem nenhum teste antes.
  - **Arquivo:** `backend/src/test/resources/application-test.properties`, `backend/src/test/java/br/com/criptovision/test/ConcorrenciaTransacoesTest.java`, `backend/pom.xml`, `.github/workflows/backend-tests.yml`
  - **Correção:** adicionar Testcontainers com MySQL 8, Flyway ligado e `ddl-auto=validate`, ao menos num perfil de integração rodando no CI. Executar o teste de concorrência também contra o MySQL.

- [x] **#8 — `AutenticacaoService` retorna `null` para login inexistente**
  - **Problema:** `loadUserByUsername` retorna `null` em vez de lançar `UsernameNotFoundException`. Isso quebra o contrato do Spring e pula a mitigação de timing do `DaoAuthenticationProvider`: um login inexistente responde visivelmente mais rápido que um existente, o que permite enumerar usuários.
  - **Arquivo:** `backend/src/main/java/br/com/criptovision/security/AutenticacaoService.java`
  - **Correção:** lançar `UsernameNotFoundException` quando o usuário não existir e ajustar `UsuarioRepository.findByLogin` para devolver `Optional`. Adicionar um teste garantindo que a resposta continua sendo 401 genérico.

---

## Fase 2 — Pacote de deploy

- [x] **#2 — Não há HTTPS**
  - **Problema:** o Compose expõe a porta 8080 em HTTP puro, então o JWT e a senha trafegam em texto claro.
  - **Arquivo:** `docker-compose.yml`, `backend/src/main/resources/application.properties`
  - **Correção:** colocar um proxy reverso com TLS (Caddy/Nginx ou o do provedor) na frente da API e configurar `server.forward-headers-strategy`. A API não deve ficar acessível diretamente pela internet.
  - **Feito:** o perfil `producao` do Compose sobe o Caddy com HTTPS automático no domínio de `DOMINIO`, e as portas da API e do MySQL ficam presas a `127.0.0.1`. A API roda com `SERVER_FORWARD_HEADERS_STRATEGY=native`, que só aceita os cabeçalhos `X-Forwarded-*` de IPs internos, então os limites por IP do #4 usam o IP do cliente e o HSTS é enviado. Fora do Compose, a propriedade continua `none`, para que um cliente não forje o IP. O passo a passo de deploy está no README.

- [x] **#3 — O MySQL fica exposto e sem TLS**
  - **Problema:** a porta `3307` é publicada em todas as interfaces, e a URL do datasource usa `useSSL=false&allowPublicKeyRetrieval=true`.
  - **Arquivo:** `docker-compose.yml`
  - **Correção:** não publicar a porta do MySQL em produção (ou prendê-la a `127.0.0.1`), habilitar TLS na conexão e remover `allowPublicKeyRetrieval`.
  - **Feito:** no #2, a porta do MySQL passou a aceitar só conexões de `127.0.0.1`. Agora o MySQL roda com `--require-secure-transport=ON`, e a API conecta com `sslMode=REQUIRED`, sem `allowPublicKeyRetrieval`. O `useSSL=false` antigo virava `sslMode=DISABLED`, então a conexão em produção não era cifrada. O modo `REQUIRED` não verifica o certificado, o que basta com a API e o banco no mesmo servidor. Se o banco for para outro servidor ou para um serviço gerenciado, troque por `VERIFY_IDENTITY` com o certificado do provedor.

- [x] **#4 — Não há proteção contra força bruta**
  - **Problema:** `/auth/login` e `/auth/register` não têm rate limit nem bloqueio de conta.
  - **Arquivo:** `backend/src/main/java/br/com/criptovision/security/SecurityConfigurations.java`, `backend/src/main/java/br/com/criptovision/controller/AutenticacaoController.java`
  - **Correção:** limitar tentativas por IP e por login (Bucket4j ou no proxy reverso), responder 429 com `ProblemDetail` e registrar as tentativas bloqueadas.

- [x] **#5 — Não há estratégia de backup**
  - **Problema:** o histórico de transações é a única fonte da verdade, e o volume `mysql_data` não tem backup nem teste de restauração.
  - **Arquivo:** `docker-compose.yml` (volume `mysql_data`)
  - **Correção:** configurar backups automáticos (dump agendado ou backup gerenciado do provedor), guardá-los fora do servidor, definir retenção e testar a restauração periodicamente.
  - **Feito:** o serviço `backup` faz um `mysqldump` diário, cifrado com `gpg` (AES-256) antes de sair do servidor e conferido antes de ser aceito. Os backups ficam 14 dias no servidor e 30 dias num bucket S3 (R2, B2 ou S3), configurado pelo `.env` com uma credencial restrita ao bucket. A restauração é testada toda semana num MySQL temporário, e o `backup restaurar` também baixa do bucket numa VPS nova. Limitações: perda de até 24 horas numa falha total (sem *point-in-time recovery*), e a credencial de leitura e escrita permite apagar o bucket; o README descreve a alternativa com ciclo de vida.

- [x] **#7 — O CORS está fixo em `localhost`**
  - **Problema:** as origens permitidas são só `localhost:5173` e `localhost:5174`, então o frontend de produção não funciona.
  - **Arquivo:** `backend/src/main/java/br/com/criptovision/security/SecurityConfigurations.java` (`corsConfigurationSource`)
  - **Correção:** ler as origens permitidas de uma propriedade alimentada por variável de ambiente (por exemplo `CORS_ALLOWED_ORIGINS`) e documentá-la no `.env.example`.

---

## Fase 3 — Antes de abrir para usuários

- [x] **#9 — O JWT não tem revogação**
  - **Problema:** não há logout, refresh nem troca de senha. O tamanho do `JWT_SECRET` não é validado na subida (o HMAC256 aceita segredos curtos) e o token não tem `audience`.
  - **Arquivo:** `backend/src/main/java/br/com/criptovision/security/TokenService.java`, `backend/src/main/java/br/com/criptovision/security/SecurityFilter.java`, `backend/src/main/java/br/com/criptovision/model/Usuario.java`
  - **Correção:** validar o tamanho mínimo do segredo na inicialização, adicionar `audience` e um mecanismo de invalidação (por exemplo, um `tokenVersion` no usuário verificado no filtro). Avaliar refresh token e criar troca de senha.
  - **Feito:** a aplicação não sobe com `JWT_SECRET` menor que 32 bytes nem com o valor de exemplo. O token tem `audience` e a versão dos tokens do usuário (`versao_token`, migration `V4`), que o `SecurityFilter` compara com a do banco. `POST /auth/logout` encerra as sessões em todos os dispositivos. `PUT /auth/senha` troca a senha, revoga os tokens antigos e devolve um novo, e a senha atual errada conta para a proteção contra força bruta. O refresh token foi avaliado e não adotado por enquanto: exigiria armazenamento, rotação e detecção de reuso, e os tokens duram 2 horas (veja o ARCHITECTURE, seção 6). Decisão revertida na etapa 2.2, para a sessão do frontend novo.

- [x] **#10 — Requisitos mínimos da LGPD**
  - **Problema:** não existe exclusão de conta, a FK `fk_transacoes_usuario` não tem `ON DELETE`, e não há política de privacidade nem exportação de dados.
  - **Arquivo:** `backend/src/main/resources/db/migration/V1__cria_schema_inicial.sql` (FK), `backend/src/main/java/br/com/criptovision/controller/AutenticacaoController.java`, `backend/src/main/java/br/com/criptovision/service/UsuarioService.java`
  - **Correção:** criar endpoints de exclusão de conta e de exportação dos dados do usuário, ajustar a FK em nova migration (ou excluir as transações explicitamente no serviço) e publicar uma política de privacidade.
  - **Feito:**
    - `GET /conta/exportacao` devolve um JSON com a conta e todas as transações (acesso e portabilidade), sem o hash da senha;
    - `POST /conta/exclusao` exclui a conta e as transações depois de conferir a senha atual. A senha errada conta como falha de login;
    - o `ContaService` apaga as transações explicitamente, e a migration `V5` põe `ON DELETE CASCADE` na FK;
    - uma requisição em andamento de uma conta excluída responde 401, e não 500;
    - o rascunho da política, com cada dado, a finalidade, a base legal, a retenção e os serviços de terceiros (inclusive os planejados), está em `docs/POLITICA_DE_PRIVACIDADE.md`.
  - **Pendente (autor):** publicar a política. É preciso preencher os campos entre colchetes (controlador, contato, provedores e regiões), resolver as "Notas para a revisão" (Marco Civil, encarregado, transferência internacional) com um advogado e colocar o link no cadastro do frontend.

- [x] **#11 — A data da transação é sempre o momento do cadastro**
  - **Problema:** `Transacao.data` usa `@CreationTimestamp`, então o usuário não consegue lançar compras antigas com a data real. Se lançar o histórico fora de ordem, uma venda legítima pode ser rejeitada por saldo insuficiente.
  - **Arquivo:** `backend/src/main/java/br/com/criptovision/model/Transacao.java`, `backend/src/main/java/br/com/criptovision/dto/TransacaoRequestDTO.java`, `backend/src/main/java/br/com/criptovision/service/CarteiraService.java`
  - **Correção:** aceitar a data da operação no DTO (validada, sem datas futuras) e deixar a reconstrução e as validações de alteração usarem essa data. Atualizar `docs/BUSINESS_RULES.md`.
  - **Feito:** o `TransacaoRequestDTO` aceita uma `data` opcional em ISO 8601 com fuso obrigatório, convertida para UTC. Sem data, vale o momento do cadastro na criação e a data atual na alteração. Datas no futuro (além de 1 minuto) ou anteriores a 2009-01-03 respondem `400 Data inválida`. Saiu o `@CreationTimestamp`. A criação passou a reproduzir o histórico com a nova transação na posição da data dela: uma venda sem saldo naquela data responde 400, e uma venda antiga que deixaria uma venda posterior sem saldo responde 409. A alteração também pode mover a data, com a mesma validação do histórico.

- [x] **#12 — Os simuladores aceitam qualquer entrada**
  - **Problema:** os parâmetros `double` aceitam `NaN`, `Infinity`, zero e valores negativos, sem `@Positive`. Uma moeda sem saldo faz `pmAtual = 0` ou `custoBase = 0` e o resultado sai como divisão por zero, devolvendo `NaN`/`Infinity` no JSON. Só o caminho feliz do DCA tem teste; a simulação de venda não tem nenhum.
  - **Arquivo:** `backend/src/main/java/br/com/criptovision/controller/CarteiraController.java` (`simularAporteDCA`, `simularVendaFutura`), `backend/src/main/java/br/com/criptovision/service/CarteiraService.java` (`simularDCA`, `simularVendaFutura`)
  - **Correção:** migrar para `BigDecimal` (dívida #4 do §15), validar os parâmetros com `@Positive` e `@Validated`, tratar explicitamente o caso sem saldo e cobrir os casos de borda com testes.
  - **Feito:** os simuladores usam `BigDecimal` e o custo exato da posição. Os parâmetros são validados com `@Positive` e `@Digits` pela validação de métodos do Spring, sem `@Validated`, e um handler novo para `HandlerMethodValidationException` responde `400 Dados inválidos`, em vez de cair no 500 genérico. `NaN` e `Infinity` nem convertem para `BigDecimal` e também respondem 400. O DCA sem posição simula a primeira compra, com `pmAtual` e `diferencaPM` nulos, e a venda sem saldo responde `400 Sem saldo para simular` antes de consultar a cotação. Os dois simuladores ganharam testes de unidade e HTTP.

- [x] **#13 — `/carteira/total` está semanticamente errado**
  - **Problema:** o cálculo é compras menos vendas ao preço de venda, então depois de uma venda com lucro o "patrimônio investido" fica menor ou até negativo. Além disso usa `double`, mostra o rótulo "R$" embora os valores estejam em USDT (dívidas #4 e #13 do §15) e responde texto puro em vez de JSON.
  - **Arquivo:** `backend/src/main/java/br/com/criptovision/controller/CarteiraController.java` (`obterTotal`), `backend/src/main/java/br/com/criptovision/service/CarteiraService.java` (`calcularPatrimonioTotal`)
  - **Correção:** definir a regra correta (por exemplo, custo da posição atual a partir da carteira reconstruída), calcular em `BigDecimal`, devolver um DTO JSON com a moeda explícita e documentar a regra.
  - **Feito:** o endpoint devolve JSON com três totais exatos em `BigDecimal`: o custo das posições abertas (a partir da carteira reconstruída, o mesmo custo do PNL), o total aportado em compras e o total recebido em vendas, mais a moeda `USDT`. O custo das posições nunca fica negativo e é zero depois de vender tudo. A regra está no `BUSINESS_RULES`, seção 19. Com isso, nenhum cálculo financeiro usa mais `double`.

- [x] **#14 — Não há observabilidade**
  - **Problema:** faltam Actuator (health/readiness), métricas, logs estruturados e alertas para `HistoricoInconsistenteException` (dívida #3 do §15). O `spring.jpa.show-sql=true` está ligado em produção.
  - **Arquivo:** `backend/pom.xml`, `backend/src/main/resources/application.properties`, `backend/src/main/java/br/com/criptovision/exception/GlobalExceptionHandler.java`
  - **Correção:** adicionar o Actuator expondo só `health` publicamente, métricas (Micrometer), logs em JSON com ID de correlação, alerta para erros 500 e desligar o `show-sql` fora do ambiente local.
  - **Feito:** Actuator numa porta de gerenciamento privada (`8081`, só no loopback do container), com health completo, probes e métricas do Prometheus. O único health público é `GET /saude`, só com o status. Métricas de erros 500, de bloqueios por força bruta e de falhas da Binance. Logs em JSON (ECS) no docker-compose, com o ID de cada requisição (`X-Request-Id`, também no `requestId` dos erros), e rotação dos logs dos containers. `show-sql` desligado por padrão (`JPA_SHOW_SQL`). **Pendente:** o alerta ativo para erros 500 ficou para quando houver uma ferramenta de monitoramento (decisão do autor). Os sinais já estão prontos: a métrica `criptovision.erros.internos`, o `/saude` e os logs de `ERROR`.

- [x] **#15 — A imagem Docker não está pronta para produção**
  - **Problema:** a imagem usa o JDK completo em vez do JRE, roda como root, não tem build multi-stage nem `HEALTHCHECK`. O `depends_on` não espera o MySQL ficar saudável e não há limites de memória da JVM.
  - **Arquivo:** `backend/Dockerfile`, `docker-compose.yml`
  - **Correção:** build multi-stage com imagem JRE, usuário sem privilégios, `HEALTHCHECK` usando o Actuator, `depends_on` com `condition: service_healthy` e `-XX:MaxRAMPercentage` configurado.
  - **Feito:**
    - build multi-stage: o JAR é compilado dentro do Docker, sem Java na VPS, e roda num JRE Alpine, separado em camadas;
    - usuário `10001`, sem privilégios e sem permissão de escrita no próprio código;
    - `HEALTHCHECK` no `/actuator/health` da porta de gerenciamento;
    - healthcheck do MySQL, com `depends_on: service_healthy` na API e no backup;
    - `mem_limit` configurável (`API_LIMITE_MEMORIA`) com `-XX:MaxRAMPercentage=75` e `-XX:+ExitOnOutOfMemoryError`;
    - Java como PID 1, com 40s para o graceful shutdown;
    - `.dockerignore` em lista de permissão;
    - o `scripts/testar-stack.sh` confere tudo isso contra o `docker-compose.yml` real e roda no CI.

- [x] **#16 — A integração com a Binance tem riscos de disponibilidade e latência**
  - **Problema:**
    - a `data-api.binance.vision` pode responder 451 em algumas regiões de nuvem (EUA);
    - no fallback individual, N tickers viram N chamadas sequenciais com timeout de 5s cada, então o resumo pode levar N×5s;
    - não há circuit breaker nem proteção contra rajada de requisições quando o cache expira.
  - **Arquivo:** `backend/src/main/java/br/com/criptovision/cotacao/service/CotacaoService.java` (`buscarIndividualmente`), `backend/src/main/java/br/com/criptovision/cotacao/client/BinanceCotacaoClient.java`, `backend/src/main/java/br/com/criptovision/cotacao/cache/CotacaoCache.java`
  - **Correção:** validar a região do deploy contra a Binance, limitar o tempo total do fallback individual (ou paralelizá-lo com limite), adicionar circuit breaker (Resilience4j) e evitar consultas duplicadas ao mesmo ticker quando o cache expira.
  - **Feito:**
    - a `ConsultaDeCotacoes` faz uma consulta só por ticker para requisições simultâneas, e um lote sobreposto busca só o que falta;
    - a consulta individual roda em paralelo (até 4 por vez), com prazo total de 5s;
    - circuit breaker do Resilience4j, que só conta a indisponibilidade como falha, com o estado nas métricas;
    - o HTTP 451 vira um ERROR que explica o bloqueio de região, e o README mostra como conferir a região da VPS antes do deploy.

---

## Etapas do produto — antes da Fase 4

O frontend novo e 5 funcionalidades, nesta ordem. Uma branch e um PR por item, com plano aprovado pelo autor antes de cada etapa. O design aprovado fica em `docs/design/`.

Porta, URL e formato dos endpoints atuais não mudam, porque o projeto Carteira Geral os consome. O frontend novo usa `/api/v1`.

### Etapa 0 — Design e roadmap

- [x] **0.1 — Design no repositório** (`docs/design`)
- [x] **0.2 — Nova ordem no roadmap** (`docs/roadmap-produto`)

### Etapa 1 — Monorepo

- [x] **1.0 — Backup do MySQL com a restauração conferida**, antes de mover qualquer arquivo. Feito em 2026-12-02: dump cifrado guardado fora do repositório, restaurado num MySQL temporário com contagens, checksums e histórico do Flyway idênticos aos da origem. A API do `main` subiu contra a cópia e aplicou a V4 e a V5 nos dados reais
- [x] **1.1 — Backend em `backend/`** (`refactor/monorepo-backend`): build, CI, imagem, scripts e docs ajustados. `backup/` e `scripts/` ficam na raiz, com o nome do projeto fixado no Compose, para o volume do MySQL não mudar. Um teste trava o contrato usado pelo Carteira Geral (`ContratoCarteiraGeralHttpTest`). Os caminhos dos itens já concluídos neste roadmap foram atualizados para `backend/`
- [x] **1.2 — Frontend mínimo em `frontend/`** (`feat/monorepo-frontend`), no Compose e no Caddy, com dois domínios: `DOMINIO` (API, sem mudança) e `DOMINIO_APP` (frontend, com `/api` na mesma origem). O perfil local sem HTTPS continua. Vite, React e TypeScript strict com npm; imagem Caddy sem root, com CSP estrita e fontes no próprio site; job de CI próprio e o `testar-stack.sh` conferindo o frontend

### Etapa 2 — Base do frontend

- [x] **2.1 — `/api/v1`, OpenAPI e cliente TypeScript gerado** (`feat/api-v1`), com dinheiro como string: resumo, totais e transações (listagem paginada e com filtros), contrato versionado em `contratos/openapi-v1.json` e cliente Orval (TanStack Query e Zod) em `frontend/src/api/gerado/`, ambos conferidos pelo CI. Índice `(usuario_id, data, id)` na V6 (parte do #17)
- [x] **2.2 — Sessão com refresh rotativo em cookie** (`feat/sessao-refresh`), com proteção CSRF. O `/auth/login` continua como está. `POST /api/v1/contas` e `/api/v1/sessao` (login, renovação e encerramento): token de acesso de 10 minutos e token de renovação opaco num cookie `__Secure-cv_refresh` (`HttpOnly`, `SameSite=Strict`, `Path=/api/v1/sessao`), guardado só como hash (V7), girado a cada uso, com detecção de reuso, validade de 7 dias e no máximo 30 por login; `Origin` e cabeçalho próprio contra CSRF; limite de renovações por IP; limpeza diária agendada; sessões na exportação e na exclusão da conta
- [x] **2.3 — Câmbio USD/BRL** (`feat/cambio`), atual e histórico: PTAX de fechamento do Banco Central (API Olinda) na tabela `cambio_ptax` (V8), com o histórico desde 2009, atualizada na subida e nos dias úteis das 13h às 19h de Brasília; `GET /api/v1/cambio/usd-brl` com venda, compra, variação e a data do boletim
- [ ] **2.4 — Dados das telas**, em cinco PRs:
  - [x] **2.4a — Taxa, corretora e origem** (`feat/transacao-taxa`): taxa (#26) em USDT, no custo da compra e no valor recebido da venda, corretora (texto opcional) e origem (`MANUAL`, `IMPORTACAO_CSV` ou `API`, definida pelo servidor), na V9. Só o `/api/v1` recebe a taxa e a corretora; o `PUT /transacoes/{id}` atual as preserva
  - [x] **2.4b — PNL realizado e detalhe do ativo** (`feat/pnl-realizado`), que fecha o #26: a `Moeda` acumula o lucro realizado, o total comprado, o número de transações e a primeira compra; o resumo v1 ganha `pnlRealizado`, `pnlTotal` e `encerrados`; `GET /api/v1/ativos/{ticker}`
  - [x] **2.4c — Velas e cotação avulsa** (`feat/velas`): `GET /api/v1/ativos/{ticker}/velas` (klines da Binance, com coalescência, o mesmo circuit breaker e cache por ticker e intervalo) e `GET /api/v1/cotacoes/{ticker}`
  - [x] **2.4d — Preços diários** (`feat/precos-diarios`): tabela `precos_diarios` (V10), carga das velas diárias da Binance desde a primeira transação de cada ticker, em blocos de 1.000 dias, idempotente, na subida e às 00h10 UTC
  - [x] **2.4e — Snapshots de patrimônio e série do gráfico** (`feat/snapshots`): tabela `snapshots_patrimonio` (V11), um cache invalidado a partir do dia afetado por cada transação criada, editada ou excluída e calculado na leitura, com o usuário bloqueado; `GET /api/v1/carteira/evolucao` (24H e 7D pelas velas de 1h, 30D, 1A e Tudo pelos snapshots, em USD ou BRL pela PTAX de cada data)
- [x] **2.5 — Base do frontend** (`feat/front-base`): stack, tokens, layout e CI
- [x] **2.6 — Login e cadastro** (`feat/front-login`): sessão no navegador com o token só em memória, renovação única entre abas e Playwright no CI
- [x] **2.7 — Visão geral** (`feat/front-visao-geral`): patrimônio, variação de 24h, total investido e PNL, gráfico de evolução (24H a Tudo, em BRL ou USD) com os dados em tabela, velas diárias das duas maiores posições, tabela de ativos com "sem cotação" no lugar de zero e resumo atualizado a cada minuto
- [x] **2.8 — Ativos** (`feat/front-ativos`): lista lateral com os encerrados, detalhe com preço, velas de 15m a 1M com a linha do preço médio, oito métricas e as transações do ativo em dólar
- [x] **2.9a — Nova transação** (`feat/front-nova-transacao`): diálogo (tela cheia no celular) com o ativo e a cotação, quantidade ou valor total, preço, taxa, data e hora com o fuso, corretora, prévia do novo preço médio ou do lucro realizado com as contas do backend, e os erros do servidor ao lado dos campos
- [x] **2.9b — Transações** (`feat/front-transacoes`): lista geral paginada com filtros por ativo, tipo e período na URL, edição no formulário da Nova transação e exclusão com confirmação, com o `409` do servidor
- [x] **2.10 — Simulações** (`feat/front-simulacoes`): preço-alvo com atalhos e régua, nova compra e venda parcial, calculadas no front sem chamar a API, com os mesmos casos de teste no backend e no frontend (`contratos/simulacoes/`); o preço-alvo virou uma função pura no backend

Meta, Imposto de Renda, Importar, Salvar cenário e push aparecem no design, mas ficam ocultos até existirem.

### Etapa 3 — Funcionalidades novas

- [ ] **3.1 — Comparação com CDI, Ibovespa e BTC** (`feat/comparacao`), com o retorno por TWR
- [ ] **3.2 — Modo privacidade** (`feat/privacidade`), com a tela de Configurações
- [ ] **3.3 — Alocação-alvo e rebalanceamento** (`feat/alocacao`)
- [ ] **3.4 — Diário de operações com voz** (`feat/diario`)
- [ ] **3.5 — Alertas inteligentes** (`feat/alertas`), por e-mail e Telegram
- [ ] **3.6 — Revisão da política de privacidade** (`docs/politica-terceiros`), com os serviços de terceiros que entraram. O #29 continua valendo em cada PR

---

## Fase 4 — Qualidade e escala

- [ ] **#17 — Performance da reconstrução e das consultas**
  - **Problema:** a carteira inteira é reconstruída a cada requisição (dívida #2 do §15), falta um índice composto para a ordenação do histórico, não há paginação (dívida #6), o `SecurityFilter` consulta o banco a cada requisição e o `open-in-view` está no padrão (dívida #9). Não é problema hoje, mas cresce de forma linear com o histórico.
  - **Arquivo:** `backend/src/main/java/br/com/criptovision/service/CarteiraService.java`, `backend/src/main/java/br/com/criptovision/repository/TransacaoRepository.java`, `backend/src/main/java/br/com/criptovision/security/SecurityFilter.java`, `backend/src/main/resources/application.properties`
  - **Correção:** criar o índice `(usuario_id, data, id)` em nova migration, paginar a listagem de transações, desligar `spring.jpa.open-in-view` e medir antes de otimizar a reconstrução ou a carga do usuário no filtro.
  - **Parcial (2.1):** o índice `(usuario_id, data, id)` entrou na V6, e o `/api/v1/transacoes` é paginado. Faltam o `open-in-view` e as medições.

- [ ] **#18 — Colunas `NULL` em `transacoes`**
  - **Problema:** as colunas de dados da tabela `transacoes` ainda aceitam `NULL` no banco (dívida #10 do §15).
  - **Arquivo:** `backend/src/main/resources/db/migration/V1__cria_schema_inicial.sql`, `backend/src/main/resources/db/migration/V3__aumenta_precisao_valores_cripto.sql`, `backend/src/main/java/br/com/criptovision/model/Transacao.java`
  - **Correção:** depois do #6, criar uma migration `V4` com `NOT NULL` (verificando antes se há dados nulos) e alinhar a entidade com `nullable = false`.

- [ ] **#19 — O handler devolve a mensagem de qualquer `IllegalArgumentException`**
  - **Problema:** erros internos de bibliotecas podem vazar texto técnico para o cliente.
  - **Arquivo:** `backend/src/main/java/br/com/criptovision/exception/GlobalExceptionHandler.java` (`tratarArgumentoInvalido`)
  - **Correção:** criar exceções de negócio próprias para os casos esperados e responder com mensagem genérica (e log) para as demais `IllegalArgumentException`.

- [ ] **#20 — O login não é normalizado para minúsculas na autenticação**
  - **Problema:** o cadastro normaliza o login, mas `DadosAutenticacao` não. Hoje funciona por causa da collation `_ci` do MySQL, não pelo código.
  - **Arquivo:** `backend/src/main/java/br/com/criptovision/dto/DadosAutenticacao.java`
  - **Correção:** aplicar a mesma normalização (`trim` + `toLowerCase(Locale.ROOT)`) no construtor compacto e adicionar um teste.

- [ ] **#21 — Existe um `processarTransacao` público que salva sem lock**
  - **Problema:** a sobrecarga `processarTransacao(Moeda, Transacao)` persiste a transação sem passar por `executarComHistoricoBloqueado`. É uma armadilha para uso futuro.
  - **Arquivo:** `backend/src/main/java/br/com/criptovision/service/CarteiraService.java`
  - **Correção:** remover a sobrecarga e separar o cálculo (puro) da persistência.

- [ ] **#22 — `AnaliseController` acessa o repository diretamente**
  - **Problema:** o controller usa o `TransacaoRepository` sem passar por um serviço, e há injeção por campo com `@Autowired` (dívidas #1 e #5 do §15). Além disso, "aportes por moeda" ignora as vendas e não tem teste HTTP.
  - **Arquivo:** `backend/src/main/java/br/com/criptovision/controller/AnaliseController.java`, `CarteiraController.java`, `TransacaoController.java`, `backend/src/main/java/br/com/criptovision/security/SecurityFilter.java`
  - **Correção:** mover a consulta para um serviço, trocar a injeção por construtor, documentar se o indicador deve considerar vendas e cobrir o endpoint com teste HTTP.

- [ ] **#23 — O CI só roda os testes**
  - **Problema:** faltam análise de dependências, cobertura e build da imagem.
  - **Arquivo:** `.github/workflows/backend-tests.yml`
  - **Correção:** habilitar Dependabot (ou OWASP Dependency-Check), publicar cobertura (JaCoCo) e validar o build da imagem Docker no CI.

- [ ] **#24 — O Swagger é público em produção**
  - **Problema:** `/swagger-ui.html` e `/v3/api-docs/**` ficam abertos para qualquer pessoa.
  - **Arquivo:** `backend/src/main/java/br/com/criptovision/security/SecurityConfigurations.java`, `backend/src/main/resources/application.properties`
  - **Correção:** decidir se a documentação fica pública. Se não ficar, desligá-la por perfil (`springdoc.api-docs.enabled=false`) ou exigir autenticação.

- [ ] **#25 — As datas usam `LocalDateTime` com o fuso padrão da JVM**
  - **Problema:** o container roda em UTC, mas uma máquina local não, então a mesma operação pode ganhar horários diferentes.
  - **Arquivo:** `backend/src/main/java/br/com/criptovision/model/Transacao.java`
  - **Correção:** usar `Instant` (ou `OffsetDateTime` em UTC) de ponta a ponta, com migration se o tipo da coluna mudar.
  - **Parcial (#11):** as datas novas já são gravadas em UTC, a informada convertida pelo DTO e a automática vinda do `Clock` UTC, e não dependem mais do fuso da JVM. Faltam o tipo `Instant` na entidade, a resposta com a marcação do fuso (`Z`) e a correção das transações antigas gravadas por uma máquina fora de UTC.

- [ ] **#30 — O cache da imagem no CI está comprovado só em parte**
  - **Problema:** o cache do GitHub Actions (PR #34) foi dado como funcionando sem prova. Nas duas primeiras execuções (PR #34 e `main`), ele estava vazio e o Maven baixou tudo.
  - **Arquivo:** `.github/workflows/backend-tests.yml`, `backend/Dockerfile`
  - **Já verificado:** no PR #35 e no `main` seguinte, a camada do `dependency:go-offline` veio do cache em cerca de 3 segundos, sem o Maven rodar (antes, 22 a 25 segundos).
  - **Correção:** verificar se o passo `package`, que roda a cada mudança de código, ainda baixa algo do Maven Central, e se o cache se mantém depois do monorepo (etapa 1.1). Se ainda baixar, o job continua exposto ao `429`.

- [ ] **#31 — Duas causas de falha registradas sem reprodução**
  - **Problema:** duas explicações foram escritas como fato, mas são inferência: o SIGPIPE com `pipefail` como causa do falso negativo do `testar-stack.sh` (PR #34), e a queda da API ao subir antes do MySQL como causa da falha na mutação do `depends_on` (PR #31, que também tirava o `USER` ao mesmo tempo).
  - **Arquivo:** `scripts/testar-stack.sh`, `docker-compose.yml`, `docs/ARCHITECTURE.md`, `CLAUDE.md`
  - **Correção:** reproduzir cada uma isoladamente, com uma mudança por vez, e corrigir a documentação se a causa for outra. Testar também a mutação do `USER` sozinha.

---

## Fase 5 — Evolução do produto

- [x] **#26 — Taxas e lucro realizado** (taxa na 2.4a, lucro realizado na 2.4b)
  - **Problema:** não há suporte a taxas nem lucro realizado consolidado (dívidas #7 e #8 do §15). O lucro da venda é calculado em `processarTransacao` e descartado.
  - **Arquivo:** `backend/src/main/java/br/com/criptovision/service/CarteiraService.java`, `backend/src/main/java/br/com/criptovision/model/Transacao.java`
  - **Correção:** adicionar taxa à transação (com migration), incorporá-la ao custo, e expor o lucro realizado por ativo no resumo. Documentar as fórmulas em `docs/BUSINESS_RULES.md`.
  - **Antecipado:** a taxa e o lucro realizado entram na etapa 2.4.

- [ ] **#27 — Política de senha mais forte**
  - **Problema:** o cadastro só exige mínimo de 8 caracteres e não verifica senhas vazadas.
  - **Arquivo:** `backend/src/main/java/br/com/criptovision/dto/DadosCadastroUsuario.java`
  - **Correção:** aumentar o mínimo, bloquear senhas comuns ou vazadas (por exemplo, com a API k-anonymity do Have I Been Pwned) e manter o limite de 72 bytes do BCrypt.

- [ ] **#28 — Cache de cotações distribuído**
  - **Problema:** o cache de cotações é local à instância (dívida #12 do §15). Só importa quando houver mais de uma instância.
  - **Arquivo:** `backend/src/main/java/br/com/criptovision/cotacao/cache/CotacaoCache.java`
  - **Correção:** quando escalar horizontalmente, migrar para um cache compartilhado (por exemplo, Redis) mantendo as regras de TTL e fallback.

---

## Próximas

Depois da Fase 4, ainda sem ordem definida. A LGPD (exportar dados e excluir conta) não está aqui porque já foi feita no #10.

- [ ] **#32 — Compra paga com USDT conta como aporte; falta um tipo de transação de conversão**
  - **Problema:** registrar uma compra de BTC paga com USDT não debita o saldo de USDT. A compra conta como dinheiro novo no total aportado e, na etapa 3.1, no cálculo do retorno. Se o USDT também estiver registrado na carteira, o mesmo dinheiro conta duas vezes.
  - **Correção:** criar um tipo de transação de conversão, que debita um ativo e credita outro sem contar como aporte nem retirada. Ele é necessário quando a importação da Binance entrar, porque os pares negociados lá são conversões. Até lá, vale a regra atual, a ser confirmada e documentada na etapa 3.1.
- [ ] **Relatório completo de IR:** ganho de capital mensal, isenção, DARF e ficha Bens e Direitos, com o custo em BRL no câmbio da data da compra
- [ ] **Importação automática:** CSV da Binance, depois API somente-leitura, outras corretoras e endereço de carteira (depende do #32)
- [ ] **Planejador/simulador de DCA**
- [ ] **Resumo mensal por e-mail**
- [ ] **2FA**
- [ ] **Tela de sessões ativas e histórico de acessos**
- [ ] **PWA com notificações**
- [ ] **Monetização:** plano grátis e plano pago

---

## Processos contínuos

- [ ] **#29 — Revisar a política de privacidade a cada funcionalidade que trate dados pessoais**
  - **Problema:** a política de privacidade (`docs/POLITICA_DE_PRIVACIDADE.md`) só é verdadeira enquanto descreve o que a API realmente faz. Uma funcionalidade nova que colete um dado, use um serviço de terceiros ou mude um prazo de retenção a deixa desatualizada. Isso vale para o diário com ditado por voz, os alertas por e-mail e pelo Telegram e as cotações do Ibovespa e do CDI, que já aparecem nela como planejados.
  - **Arquivo:** `docs/POLITICA_DE_PRIVACIDADE.md`, `backend/src/main/java/br/com/criptovision/service/ContaService.java`, `backend/src/main/java/br/com/criptovision/dto/ExportacaoDadosDTO.java`
  - **Correção:** este item nunca é marcado como concluído. No PR de qualquer funcionalidade que trate dados pessoais:
    - atualizar a tabela de dados (finalidade, base legal e retenção) e a de serviços de terceiros, tirando a marca de "planejado" do que foi lançado;
    - incluir o dado novo na exportação (`GET /conta/exportacao`) e garantir que ele saia na exclusão da conta, com testes;
    - atualizar a versão e a data da política e avisar os usuários, se ela já estiver publicada;
    - preferir provedores no Brasil ou, se não for possível, registrar o mecanismo de transferência internacional.

