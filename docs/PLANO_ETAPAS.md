# Plano das etapas: produto usável antes da Fase 4

**Situação em 2026-12-02:** correção prévia e etapa 0 mergeadas (#35, #36, #37). Etapa 1 aprovada inteira, com as decisões V a Z aceitas e merge autorizado com CI verde: 1.0 feita (backup cifrado em `Desktop\projetos\backups`, restauração conferida), 1.1 mergeada (#38), 1.2 mergeada (#39). Etapa 1 concluída. Depois dela: stack local recriada com as migrations V4 e V5 aplicadas nos dados reais e o frontend em `localhost:5173`; volumes e pastas de testes antigos apagados; histórico do Git varrido com o gitleaks (nenhum token nem chave de API; uma credencial local antiga, já fora do código, fica para o autor trocar). Próximo: plano detalhado da etapa 2, com as decisões L, M e N. Decisões de A a K respondidas (H e K com ajustes). De L a U, o autor responde na etapa de cada uma.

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
| 2.4 | `feat/api-ativos` | Velas, detalhe do ativo, PNL realizado |
| 2.5 | `feat/front-base` | Stack, tokens, layout e CI |
| 2.6 | `feat/front-login` | Login e cadastro |
| 2.7 | `feat/front-visao-geral` | Visão geral |
| 2.8 | `feat/front-ativos` | Ativos |
| 2.9 | `feat/front-nova-transacao` | Nova transação, com data e hora editáveis |
| 2.10 | `feat/front-simulacoes` | Preço-alvo, nova compra, venda parcial |
| 3.1 | `feat/comparacao` | TWR, CDI, Ibovespa e BTC, sobre os snapshots da 2.4 |
| 3.2 | `feat/privacidade` | Modo privacidade |
| 3.3 | `feat/alocacao` | Alvos e rebalanceamento |
| 3.4 | `feat/diario` | Nota e voz |
| 3.5 | `feat/alertas` | Alertas, e-mail e Telegram |
| 3.6 | `docs/politica-terceiros` | Revisão final da política de privacidade |
| 4 | | Fase 4 atual do ROADMAP |

Com as decisões D, G, H e J, a 2.4 também recebe os preços diários, os snapshots, a taxa, a corretora e a origem. Por ser muito para um PR só, ela será dividida no plano detalhado da etapa 2, que também inclui a tela de Transações.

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
| 2.2 Sessão | `sessoes_refresh`: usuário, hash do token, família, criação, expiração, revogação |
| 2.3 Câmbio | `cambio_ptax`: data (única), compra, venda |
| 2.4 Ativos | Nenhuma para as velas (cache) e o PNL realizado (sai do histórico) |
| 2.4 (decisões D, G e H) | `precos_diarios` e `snapshots_patrimonio`, antecipadas da 3.1; colunas `taxa`, `corretora` (texto opcional) e `origem` (enum) em `transacoes` |
| 3.1 Comparação | `indices_diarios` (índice, data, valor). Da 2.4: `precos_diarios` (ticker, data, fechamento) e `snapshots_patrimonio` (usuário, data, valor, custo, compras, vendas) |
| 3.2 Privacidade | `configuracoes_usuario`: modo privacidade, moeda, tolerância, mini gráficos |
| 3.3 Alocação | `alocacoes_alvo`: usuário, ticker, percentual (único por usuário e ticker) |
| 3.4 Diário | Colunas `nota` (até 2.000 caracteres) e `nota_por_voz` em `transacoes` |
| 3.5 Alertas | `alertas`, `alertas_canais`, `canais_usuario` (e-mail ou chat do Telegram, verificado), `alertas_disparos` (chave única, para a idempotência) |

## Decisões em aberto

De A a K, respondidas pelo autor em 2026-11-28; de V a Z, em 2026-12-02. De L a U, a resposta vem na etapa indicada.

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
| **L** | 2 | Gerador do cliente TypeScript | Orval: gera hooks do TanStack Query e schemas Zod; o openapi-typescript só gera tipos | Pendente |
| **M** | 2 | Proteção CSRF do refresh | `SameSite=Strict`, conferência de `Origin` e header próprio | Pendente |
| **N** | 2 | Fonte do câmbio | PTAX, que é oficial, mas não é tempo real. A variação compara com o dia útil anterior | Pendente |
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

O link do canvas no topo do `docs/design/DESIGN.md` pode ir para o repositório (confirmado pelo autor).
