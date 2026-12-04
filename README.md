# 🚀 CriptoVision API - Gerenciador de Investimentos

<p align="left"> 
  <img src="https://img.shields.io/badge/Java-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white" alt="Java"> 
  <img src="https://img.shields.io/badge/Spring_Boot-6DB33F?style=for-the-badge&logo=spring&logoColor=white" alt="Spring Boot"> 
  <img src="https://img.shields.io/badge/SQL-4479A1?style=for-the-badge&logo=mysql&logoColor=white" alt="SQL"> 
  <img src="https://img.shields.io/badge/API_Binance-F3BA2F?style=for-the-badge&logo=binance&logoColor=white" alt="Binance API">
  <img src="https://img.shields.io/badge/Swagger-85EA2D?style=for-the-badge&logo=swagger&logoColor=black" alt="Swagger">
  <img src="https://img.shields.io/badge/Status-Em%20Evolu%C3%A7%C3%A3o-green?style=for-the-badge" alt="Status"> 
</p>

O **CriptoVision API** é uma solução Back-End robusta desenvolvida em **Java + Spring Boot** para investidores que desejam centralizar e automatizar a gestão de seus ativos digitais. O sistema rastreia rentabilidade, calcula métricas financeiras com precisão absoluta e fornece dados em tempo real através da integração direta com a API da Binance.

## 📖 A História do Projeto: Por que eu criei?

Como um entusiasta do mercado financeiro e investidor em criptoativos, eu precisava de uma ferramenta robusta para monitorar meu Preço Médio (PM) e meu Lucro/Prejuízo (PNL) sem depender de planilhas manuais sujeitas a erros.

Para calcular o Preço Médio das minhas criptomoedas, projetar simulações de lucros e saber meu PNL em cada uma delas, era todo um trabalho de anotação, cálculos feitos com ajuda de IAs, uma grande dor de cabeça para ter resultados sem nenhuma precisão.

Nasceu então a necessidade de criar meu próprio ecossistema. O projeto me ajudou não apenas a ter controle absoluto sobre minha carteira, mas tornou-se meu principal laboratório prático para aplicar conceitos de Ciência da Computação, estruturação de dados e padrões de Engenharia de Software no mundo real.

## 🌱 Evolução e Desafios Superados (A Jornada para a API REST)

O desenvolvimento deste sistema foi marcado por ciclos de melhoria contínua e refatorações profundas:

* **V1 (A Origem - Arquivos CSV):** Inicialmente, construí o sistema utilizando persistência local em arquivos `.csv`. Foi um excelente desafio para entender fluxos de I/O em Java, mas logo esbarrei em problemas de concorrência e manipulação estruturada.
* **V2 (O Salto SQL - JDBC Manual):** Para escalar o projeto, refatorei a camada de persistência para uma arquitetura conectada a um banco MySQL. Criei DAOs do zero para lidar com as queries e garantir a integridade das transações.
* **V3 (API REST e Padrões do Mercado - Atual):** A grande revolução do projeto. Migrei a aplicação para o ecossistema **Spring Boot**, transformando-a em uma API RESTful completa.
    * 🧮 **Precisão Financeira:** Substituição de tipos primitivos por `BigDecimal`, blindando o motor de cálculos contra imprecisões de arredondamento.
    * 🛡️ **Resiliência:** Implementação de um `@ControllerAdvice` (Global Exception Handler) para interceptar regras de negócio violadas (ex: Saldo Insuficiente) e retornar JSONs padronizados (HTTP 400).
    * 🔒 **Segurança e ORM:** Adoção do Spring Data JPA (Hibernate) para mapeamento objeto-relacional e Spring Security com JWT para proteção dos endpoints.
    * 👥 **Multiusuário:** Cadastro de contas e isolamento completo do histórico, dos cálculos e das análises de cada usuário.
    * 🗃️ **Migrations:** Schema do banco versionado com Flyway.
    * 📡 **Cotações resilientes:** Cache, consulta em lote e fallback para que uma instabilidade da Binance não derrube a carteira.

## 🚀 Funcionalidades Principais

