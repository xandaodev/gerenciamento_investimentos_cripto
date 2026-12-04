# Plano das etapas: produto usável antes da Fase 4

**Situação em 2026-12-04:** correção prévia e etapa 0 mergeadas (#35, #36, #37). Etapa 1 aprovada inteira, com as decisões V a Z aceitas e merge autorizado com CI verde: 1.0 feita (backup cifrado em `Desktop\projetos\backups`, restauração conferida), 1.1 mergeada (#38), 1.2 mergeada (#39). Etapa 1 concluída. Depois dela: stack local recriada com as migrations V4 e V5 aplicadas nos dados reais e o frontend em `localhost:5173`; volumes e pastas de testes antigos apagados; histórico do Git varrido com o gitleaks (nenhum token nem chave de API); credencial local trocada. Plano detalhado da etapa 2 escrito (seção "Plano detalhado da etapa 2"), com as decisões L, M e N (N com ajuste) e AA a AN aceitas. **Etapa 2 aprovada em 2026-12-02, no modo autônomo, com merge após CI verde**, com estas exceções: o PR da 2.2 (sessão e refresh) fica aberto para revisão do autor, sem merge, e o trabalho segue no que não depender dela; o trabalho para antes de começar a 2.2 e antes da 2.4e, para o autor trocar o modelo. Esta situação é atualizada a cada PR. 2.1 mergeada (#40, CI verde): `/api/v1` com resumo, totais e transações paginadas, valores em texto, contrato em `contratos/openapi-v1.json`, cliente Orval em `frontend/src/api/gerado/` e índice V6. 2.2 revisada e aprovada pelo autor em 2026-12-03 e mergeada (#41, CI verde): sessão do frontend em `/api/v1/sessao` (token de acesso de 10 minutos e token de renovação rotativo no cookie `__Secure-cv_refresh`, com detecção de reuso e proteção contra CSRF), cadastro em `/api/v1/contas` e migration V7. No mesmo PR, a pedido do autor, o deploy do README ganhou o aviso de não hospedar serviços de terceiros no domínio do app (um subdomínio poderia plantar o cookie da sessão). Em 2026-12-03, o autor pediu a 2.3 a 2.4d no modo autônomo, com merge após CI verde, parando antes da 2.4e. 2.3 mergeada (#42, CI verde): PTAX do Banco Central pela API Olinda (formato conferido), tabela `cambio_ptax` (V8, com `DECIMAL(12, 6)` em vez do `DECIMAL(12, 4)` do plano, porque a Olinda manda 5 casas) e `GET /api/v1/cambio/usd-brl`. 2.4a mergeada (#43, CI verde): taxa em USDT, corretora e origem (V9); só o `/api/v1` recebe a taxa e a corretora, e o `PUT /transacoes/{id}` atual as preserva. 2.4b mergeada (#44, CI verde): lucro realizado acumulado no replay, `pnlRealizado`, `pnlTotal` e `encerrados` no resumo v1 (os encerrados incluem todo ativo zerado com transações, mesmo com realizado zero) e `GET /api/v1/ativos/{ticker}`. 2.4c mergeada (#45, CI verde): velas com cache por intervalo e fallback de até 1 dia, e cotação avulsa. 2.4d mergeada (#46, CI verde): tabela `precos_diarios` (V10, com `CHECK` do fechamento positivo) e a carga diária, sem endpoint, como base da 2.4e. Em 2026-12-03, depois da troca de modelo, o autor pediu a 2.4e. 2.4e mergeada (#47, CI verde): tabela `snapshots_patrimonio` (V11) e `GET /api/v1/carteira/evolucao`. Diferença do plano: a tabela não tem a coluna `estimado`, porque um dia estimado (sem preço diário) não é gravado e é recalculado a cada leitura, já que o preço dele ainda pode chegar; assim, a carga dos preços diários não precisa invalidar snapshots. Com ela, o backend da etapa 2 está concluído; a próxima é a 2.5 (`feat/front-base`). Em 2026-12-03, o autor pediu a 2.5. 2.5 mergeada (#49, CI verde, merge autorizado pelo autor): rotas com `react-router`, layout (cabeçalho, barra inferior, dólar com a data da PTAX, BRL/USD, menu da conta), tokens em CSS Modules, formatação sobre `decimal.js`, conversão pela PTAX de venda, base dos formulários (`react-hook-form`, Zod gerado em português), tema do `lightweight-charts`, Vitest, Testing Library e ESLint no CI. Achados: o pattern `\p{Cntrl}` da corretora quebrava o Zod gerado no navegador (trocado por `[\x00-\x1F\x7F]`, a mesma classe, no backend e no contrato); o logo do `lightweight-charts` e o teste de `eval` do Zod violariam a CSP (desligados). Decisões AO (TypeScript 6.0) e AP (ESLint 10 com `overrides`). A próxima é a 2.6 (`feat/front-login`), de segurança: pelo guia do autor, Opus com esforço xhigh, e o PR fica aberto para revisão. Em 2026-12-03, o autor pediu a 2.6. **2.6 revisada e aprovada pelo autor em 2026-12-03 e mergeada** (#51, CI verde, PR de segurança). A revisão independente (sessão nova, Opus) não achou bug de segurança nem desvio do plano e pediu três ajustes, feitos no mesmo PR: a renovação que volta com outra conta limpa o cache; só o `/api/v1/contas` exato é público, para as rotas de conta da 3.2 levarem o token; e um trecho do `ARCHITECTURE.md` fora do lugar. O autor aceitou as decisões AQ e AR. Entregou a sessão no navegador (token de acesso só em memória, sessão recuperada pelo cookie ao abrir o app, renovação 30 s antes de vencer pela hora do servidor e depois de um 401, com a chamada repetida uma vez, toda troca do cookie numa trava entre abas da Web Locks API, entrar e sair avisados às outras abas, sair só com a confirmação do servidor), as telas de entrar e de criar conta, o aviso de sessão expirada e a espera do 429, e o Playwright contra a stack do `testar-stack.sh` no job `imagem` do CI. Decisões AQ (login na resposta da sessão, a única mudança no backend) e AR (sair vale para todas as abas). Achado: com a stack no ar, o Vite caía na porta 5174, que a sessão recusa; agora ele só sobe na 5173 (`strictPort`). A próxima é a 2.7 (`feat/front-visao-geral`). Em 2026-12-03, o autor passou a trabalhar só com o Claude Code e registrou as regras em `docs/GUIA_DO_AUTOR.md` e na seção "Como trabalhar com o autor" do `CLAUDE.md`. Em 2026-12-03, o autor pediu a 2.7 (Sonnet, esforço high). **2.7 mergeada** (#52, CI verde, merge autorizado pelo autor): a Visão geral com patrimônio, variação de 24h, total investido, PNL não realizado, realizado e total, gráfico de evolução de 24H a Tudo na moeda do seletor (dados também em tabela), velas diárias das duas maiores posições, tabela de ativos (lista no celular) com "sem cotação" no lugar de zero, aviso de cotações parciais e resumo refeito a cada 60 s com a aba visível. Regras em BUSINESS_RULES §22.4. Diferenças do design: quatro métricas (o PNL realizado fecha o 2×2 do celular) e a alocação como coluna. Achados: o `lightweight-charts` marca dia e mês na meia-noite UTC (em Brasília, a marca de 1º de dezembro sairia "nov."), então os instantes são deslocados pelo fuso local; os testes passaram a rodar no fuso de São Paulo; o JavaScript foi a ~734 kB com os gráficos (carregar as telas sob demanda fica para depois da 2.10). Conferida num navegador de verdade (Edge pelo Playwright, API simulada, a CSP do Caddyfile), sem erro nem violação da CSP. A próxima é a 2.8 (`feat/front-ativos`). Em 2026-12-03, o autor pediu a 2.8 (Sonnet, esforço high). **2.8 mergeada** (#53, CI verde, merge autorizado pelo autor; o GitHub atrasou o início do CI, e o workflow foi disparado também à mão): a tela de Ativos, com a lista lateral (posições por valor e os encerrados), o detalhe do ativo (preço, velas de 15m a 1M com a linha tracejada do preço médio, oito métricas e as transações dele, sempre em dólar), as ações Simular e Comprar / vender com `?ativo=` para a 2.9a e a 2.10, e o ticker da Visão geral levando ao ativo. Regras em BUSINESS_RULES §22.5. Decisões AS (transações em dólar) e AT (gráfico abre nas velas diárias). Achado: ao sair da tela, a linha do preço médio era tirada de um gráfico já desfeito ("Object is disposed"), pego na conferência no Edge e corrigido. A próxima é a 2.9a (`feat/front-nova-transacao`). Em 2026-12-04, o autor pediu a 2.9a (Sonnet, esforço high). **2.9a mergeada** (#54, CI verde, PR de cálculo financeiro, merge autorizado pelo autor depois da revisão independente): a Nova transação em `/transacoes/nova`, num `<dialog>` nativo (tela cheia no celular), com o ativo e a cotação, quantidade ou valor total, preço preenchido pela cotação, taxa, data e hora com o fuso, corretora, "Vender tudo", a prévia do novo preço médio ou do lucro realizado com as mesmas contas do backend (`calculos/posicao.ts`, conferidas contra o `BigDecimal` do Java, para a 2.10 reaproveitar) e a confirmação na tela do ativo. Regras em BUSINESS_RULES §22.6. Decisões AU (vírgula ou ponto decimal, sem milhar), AV (data sem mudar = hora do registro) e AW (quantidade do total cortada para baixo). Conferida no Edge pelo Playwright (API simulada, a CSP do Caddyfile), sem erro nem violação da CSP; o foco fica preso no diálogo. Achado na conferência: a data e a hora não cabiam no celular (ajustado). Revisão independente feita em 2026-12-04 (sessão nova, Opus high): contas conferidas contra o `BigDecimal` em 7.500 operações aleatórias, sem diferença, e nenhuma falha de segurança; recomendou aceitar AU, AV e AW. Corrigido no mesmo PR o bug que ela achou: trocar de "Quantidade" para "Valor total" arredondava o total a 2 casas e mudava a quantidade gravada (depois de "Vender tudo", passava do saldo); agora o total é o produto exato. Entraram também o aviso de preço a mais de 50% da cotação (reforça a AU), e o preço digitado para um nome que vira ticker (`bitcoin` → `BTC`) deixou de ser trocado. A falta de idempotência no cadastro foi para a dívida técnica (ARCHITECTURE §15, item 16). O autor aceitou AU, AV e AW e autorizou o merge. A próxima é a 2.9b (`feat/front-transacoes`). Em 2026-12-04, o autor pediu a 2.9b (Sonnet, esforço high). **2.9b mergeada** (#55, CI verde, merge autorizado pelo autor): a tela de Transações, com a lista paginada (20 por página, em dólar), filtros por ativo, tipo e período (os dois dias inclusivos, no fuso do navegador) e a página na URL, a edição no formulário da 2.9a num diálogo sobre a lista (`/transacoes/{id}/editar`; sem mudar a data, a transação mantém a original; numa venda, o saldo não conta a transação editada) e a exclusão com confirmação e o 409 do servidor. Regras em BUSINESS_RULES §22.7. Decisão AX (a prévia da edição sem o efeito no preço médio), aceita pelo autor. Conferida no Edge pelo Playwright (API simulada, a CSP do Caddyfile), sem erro nem violação da CSP. Achado na conferência: dois filtros mudados em seguida perdiam o primeiro, porque o `setSearchParams` do `react-router` parte da busca do último render (corrigido, com teste que reproduz). A próxima é a 2.10 (`feat/front-simulacoes`). Em 2026-12-04, o autor pediu a 2.10 (Opus, esforço xhigh). **2.10 mergeada** (#56, CI verde, PR de cálculo financeiro, merge autorizado pelo autor depois da revisão independente): a tela de Simulações com o preço-alvo (atalhos de −20% a +100% e a régua com o médio, o de hoje e o alvo), a nova compra e a venda parcial (5% a 100%, na cotação de hoje), calculadas no front sem chamar a API, a partir do `custoTotal` exato do resumo, com o ativo e o modo na URL. Os 32 casos compartilhados (decisão F) estão em `contratos/simulacoes/` e rodam no JUnit (`CasosSimulacaoCompartilhadosTest`) e no Vitest; os de `posicao.test.ts` foram para lá. No backend, o preço-alvo virou `CarteiraService.simularPrecoAlvo`, com a mesma resposta no `GET /carteira/simulador/venda`. Antes do PR, as três implementações (um script no jshell, o Java e o TypeScript) foram comparadas em 10.746 contas aleatórias, sem diferença. Regras em BUSINESS_RULES §22.8 e §24.1. Decisões AY (a distância até o novo médio no lugar do "PNL logo após") e AZ (simulações em dólar, com o destaque também em reais), aceitas pelo autor em 2026-12-04. Conferida no Edge pelo Playwright (API simulada, a CSP do Caddyfile), sem erro nem violação da CSP. Achado na conferência: um campo vazio, num ativo sem cotação, já abria com erro (corrigido). Registrado como dívida técnica (ARCHITECTURE §15, item 17): preços abaixo de US$ 0,0001, como o do PEPE, aparecem como "US$ 0,0000" no app inteiro, por causa das 4 casas do design. Revisão independente feita em 2026-12-04 (sessão nova, Opus high): as contas do front conferidas contra o `CarteiraService` compilado em 20.000 contas aleatórias (cerca de 3.300 delas montadas para cair na metade do arredondamento), sem diferença, e nenhum erro de cálculo. No mesmo PR, os três ajustes que ela pediu: o custo da parte vendida da venda parcial passou a sair exato do `aplicarVenda` (antes era uma subtração de 34 dígitos, sem efeito nas 2 casas da tela) e dois comentários corrigidos. Com ela, a etapa 2 está concluída; a próxima é a etapa 3, que começa pelo plano detalhado e pela aprovação do autor. Decisões de A a K respondidas (H e K com ajustes). De O a U, o autor responde na etapa de cada uma.

As Fases 1, 2 e 3 do [ROADMAP](ROADMAP.md) estão completas. Antes da Fase 4 (qualidade e escala), entram o frontend novo e 5 funcionalidades novas, nas etapas 0 a 3 abaixo. Depois delas vêm a Fase 4 (9 itens) e a Fase 5 (3 itens). O #29 é contínuo.

## Regras para tudo

- Uma etapa por vez, com plano detalhado antes de codar e aprovação do autor para começar.
- Uma branch e um PR por item, com testes e CI verde.
- `BigDecimal` para todo valor financeiro no backend. No front, `decimal.js`, com os valores trafegando como string.
- Mudança de schema só por migration Flyway.
- Cada regra nova vai para o `BUSINESS_RULES.md` no mesmo PR.
- O que já existir é reaproveitado e avisado, em vez de refeito.
- Porta, URL e formato dos endpoints existentes não mudam sem aviso, porque o Carteira Geral os consome.
- Cada PR que trata dado pessoal atualiza a exportação, a exclusão da conta e a política de privacidade (ROADMAP #29).

## Correções antes da etapa 0

Pontos encontrados na revisão do que já foi entregue:

1. **Falha de segurança no #10.** O JWT identifica a conta pelo login, e toda conta nova começa na versão 0. Se alguém exclui a conta e outra pessoa cadastra o mesmo login em até 2 horas (a validade do token), um token antigo na versão 0 abre a conta nova.
2. **O cache do CI (#34) não foi comprovado.** O log mostra que as dependências foram baixadas de novo no PR e no `main`.
3. **A política de privacidade promete o que não existe:** reapagar as contas excluídas depois de restaurar um backup.
4. **Duas causas registradas são inferência, não reproduzidas:** o SIGPIPE no teste da stack (#34) e a queda da API na mutação do `depends_on` (#15).
5. **Pasta vazia `scripts;C/` na raiz**, criada por engano por um comando. Pode ser apagada.

Destino de cada um: 1 e 3 na branch `fix/token-conta-excluida`; 2 e 4 viram os itens #30 e #31 da Fase 4 do ROADMAP; 5 já foi apagada.

## Ordem, branches e PRs

| Etapa | Branch | Conteúdo |
|---|---|---|
| Pré | `fix/token-conta-excluida` | Itens 1 e 3 das correções |
| 0 | `docs/design` | Commit do design aprovado (`docs/design/`) |
| 0 | `docs/roadmap-produto` | Nova ordem no ROADMAP, seção "Próximas", LGPD mantida como concluída |
| 1.0 | (sem branch) | Backup do MySQL e restauração conferida, antes de mover qualquer coisa (decisão K) |
| 1.1 | `refactor/monorepo-backend` | `git mv` para `backend/`; build, CI, imagem, scripts e docs |
| 1.2 | `feat/monorepo-frontend` | `frontend/` mínimo, Compose e Caddy |
| 2.1 | `feat/api-v1` | Contrato novo, OpenAPI e cliente gerado |
| 2.2 | `feat/sessao-refresh` | Refresh em cookie, rotação e CSRF |
| 2.3 | `feat/cambio` | PTAX atual e histórica |
| 2.4a | `feat/transacao-taxa` | Taxa, corretora e origem |
| 2.4b | `feat/pnl-realizado` | PNL realizado e detalhe do ativo |
| 2.4c | `feat/velas` | Velas e cotação avulsa |
| 2.4d | `feat/precos-diarios` | Preços diários |
| 2.4e | `feat/snapshots` | Snapshots e série do gráfico de patrimônio |
| 2.5 | `feat/front-base` | Stack, tokens, layout e CI |
| 2.6 | `feat/front-login` | Login e cadastro |
| 2.7 | `feat/front-visao-geral` | Visão geral |
| 2.8 | `feat/front-ativos` | Ativos |
| 2.9a | `feat/front-nova-transacao` | Nova transação, com data e hora editáveis |
| 2.9b | `feat/front-transacoes` | Lista de Transações, com edição e exclusão |
| 2.10 | `feat/front-simulacoes` | Preço-alvo, nova compra, venda parcial |
| 3.1 | `feat/comparacao` | TWR, CDI, Ibovespa e BTC, sobre os snapshots da 2.4 |
| 3.2 | `feat/privacidade` | Modo privacidade |
| 3.3 | `feat/alocacao` | Alvos e rebalanceamento |
| 3.4 | `feat/diario` | Nota e voz |
| 3.5 | `feat/alertas` | Alertas, e-mail e Telegram |
| 3.6 | `docs/politica-terceiros` | Revisão final da política de privacidade |
| 4 | | Fase 4 atual do ROADMAP |

Com as decisões D, G, H e J, a 2.4 também recebe os preços diários, os snapshots, a taxa, a corretora e a origem. Por ser muito para um PR só, o plano detalhado da etapa 2 a divide em 2.4a a 2.4e, e a 2.9 em 2.9a (Nova transação) e 2.9b (Transações). O ROADMAP recebe essa divisão no PR da 2.1.

Os alertas ficam por último porque dependem dos snapshots (3.1) e da alocação (3.3).

### Escopo das 5 funcionalidades (etapa 3)

1. **Comparação com CDI, Ibovespa e BTC:** usa os snapshots diários da 2.4; TWR com fórmula documentada, CDI (SGS série 12) e Ibovespa guardados localmente e atualizados com `@Scheduled`, com tratamento de falha. Séries em base 0% para 24H, 7D, 30D, 1A e Tudo.
2. **Modo privacidade:** preferência por usuário no backend. Oculta valores e quantidades, inclusive em eixos e tooltips; porcentagens continuam visíveis.
3. **Alocação-alvo e rebalanceamento:** soma dos alvos igual a 100%, desvio em p.p., tolerância configurável (padrão 5 p.p.), modos "só aporte" e "completo", com valor e quantidade por ativo e o desvio máximo resultante.
4. **Diário com voz:** nota em cada transação, editável depois. Web Speech API em pt-BR atrás de uma interface, com aviso quando não houver suporte e de que o áudio vai para o serviço de voz do navegador.
5. **Alertas:** preço, variação, distância do preço médio, desvio da alocação e queda do patrimônio no dia. E-mail e Telegram, com canais extensíveis; "uma vez" ou "sempre", com cooldown (padrão 24h); avaliação idempotente, histórico de disparos e limite por usuário. Segredos só por variável de ambiente.

### Próximas (depois da Fase 4, a registrar no ROADMAP)

- Relatório completo de IR: ganho de capital mensal, isenção, DARF, ficha Bens e Direitos, com custo em BRL no câmbio da data da compra.
- Importação automática: CSV da Binance, depois API somente-leitura, outras corretoras e endereço de carteira.
- Planejador/simulador de DCA.
- Resumo mensal por e-mail.
- 2FA.
- Tela de sessões ativas e histórico de acessos.
- PWA com notificações.
- Monetização: plano grátis e pago.

## O que já existe e será reaproveitado

- **No backend:** data editável da transação, `/carteira/total` com campos explícitos, simuladores de DCA e de venda, variação de 24h, cache, coalescência e circuit breaker das cotações, erros padronizados, springdoc, exportação e exclusão da conta.
- **No Carteira Geral:** clientes do Banco Central para o CDI (SGS 12) e a PTAX (SGS 1), como referência.
- **Não existe nada de:** câmbio, velas, snapshots, refresh token, configurações do usuário, taxa, nota, alocação-alvo, alertas ou `@Scheduled`.

### Contrato usado pelo Carteira Geral

- `POST /auth/login`, com o campo `token` na resposta.
- `GET /carteira/resumo`, com `valorTotalCarteira`, `variacao24hCarteira`, `cotacoesAtualizadasEm` e `cotacoesParciais`.
- Endereço `http://localhost:8080`, consultado a cada 10 segundos.

Um teste trava esse contrato na etapa 1.1.

## Modelo de dados

Valores em `DECIMAL`. As tabelas com dados do usuário têm FK com `ON DELETE CASCADE`.

| Item | Tabelas |
|---|---|
| 2.1 v1 | Índice `(usuario_id, data, id)` em `transacoes`, para a paginação (do #17) |
| 2.2 Sessão | `sessoes_refresh`: usuário, hash do token, família, versão do token, criação, expiração (do token e da família), uso, revogação |
| 2.3 Câmbio | `cambio_ptax`: data (única), compra, venda |
| 2.4 Ativos | Nenhuma para as velas (cache) e o PNL realizado (sai do histórico) |
| 2.4 (decisões D, G e H) | `precos_diarios` e `snapshots_patrimonio`, antecipadas da 3.1; colunas `taxa`, `corretora` (texto opcional) e `origem` (enum) em `transacoes` |
| 3.1 Comparação | `indices_diarios` (índice, data, valor). Da 2.4: `precos_diarios` (ticker, data, fechamento) e `snapshots_patrimonio` (usuário, data, valor, custo, compras, vendas) |
| 3.2 Privacidade | `configuracoes_usuario`: modo privacidade, moeda, tolerância, mini gráficos |
| 3.3 Alocação | `alocacoes_alvo`: usuário, ticker, percentual (único por usuário e ticker) |
| 3.4 Diário | Colunas `nota` (até 2.000 caracteres) e `nota_por_voz` em `transacoes` |
| 3.5 Alertas | `alertas`, `alertas_canais`, `canais_usuario` (e-mail ou chat do Telegram, verificado), `alertas_disparos` (chave única, para a idempotência) |

## Plano detalhado da etapa 2

Escrito em 2026-12-02, com as decisões L (Orval), M (`SameSite=Strict`, `Origin` e header próprio) e N (PTAX, com a data sempre visível). Nada foi implementado. As decisões AA a AL, na tabela de decisões, precisam de resposta antes da aprovação.

### Princípios da etapa

- O `/api/v1` é um contrato novo **ao lado** do atual. `/auth`, `/transacoes`, `/carteira`, `/analise` e `/conta` ficam intactos, com números em JSON. O `ContratoCarteiraGeralHttpTest` não muda em nenhum PR.
- O v1 reaproveita os services. Controllers novos em `controller/v1`, DTOs em `dto/v1`, e nenhuma entidade na resposta.
- O caminho é literal: os dois Caddyfiles repassam `/api/*` sem tirar o prefixo, então a API atende `/api/v1/...`. O front chama a mesma origem, sem CORS.
- No v1, todo valor financeiro trafega como string decimal (`"68420.123456789012345678"`), sem formatação de locale. Instantes em ISO 8601 UTC com `Z`; datas sem hora como `AAAA-MM-DD`. Erros continuam em `ProblemDetail` com `requestId`.
- Front com `decimal.js` configurado com `precision: 34` e `ROUND_HALF_UP`, o contexto do `MathContext.DECIMAL128` do backend. O padrão do `decimal.js` (20 dígitos) daria resultados diferentes. Nenhum valor financeiro passa por `number`.
- Migrations na ordem dos merges. Números previstos: V6 (2.1), V7 (2.2), V8 (2.3), V9 (2.4a), V10 (2.4d), V11 (2.4e).
- O primeiro `@Scheduled` do projeto entra na 2.2. A API roda numa instância só; uma trava distribuída (ShedLock ou similar) só entra quando houver mais de uma (junto do #28).
- Cada PR atualiza `ARCHITECTURE.md`, `BUSINESS_RULES.md` e README. Quando trata dado pessoal, também a exportação, a exclusão e a política (#29).

### Ordem e dependências

2.1 → 2.2 → 2.3 → 2.4a → 2.4b → 2.4c → 2.4d → 2.4e → 2.5 → 2.6 → 2.7 → 2.8 → 2.9a → 2.9b → 2.10.

O backend vem antes, para o front nascer sobre o contrato pronto. A 2.5 só depende da 2.1 e pode andar em paralelo com a 2.4, se o autor quiser. A 2.7 precisa da 2.3 e da 2.4e.

### 2.1 — `/api/v1`, OpenAPI e cliente gerado (`feat/api-v1`)

Backend:
- Endpoints, sobre os services atuais:
  - `GET /api/v1/carteira/resumo`: o resumo de hoje, com dinheiro em string. Por ativo, também o `custoTotal` exato, que o simulador do front usa para chegar ao mesmo resultado do backend (decisão F).
  - `GET /api/v1/carteira/totais`: os campos do `/carteira/total`.
  - `GET /api/v1/transacoes`: paginada e filtrada (`ticker`, `tipo`, `de`, `ate`, `pagina`, `tamanho` até 100), da mais nova para a mais antiga. A paginação entra já, para o contrato não mudar na 2.9b (dívida #6, parte do #17).
  - `GET`, `POST`, `PUT` e `DELETE /api/v1/transacoes/{id}`, com um DTO de resposta próprio. Mesmas regras de hoje: 404 para transação de outro usuário, 409 quando a mudança quebra o histórico, `data` opcional.
- Dinheiro como string: uma anotação composta (`@JsonFormat(shape = STRING)` e `@Schema(type = "string", format = "decimal")`) nos campos `BigDecimal` dos DTOs v1. Um teste percorre `dto/v1` por reflexão e falha se algum `BigDecimal` estiver sem ela. Na entrada, só string (decisão AI).
- Migration V6: índice `(usuario_id, data, id)` em `transacoes` (do #17).
- springdoc com dois grupos, `v1` (`/api/v1/**`) e `atual` (o resto). Toda operação v1 tem `operationId` explícito em português (`listarTransacoes`, `obterResumo`…), porque o Orval tira dele o nome das funções e dos hooks.

Contrato e cliente (decisões L e AL):
- `contratos/openapi-v1.json`, na raiz e versionado. O `ContratoOpenApiV1Test` gera o `/v3/api-docs/v1` e compara com o arquivo; com `-Dcontrato.atualizar=true`, reescreve o arquivo. Mudar o contrato sem atualizar o arquivo quebra o CI.
- O Orval (versão fixa) lê esse arquivo e gera, em `frontend/src/api/gerado/`, as funções, os hooks do TanStack Query e os schemas Zod. O gerado é versionado, e o job `frontend` roda `npm run gerar:api` e falha com `git diff --exit-code` se ele estiver desatualizado.
- Um mutator próprio (`src/api/cliente-http.ts`) centraliza o `fetch`: mesma origem, leitura do `ProblemDetail` e do `X-Request-Id`. Token e renovação entram na 2.6.
- Entram no front `@tanstack/react-query`, `zod` e `orval` (dev). O resto da stack é da 2.5.

Testes: HTTP do v1 (string, `Z`, paginação, filtros, 404 entre usuários, 409, número na entrada recusado), reflexão dos DTOs, contrato OpenAPI, índice no `MigracoesMysqlIT`.

Fora: simulações e `/analise` no v1 (decisão AA), conta e senha no v1 (3.2). O Swagger continua público (#24, Fase 4).

### 2.2 — Sessão com refresh rotativo em cookie (`feat/sessao-refresh`)

Endpoints. O `/auth/login` e o token de 2 horas não mudam (decisão B):
- `POST /api/v1/contas`: cadastro, com o mesmo limite por IP do `/auth/register`. Responde 201 sem abrir sessão; o front chama a sessão em seguida.
- `POST /api/v1/sessao`: login. Devolve `{ tokenAcesso, expiraEm }` no corpo e o refresh no cookie. Usa o `ProtecaoForcaBruta` com os mesmos contadores do `/auth/login`, para os dois caminhos não terem limites separados.
- `POST /api/v1/sessao/renovacao`: lê o cookie, gira o refresh e devolve um access token novo.
- `POST /api/v1/sessao/encerramento`: revoga a família deste dispositivo e apaga o cookie. "Sair de todos" continua sendo o `versaoToken`, exposto na tela de Configurações (3.2).

Access token: o JWT de hoje (mesmas claims, aceito em todas as rotas pelo `SecurityFilter`), com validade de 10 minutos. O `TokenService` passa a receber a validade.

Refresh:
- Valor opaco de 256 bits (`SecureRandom`, base64url). O banco guarda só o SHA-256.
- Migration V7, `sessoes_refresh`: `usuario_id` (FK com `ON DELETE CASCADE`), `familia` (UUID), `hash_token` (único), `versao_token` (a do usuário na criação), `criada_em`, `expira_em`, `familia_expira_em`, `usada_em`, `revogada_em`. Sem IP nem user agent, por minimização; entram com a tela de sessões ativas (nas "Próximas").
- Validade (decisão AC): 7 dias por token, renovada a cada uso, e no máximo 30 dias por família.
- Rotação numa transação: trava a linha pelo hash (`SELECT ... FOR UPDATE`), marca `usada_em` e cria o próximo token na mesma família.
- Reuso: um token já usado ou revogado revoga a família inteira, responde 401, apaga o cookie, registra um WARN e incrementa `criptovision.sessoes.reuso`, sem tag de usuário.
- As revogações atuais valem para o refresh sem código extra: a renovação recusa a família se o `versaoToken` do usuário mudou (logout geral, troca de senha), e a exclusão da conta apaga as linhas pelo cascade.
- Limpeza: `@EnableScheduling` e um job diário que apaga as famílias expiradas há mais de 7 dias.
- Limite de renovações por IP (`seguranca.tentativas.renovacao-por-ip`, 60 por minuto), com 429 e `Retry-After`.

Cookie e CSRF (decisão M):
- `__Secure-cv_refresh`, com `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/v1/sessao` e `Max-Age` igual à validade. Pelo caminho restrito, o navegador nem manda o cookie para as outras rotas.
- Renovação e encerramento exigem `Origin` igual a uma origem do app e o header `X-CriptoVision-Sessao: 1`. Sem um deles, 403 em `ProblemDetail`. O login também confere o `Origin` quando ele vem, contra login CSRF. As origens vêm de `SESSAO_ORIGENS` (padrão `http://localhost:5173`); o Compose de produção monta `https://${DOMINIO_APP}`, sem variável nova no `.env`.
- O CORS atual continua sem `allowCredentials`, e um teste trava isso.
- Stack local sem HTTPS: Chrome e Firefox aceitam cookie `Secure` em `http://localhost`. Para outro navegador, `SESSAO_COOKIE_SEGURO=false` tira o `Secure` e o prefixo, e a API recusa subir assim com `SERVER_FORWARD_HEADERS_STRATEGY=native` (o sinal de produção atrás do Caddy).

LGPD: a exportação ganha as sessões (criação, expiração, uso e revogação, sem hash); a exclusão já está coberta pelo cascade; a política descreve o cookie (estritamente necessário, sem consentimento) e o prazo.

Testes: unitários de rotação, validade e reuso com `Clock`; `SessaoHttpTest` (atributos do cookie, rotação, reuso, versão mudada, conta excluída, `Origin` ausente ou estranho, header ausente, 429); `RenovacaoConcorrenteMysqlIT`, com duas renovações simultâneas do mesmo token (uma passa, a outra é reuso). ARCHITECTURE §6 registra que a decisão do #9 de não ter refresh token foi revertida.

### 2.3 — Câmbio USD/BRL pela PTAX (`feat/cambio`)

- Fonte (decisão N): PTAX do Banco Central pela API Olinda (`CotacaoDolarPeriodo`), que traz compra, venda e o horário do boletim. A SGS 1, usada pelo Carteira Geral, fica como referência, mas só tem a venda. O endereço e o formato exatos são conferidos no PR.
- Migration V8, `cambio_ptax`: `data` (única), `compra` e `venda` em `DECIMAL(12,4)`, `publicada_em`. Não é dado pessoal.
- Atualização: `@Scheduled` em dias úteis, a cada 30 minutos das 13h às 19h de Brasília (a PTAX sai por volta das 13h), e na subida da API, sempre buscando do último dia gravado até hoje. Gravação idempotente pela data. Na primeira subida, o histórico desde 2009-01-01, em blocos de um ano, para cobrir qualquer data de transação aceita.
- Cliente `RestClient` com timeouts próprios (`CAMBIO_*`), fora do circuit breaker da Binance. Falha do BCB não apaga nada: a API segue com a última PTAX gravada e conta `criptovision.cambio.atualizacao` (tag `resultado`). Sem nenhuma PTAX gravada, 503.
- Taxa exibida (decisão AD): venda. A compra fica gravada para o IR.
- PTAX de uma data qualquer: a daquela data ou, se não houver (fim de semana, feriado, antes da publicação), a do último dia anterior com boletim. Sem calendário de feriados: o dia sem boletim só não existe na tabela.
- `GET /api/v1/cambio/usd-brl` (autenticado) → `{ data, venda, compra, variacao, dataAnterior, publicadaEm }`. A variação compara com o boletim anterior. O histórico fica no banco para a série em BRL (2.4e) e para o IR; não tem endpoint nesta etapa.
- Interface (ajuste do autor à N): o cabeçalho sempre mostra a data, como em `US$ 1 = R$ 5,40 +0,32% · PTAX de 02/12` (no celular, `USD R$ 5,40 · 02/12`), com uma dica explicando que é a taxa oficial de fechamento do Banco Central, não tempo real. A regra vai para o `BUSINESS_RULES.md`, e o `DESIGN.md` §3 é ajustado.
- Testes: `MockRestServiceServer` do cliente (formato, período sem boletim, erro); serviço com `Clock` (antes e depois das 13h, segunda-feira, feriado); `CambioMysqlIT` com a gravação idempotente. Nenhum teste chama o BCB.

### 2.4 — Dados das telas, em cinco PRs

**2.4a — Taxa, corretora e origem (`feat/transacao-taxa`)**
- Migration V9 em `transacoes`: `taxa DECIMAL(38,18) NOT NULL DEFAULT 0`, `corretora VARCHAR(60) NULL` e `origem VARCHAR(20) NOT NULL DEFAULT 'MANUAL'` (enum `MANUAL`, `IMPORTACAO_CSV`, `API`, decisão H). As transações atuais ficam com taxa zero e origem `MANUAL`.
- Taxa em USDT (decisão AE). Compra: o custo soma `quantidade × preço + taxa`. Venda: o recebido líquido é `quantidade × preço − taxa`, e o lucro realizado sai dele. Taxa maior ou igual a zero e, na venda, até o valor bruto.
- A `origem` é definida pelo servidor (`MANUAL` nos endpoints atuais e no v1); o cliente não a envia.
- Só o v1 recebe `taxa` e `corretora`. O `PUT /transacoes/{id}` atual **preserva** os dois campos, em vez de zerá-los. A resposta do `/transacoes` atual ganha os campos novos (mudança aditiva), e o resumo atual passa a considerar a taxa no custo e no PNL, porque o cálculo é um só. `valorTotalCarteira` e `variacao24hCarteira`, os campos do Carteira Geral, não dependem da taxa.
- LGPD: a exportação ganha taxa, corretora e origem; a política cita a corretora.
- Testes: replays com taxa (compra, venda parcial e total), taxa maior que a venda, `PUT` atual preservando os campos, colunas no `MigracoesMysqlIT`.

**2.4b — PNL realizado e detalhe do ativo (`feat/pnl-realizado`)**, que fecha o #26
- `Moeda` passa a acumular o lucro realizado (hoje calculado e descartado no `processarTransacao`), o total comprado, o número de transações e a data da primeira compra.
- O resumo v1 ganha `pnlRealizado` e `pnlTotal` (realizado + não realizado), por ativo e no total. Ativos zerados com lucro realizado vão para uma lista `encerrados`, para o PNL total histórico não perdê-los.
- `GET /api/v1/ativos/{ticker}` → quantidade, preço médio, custo, valor atual, PNL não realizado e realizado, número de transações, primeira compra e as transações do ativo. Ticker sem histórico do usuário: 404.
- Fórmulas no `BUSINESS_RULES.md`.

**2.4c — Velas e cotação avulsa (`feat/velas`)**
- `GET /api/v1/ativos/{ticker}/velas?intervalo=&limite=` → instante de abertura, abertura, máxima, mínima, fechamento e volume, em string. Intervalos `15m`, `1h`, `4h`, `1d`, `1w` e `1M`; limite até 500 (padrão 200). Vem do `/api/v3/klines` da Binance, pelo mesmo `RestClient`, circuit breaker e coalescência; cache por ticker e intervalo, com TTL proporcional ao intervalo (30 s no `15m`, 5 min no `1d`).
- `GET /api/v1/cotacoes/{ticker}` → preço e variação 24h de qualquer ticker, pelo `CotacaoService` atual. A Nova transação precisa da cotação de um ativo que o usuário ainda não tem.
- USDT não tem par: as velas respondem 400 com mensagem clara, e a cotação devolve 1.
- Testes com `MockRestServiceServer` (formato, 400, 418/429 da Binance) e cache com `Clock`.

**2.4d — Preços diários (`feat/precos-diarios`)**
- Migration V10, `precos_diarios`: `ticker`, `data`, `fechamento` (`DECIMAL(38,18)`), único por ticker e data. É dado de mercado, não pessoal.
- Fonte: velas diárias da Binance, no dia UTC (decisão AK). Cada ticker é carregado desde a primeira transação que o usa, de qualquer usuário, em blocos de 1.000 dias. Um job às 00h10 UTC grava o fechamento de ontem de todos os tickers em uso. Idempotente.
- Dias antes da listagem do par na Binance (decisão AF): sem linha na tabela; a série usa o preço da última transação do usuário no ativo e marca o ponto como estimado.
- Testes: carga em blocos, dias faltando, `PrecosDiariosMysqlIT`.

**2.4e — Snapshots e série do gráfico de patrimônio (`feat/snapshots`)**
- Migration V11, `snapshots_patrimonio`: `usuario_id` (FK com cascade), `data`, `valor`, `custo`, `compras`, `vendas` (em USDT) e `estimado`, único por usuário e data. `compras` e `vendas` ficam prontos para o TWR da 3.1.
- Cache (decisão E): criar, editar ou excluir uma transação apaga, dentro do `executarComHistoricoBloqueado`, os snapshots a partir da menor data afetada (na edição, a menor entre a data antiga e a nova).
- Cálculo sob demanda: a leitura da série acha os dias que faltam e os calcula numa passada só pelo histórico, sob o mesmo lock do usuário, para uma escrita concorrente nunca deixar gravado um snapshot calculado antes da invalidação. Não há job diário de snapshot.
- O dia de hoje não é gravado: o último ponto é o resumo ao vivo.
- `GET /api/v1/carteira/evolucao?periodo=24H|7D|30D|1A|TUDO&moeda=USD|BRL` → pontos `{ instante, valor, custo, estimado }`. 24H e 7D são calculados com velas de 1h e o saldo de cada hora, sem gravar (decisão AJ); 30D, 1A e Tudo vêm dos snapshots. Em BRL, cada ponto usa a PTAX da sua data (regra da 2.3).
- LGPD: o snapshot é derivado e recalculável a partir das transações. Não entra na exportação, sai com a conta pelo cascade, e a política o cita.
- Testes: invalidação em criação, edição e exclusão retroativas; série com dias sem preço; usuário com ativo sem cotação; leitura e escrita concorrentes no MySQL (`SnapshotsMysqlIT`).

### 2.5 — Base do frontend (`feat/front-base`)

- Rotas com `react-router` (modo biblioteca), com as privadas exigindo sessão (decisão AM).
- Estilo com CSS Modules e os tokens do `DESIGN.md` §2 como variáveis CSS (decisão AN). Nada que injete `<style>`, porque a CSP só aceita `style-src 'self'`.
- Gráficos com `lightweight-charts` (decisão AG).
- Um módulo `formatacao` com as regras do `DESIGN.md` §3 sobre `decimal.js`: pt-BR, sinal `−` (U+2212), 4 casas abaixo de 50, quantidade sem zeros à direita, `US$` e `R$`.
- Formulários com `react-hook-form` e os schemas Zod gerados.
- Layout: cabeçalho desktop (logo, navegação, dólar com a data da PTAX, seletor BRL/USD, "Nova transação", menu da conta), barra inferior no celular, breakpoints 640 e 1024, skeletons, estados vazio e de erro, foco visível. Fora do menu até existirem (decisão I): Alocação, Alertas, Imposto de Renda, privacidade e Importar.
- BRL/USD no `localStorage` até a 3.2 levá-lo para `configuracoes_usuario`. Os valores atuais são convertidos no front, com `decimal.js` e a PTAX venda.
- Qualidade: Vitest e Testing Library; ESLint com `typescript-eslint`, `react-hooks` e `jsx-a11y`. O job `frontend` passa a rodar `lint`, `typecheck`, `test`, `build` e a conferência do cliente gerado.
- A imagem e a CSP não mudam; o `testar-stack.sh` continua conferindo.

### 2.6 — Login e cadastro (`feat/front-login`)

- Login, cadastro e sessão expirada, no sistema do design (essas telas não foram desenhadas).
- Access token só em memória, nunca em `localStorage`. Ao abrir o app, uma renovação recupera a sessão pelo cookie.
- O mutator manda o `Authorization` e o `X-CriptoVision-Sessao`. Um 401 faz uma renovação e repete a chamada uma vez; se falhar, volta ao login. A renovação é única entre abas, pela Web Locks API (decisão AB).
- 429 mostra a espera do `Retry-After`; as mensagens de erro vêm do `ProblemDetail`.
- Sair chama o encerramento e limpa o cache do TanStack Query.
- Playwright (decisão AH): cadastro, login e visão geral contra a stack do `testar-stack.sh`, falhando em qualquer violação de CSP no console.

### 2.7 — Visão geral (`feat/front-visao-geral`)

- Patrimônio total, variação 24h (valor e %), total investido (custo das posições), PNL não realizado e PNL total histórico.
- Gráfico de evolução com 24H, 7D, 30D, 1A e Tudo (2.4e). Comparação e TWR ocultos até a 3.1.
- Dois mini gráficos de velas com as duas maiores posições, em `1d`, até a 3.2 torná-los configuráveis.
- Tabela de ativos (quantidade, preço médio, preço atual, 24h, valor, PNL, alocação). Ativo sem cotação aparece como "sem cotação", nunca como zero, e `cotacoesParciais` vira um aviso com o horário das cotações.
- Coluna lateral só com o atalho para Simulações.
- Resumo atualizado a cada 60 s com a aba visível (o TTL do cache de cotações).
- Celular em pilha, métricas em 2×2, ativos em linhas. Gráficos com `role="img"`, descrição e os dados também em tabela.

### 2.8 — Ativos (`feat/front-ativos`)

- Lista lateral (valor, % da carteira, 24h) e detalhe com preço, variação, velas de `15m` a `1M` com a linha tracejada do preço médio, grade de métricas e transações do ativo com a origem.
- Ações: Simular (abre a 2.10 com o ativo) e Comprar/vender (abre a Nova transação preenchida). Criar alerta e a coluna Diário ficam ocultos até a 3.5 e a 3.4.

### 2.9a — Nova transação (`feat/front-nova-transacao`)

- Compra ou venda; ativo com cotação (`/api/v1/cotacoes`); quantidade **ou** valor total, com o outro calculado (a quantidade derivada é arredondada a 18 casas, a escala da coluna, e a tela mostra o que será gravado); preço unitário preenchido e editável; taxa; data e hora no fuso do navegador, enviadas com o offset; corretora.
- Prévia: total, quantidade e novo preço médio (compra) ou lucro realizado (venda), com as funções da 2.10.
- Erros do backend com a mensagem do servidor: saldo insuficiente na data (400) e histórico quebrado por uma transação posterior (409).
- Tela cheia no celular e diálogo acessível no desktop. Diário e Importar ocultos.

### 2.9b — Transações (`feat/front-transacoes`)

- Lista geral paginada, com filtros por ativo, tipo e período. Editar (o mesmo formulário) e excluir com confirmação, mostrando o 409 quando a mudança quebraria o histórico.
- Como ficou: filtros e página na URL (o `?ativo=` do "Ver em Transações"), período com os dois dias inclusivos no fuso do navegador, edição em `/transacoes/{id}/editar` num diálogo sobre a lista, com o saldo da venda sem a transação editada, e a prévia da edição sem o efeito no preço médio (decisão AX). Regras em BUSINESS_RULES §22.7.

### 2.10 — Simulações (`feat/front-simulacoes`)

- Três modos com cálculo instantâneo: preço-alvo (atalhos de −20% a +100%, régua com médio, hoje e alvo), nova compra e venda parcial (5% a 100%).
- Casos compartilhados (decisão F): `contratos/simulacoes/*.json`, com entradas e saídas em string, rodados pelo JUnit (`CasosSimulacaoCompartilhadosTest`) no backend e pelo Vitest no front. Os casos de `frontend/src/calculos/posicao.test.ts` (2.9a, hoje escritos no próprio teste) mudam para lá, para uma mudança no backend quebrar o teste do front. O backend ganha o preço-alvo como função pura, conferida pelos mesmos casos; os simuladores atuais entram nos casos como estão.
- As simulações partem do `custoTotal` exato do resumo v1, e não do preço médio arredondado, para dar o mesmo resultado do backend.
- Aviso de que não considera taxas nem impostos. "Criar alerta neste preço", "Salvar cenário" e o valor que entra no IR do mês ficam ocultos.
- Como ficou: o ativo e o modo na URL (`/simulacoes?ativo=BTC&modo=nova-compra`, o mesmo `?ativo=` do "Simular" da tela do ativo), só as posições abertas e sem o USDT, os campos guardados por ativo, os valores em dólar com o destaque também em reais (decisão AZ), a distância do preço da compra até o novo médio no lugar do "PNL logo após" (decisão AY) e a venda parcial na cotação de hoje, com a quantidade da fatia cortada para baixo nas 18 casas (como na decisão AW). Os casos compartilhados são 32, em quatro arquivos (compra e venda do replay, nova compra e preço-alvo), 6 deles de erro. No backend, o preço-alvo virou `CarteiraService.simularPrecoAlvo`, usada pelo `GET /carteira/simulador/venda` sem mudar a resposta. No front, `calculos/aritmetica.ts` reproduz a divisão do `BigDecimal` com escala sem arredondar duas vezes. Regras em BUSINESS_RULES §22.8 e §24.1.

### Fora da etapa 2

Comparação e TWR (3.1), modo privacidade e Configurações (3.2), alocação (3.3), diário e voz (3.4), alertas (3.5), meta, IR, importação, push, sessões ativas e 2FA.

## Decisões em aberto

De A a K, respondidas pelo autor em 2026-11-28; de V a Z e de L a N, em 2026-12-02. De O a U, a resposta vem na etapa indicada. De AA a AN, surgiram no plano detalhado da etapa 2 e foram aceitas em 2026-12-02 (AM e AN registram as mudanças da 2.5 em relação ao combinado). AO e AP foram tomadas na 2.5, e AQ e AR na 2.6, seguindo a recomendação; o autor aceitou AQ e AR na revisão do PR, em 2026-12-03. AS e AT foram tomadas na 2.8, seguindo a recomendação. AU, AV e AW foram tomadas na 2.9a, seguindo a recomendação, e o autor as aceitou na revisão do PR, em 2026-12-04. AX foi tomada na 2.9b, seguindo a recomendação, e o autor a aceitou em 2026-12-04. AY e AZ foram tomadas na 2.10, seguindo a recomendação, e o autor as aceitou em 2026-12-04.

| # | Quando | Decisão ou conflito | Recomendação | Resposta |
|---|---|---|---|---|
| **A** | Até a 1 | Dinheiro como string muda os endpoints atuais, que devolvem número | Criar `/api/v1` para o front e deixar os endpoints atuais intactos | Aceita |
| **B** | Até a 1 | Um access token curto quebraria o contrato do `/auth/login` | Manter o login atual (2h) e criar `/api/v1/sessao`, com access token de 10 min e refresh rotativo. Reverte a decisão do #9 de não ter refresh token | Aceita |
| **C** | Até a 1 | `/transacoes` seria rota da API e tela do front | Dois domínios: `DOMINIO` (API, sem mudança) e `DOMINIO_APP` (front, com `/api` repassado pelo Caddy, na mesma origem) | Aceita |
| **D** | Até a 1 | O gráfico de patrimônio é da etapa 2, mas os snapshots são da 3.1 | Antecipar os preços diários e os snapshots para a 2.4; a comparação fica na 3.1 | Aceita |
| **E** | Até a 1 | Snapshot gravado conflita com "o histórico é a fonte da verdade", pois transações podem ser retroativas | Tratar o snapshot como cache: recalcular a partir da data alterada | Aceita |
| **F** | Até a 1 | Simulação instantânea no front, com o backend como fonte da verdade | Calcular com `decimal.js` e rodar os mesmos casos de teste em JSON no JUnit e no Vitest | Aceita |
| **G** | Até a 1 | O design tem taxa por transação (#26), fora das etapas | Antecipar para a 2.4: muda custo, PNL e TWR, e depois custaria mais | Aceita |
| **H** | Até a 1 | O design tem corretora e origem, fora das etapas | Incluir na 2.4 como texto opcional | **Aceita com ajuste:** origem como enum (`MANUAL`, `IMPORTACAO_CSV`, `API`); só a corretora é texto opcional |
| **I** | Até a 1 | O design tem meta, IR, Importar, Salvar cenário e push, fora das etapas | Ocultar até existirem | Aceita |
| **J** | Até a 1 | Lista de Transações e Configurações não estão nas etapas | Transações na etapa 2; Configurações na 3.2 | Aceita |
| **K** | Até a 1 | Onde ficam `backup/` e `scripts/` no monorepo | Na raiz. Fixar o nome do projeto no Compose, para o volume do MySQL não mudar | **Aceita com ajuste:** antes de mover qualquer coisa para o monorepo, fazer um backup do MySQL e confirmar que ele restaura |
| **L** | 2 | Gerador do cliente TypeScript | Orval: gera hooks do TanStack Query e schemas Zod; o openapi-typescript só gera tipos | Aceita (Orval) |
| **M** | 2 | Proteção CSRF do refresh | `SameSite=Strict`, conferência de `Origin` e header próprio | Aceita |
| **N** | 2 | Fonte do câmbio | PTAX, que é oficial, mas não é tempo real. A variação compara com o dia útil anterior | **Aceita com ajuste:** como não é tempo real, a interface sempre mostra a data da cotação (ex.: "PTAX de 02/12") |
| **O** | 3.1 | Fórmula do TWR | Por dia: `(valor final + vendas) ÷ (valor inicial + compras) − 1`, encadeado. Compras contam no início do dia e vendas no fim | Pendente |
| **P** | 3.1 | Hoje comprar BTC não debita o saldo de USDT, então toda compra conta como aporte | Manter e documentar | Pendente para a 3.1. A limitação fica registrada no ROADMAP (#32) |
| **Q** | 3.1 | Moeda da comparação | Sempre BRL, com a PTAX de cada dia. No período de 24H, CDI e Ibovespa não têm dado horário: mostrar o último dia útil | Pendente |
| **R** | 3.1 | Fonte do Ibovespa | Comparar custo, limites e confiabilidade (brapi.dev, Yahoo Finance etc.) e trazer a recomendação antes de integrar | Pendente |
| **S** | 3.3 | Distribuição no modo "só aporte" | Proporcional ao que falta em cada ativo, como no protótipo | Pendente |
| **T** | 3.5 | A conta não tem e-mail | Pedir só ao ativar o canal, com verificação | Pendente |
| **U** | 3.5 | Limite e frequência dos alertas | 20 alertas por usuário, avaliados a cada minuto | Pendente |
| **V** | 1 | Onde guardar o backup da etapa 1.0 | Em `Desktop\projetos\backups`, cifrado com gpg, com uma senha aleatória num arquivo ao lado, que o autor move para o gerenciador de senhas | Aceita |
| **W** | 1 | Servidor do frontend | Caddy, que já é usado, em vez de nginx | Aceita |
| **X** | 1 | Gerenciador de pacotes do frontend | npm, com lockfile e `npm ci` | Aceita |
| **Y** | 1 | `DOMINIO_APP` em produção | Obrigatório, como o `DOMINIO`: sem ele, o Caddy não sobe e explica o motivo | Aceita |
| **Z** | 1 | CI por pasta alterada | Rodar tudo sempre | Aceita |
| **AA** | 2 | Simulações no `/api/v1` | Sem endpoints novos: o front calcula com `decimal.js`, e o backend tem as mesmas funções, conferidas pelos casos compartilhados. Os simuladores atuais continuam como estão | Aceita |
| **AB** | 2 | Duas abas renovando a sessão ao mesmo tempo disparariam a detecção de reuso | Serializar a renovação no front com a Web Locks API; o servidor não tem janela de tolerância | Aceita |
| **AC** | 2 | Validade do refresh | 7 dias, renovada a cada uso, com no máximo 30 dias por família. Depois disso, login | Aceita |
| **AD** | 2 | Qual PTAX exibir | Venda. A compra fica gravada para o IR | Aceita |
| **AE** | 2 | Moeda da taxa | USDT, como o preço. Taxa cobrada em cripto (ex.: BNB) fica para a importação; até lá, o usuário converte ou lança a quantidade líquida | Aceita |
| **AF** | 2 | Dias sem preço na Binance (antes da listagem do par) | Usar o preço da última transação do usuário naquele ativo, com o ponto marcado como estimado. Nunca zero | Aceita |
| **AG** | 2 | Biblioteca de gráficos | `lightweight-charts` (TradingView, Apache 2.0, canvas, velas e linha de preço com etiqueta). A licença pede atribuição à TradingView, e a CSP estrita é conferida no PR. Alternativa: SVG próprio com `d3-scale`, com mais trabalho e controle total | Aceita |
| **AH** | 2 | Teste ponta a ponta | Playwright a partir da 2.6, com um fluxo só (cadastro, login, visão geral), contra a stack do `testar-stack.sh`, falhando em violação de CSP | Aceita |
| **AI** | 2 | Dinheiro na entrada do v1 | Só string: número em JSON é 400, para o contrato ter uma forma só | Aceita |
| **AJ** | 2 | 24H e 7D no gráfico de patrimônio | Calculados na hora com velas de 1h e o saldo de cada hora, sem gravar; de 30D em diante, pelos snapshots | Aceita |
| **AK** | 2 | Dia dos preços diários e dos snapshots | Dia UTC, o mesmo da vela diária da Binance (fecha às 21h de Brasília) | Aceita |
| **AL** | 2 | Onde ficam o OpenAPI e o cliente gerado | `contratos/openapi-v1.json` e `frontend/src/api/gerado/`, versionados, com o CI falhando se algum estiver desatualizado | Aceita |
| **AM** | 2.5 | Roteador do front: o combinado era o TanStack Router | `react-router` (modo biblioteca). Motivo: o app tem poucas rotas e os dados vêm dos hooks do TanStack Query gerados pelo Orval, então os loaders e as rotas tipadas do TanStack Router acrescentariam pouco; o `react-router` é estável, muito documentado e uma dependência a menos para acompanhar | Aceita |
| **AN** | 2.5 | Estilo do front: o combinado era Tailwind + shadcn/ui | CSS Modules com os tokens do `DESIGN.md` como variáveis CSS. Motivos: (1) a CSP do front só aceita `style-src 'self'`, e partes do Radix, base do shadcn/ui, injetam `<style>` em tempo de execução (ex.: o `react-remove-scroll` do Dialog), que a CSP bloqueia; liberar `'unsafe-inline'` enfraqueceria a CSP; (2) o design "terminal gelo" tem tokens e visual próprios, e o visual padrão do shadcn/ui seria reescrito quase inteiro; (3) o Tailwind duplicaria o sistema de tokens. Diálogos usam o `<dialog>` nativo com `showModal()`, que já cuida do foco e da camada superior | Aceita |
| **AO** | 2.5 | O front estava no TypeScript 7, e o `typescript-eslint` (exigido na 2.5) só aceita até o 6.0 | TypeScript 6.0 no front, que tem o mesmo sistema de tipos; o 7 só deixa a checagem mais rápida, o que não faz diferença num projeto deste tamanho. Voltar ao 7 quando o `typescript-eslint` estável aceitá-lo (hoje só o canary, a partir do 7.1). Alternativa: duas versões do TypeScript lado a lado, com mais configuração para manter | Tomada na 2.5, segue a recomendação |
| **AP** | 2.5 | O `eslint-plugin-jsx-a11y` declara só o ESLint até o 9, que já está sem suporte | ESLint 10, com um `overrides` no `package.json` liberando o jsx-a11y. O código do plugin não usa nada que o 10 removeu, e o lint roda limpo. Tirar o `overrides` quando o plugin declarar o 10. Alternativa: ficar no ESLint 9, sem correções de segurança | Tomada na 2.5, segue a recomendação |
| **AQ** | 2.6 | A resposta da sessão não traz o login, e o frontend, que recupera a sessão pelo cookie ao abrir, não saberia quem está conectado para mostrar no menu da conta | Devolver o `login` normalizado no `POST /api/v1/sessao` e na renovação: um campo novo no contrato v1, que o Carteira Geral não usa. Alternativa: ler o `sub` do JWT no front, o que prenderia o front ao formato interno do token | Aceita |
| **AR** | 2.6 | Sair numa aba deixava as outras abas do mesmo navegador com o token de acesso na memória (até 10 minutos) e os dados na tela | Avisar as outras abas pelo `BroadcastChannel` (sem token na mensagem): sair numa aba sai em todas, e entrar numa aba faz as outras pegarem a sessão nova, inclusive de outra conta. Alternativa: cada aba descobrir sozinha na próxima renovação | Aceita |
| **AS** | 2.8 | Em reais, as transações do ativo seriam convertidas pela PTAX de hoje, como os valores atuais | Mostrar as transações sempre em dólar (USDT), como foram registradas, com um aviso: convertê-las pela PTAX de hoje daria um valor em reais que ninguém pagou. A conversão pela PTAX da data de cada transação pode vir depois, se fizer falta | Tomada na 2.8, segue a recomendação |
| **AT** | 2.8 | O design abre o gráfico do ativo nas velas de 4 horas | Abrir nas velas diárias (90 dias), as mesmas da Visão geral, que mostram melhor o preço contra o preço médio de quem investe a prazo. O intervalo escolhido fica na URL | Tomada na 2.8, segue a recomendação |
| **AU** | 2.9a | Como ler os números digitados: em pt-BR a vírgula separa as casas e o ponto, os milhares, mas quem copia um preço da Binance cola com ponto decimal | Vírgula ou ponto como separador decimal, um só por número, sem separador de milhar: `68.420` é 68,42, e `68.420,50` é recusado com uma mensagem, nunca adivinhado. O preço vem preenchido pela cotação e a prévia mostra o total, para a pessoa conferir. Alternativa: só a vírgula, recusando o ponto (mais seguro contra o engano do milhar, mas recusa todo preço colado da Binance) | Aceita |
| **AV** | 2.9a | O campo de data abre com a hora atual, até o minuto. Enviada assim, uma transação registrada logo depois de outra no mesmo minuto ficaria antes dela no histórico (a anterior tem os segundos do servidor), e uma venda logo depois da compra seria recusada por falta de saldo | Sem mudar o campo, a data não vai para a API, e vale o momento do registro, com os segundos do servidor; o campo avisa "Sem mudar, vale a hora do registro". Mudada, ela vai com o deslocamento do fuso. A prévia usa a posição de hoje e, para uma data anterior à última transação do ativo, explica que o efeito depende do histórico, em vez de mostrar um número que o replay mudaria | Aceita |
| **AW** | 2.9a | O plano dizia que a quantidade tirada do valor total seria "arredondada a 18 casas" | Cortar para baixo (`ROUND_DOWN`): arredondar para cima poderia passar do valor digitado e, numa venda de tudo pelo valor, do saldo, e o backend recusaria por 10⁻¹⁸. A prévia mostra a quantidade inteira que será gravada | Aceita |
| **AX** | 2.9b | Na edição, a prévia da 2.9a (novo preço médio ou lucro realizado) partiria da posição de hoje, que já inclui a transação editada, e daria um número errado | Mostrar só o total, a quantidade e a taxa, e dizer que o efeito aparece na tela do ativo depois de salvar. Calcular o efeito exigiria refazer no front o histórico do ativo com a mudança, que é cálculo financeiro novo (Opus, PR sensível); se fizer falta, entra depois da 2.10, com os casos compartilhados da decisão F | Aceita |
| **AY** | 2.10 | O design mostra o "PNL logo após" a nova compra, que o backend não calcula. Com a compra na cotação de hoje, ele é igual ao PNL de hoje (comprar pelo preço de mercado não muda o lucro), então não diz nada novo | Mostrar a distância do preço da compra até o novo preço médio ("Do preço da compra ao novo médio", a `valorizacaoNecessaria` do simulador de DCA, já testada no backend e nos casos compartilhados): quanto o preço precisa subir, a partir do preço pago, para a posição ficar no zero a zero. Alternativa: calcular o PNL depois da compra no front, uma conta nova, fora dos casos do backend | Aceita |
| **AZ** | 2.10 | Com BRL no cabeçalho, a tela converteria pela PTAX de hoje os preços digitados e os resultados | Digitar e mostrar em dólar, como as cotações e as transações (decisão AS), qualquer que seja a moeda do cabeçalho, com o resultado em destaque do preço-alvo e da venda parcial também em reais, pela PTAX de venda do boletim mais recente. Converter os campos obrigaria a pensar o preço-alvo em reais, que a Binance não usa, e misturaria duas taxas no mesmo cálculo | Aceita |

O link do canvas no topo do `docs/design/DESIGN.md` pode ir para o repositório (confirmado pelo autor).