* **👤 Contas e Autenticação:** Cadastro de usuários com senha criptografada (BCrypt) e login que devolve um token JWT válido por 2 horas, com limite de tentativas por IP e por login contra ataques de força bruta. O frontend usa uma sessão própria: um token de acesso de 10 minutos e um token de renovação num cookie `HttpOnly`, trocado a cada uso, que encerra a sessão inteira se um token antigo for reapresentado (sinal de cookie copiado).
* **🧾 Histórico de Transações:** Cadastro, consulta, edição e exclusão de compras e vendas. Edições e exclusões que deixariam o histórico inconsistente (ex: uma venda sem saldo) são bloqueadas.
* **📈 Cotações da Binance:** Preço e variação de 24 horas consultados em lote, com timeout, cache de 60 segundos e uso da última cotação conhecida (até 15 minutos) quando a Binance está fora do ar. Um circuit breaker faz a API responder na hora quando a Binance falha seguidamente, e requisições simultâneas do mesmo ativo dividem uma única consulta.
* **📊 Resumo da Carteira:** Saldo, preço médio, valor atual, PNL e variação de 24 horas por ativo e da carteira inteira, em USD (pares com USDT). Ativos sem cotação continuam aparecendo, e a resposta indica quando os dados são parciais.
* **🖥️ Frontend:** Aplicativo web em React (etapa 2 do plano). Já tem o login, o cadastro e a Visão geral: patrimônio, variação de 24 horas, total investido e PNL, gráfico de evolução do patrimônio de 24 horas até o histórico inteiro, velas diárias das duas maiores posições e a tabela de ativos, em reais ou dólares, atualizada a cada minuto. E a tela de Ativos: a lista das posições e, para cada ativo, o preço, as velas de 15 minutos a 1 mês com a linha do seu preço médio, as métricas e as transações dele. A Nova transação registra compras e vendas com a prévia do novo preço médio ou do lucro realizado, e a tela de Transações lista o histórico inteiro, com filtros por ativo, tipo e período, edição e exclusão. As Simulações testam cenários sobre as posições abertas, com o cálculo na hora: o resultado se o ativo chegar a um preço, o novo preço médio depois de uma compra e o lucro de vender uma parte da posição, com as mesmas contas do backend.
* **💰 Simuladores:** Impacto de um novo aporte (DCA) no preço médio e no *break-even*, e resultado de vender a posição a um preço-alvo.
* **📖 Documentação Interativa:** Interface gerada com **Swagger/OpenAPI** para testar as rotas da API.
* **🔐 Privacidade (LGPD):** O usuário exporta todos os seus dados num arquivo JSON (inclusive os registros das sessões) e exclui a conta com todas as transações e sessões. A política de privacidade, ainda em rascunho, está em [`docs/POLITICA_DE_PRIVACIDADE.md`](docs/POLITICA_DE_PRIVACIDADE.md).
* **🔄 Normalização de Tickers:** Nomes comuns (ex: "Bitcoin") são convertidos para o ticker oficial ("BTC").
* **⚠️ Erros Padronizados:** Todas as respostas de erro seguem o formato Problem Details (RFC 7807), com o ID da requisição (`requestId`), que também está no cabeçalho `X-Request-Id` e nos logs.
* **🩺 Observabilidade:** Health check público em `/saude`, health completo e métricas (Prometheus) numa porta de gerenciamento privada, e logs em JSON com o ID de cada requisição.

## 🛠️ Tecnologias e Stack

* **Linguagem:** Java 25
* **Framework Principal:** Spring Boot 4 (Web MVC, `RestClient`, Validation)
* **Persistência:** Spring Data JPA / Hibernate
* **Banco de Dados:** MySQL 8, com migrations do Flyway
* **Segurança:** Spring Security com JWT (stateless)
* **Cotações:** Binance Public API (`data-api.binance.vision`)
* **Documentação:** Springdoc OpenAPI (Swagger)
* **Infraestrutura:** Docker e Docker Compose
* **Qualidade:** Testes de unidade, de persistência (H2), de integração HTTP (MockMvc) e de integração com MySQL real (Testcontainers), executados no GitHub Actions

## 🔌 Endpoints

| Método | Rota | Descrição |
| --- | --- | --- |
| `POST` | `/auth/register` | Cria uma conta |
| `POST` | `/auth/login` | Retorna o token JWT |
| `POST` | `/auth/logout` | Encerra as sessões em todos os dispositivos |
| `PUT` | `/auth/senha` | Troca a senha e revoga os tokens antigos |
| `GET` | `/transacoes` | Lista as transações do usuário |
| `POST` | `/transacoes` | Registra uma compra ou venda |
| `GET` | `/transacoes/{id}` | Busca uma transação |
| `PUT` | `/transacoes/{id}` | Altera uma transação |
| `DELETE` | `/transacoes/{id}` | Exclui uma transação |
| `GET` | `/carteira/resumo` | Resumo da carteira com cotações atuais |
| `GET` | `/carteira/total` | Custo das posições abertas, total aportado e total recebido em vendas (USDT) |
| `GET` | `/carteira/simulador/dca` | Simulação de aporte |
| `GET` | `/carteira/simulador/venda` | Simulação de venda a um preço-alvo |
| `GET` | `/analise/aportes-por-moeda` | Total comprado por ativo |
| `GET` | `/conta/exportacao` | Exporta todos os dados do usuário (conta e transações) num arquivo JSON |
| `POST` | `/conta/exclusao` | Exclui a conta e todas as transações, confirmando a senha atual |
| `GET` | `/saude` | Health check público: `{"status":"UP"}` ou `DOWN` (503), sem detalhes |

Com exceção de `/auth/register`, `/auth/login`, `/saude`, das rotas de cadastro e sessão do `/api/v1` (abaixo) e do Swagger, todas as rotas exigem o cabeçalho `Authorization: Bearer <token>`.

### API v1 (frontend novo)

O frontend novo usa o `/api/v1`, ao lado das rotas acima, que não mudam. Os cálculos são os mesmos, mas todo valor financeiro trafega como texto decimal (`"0.015"`), as datas vêm em UTC com `Z` e a listagem de transações é paginada.

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/api/v1/carteira/resumo` | Resumo com cotações atuais, com o custo exato de cada posição, o PNL realizado e total, e os ativos já vendidos por inteiro (`encerrados`) |
| `GET` | `/api/v1/ativos/{ticker}` | Detalhe de um ativo: posição, preço médio, custo, total comprado, PNL realizado e não realizado, número de transações, primeira compra e as transações dele (`404` sem histórico) |
| `GET` | `/api/v1/carteira/totais` | Custo das posições, total aportado e total recebido em vendas |
| `GET` | `/api/v1/carteira/evolucao?periodo=&moeda=` | Série do gráfico de patrimônio (valor e custo): por hora em `24H` e `7D`, por dia UTC em `30D`, `1A` e `TUDO`, terminando no ponto de agora. Em `USD` (USDT) ou `BRL` (PTAX de cada data). Ativo sem preço entra pelo preço da última transação, com o ponto marcado como estimado |
| `GET` | `/api/v1/transacoes` | Página do histórico, com filtros por ticker, tipo e período |
| `POST` | `/api/v1/transacoes` | Registra uma compra ou venda, com taxa (em USDT) e corretora opcionais. A origem (`MANUAL`) é definida pelo servidor |
| `GET` | `/api/v1/transacoes/{id}` | Busca uma transação |
| `PUT` | `/api/v1/transacoes/{id}` | Altera uma transação |
| `DELETE` | `/api/v1/transacoes/{id}` | Exclui uma transação |
| `POST` | `/api/v1/contas` | Cria uma conta, sem abrir a sessão |
| `POST` | `/api/v1/sessao` | Login do frontend: token de acesso de 10 minutos no corpo e o de renovação no cookie |
| `POST` | `/api/v1/sessao/renovacao` | Troca o cookie por um novo e devolve um token de acesso novo |
| `POST` | `/api/v1/sessao/encerramento` | Logout deste dispositivo: encerra a sessão e apaga o cookie |
| `GET` | `/api/v1/ativos/{ticker}/velas?intervalo=&limite=` | Velas do par com USDT na Binance, para o gráfico (`15m`, `1h`, `4h`, `1d`, `1w` ou `1M`; até 500, padrão 200), com cache por intervalo |
| `GET` | `/api/v1/cotacoes/{ticker}` | Cotação atual de qualquer ativo (preço e variação de 24 horas). O USDT vale 1 |
| `GET` | `/api/v1/cambio/usd-brl` | Dólar pela PTAX de fechamento do Banco Central (venda, compra, variação e a data do boletim). Não é tempo real |

A renovação e o encerramento exigem o cabeçalho `Origin` do app e `X-CriptoVision-Sessao: 1` (proteção contra CSRF). O cookie `__Secure-cv_refresh` é `HttpOnly`, `Secure`, `SameSite=Strict` e só vai para `/api/v1/sessao`. As regras estão em [`docs/BUSINESS_RULES.md`](docs/BUSINESS_RULES.md) ("Sessão do frontend").

O contrato fica versionado em `contratos/openapi-v1.json`, e o cliente TypeScript é gerado dele pelo Orval em `frontend/src/api/gerado/`. Se mudar o `/api/v1` de propósito, atualize os dois e versione o resultado (o CI falha se algum estiver desatualizado):

```bash
cd backend && ./mvnw test -Dtest=ContratoOpenApiV1Test -Dcontrato.atualizar=true
cd ../frontend && npm run gerar:api
```

As simulações da tela de Simulações são calculadas no frontend, sem chamar a API, com as mesmas contas do backend. Os casos de teste delas ficam em `contratos/simulacoes/*.json` e rodam nos dois lados (`CasosSimulacaoCompartilhadosTest` no backend e `casos-compartilhados.test.ts` no frontend). Quem muda uma conta muda o arquivo, e os dois testes precisam passar.

Mais detalhes em [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) e [`docs/BUSINESS_RULES.md`](docs/BUSINESS_RULES.md).

## 📋 Como Executar e Testar

O repositório é um monorepo:

| Pasta | Conteúdo |
|---|---|
| `backend/` | A API Spring Boot (Maven, `Dockerfile` da API) |
| `frontend/` | O aplicativo web: Vite, React e TypeScript (npm, `Dockerfile` do frontend) |
| `backup/` | Serviço de backup do MySQL |
| `scripts/` | Teste de fumaça da stack do Compose |
| `docs/` | Arquitetura, regras de negócio, roadmap e design |

O `docker-compose.yml`, o `Caddyfile` e o `.env` ficam na raiz, e os comandos do Compose rodam nela. Os comandos do Maven rodam dentro de `backend/`, e os do npm, dentro de `frontend/`.

### Variáveis de ambiente

A aplicação lê as credenciais de variáveis de ambiente. O arquivo [`.env.example`](.env.example) serve de modelo:

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `DB_USER` / `DB_PASSWORD` | Sim | Credenciais do MySQL |
| `JWT_SECRET` | Sim | Segredo para assinar os tokens, com ao menos 32 bytes (gere com `openssl rand -base64 48`). A aplicação não sobe com um segredo menor nem com o valor de exemplo |
| `MYSQL_ROOT_PASSWORD` | Só no Docker | Senha do root do container MySQL |
| `CORS_ALLOWED_ORIGINS` | Em produção | Origens do frontend autorizadas pelo CORS, separadas por vírgula (padrão: `http://localhost:5173,http://localhost:5174`) |
| `SESSAO_ORIGENS` | Não | Origens do app que podem renovar e encerrar a sessão, separadas por vírgula (padrão: `http://localhost:5173`). No Compose, vem de `DOMINIO_APP` (`https://DOMINIO_APP`), sem precisar entrar no `.env` |
| `SESSAO_COOKIE_SEGURO` | Não | `false` tira o `Secure` do cookie da sessão, só para um navegador que não aceite cookie seguro em `http://localhost` (Chrome e Firefox aceitam). A API não sobe assim atrás de um proxy (padrão: `true`) |
| `DOMINIO` | Em produção | Domínio público da API, para o qual o Caddy emite o certificado HTTPS (perfil `producao`) |
| `DOMINIO_APP` | Em produção | Domínio público do frontend, com `/api` repassado para a API na mesma origem (perfil `producao`). Sem ele, o Caddy não sobe |
| `COMPOSE_PROFILES` | Não | Use `producao` na VPS para que o Compose inclua o Caddy e o backup |
| `BACKUP_SENHA` | Em produção | Senha que cifra os backups do MySQL (ao menos 20 caracteres). Guarde uma cópia fora do servidor |
| `BACKUP_S3_*` | Recomendado | Bucket S3 para a cópia dos backups fora do servidor (veja [Backups do banco](#backups-do-banco)) |
| `BACKUP_HORARIO`, `BACKUP_RETENCAO_DIAS`, `BACKUP_RETENCAO_REMOTA_DIAS`, `BACKUP_TESTE_SEMANAL` | Não | Horário (UTC), retenção e teste semanal dos backups |
| `BINANCE_API_BASE_URL` | Não | URL da API de mercado da Binance |
| `COTACOES_CONNECT_TIMEOUT`, `COTACOES_READ_TIMEOUT`, `COTACOES_CACHE_TTL`, `COTACOES_CACHE_MAX_STALE` | Não | Timeouts e cache das cotações |
| `COTACOES_INDIVIDUAL_PARALELISMO`, `COTACOES_INDIVIDUAL_TEMPO_MAXIMO`, `COTACOES_CIRCUIT_BREAKER_ESPERA`, `COTACOES_CIRCUIT_BREAKER_CHAMADA_LENTA` | Não | Consulta individual (padrão: 4 por vez, 5s no total) e circuit breaker da Binance (padrão: 30s aberto, chamada lenta acima de 3s) |
| `CAMBIO_BCB_BASE_URL`, `CAMBIO_CONNECT_TIMEOUT`, `CAMBIO_READ_TIMEOUT` | Não | API Olinda do Banco Central, de onde vem a PTAX, e os timeouts da consulta (padrão: 5s e 30s) |
| `PRECOS_ATUALIZAR_NA_SUBIDA` | Não | `false` não carrega os preços diários na subida da API; o agendamento das 00h10 UTC continua (padrão: `true`). Na primeira subida, a API carrega o histórico de cada ativo em uso em segundo plano |
| `CAMBIO_ATUALIZAR_NA_SUBIDA` | Não | `false` não atualiza a PTAX na subida da API; o agendamento dos dias úteis continua (padrão: `true`). Na primeira subida, a API carrega o histórico desde 2009 em segundo plano |
| `MANAGEMENT_SERVER_PORT` / `MANAGEMENT_SERVER_ADDRESS` | Não | Porta e endereço do Actuator (padrão: `8081` em `127.0.0.1`). Use `0.0.0.0` só para um Prometheus coletar as métricas de outro container |
| `JPA_SHOW_SQL` | Não | `true` manda o SQL do Hibernate para o log. Útil no ambiente local, nunca em produção (padrão: `false`) |
| `API_LIMITE_MEMORIA` | Não | Limite de memória do container da API no Compose (padrão: `1g`). O heap da JVM fica em 75% dele |

### Com Docker (desenvolvimento)

1.  Copie `.env.example` para `.env` e preencha os valores, incluindo `MYSQL_ROOT_PASSWORD`. Use em `DB_USER` um usuário diferente de `root`, pois a imagem do MySQL não aceita `root` como usuário adicional. Deixe `DOMINIO` vazio.
2.  Suba os containers. O `backend/Dockerfile` compila a API dentro do Docker, então não é preciso ter Java na máquina. O primeiro build baixa as dependências e leva alguns minutos; os seguintes reaproveitam o cache:
    ```bash
    docker compose up --build
    ```
3.  O frontend fica em `http://localhost:5173`, a API em `http://localhost:8080` e o MySQL em `localhost:3307`, sem HTTPS. As três portas só aceitam conexões da própria máquina. O frontend repassa `/api` para a API, na mesma origem. A API só sobe depois que o MySQL fica saudável, e o Flyway cria as tabelas na primeira execução. `docker compose ps` mostra os três como `healthy` quando estão prontos.

Para conferir as imagens de produção e a stack inteira de uma vez (healthcheck, usuário sem root, memória da JVM, logs em JSON, graceful shutdown e, no frontend, CSP, rotas da SPA e `/api`), rode `bash scripts/testar-stack.sh`. Ele usa um projeto isolado, com portas e senhas próprias, sem tocar na stack normal nem no `.env`, e apaga tudo no fim. Com `E2E=1`, ele roda também o teste ponta a ponta do Playwright contra essa stack (precisa de `npm ci` e `npx playwright install --with-deps chromium` em `frontend/`). O CI roda o mesmo script, com `E2E=1` e as imagens construídas antes, usando o cache do GitHub Actions (`IMAGEM_API` e `IMAGEM_FRONTEND`).

O MySQL só aceita conexões cifradas com TLS. Ao abrir o banco numa ferramenta como DBeaver ou MySQL Workbench, mantenha o SSL ativado, que costuma ser o padrão. O certificado é gerado pelo próprio MySQL, então a ferramenta não deve exigir a verificação dele.

Para produção, com HTTPS, veja [Deploy em produção](#-deploy-em-produção-vps-com-https).

### Localmente

1.  **Pré-requisitos:** JDK 25 e um MySQL rodando em `localhost:3306` com um banco chamado `criptovision`.
2.  Exporte `DB_USER`, `DB_PASSWORD` e `JWT_SECRET` no terminal (o Spring não lê o arquivo `.env` automaticamente).
3.  Na pasta `backend/`, rode:
    ```bash
    cd backend
    ./mvnw spring-boot:run
    ```
    No Windows, use `.\mvnw.cmd spring-boot:run`.

### Frontend sem Docker

Com Node 24 (`frontend/.nvmrc`) e a API rodando em `localhost:8080`:

```bash
cd frontend
npm ci
npm run dev        # http://localhost:5173, com /api repassado para a API
npm run lint       # ESLint (typescript-eslint, react-hooks e jsx-a11y)
npm run typecheck  # checagem de tipos
npm test           # testes (Vitest e Testing Library); npm run test:watch para rodar a cada mudança
npm run build      # build de produção em frontend/dist
npm run gerar:api  # gera o cliente do /api/v1 a partir de contratos/openapi-v1.json
npm run e2e        # teste ponta a ponta (Playwright); veja abaixo onde rodar
```

O Vite só sobe na porta 5173, porque a sessão só aceita a origem do app (`SESSAO_ORIGENS`, padrão `http://localhost:5173`): numa outra porta, entrar daria `403`. Se a stack do Compose estiver no ar, o container do frontend já ocupa a 5173; pare-o antes com `docker compose stop frontend`.

O teste ponta a ponta cria uma conta de teste (`e2e.<código>`) a cada execução. Por isso, rode-o pela stack descartável, `E2E=1 bash scripts/testar-stack.sh`, e não contra a stack local com os seus dados: sem `E2E_URL`, o `npm run e2e` usa `http://localhost:5173`. Ele precisa do Chromium do Playwright, instalado uma vez com `npx playwright install chromium`.

### Acessando a API

Abra a documentação do Swagger para testar os endpoints:
👉 `http://localhost:8080/swagger-ui.html`

O seletor no topo alterna entre o grupo `atual` (as rotas de sempre) e o `v1` (o contrato do frontend novo).

Crie uma conta em `/auth/register`, faça login em `/auth/login` e clique em **Authorize** para informar o token.

### Testes

```bash
cd backend
./mvnw clean test     # testes de unidade e HTTP, com H2 em memória
./mvnw clean verify   # também roda os testes de integração contra um MySQL 8 real
```

O `clean test` usa um banco H2 em memória e não acessa a Binance, então não precisa de MySQL nem de Docker.

O `clean verify` sobe um MySQL 8 em container com o Testcontainers, aplica as migrations do Flyway e roda os testes `*IT.java`. Ele precisa do Docker rodando e é o que o GitHub Actions executa.

## 🚀 Deploy em produção (VPS com HTTPS)

O `docker-compose.yml` tem um perfil `producao` que coloca o [Caddy](https://caddyserver.com) na frente da API e do frontend, em dois domínios. O Caddy emite e renova sozinho os certificados HTTPS do Let's Encrypt e redireciona HTTP para HTTPS. A API, o frontend e o MySQL continuam acessíveis só de dentro do servidor.

```text
                         ┌─ DOMINIO ────────────────▶ API ──▶ MySQL
Internet ──443 (HTTPS)──▶ Caddy                         ▲
                         └─ DOMINIO_APP ─┬─ /api/* ─────┘
                                         └─ resto ──▶ frontend
```

No `DOMINIO_APP`, o Caddy manda `/api` direto para a API, sem passar pelo container do frontend, para que os limites de tentativas vejam o IP real de cada usuário.

### O que você precisa

* Uma VPS com Linux, por exemplo Ubuntu 24.04 LTS, com pelo menos 2 GB de RAM por causa da JVM e do MySQL. O container da API fica limitado a 1 GB (`API_LIMITE_MEMORIA`).
* **Numa região que a Binance aceite.** Ela recusa consultas de alguns países, como os EUA, com HTTP `451`. Prefira uma região no Brasil ou na Europa e confira da VPS, antes do deploy, se a resposta é `200`:
    ```bash
    curl -s -o /dev/null -w "%{http_code}\n" https://data-api.binance.vision/api/v3/ping
    ```
    Com `451`, a API funciona, mas sem cotações novas: o log mostra um ERROR explicando o bloqueio.
* Um domínio. A API e o frontend ficam em subdomínios, como `api.seudominio.com.br` e `app.seudominio.com.br`.

> **⚠️ Não hospede serviços de terceiros no domínio do app.** Nem em outros subdomínios (`blog.`, `loja.`, `docs.`, um `CNAME` para uma plataforma externa) nem no domínio principal (`seudominio.com.br`, por exemplo uma página feita num construtor de sites). Qualquer site no mesmo domínio consegue gravar um cookie com o nome do cookie da sessão (`__Secure-cv_refresh`), e o navegador o envia ao app. O cookie só vale nas rotas da sessão, então não pode usar o prefixo `__Host-`, que impediria isso. O site intruso não leria a sessão de ninguém, mas poderia trocar a sessão de um usuário pela de outra conta, e o usuário passaria a registrar as transações na conta do intruso. Para blog, loja ou documentação, use outro domínio. Pelo mesmo motivo, apague os registros DNS de subdomínios que deixar de usar, para que ninguém os assuma apontando para um serviço que eles controlam.

### Passo a passo

1.  **Aponte os domínios para a VPS.** No painel de DNS do seu domínio, crie registros `A` para `api.seudominio.com.br` e `app.seudominio.com.br` com o IP público da VPS (e `AAAA`, se ela tiver IPv6). Confira com os comandos abaixo, que devem mostrar o IP da VPS. A propagação pode levar alguns minutos.
    ```bash
    dig +short api.seudominio.com.br
    dig +short app.seudominio.com.br
    ```

2.  **Prepare o servidor.** Acesse por SSH, instale o Docker com o plugin do Compose seguindo o [guia oficial](https://docs.docker.com/engine/install/ubuntu/) e libere no firewall só SSH, HTTP e HTTPS:
    ```bash
    sudo ufw allow OpenSSH
    sudo ufw allow 80/tcp
    sudo ufw allow 443
    sudo ufw enable
    ```
    A regra `443` libera TCP e UDP (o UDP é usado pelo HTTP/3). Atenção: o Docker publica portas por fora do `ufw`. Por isso o Compose prende a API, o frontend e o MySQL a `127.0.0.1`. Não troque isso por portas abertas.

3.  **Baixe o projeto e configure o `.env`.**
    ```bash
    git clone https://github.com/xandaodev/gerenciamento_investimentos_cripto.git
    cd gerenciamento_investimentos_cripto
    cp .env.example .env
    nano .env
    ```
    No `.env`:
    * `DOMINIO=api.seudominio.com.br` e `DOMINIO_APP=app.seudominio.com.br`;
    * `CORS_ALLOWED_ORIGINS` com o endereço do frontend, por exemplo `https://app.seudominio.com.br`;
    * senhas fortes em `MYSQL_ROOT_PASSWORD` e `DB_PASSWORD` e um segredo longo em `JWT_SECRET`. Para gerar valores aleatórios, use `openssl rand -base64 48`;
    * descomente `COMPOSE_PROFILES=producao`, para que os comandos do Compose incluam o Caddy.

4.  **Suba os containers.** Os builds das imagens compilam a API e o frontend dentro do Docker, então não é preciso instalar Java nem Node no servidor. Os testes não rodam nesse build, porque já rodam no GitHub Actions a cada pull request. A primeira vez leva alguns minutos:
    ```bash
    docker compose up -d --build
    ```
    A API só sobe depois que o MySQL fica saudável. `docker compose ps` deve mostrar `db`, `api` e `frontend` como `healthy`.

5.  **Confira.** Na primeira subida, o Caddy obtém o certificado em alguns segundos:
    ```bash
    docker compose logs caddy
    curl -I https://api.seudominio.com.br/swagger-ui.html
    ```
    O log do Caddy deve mostrar `certificate obtained successfully`, e a resposta do `curl` deve vir por HTTPS com o cabeçalho `Strict-Transport-Security`. O health check público também deve responder:
    ```bash
    curl https://api.seudominio.com.br/saude   # {"status":"UP"}
    ```
    E o frontend deve abrir em `https://app.seudominio.com.br`, com os cabeçalhos `Strict-Transport-Security` e `Content-Security-Policy`:
    ```bash
    curl -I https://app.seudominio.com.br
    ```

### Monitoramento

* **Disponibilidade:** cadastre `https://<DOMINIO>/saude` num monitor externo gratuito (UptimeRobot, Better Stack etc.) para ser avisado quando a API ou o banco caírem. Ele responde `503` quando o banco não responde.
* **Métricas:** ficam na porta de gerenciamento, que não sai do container. Para consultá-las na VPS:
    ```bash
    docker compose exec api wget -qO- http://127.0.0.1:8081/actuator/prometheus | grep criptovision
    ```
    `criptovision_erros_internos_total` conta os erros `500` por tipo de exceção. Qualquer valor acima de zero merece investigação.
* **Logs:** saem em JSON, um objeto por linha. Para achar tudo o que aconteceu numa requisição a partir do `requestId` de um erro:
    ```bash
    docker compose logs api | grep '"requestId":"<id>"'
    ```
    Os logs de cada container giram em até 5 arquivos de 10 MB, para não encher o disco.

### Atualizar a versão

```bash
git pull
docker compose up -d --build
```

O build reaproveita a camada das dependências quando o `backend/pom.xml` não mudou. Ao trocar o container, o Docker manda um SIGTERM e espera até 40 segundos: a API termina as requisições em andamento antes de sair (graceful shutdown).

### Se o certificado não for emitido

* Confira se o DNS já aponta para a VPS (`dig +short`) e se as portas 80 e 443 estão abertas: o Let's Encrypt valida o domínio por elas.
* Veja o motivo em `docker compose logs caddy`. Sem `DOMINIO` ou `DOMINIO_APP` no `.env`, o log pede para defini-los.
* Não apague o volume `caddy_data`, que guarda os certificados. Emitir muitos certificados seguidos esbarra nos limites do Let's Encrypt.

### Backups do banco

No perfil `producao`, o serviço `backup` faz um backup do MySQL por dia, às 03:00 UTC (meia-noite em Brasília). Cada backup é comprimido, **cifrado com a sua senha** (`gpg`, AES-256) e conferido antes de ser aceito. Os backups ficam 14 dias no servidor e, se você configurar um bucket, também 30 dias fora dele. Todo domingo, ele testa a restauração do backup mais recente num MySQL temporário.

> **Guarde a `BACKUP_SENHA` fora do servidor**, num gerenciador de senhas. Ela não vai para o bucket, e sem ela nenhum backup pode ser restaurado.

#### 1. Crie a senha dos backups

```bash
openssl rand -base64 32
```

Coloque o valor em `BACKUP_SENHA` no `.env` e guarde uma cópia no seu gerenciador de senhas.

#### 2. Crie o bucket e uma credencial que só acessa ele

Qualquer serviço compatível com S3 funciona. O Cloudflare R2 e o Backblaze B2 têm camada gratuita de 10 GB, o que sobra para este projeto. Os nomes dos menus podem mudar, então confira a documentação do [R2](https://developers.cloudflare.com/r2/) ou do [B2](https://www.backblaze.com/docs/cloud-storage) se algo estiver diferente.

**Cloudflare R2**
1. No painel da Cloudflare, abra **R2 Object Storage** e crie um bucket, por exemplo `criptovision-backups`.
2. Em **Manage API tokens**, crie um token com a permissão **Object Read & Write**, aplicada **só a esse bucket** (*Apply to specific buckets only*).
3. Anote o **Access Key ID**, o **Secret Access Key** e o endpoint S3, no formato `https://<ID_DA_CONTA>.r2.cloudflarestorage.com`. O secret só aparece uma vez.
4. No `.env`: `BACKUP_S3_PROVEDOR=Cloudflare`, `BACKUP_S3_REGIAO=auto`, mais o endpoint, o bucket e as duas chaves.

**Backblaze B2**
1. Em **Buckets**, crie um bucket **privado**, por exemplo `criptovision-backups`, e anote o **Endpoint** dele, como `s3.us-west-004.backblazeb2.com`.
2. Em **Application Keys**, crie uma chave com acesso **só a esse bucket** e permissão **Read and Write**.
3. Anote o **keyID** e a **applicationKey**. A applicationKey só aparece uma vez.
4. No `.env`: `BACKUP_S3_PROVEDOR=Other`, `BACKUP_S3_ENDPOINT=https://s3.<regiao>.backblazeb2.com`, `BACKUP_S3_REGIAO=<regiao>`, mais o bucket e as duas chaves.

A credencial não precisa listar nem criar buckets: o serviço só lê e escreve dentro do bucket informado.

#### 3. Suba e confira

```bash
docker compose up -d --build
docker compose logs backup
```

Ao subir, o serviço já faz um backup. O log deve mostrar `Backup conferido` e `Enviado para o bucket`. Sem bucket configurado, ele avisa que o backup ficou só no servidor. Se os backups pararem, o `docker compose ps` mostra o serviço como `unhealthy` depois de 26 horas sem backup.

#### Comandos

```bash
docker compose exec backup backup listar          # backups no servidor e no bucket
docker compose exec backup backup agora           # faz um backup agora
docker compose exec backup backup testar          # restaura o mais recente num MySQL temporário e confere
docker compose cp backup:/backups ./meus-backups  # copia os backups para a sua máquina
```

Para conferir um backup no seu computador, decifre-o com o `gpg` e a `BACKUP_SENHA`:

```bash
gpg --decrypt criptovision-AAAAMMDDTHHMMSSZ.sql.gz.gpg | gunzip > backup.sql
```

#### Restaurar

A restauração substitui todos os dados do banco. Antes de restaurar, o serviço faz um backup do estado atual.

> **Atenção:** contas excluídas depois da data do backup **voltam** com a restauração, e nada as apaga de novo automaticamente. Se houver exclusões nesse período, elas precisam ser refeitas.

```bash
docker compose stop api
docker compose exec backup backup listar
docker compose exec backup backup restaurar criptovision-AAAAMMDDTHHMMSSZ.sql.gz.gpg --confirmar
docker compose start api
```

**Se a VPS for perdida**, prepare uma VPS nova seguindo o passo a passo de deploy, com o **mesmo `.env`** (a mesma `BACKUP_SENHA` e a mesma credencial do bucket). Antes de subir a API, restaure do bucket:

```bash
docker compose up -d db
docker compose run --rm backup listar
docker compose run --rm backup restaurar criptovision-AAAAMMDDTHHMMSSZ.sql.gz.gpg --confirmar
docker compose up -d --build
```

O backup é diário, então numa perda total você recupera o banco como estava no último backup. Isso pode deixar de fora até um dia de transações.

**Para mais segurança**, crie a credencial sem permissão de apagar arquivos, use `BACKUP_RETENCAO_REMOTA_DIAS=0` e configure no próprio bucket uma regra de ciclo de vida que apague os arquivos com mais de 30 dias. Assim, mesmo quem invadir a VPS não consegue apagar os backups do bucket.

### Ainda não incluído

O [roadmap](docs/ROADMAP.md) lista o que falta. Antes de abrir para usuários, ainda é preciso:

* publicar a [política de privacidade](docs/POLITICA_DE_PRIVACIDADE.md), que é um rascunho com campos a preencher e pontos para revisar com um advogado;
* configurar um alerta ativo para erros `500`, que depende de uma ferramenta de monitoramento.

---
⭐ *Desenvolvido por **Alexandre Vital** - Estudante de Ciência da Computação na UFSJ, em busca de desafios como Desenvolvedor Back-End.*