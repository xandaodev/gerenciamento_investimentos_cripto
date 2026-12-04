# Arquitetura do CriptoVision

## 1. Visão geral

O CriptoVision é uma API REST desenvolvida para registrar e acompanhar investimentos em criptomoedas.

O sistema permite armazenar compras e vendas, reconstruir a posição atual de cada ativo, calcular preço médio, patrimônio, lucro ou prejuízo não realizado e realizar simulações financeiras.

Cada transação pertence obrigatoriamente a um usuário. O histórico, os cálculos, as simulações e as análises são isolados pelo usuário autenticado no JWT.

A aplicação utiliza atualmente:

* Java 25;
* Spring Boot 4;
* Spring Web MVC;
* Spring `RestClient`;
* Spring Data JPA;
* Hibernate;
* Flyway;
* Spring Security;
* autenticação JWT (`com.auth0:java-jwt`);
* MySQL 8;
* Binance Public API (dados de mercado);
* Swagger/OpenAPI (springdoc);
* Maven;
* Docker.

Esta documentação descreve o comportamento atual da aplicação. Alguns pontos registrados aqui representam limitações conhecidas que serão corrigidas durante a evolução do projeto.

---

## 2. Organização em camadas

A aplicação segue uma organização baseada em camadas:

```text
Cliente HTTP
    ↓
Controllers
    ↓
Services
    ↓
Repositories
    ↓
MySQL
```

A integração com a Binance fica isolada no subsistema de cotações:

```text
CarteiraService
    ↓
CotacaoService ──→ CotacaoCache
    ↓
CotacaoClient (BinanceCotacaoClient)
    ↓
Binance Public API
```

### Responsabilidade das camadas

#### Controllers

Recebem requisições HTTP, extraem parâmetros, obtêm o usuário autenticado por meio de `@AuthenticationPrincipal`, delegam operações às camadas apropriadas e constroem as respostas. O `TransacaoController` e o `CarteiraController` delegam suas operações ao `CarteiraService`. O `AutenticacaoController` usa o `AuthenticationManager`, o `TokenService` e o `UsuarioService`. O `AnaliseController` ainda consulta o `TransacaoRepository` diretamente, mas utiliza uma consulta filtrada pelo usuário autenticado.

#### Services

Concentram regras de negócio, cálculos financeiros, reconstrução da carteira e cadastro de usuários.

#### Cotações

Obtêm preços e variações de 24 horas, com timeouts, cache em memória e fallback para cotações recentes quando o provedor está indisponível.

#### Repositories

Realizam o acesso ao banco de dados utilizando Spring Data JPA.

#### Models

Representam entidades persistidas e objetos utilizados nos cálculos da carteira.

#### DTOs

Representam dados específicos enviados ou recebidos pela API, evitando que todas as respostas dependam diretamente das entidades do banco.

#### Security

Contém a configuração de autenticação, autorização, geração e validação de JWT e a resposta padronizada para requisições não autenticadas.

#### Exceptions

Centraliza exceções de negócio e o tratamento das respostas de erro da aplicação.

---

## 3. Estrutura de pacotes

```text
br.com.criptovision
├── cambio
│   ├── client
│   ├── model
│   ├── repository
│   └── service
├── config
├── controller
│   └── v1
├── cotacao
│   ├── cache
│   ├── client
│   ├── model
│   ├── service
│   └── util
├── dto
│   └── v1
├── exception
├── model
├── observabilidade
├── patrimonio
│   ├── model
│   ├── repository
│   └── service
├── precos
│   ├── model
│   ├── repository
│   └── service
├── repository
├── security
└── service
```

### `config`

* `AgendamentoConfiguration`: liga o `@EnableScheduling`. Os jobs agendados são a limpeza diária das sessões (`LimpezaDeSessoes`, veja "Sessão do frontend" na seção 6) a atualização da PTAX (`AtualizacaoDoCambio`, seção 9.1) e a dos preços diários (`AtualizacaoDosPrecosDiarios`, seção 9.2);
* `CotacaoConfiguration`: expõe um bean `Clock` (UTC), injetado onde há lógica dependente de tempo, o que permite controlar o tempo nos testes;
* `OpenApiConfiguration`: metadados do Swagger, tags, o esquema de segurança `bearerAuth` e os dois grupos do OpenAPI: `v1` (`/api/v1/**`, em `/v3/api-docs/v1`, com servidor relativo `/` e só as tags usadas) e `atual` (o resto, em `/v3/api-docs/atual`). O `/v3/api-docs` sem grupo continua com tudo.

### `controller`

Contém os endpoints HTTP da aplicação.

Classes atuais:

* `AutenticacaoController`;
* `ContaController`;
* `TransacaoController`;
* `CarteiraController`;
* `AnaliseController`.

Em `controller.v1`, o contrato do frontend novo (`/api/v1`, decisão A do `PLANO_ETAPAS.md`), sobre os mesmos services:

* `CarteiraV1Controller`: `/api/v1/carteira/resumo` e `/api/v1/carteira/totais`;
* `TransacaoV1Controller`: `/api/v1/transacoes`, com listagem paginada e filtros, e o CRUD;
* `SessaoV1Controller`: `/api/v1/sessao` (login), `/renovacao` e `/encerramento`, a sessão do frontend com o token de renovação em cookie;
* `ContaV1Controller`: `/api/v1/contas`, o cadastro, com as regras e o limite do `/auth/register`;
* `CambioV1Controller`: `/api/v1/cambio/usd-brl`, a PTAX mais recente (seção 9.1);
* `AtivoV1Controller`: `/api/v1/ativos/{ticker}`, o detalhe de um ativo (`CarteiraService.detalharAtivo`, que faz o replay só das transações do ativo e devolve um `DetalheDoAtivo`), e `/api/v1/ativos/{ticker}/velas`, as velas do gráfico (`VelasService`);
* `CotacaoV1Controller`: `/api/v1/cotacoes/{ticker}`, a cotação avulsa de qualquer ativo, pelo `CotacaoService.buscarCotacao`.

Os controllers v1 usam injeção por construtor e nunca devolvem entidades.

### `cotacao`

Contém a integração com o provedor de cotações.

Classes atuais:

* `CotacaoService`: ponto de entrada usado pelos demais services;
* `CotacaoCache`: cache em memória com TTL e janela de fallback;
* `CotacaoClient`: interface do provedor;
* `BinanceCotacaoClient`: implementação com `RestClient`;
* `BinanceTicker24hResponse`: resposta do endpoint `/ticker/24hr`;
* `CotacaoMercado`: cotação de um ativo (preço, variação de 24 horas, horário e indicação de cotação desatualizada);
* `ResultadoCotacoes`: resultado de uma consulta em lote, com as cotações obtidas e os tickers indisponíveis;
* `TickerNormalizer`: normalização de tickers e de nomes conhecidos;
* `VelasService`, `ConsultaDeVelas`, `VelasClient` e `BinanceVelasClient`: as velas do gráfico (seção 9, "Velas"), com `IntervaloDeVela`, `Vela` e `VelasDoAtivo`.

### `precos`

Contém o fechamento diário de cada ativo em uso (seção 9.2).

* `PrecosDiariosService`: a carga das velas diárias desde a primeira transação de cada ticker, em blocos de 1.000 dias, idempotente, e a leitura dos fechamentos de um período;
* `AtualizacaoDosPrecosDiarios`: o agendamento (00h10 UTC) e a execução na subida, com o log e a métrica;
* `PrecoDiario` (entidade da tabela `precos_diarios`, com a chave `ticker` + `data`), `TickerEmUso` e `PrecoDiarioRepository`.

### `patrimonio`

Contém os snapshots e a série do gráfico de evolução do patrimônio (seção 9.3).

* `EvolucaoDoPatrimonioService`: a série de um período, com os dias dos snapshots (os que faltam, calculados e gravados com o usuário bloqueado), as horas pelas velas de 1h e o ponto ao vivo, em USDT ou em BRL;
* `SnapshotPatrimonio` (entidade da tabela `snapshots_patrimonio`, com a chave `usuario_id` + `data`) e `SnapshotPatrimonioRepository`, com a invalidação a partir de um dia e a exclusão da conta;
* `PeriodoDaEvolucao`, `MoedaDaEvolucao`, `PontoDoPatrimonio` e `EvolucaoDoPatrimonio`.

### `cambio`

Contém o câmbio USD/BRL pela PTAX do Banco Central (seção 9.1).

* `CambioService`: atualização (do dia seguinte ao último boletim gravado até hoje), gravação idempotente, a PTAX mais recente com a variação e a PTAX válida numa data;
* `AtualizacaoDoCambio`: o agendamento (dias úteis, das 13h às 19h de Brasília) e a execução na subida, com o log e a métrica;
* `PtaxClient` e `BcbPtaxClient`: a consulta à API Olinda, com `RestClient` e timeouts próprios;
* `CambioPtax` (entidade da tabela `cambio_ptax`), `BoletimPtax` (boletim recebido da fonte) e `CambioUsdBrl` (o resultado da consulta);
* `CambioPtaxRepository`.

### `dto`

Contém objetos utilizados nas entradas e saídas da API.

Classes atuais:

* `DadosAutenticacao`;
* `DadosCadastroUsuario`;
* `UsuarioCadastradoDTO`;
* `TokenJwtDTO`;
* `TransacaoRequestDTO`;
* `ResumoAtivoDTO`;
* `ResumoCarteiraDTO`;
* `SimulacaoDCADTO`;
* `SimulacaoVendaDTO`;
* `AportePorMoedaProjection`;
* `ProblemaApiDTO` e `ErroCampoDTO` (usados para documentar no Swagger o formato das respostas de erro).

Em `dto.v1`, os records do `/api/v1` (`ResumoCarteiraV1DTO`, `PosicaoV1DTO`, `TotaisCarteiraV1DTO`, `TransacaoV1DTO`, `PaginaTransacoesV1DTO`, `TransacaoV1RequestDTO`, `AtivoV1DTO`, `PosicaoEncerradaV1DTO`, `VelasV1DTO`, `VelaV1DTO`, `CotacaoV1DTO` e outros) e a anotação `@DecimalTexto`. Ela faz todo `BigDecimal` trafegar como string decimal (`"64000.5"`): na saída, em notação comum e sem zeros à direita (`DecimalTextoJson.formatar`); na entrada, só texto no formato `^-?\d+(\.\d+)?$`, e um número JSON responde 400. Cada campo também tem `@Schema(type = "string", format = "decimal")`, e o `DecimaisComoTextoV1Test` falha se faltar um dos dois. Os nomes dos schemas do v1 não repetem os dos endpoints atuais (`ResumoDaCarteira`, `PosicaoDaCarteira`, `TotaisDaCarteira`, `TransacaoDoUsuario`, `PaginaDeTransacoes`, `DadosDaTransacao`, `Credenciais`, `SessaoAberta`, `DadosDaNovaConta`, `ContaCriada`, `DetalheDoAtivo`, `PosicaoEncerrada`, `VelasDoAtivo`, `Vela`, `CotacaoDoAtivo`). Os records com senha ou token (`CredenciaisV1DTO`, `NovaContaV1DTO`, `SessaoV1DTO`) sobrescrevem o `toString`, para que o valor nunca vá para um log.

### `exception`

Contém exceções personalizadas e o tratamento global de erros.

Classes atuais:

* `CriptoException`;
* `SaldoInsuficienteException`;
* `TransacaoNaoEncontradaException`;
* `AlteracaoHistoricoInvalidaException`;
* `HistoricoInconsistenteException`;
* `LoginJaCadastradoException`;
* `TickerInvalidoException`;
* `ServicoCotacaoIndisponivelException`;
* `ArquivoNaoEncontradoException`;
* `BancoDeDadosException`;
* `SenhaDeConfirmacaoIncorretaException`;
* `ContaInexistenteException`;
* `SessaoInvalidaException` (`401`, e a resposta apaga o cookie da sessão);
* `RequisicaoDeSessaoRecusadaException` (`403`, sem o `Origin` do app ou sem o cabeçalho próprio da sessão);
* `GlobalExceptionHandler`.

### Formato e status das respostas de erro

Todas as respostas de erro seguem o formato Problem Details (RFC 7807), com o tipo de conteúdo `application/problem+json`:

```json
{
  "type": "about:blank",
  "title": "Dados inválidos",
  "status": 400,
  "detail": "Um ou mais campos possuem valores inválidos.",
  "instance": "/transacoes",
  "dataHora": "2026-08-05T20:00:00Z",
  "requestId": "3f2a9c1e-5b7d-4e8a-9c0f-1a2b3c4d5e6f",
  "erros": [
    { "campo": "quantidade", "mensagem": "A quantidade deve ser maior que zero." }
  ]
}
```

O campo `erros` aparece somente em falhas de validação de campos. O `requestId` é o mesmo do cabeçalho `X-Request-Id` e das linhas de log da requisição: num erro relatado por um usuário, ele leva direto ao log com a causa.

O `GlobalExceptionHandler` utiliza os seguintes status:

- `400 Bad Request`: campos inválidos, corpo ilegível, parâmetro ausente ou com tipo inválido, ticker inválido, saldo insuficiente ou `IllegalArgumentException`;
- `401 Unauthorized`: login ou senha inválidos, ou renovação sem sessão válida (com o cookie apagado);
- `403 Forbidden`: renovação, encerramento ou login da sessão do frontend vindos de fora do app (proteção contra CSRF);
- `404 Not Found`: transação inexistente ou pertencente a outro usuário, ou rota inexistente;
- `405 Method Not Allowed`: método HTTP não aceito pela rota;
- `409 Conflict`: login já cadastrado, ou alteração/exclusão que tornaria o histórico inconsistente;
- `415 Unsupported Media Type`: tipo de conteúdo não suportado;
- `500 Internal Server Error`: histórico já persistido inconsistente, erro de banco ou erro inesperado. O detalhe da resposta é genérico e a causa é registrada no log, com o ID da requisição. Cada `500` também incrementa a métrica `criptovision.erros.internos`, com o tipo da exceção;
- `503 Service Unavailable`: serviço de cotações indisponível e sem cotação anterior utilizável.

Requisições sem token válido em rotas protegidas são respondidas pelo `AutenticacaoEntryPoint` com `401` no mesmo formato, também com o `requestId`.

### `model`

Contém as entidades persistidas e os modelos utilizados na reconstrução da carteira.

Classes atuais:

* `Transacao`;
* `TipoTransacao`;
* `Usuario`;
* `Carteira`;
* `Moeda`.

### `observabilidade`

Contém o que liga as requisições aos logs e às métricas:

* `IdentificadorRequisicaoFilter`: o primeiro filtro de toda requisição. Dá a ela um ID, que vai para o MDC (e, portanto, para todas as linhas de log da requisição), para o cabeçalho `X-Request-Id` da resposta e para o campo `requestId` das respostas de erro. Um `X-Request-Id` recebido do cliente só é aproveitado se tiver até 64 caracteres entre letras, dígitos, `.`, `_` e `-`; qualquer outro valor é trocado por um UUID, para que ninguém escreva texto livre nos logs;
* `MetricasCriptoVision`: as métricas de negócio, descritas em "Observabilidade" na seção 12.

### `repository`

Contém as interfaces de acesso ao banco.

Classes atuais:

* `TransacaoRepository`;
* `UsuarioRepository`;
* `SessaoRefreshRepository`.

### `security`

Contém os componentes relacionados à autenticação e autorização.

Classes atuais:

* `SecurityConfigurations`;
* `SecurityFilter`;
* `TokenService`;
* `AutenticacaoService`;
* `AutenticacaoEntryPoint`;
* `AutenticacaoPorSenha`: o login com a proteção contra força bruta, usado pelo `/auth/login` e pelo `/api/v1/sessao`, para os dois terem os mesmos contadores;
* `CorsProperties`, `TentativasProperties` e `SessaoProperties`: as propriedades validadas na subida (as origens das duas primeiras listas passam por `OrigensHttp`);
* `ProtecaoForcaBruta` e `LimiteDeTentativas`: os limites de tentativas;
* `SessaoService`, `TokenDeRenovacao`, `CookieDeSessao`, `ProtecaoCsrfDaSessao` e `LimpezaDeSessoes`: a sessão do frontend (veja a seção 6).

### `service`

Contém as principais regras de negócio.

Classes atuais:

* `CarteiraService`;
* `UsuarioService`;
* `ContaService`, com a exportação dos dados e a exclusão da conta (veja "Conta e direitos do titular" na seção 6).

---

## 4. Modelos principais

## 4.1 Transação

A classe `Transacao` é uma entidade JPA persistida na tabela `transacoes`.

Campos atuais:

```text
id
ticker
quantidade
precoUnitario
taxa
corretora
origem
data
tipo
usuario
```

O identificador é gerado automaticamente pelo banco.

A taxa (`DECIMAL(38, 18)`, nunca nula, zero por padrão, com um `CHECK` que recusa valor negativo), a corretora (`VARCHAR(60)`, opcional) e a origem (`VARCHAR(20)`, enum `OrigemTransacao`: `MANUAL`, `IMPORTACAO_CSV` ou `API`) vieram na V9. A origem é texto (`@Enumerated(STRING)` com `columnDefinition = "varchar(20)"`), e não o `ENUM` do MySQL que o Hibernate usaria por padrão, para um valor novo não exigir migration. Um `@JdbcTypeCode(SqlTypes.VARCHAR)` faria o Hibernate gravar o ordinal (`"0"`) no lugar do nome; o `TaxaTransacaoHttpTest` confere o valor gravado. O `CarteiraService` grava `MANUAL` em toda transação criada e nunca muda a origem numa alteração. A alteração tem dois caminhos: `atualizarTransacao` (o `PUT` atual, que preserva a taxa e a corretora) e `substituirTransacao` (o `/api/v1`, que as substitui). O `CarteiraService.validarTaxa` recusa taxa negativa e taxa de venda maior que o valor bruto, antes de consultar a Binance, e o motor repete a conferência a cada replay.

A data é a da operação, sempre em UTC. O cliente pode informá-la no `TransacaoRequestDTO` (`OffsetDateTime`, com fuso obrigatório), e o DTO a converte para UTC. O `CarteiraService.resolverData` completa a data ausente (o momento atual, vindo do `Clock` em UTC, ou a data anterior na alteração), recusa datas no futuro além de 1 minuto e anteriores a 2009-01-03, e trunca em microssegundos, a precisão da coluna `DATETIME(6)`. Não há mais `@CreationTimestamp`, que gravava o momento da persistência no fuso da JVM e ignorava qualquer data informada.

Os valores de quantidade e preço unitário utilizam `BigDecimal` e são armazenados como `DECIMAL(38, 18)`.

O tipo da transação é representado pelo enum `TipoTransacao`.

Valores permitidos:

```text
COMPRA
VENDA
```

A entidade `Transacao` possui relacionamento obrigatório `@ManyToOne` com `Usuario`. A coluna `usuario_id` é `NOT NULL` e possui chave estrangeira para `usuarios.id`.

O relacionamento utiliza carregamento `LAZY` e o campo `usuario` é ignorado na serialização JSON. Assim, as respostas de transação não expõem a entidade `Usuario`, o login ou a senha.

---

## 4.2 Usuário

A classe `Usuario` é uma entidade JPA persistida na tabela `usuarios`.

Campos atuais:

```text
id
login
senha
```

O login é obrigatório, possui no máximo 100 caracteres e restrição de unicidade. A senha é obrigatória e armazenada como hash BCrypt.

A entidade implementa `UserDetails`, permitindo sua utilização pelo Spring Security.

Todo usuário recebe atualmente a autoridade:

```text
ROLE_USER
```

Não existem diferentes níveis de permissão neste momento.

Um usuário pode possuir várias transações, enquanto cada transação pertence a exatamente um usuário. O usuário associado à operação é definido pela aplicação a partir do contexto de segurança, e não por um campo enviado pelo cliente.

## 4.5 Sessão de renovação

A classe `SessaoRefresh` é uma entidade JPA persistida na tabela `sessoes_refresh` (V7). Cada linha é um token de renovação da sessão do frontend:

```text
id
usuario            (FK com ON DELETE CASCADE)
familia            (UUID do login; as renovações ficam na mesma família)
hashToken          (SHA-256 do token, único; o valor do token nunca é gravado)
versaoToken        (a versão dos tokens do usuário quando a família nasceu)
criadaEm
expiraEm           (7 dias depois de criada, sem passar de familiaExpiraEm)
familiaExpiraEm    (30 dias depois do login)
usadaEm            (quando o token foi trocado por outro)
revogadaEm         (quando a família foi encerrada)
```

As regras ficam na entidade, com os instantes passados por quem chama: `abrir` cria a família de um login, `situacao` diz se o token está válido, expirado, de uma versão antiga ou é reuso (já usado ou revogado), e `girar` marca o uso e devolve o próximo token da mesma família. Não há IP nem navegador, por minimização.

---

## 4.3 Carteira

A classe `Carteira` não é uma entidade persistida.

Ela representa uma carteira temporária criada em memória durante cada operação que necessita calcular saldos ou métricas.

Sua estrutura principal é:

```text
Map<String, Moeda>
```

A chave do mapa é o ticker da criptomoeda.

Exemplo:

```text
BTC → objeto Moeda do Bitcoin
ETH → objeto Moeda do Ethereum
SOL → objeto Moeda da Solana
```

Quando uma moeda ainda não existe na carteira, o método `obterMoeda` cria um novo objeto com saldo e custo total iguais a zero, e portanto preço médio zero.

---

## 4.4 Moeda

A classe `Moeda` também não é persistida.

Ela representa o estado calculado de um ativo dentro da carteira.

Campos atuais:

```text
nome
ticker
saldo
custoTotal
variacao24h
lucroRealizado
totalComprado
quantidadeDeTransacoes
primeiraCompraEm
```

O saldo e o custo total utilizam `BigDecimal`. Desde a 2.4b, o `processarTransacao` também chama `registrarCompra` e `registrarVenda`, que acumulam o lucro realizado de cada venda (antes calculado e descartado), o total comprado, o número de transações e a data da primeira compra. Nenhum deles é gravado: saem do replay, como o saldo. O `calcularResumo` soma o realizado de todas as moedas e põe as de saldo zero com transações em `ResumoCalculado.encerrados`. O `custoTotal` é o custo de aquisição do saldo atual, acumulado sem arredondamento nas compras e reduzido proporcionalmente nas vendas.

O preço médio não é armazenado. `getPrecoMedio()` o calcula como `custoTotal ÷ saldo`, com 18 casas decimais e `HALF_UP`, e devolve zero quando não há saldo. Esse valor arredondado é só para leitura e nunca volta para o processamento das transações seguintes. As regras completas estão nas seções 6, 8 e 11 de `docs/BUSINESS_RULES.md`.

O campo `variacao24h` não é utilizado pelo resumo atual, que lê a variação diretamente da `CotacaoMercado`.

A carteira é reconstruída processando o histórico de transações sobre os objetos `Moeda`.

---

## 5. Persistência

O CriptoVision utiliza MySQL e Spring Data JPA.

O schema é versionado com Flyway. As migrations ficam em:

```text
backend/src/main/resources/db/migration
```

Migrations atuais:

```text
V1__cria_schema_inicial.sql              tabelas usuarios e transacoes
V2__torna_credenciais_obrigatorias.sql   login (100) e senha obrigatórios
V3__aumenta_precisao_valores_cripto.sql  quantidade e preço com DECIMAL(38, 18)
V4__adiciona_versao_token.sql            versão dos tokens do usuário (revogação)
V5__exclui_transacoes_com_o_usuario.sql  FK fk_transacoes_usuario com ON DELETE CASCADE
V6__indice_historico_por_usuario.sql     índice (usuario_id, data, id) em transacoes
V7__cria_sessoes_refresh.sql             tabela sessoes_refresh (sessão do frontend)
V8__cria_cambio_ptax.sql                 tabela cambio_ptax (PTAX de fechamento, uma linha por dia útil)
V9__adiciona_taxa_corretora_e_origem.sql taxa, corretora e origem em transacoes
V10__cria_precos_diarios.sql             tabela precos_diarios (fechamento por ticker e dia UTC)
V11__cria_snapshots_patrimonio.sql       tabela snapshots_patrimonio (fechamento da carteira por usuário e dia UTC)
```

O `ddl-auto=validate` não confere precisão, escala nem a regra das FKs. Por isso o `MigracoesMysqlIT` confere o `DECIMAL(38, 18)` da V3, o `CASCADE` da V5, o índice da V6 e, na V7, o `CASCADE`, a unicidade do hash, o `ascii_bin` do hash e da família e o `DATETIME(6)` das datas, direto no `information_schema`. O `DECIMAL(12, 6)` da V8 é conferido no `CambioMysqlIT`, os tipos, padrões e o `CHECK` da V9, no `MigracoesMysqlIT`, a chave e o `CHECK` da V10, no `PrecosDiariosMysqlIT`, e os tipos, a chave, o `CASCADE` e o `CHECK` da V11, no `SnapshotsMysqlIT`. A entidade `SnapshotPatrimonio` tem uma associação só de leitura com o `Usuario`, com `@OnDelete(CASCADE)`, só para o schema do H2 dos testes ter a mesma FK. A entidade `Transacao` declara o mesmo índice em `@Table(indexes)`, para o H2 dos testes. A entidade `Transacao` tem `@OnDelete(CASCADE)`, para que o schema do H2 nos testes também apague as transações junto com o usuário.

O Hibernate apenas valida o schema criado pelo Flyway:

```properties
spring.jpa.hibernate.ddl-auto=validate
```

Qualquer mudança de schema exige uma nova migration, e as entidades precisam continuar compatíveis com ela.

As entidades persistidas atualmente são:

```text
Usuario
Transacao
SessaoRefresh
CambioPtax
```

Os objetos `Carteira` e `Moeda` existem apenas durante a execução dos cálculos.

No schema atual, `transacoes.usuario_id` é obrigatório e referencia `usuarios.id`. Essa restrição também protege a integridade do vínculo no banco de dados. As colunas `ticker`, `quantidade`, `preco_unitario`, `data` e `tipo` ainda aceitam `NULL` no banco; a obrigatoriedade desses campos é garantida pela validação da API.

### Repositórios

O `TransacaoRepository` oferece:

* listagem cronológica das transações de um usuário;
* uma página do histórico com filtros opcionais por ticker, tipo e período (`buscarPagina`, usada pelo `/api/v1/transacoes`), ordenada pelo `Pageable`;
* busca de uma transação por ID e usuário;
* persistência e exclusão de transações;
* consulta do total aportado agrupado por ticker e filtrado por usuário.

O `UsuarioRepository` oferece:

* operações CRUD de usuários;
* busca de usuário pelo login, que devolve `Optional<Usuario>`;
* verificação de existência de um login.

O `SessaoRefreshRepository` oferece a busca do ID do usuário pelo hash (sem trava, antes da transação), a busca do token pelo hash com `SELECT ... FOR UPDATE` (`bloquearPorHash`), a revogação de uma família num único `UPDATE`, a exclusão das famílias expiradas e das sessões de um usuário, e a listagem das sessões de um usuário, para a exportação.

### Ordenação do histórico

As consultas utilizadas pelo `CarteiraService` recuperam somente as transações do usuário autenticado e solicitam ordenação crescente por `data` e, em caso de empate, por `id`.

O índice `idx_transacoes_usuario_data_id` (V6) cobre essa ordem e a da listagem paginada do `/api/v1`, que é a inversa (mais nova primeiro, com o `id` desempatando).

Além disso, `reconstruirCarteira` ordena uma cópia da lista recebida antes do processamento. Essa segunda ordenação protege o motor mesmo quando ele recebe uma lista criada fora do repository.

---

## 6. Autenticação e autorização

A API utiliza autenticação stateless com JWT.

Os controllers protegidos recebem a própria entidade `Usuario` autenticada pelo `SecurityContext`. Esse usuário é repassado aos services e repositories para limitar todas as operações ao proprietário dos dados.

As rotas públicas são:

```http
POST /auth/register
POST /auth/login
POST /api/v1/contas
POST /api/v1/sessao
POST /api/v1/sessao/renovacao
POST /api/v1/sessao/encerramento
```

A renovação e o encerramento são públicos para o Spring Security porque autenticam pelo cookie da sessão, com a proteção contra CSRF descrita em "Sessão do frontend".

As rotas do Swagger (`/swagger-ui.html`, `/swagger-ui/**` e `/v3/api-docs/**`) também são públicas.

Todas as outras rotas exigem autenticação.

### Cadastro

```text
Cliente envia login e senha
        ↓
Bean Validation (DadosCadastroUsuario)
        ↓
AutenticacaoController
        ↓
UsuarioService
        ↓
Verificação de login existente
        ↓
Senha criptografada com BCrypt
        ↓
Usuário salvo
        ↓
201 Created com id e login
```

O login é normalizado para letras minúsculas. Um login já cadastrado, inclusive em cadastros concorrentes detectados pela restrição de unicidade do banco, retorna `409 Conflict`.

### Fluxo de login

```text
Cliente envia login e senha
        ↓
AutenticacaoController
        ↓
AuthenticationManager
        ↓
AutenticacaoService
        ↓
UsuarioRepository
        ↓
Validação da senha (BCrypt)
        ↓
TokenService gera o JWT
        ↓
Token é devolvido ao cliente
```

Quando o login não existe, o `AutenticacaoService` lança `UsernameNotFoundException` (ele nunca devolve `null`). Antes de recusar, o `DaoAuthenticationProvider` compara a senha enviada com um hash BCrypt fictício. Por isso, um login inexistente leva praticamente o mesmo tempo para responder que uma senha errada, e as duas falhas devolvem a mesma resposta: `401 Unauthorized` com a mensagem genérica "Login ou senha inválidos.". Nem o conteúdo nem o tempo da resposta revelam quais logins estão cadastrados.

### Proteção contra força bruta

O `AutenticacaoController` e o `SessaoV1Controller` autenticam pelo `AutenticacaoPorSenha`, que consulta o `ProtecaoForcaBruta` antes de conferir a senha; o `AutenticacaoController` e o `ContaV1Controller` consultam o limite de cadastro. Os dois logins e os dois cadastros dividem os mesmos contadores:

```text
POST /auth/login
        ↓
Limite de login por IP (conta a tentativa)
        ↓
Limite de falhas do login (só consulta)
        ↓
AuthenticationManager
        ↓
Senha errada → registra uma falha do login → 401
Sucesso      → zera as falhas do login     → token
```

No cadastro, só o limite de cadastro por IP é consultado. A renovação da sessão tem um limite próprio por IP (`renovacao-por-ip`). Quando um limite é atingido, o controller lança `TentativasExcedidasException`, que o `GlobalExceptionHandler` transforma em `429 Too Many Requests` com Problem Details e o cabeçalho `Retry-After`. As regras e os valores padrão estão em `docs/BUSINESS_RULES.md`. Os limites vêm do record `TentativasProperties` (`seguranca.tentativas.*`), que impede a aplicação de subir se algum valor estiver ausente ou inválido.

Cada limite é um `LimiteDeTentativas`: um contador por chave (IP ou login normalizado) em janela fixa, com o tempo vindo do `Clock`. Detalhes de implementação:

* a atualização de cada contador é atômica (`compute` do mapa do Caffeine), então requisições simultâneas não passam juntas pela última vaga;
* os contadores ficam num cache Caffeine limitado a 100.000 chaves por limite, e a chave do login é cortada em 100 caracteres, para que um ataque com muitos IPs ou logins diferentes não esgote a memória;
* o log registra um aviso quando uma chave atinge o limite, e não um por tentativa recusada, para que um ataque não lote o log. A chave vai para o log só com caracteres seguros.

Limitações atuais:

* os contadores são locais à instância e se perdem quando ela reinicia. Com mais de uma instância, cada uma teria os próprios limites, e seria preciso um armazenamento compartilhado, como Redis;
* o IP é o `request.getRemoteAddr()`. Atrás de um proxy reverso, ele só é o do cliente se `server.forward-headers-strategy` estiver configurado (item #2 do roadmap). Sem isso, todos os clientes compartilhariam o limite do IP do proxy;
* o bloqueio por login permite que alguém bloqueie temporariamente a conta de outra pessoa errando a senha de propósito. É a troca usual para impedir a adivinhação de senhas, e o bloqueio dura no máximo a janela configurada.

O token é assinado com HMAC-SHA256 usando o segredo `JWT_SECRET` e contém:

| Claim | Valor |
| --- | --- |
| `iss` | `CriptoVision API` |
| `aud` | `criptovision-api` |
| `sub` | o login do usuário |
| `conta` | o ID da conta no momento da emissão |
| `versao` | a versão dos tokens do usuário no momento da emissão |
| `iat` / `exp` | a emissão e a expiração: 2 horas depois no `/auth/login`, 10 minutos depois no `/api/v1/sessao` |

O `TokenService` só aceita tokens com esse emissor, essa audiência e as claims `conta` e `versao`, com o tempo vindo do `Clock`. Na inicialização, ele exige um `JWT_SECRET` de ao menos 32 bytes, o mínimo para o HMAC-SHA256 (RFC 7518), e recusa o valor de exemplo do `.env.example`. Com um segredo fraco, a aplicação não sobe.

### Conta e direitos do titular

O `ContaController` (`/conta`) atende os direitos do titular da LGPD. A política de privacidade, ainda em rascunho, está em `docs/POLITICA_DE_PRIVACIDADE.md`.

* `GET /conta/exportacao` devolve um JSON com a conta (login), todas as transações em ordem cronológica e as sessões do frontend guardadas (família, criação, expirações, uso e revogação), com as datas em UTC e o fuso explícito, para download (`Content-Disposition: attachment`). Ficam de fora o hash da senha, a versão dos tokens e o hash dos tokens de renovação.
* `POST /conta/exclusao` recebe `{"senhaAtual": "..."}` e exclui a conta de forma definitiva. É um `POST`, e não um `DELETE`, porque leva corpo. O `ContaService`:
    1. bloqueia o usuário com `bloquearPorId` (`SELECT ... FOR UPDATE`, a primeira consulta, como nas operações de transação);
    2. confere a senha;
    3. apaga as transações, as sessões e os snapshots do patrimônio, cada um num único `DELETE` (`excluirTodasDoUsuario` e `excluirTodosDoUsuario`), e depois o usuário.

  Os snapshots não entram na exportação: são derivados das transações, que entram (seção 9.3). As FKs com `ON DELETE CASCADE` (V5, V7 e V11) garantem o mesmo numa exclusão feita direto no banco. A senha errada responde `400` e conta como falha de login na `ProtecaoForcaBruta`, como na troca de senha. O log registra só o ID da conta excluída, nunca o login.

Uma requisição que já estava em andamento quando a conta foi excluída, como uma transação esperando o bloqueio, não encontra mais o usuário no `bloquearPorId`. Ela recebe `ContaInexistenteException` e responde `401`, como um token de conta inexistente. Antes, isso virava um `IllegalStateException` e um `500`.

A exclusão libera o login para um novo cadastro, e toda conta começa na versão 0. Por isso o token leva também o ID da conta, e o `SecurityFilter` exige login, ID e versão iguais aos do banco: só com o login e a versão, o token de uma conta excluída abriria a conta nova de outra pessoa com o mesmo login, enquanto estivesse no prazo.

Toda funcionalidade nova que trate dados pessoais precisa entrar na exportação, na exclusão e na política (ROADMAP #29).

### Revogação dos tokens

Cada usuário tem uma `versao_token` (migration `V4`). O token carrega a versão com que foi emitido, e o `SecurityFilter` só autentica a requisição se ela for igual à do banco (junto com o ID da conta). Isso não custa uma consulta extra, porque o filtro já carrega o usuário a cada requisição. Incrementar a versão revoga todos os tokens do usuário, em todos os dispositivos:

* `POST /auth/logout` incrementa a versão e responde `204`;
* `PUT /auth/senha` confere a senha atual, troca a senha, incrementa a versão e devolve um token novo para a sessão atual continuar. A senha atual errada responde `400` e conta como falha de login para a proteção contra força bruta, então quem roubar um token não consegue testar senhas por ali.

As duas operações leem o usuário com `SELECT ... FOR UPDATE` (`UsuarioRepository.bloquearPorId`), para que um logout e uma troca de senha simultâneos não percam o incremento um do outro.

O `POST /auth/logout` encerra todas as sessões, e não só a do dispositivo atual: incrementar a versão também derruba os tokens de renovação da sessão do frontend. Para encerrar só o dispositivo atual, o frontend usa o `POST /api/v1/sessao/encerramento`.

~~**Refresh token: avaliado e não adotado por enquanto.**~~ Decisão revertida na etapa 2.2 (decisões B, M e AC do `PLANO_ETAPAS.md`): o frontend novo precisa de sessões longas sem guardar um token de 2 horas em JavaScript. O que o #9 apontava como custo (guardar os tokens no banco, girá-los a cada uso e detectar o reuso) é o que a "Sessão do frontend", abaixo, implementa. O `/auth/login` e o token de 2 horas continuam, para o Carteira Geral e para quem usa a API direto.

### Sessão do frontend

O frontend não guarda token em `localStorage`. O login (`POST /api/v1/sessao`) devolve um token de acesso curto no corpo, que o frontend guarda só na memória, e um token de renovação num cookie que o JavaScript não lê:

```text
POST /api/v1/sessao            login e senha → { login, tokenAcesso, expiraEm } + Set-Cookie
        ↓ (token de acesso no Authorization: Bearer, 10 minutos)
POST /api/v1/sessao/renovacao  cookie → token de acesso novo + cookie novo (o anterior deixa de valer)
        ↓
POST /api/v1/sessao/encerramento  cookie → família revogada + cookie apagado
```

**Token de acesso.** É o mesmo JWT do `/auth/login` (as mesmas claims, aceito em todas as rotas pelo `SecurityFilter`), com validade de 10 minutos (`sessao.validade-acesso`). O `TokenService.emitir` recebe a validade, e o `expiraEm` da resposta é o `exp` do token. A resposta do login e da renovação traz também o `login` normalizado da conta (decisão AQ): é como o frontend, que recupera a sessão pelo cookie ao abrir, sabe quem está conectado.

**Token de renovação.** 256 bits do `SecureRandom` em base64url (43 caracteres, `TokenDeRenovacao`). O banco guarda só o SHA-256 (`sessoes_refresh.hash_token`): um vazamento do banco não entrega sessões. Cada login abre uma família. Cada token vale 7 dias (`sessao.validade-renovacao`), contados da criação, e a família vale no máximo 30 dias desde o login (`sessao.validade-maxima`), mesmo com uso contínuo (decisão AC).

**Rotação.** A renovação, no `SessaoService`:

1. confere o formato do cookie e busca o ID do usuário pelo hash, fora da transação;
2. abre a transação com `bloquearPorId` (`SELECT ... FOR UPDATE` no usuário) como primeira consulta, como o logout, a troca de senha, a exclusão da conta e as transações: a ordem das travas é sempre usuário e depois sessão, sem deadlock entre elas;
3. trava o token com `bloquearPorHash` (`SELECT ... FOR UPDATE`), uma leitura que sempre vê o último commit;
4. decide pela `situacao` do token:
    * válido: marca `usada_em`, cria o próximo token na mesma família e devolve um token de acesso novo;
    * já usado ou revogado (**reuso**): revoga a família inteira, faz o commit e só então responde `401`, com o cookie apagado, um `WARN` no log (família e ID da conta, nunca o token) e a métrica `criptovision.sessoes.reuso`, sem tag;
    * de uma versão antiga (logout geral ou troca de senha depois do login): revoga a família e responde `401`;
    * expirado, desconhecido ou de uma conta excluída: `401`.

Duas renovações simultâneas do mesmo cookie: a segunda espera a trava, encontra o token já usado e é reuso, então as duas sessões caem. Não há janela de tolerância (decisão AB): uma resposta de renovação perdida na rede também derruba a sessão, e o usuário entra de novo.

**Revogações.** As de hoje valem para a renovação sem código extra: a família guarda a `versao_token` do usuário de quando nasceu, e a renovação recusa a família se a versão mudou. A exclusão da conta apaga as sessões (e a FK tem `ON DELETE CASCADE`). O encerramento revoga só a família do cookie, inclusive se o token já foi usado, e responde `204` mesmo sem sessão, porque o objetivo já está cumprido.

**Cookie.** O `CookieDeSessao` monta:

```http
Set-Cookie: __Secure-cv_refresh=<token>; Path=/api/v1/sessao; Max-Age=<segundos até expirar>; Expires=...; Secure; HttpOnly; SameSite=Strict
```

O `Path` faz o navegador mandar o cookie só para as rotas da sessão. O prefixo `__Secure-` obriga o `Secure`. `__Host-` não serve, porque exige `Path=/`. Sem ele, qualquer site no mesmo domínio (o principal ou outro subdomínio) consegue gravar um cookie com esse nome para o app e trocar a sessão do usuário pela de outra conta. Por isso o domínio do app não hospeda serviços de terceiros: o aviso está em "O que você precisa", no deploy do README. Com `SESSAO_COOKIE_SEGURO=false`, o cookie perde o `Secure` e o prefixo (`cv_refresh`), só para um navegador que não aceite cookie seguro em `http://localhost` (Chrome e Firefox aceitam). A aplicação não sobe assim com `server.forward-headers-strategy` diferente de `none`, o sinal de que ela roda atrás de um proxy.

**CSRF.** O `SameSite=Strict` já impede outro site de enviar o cookie, e a `ProtecaoCsrfDaSessao` acrescenta duas exigências na renovação e no encerramento: o cabeçalho `Origin` precisa ser uma das origens do app (`sessao.origens`, de `SESSAO_ORIGENS`) e o cabeçalho `X-CriptoVision-Sessao: 1` precisa vir. Um formulário de outro site não consegue mandar um cabeçalho próprio, e um `fetch` com ele exige um preflight que o CORS recusa. Sem uma das duas, `403` em Problem Details, e o cookie fica. O login confere o `Origin` só quando ele vem (fora do navegador não há), contra login CSRF, antes de conferir a senha. Uma origem que nem o CORS aceita é recusada antes, pelo próprio filtro de CORS do Spring (`403` sem corpo). O CORS continua sem `allowCredentials`: o frontend chama a API na mesma origem.

**Limite.** A renovação tem limite por IP (`seguranca.tentativas.renovacao-por-ip`, 60 por minuto), com `429` e `Retry-After`. A recusa não gasta o token.

**Limpeza.** O `LimpezaDeSessoes` roda todo dia às 04:30 UTC (`sessao.limpeza-cron`) e apaga as famílias cujo prazo máximo passou há mais de 7 dias (`sessao.retencao-apos-expirar`). Até lá, um token antigo ainda é reconhecido como reuso. Uma falha da limpeza vai para o log como `ERROR` e para a métrica `criptovision.erros.internos`. Os perfis de teste desligam o agendamento (`sessao.limpeza-cron=-`) e chamam `SessaoService.excluirFamiliasExpiradas` direto.

**No navegador (etapa 2.6).** Quem usa a sessão é o gerenciador do frontend (`frontend/src/sessao/gerenciador.ts`), descrito na seção "Frontend": token de acesso só em memória, recuperação pelo cookie ao abrir o app, toda troca do cookie (login, renovação e encerramento) serializada entre as abas pela Web Locks API (decisão AB) e entrar e sair avisados às outras abas pelo `BroadcastChannel`.

**OSIV.** Com o `open-in-view` padrão, o usuário autenticado no login já está no contexto de persistência quando o `abrir` o trava, e o `bloquearPorId` devolve a mesma instância sem reler a versão. Se um logout cair entre a senha e o `abrir`, a família nasce com a versão antiga e a primeira renovação a recusa: a falha é para o lado seguro.

O cliente deve enviar o token nas próximas requisições:

```http
Authorization: Bearer TOKEN
```

### Fluxo de validação

```text
Requisição protegida
        ↓
SecurityFilter
        ↓
TokenService valida assinatura, emissor, audiência, expiração e versão
        ↓
Usuário é buscado pelo login
        ↓
A versão do token precisa ser igual à do usuário
        ↓
Autenticação é registrada no SecurityContext
        ↓
Controller recebe o Usuario autenticado
        ↓
Requisição continua
```

A aplicação utiliza sessões stateless, portanto o servidor não mantém uma sessão HTTP para o usuário. Tokens ausentes, expirados, malformados, com assinatura ou audiência inválida, revogados (versão antiga) ou emitidos para um login que não existe mais não autenticam a requisição e resultam em `401 Unauthorized`, respondido pelo `AutenticacaoEntryPoint` no formato Problem Details.

### CORS

As origens autorizadas vêm da propriedade `cors.allowed-origins`, alimentada pela variável de ambiente `CORS_ALLOWED_ORIGINS` (origens separadas por vírgula). Sem a variável, só o frontend local do React com Vite é aceito:

```text
http://localhost:5173
http://localhost:5174
```

Em produção, a variável deve conter só o domínio do frontend. As origens informadas substituem as locais, em vez de se somarem a elas.

O record `CorsProperties` valida a lista na inicialização. Ele remove espaços, barras finais e repetições, e impede a aplicação de subir quando a lista está vazia ou quando uma origem não tem o formato do cabeçalho `Origin` (esquema `http` ou `https`, host e porta opcional): sem esquema, com caminho, com query ou com o curinga `*`. A mensagem de erro mostra a origem inválida como foi digitada. Sem essa validação, uma origem mal escrita não casaria com nenhuma requisição, e o frontend falharia sem explicação.

Os métodos permitidos são `GET`, `POST`, `PUT`, `DELETE` e `OPTIONS`. O CORS não tem `allowCredentials`, e o `CorsOrigensPadraoHttpTest` trava isso: nenhum outro site lê, com o cookie da sessão, uma resposta da API. As respostas de erro, como o `401`, também levam o cabeçalho `Access-Control-Allow-Origin`, para que o frontend consiga ler o Problem Details. Requisições de origens não autorizadas recebem `403`.

---

## 7. Operações de transação

O `TransacaoController` recebe as requisições HTTP, obtém o `Usuario` autenticado e delega as operações ao `CarteiraService`.

```text
TransacaoController
        ↓
CarteiraService
        ↓
TransacaoRepository
```

O controller de transações não realiza operações de persistência diretamente.

### Concorrência

Criação, atualização e exclusão alteram o histórico que valida as próprias operações. Para que duas requisições simultâneas do mesmo usuário não validem contra o mesmo saldo, o `CarteiraService` executa a etapa de banco de cada uma por meio de `executarComHistoricoBloqueado`:

```text
TransactionTemplate inicia a transação
        ↓
UsuarioRepository.bloquearPorId (SELECT ... FOR UPDATE na linha do usuário)
        ↓
leitura do histórico, simulação e gravação
        ↓
commit libera o bloqueio
```

O bloqueio é a primeira consulta da transação. No MySQL (isolamento `REPEATABLE READ`), o snapshot de leitura é criado na primeira leitura comum; como ela ocorre depois do bloqueio, a operação enxerga tudo o que as anteriores gravaram.

A validação do ticker na Binance é feita antes de a transação começar, para que uma chamada HTTP lenta não mantenha o bloqueio nem uma conexão do banco ocupada.

O bloqueio vale por usuário: operações de usuários diferentes continuam paralelas.

As três operações também apagam, dentro da mesma transação, os snapshots do patrimônio a partir do dia (UTC) afetado: o da nova transação, o da excluída ou, na atualização, o mais antigo entre o dia antigo e o novo (decisão E). Se a validação recusar a mudança, o rollback desfaz também essa limpeza. A leitura da série calcula e grava os dias que faltam com o mesmo bloqueio (seção 9.3), então nunca grava um dia calculado com um histórico que uma escrita está mudando.

### Criação

O endpoint responsável pelo cadastro é:

```http
POST /transacoes
```

Fluxo:

1. recebe um `TransacaoRequestDTO`;
2. obtém o usuário autenticado pelo Spring Security;
3. normaliza o ticker para maiúsculas e valida os campos com Bean Validation;
4. converte o DTO para `Transacao`, com a data informada já em UTC;
5. associa a nova transação ao usuário autenticado;
6. normaliza o ticker com o `TickerNormalizer` e valida sua existência por meio do `CotacaoService`;
7. completa e valida a data (`resolverData`);
8. inicia a transação e bloqueia o histórico do usuário;
9. busca somente o histórico desse usuário em ordem cronológica;
10. reconstrói uma carteira temporária **com as transações anteriores à data da nova** e processa a nova nesse ponto. Uma venda sem saldo naquela data lança `SaldoInsuficienteException` (400);
11. reproduz o histórico inteiro com a nova transação na posição da data dela. Se uma transação posterior ficar inválida, lança `AlteracaoHistoricoInvalidaException` (409);
12. persiste a transação;
13. retorna `201 Created`.

A etapa 11 é necessária porque a data pode ser retroativa: a nova transação não é necessariamente a última do histórico. As transações com a mesma data são ordenadas pelo `id`, e a nova, que ainda não tem `id`, fica depois das que já existiam com a mesma data.

O cliente pode informar a data, mas não o ID nem o proprietário da transação. O `TransacaoRequestDTO` não possui `usuarioId`.

Um ticker inexistente na Binance retorna `400 Bad Request`. Se a Binance estiver indisponível e não houver cotação recente do ticker em cache, a criação retorna `503 Service Unavailable`.

### Consulta

Os endpoints de listagem e busca por ID também passam pelo `CarteiraService`.

A listagem utiliza a ordenação cronológica por data e ID e retorna somente as transações do usuário autenticado. A busca por ID exige simultaneamente o identificador e o proprietário.

Um ID inexistente ou pertencente a outro usuário lança `TransacaoNaoEncontradaException` e retorna `404 Not Found`. A resposta não informa se o recurso existe para outra conta.

### Atualização

O endpoint:

```http
PUT /transacoes/{id}
```

recebe o mesmo `TransacaoRequestDTO` validado utilizado na criação.

Fluxo:

1. verifica se a transação existe para o usuário autenticado, sem carregar a entidade, para responder `404` sem consultar a Binance;
2. normaliza e valida o novo ticker;
3. inicia a transação e bloqueia o histórico do usuário;
4. busca novamente a transação pelo ID e pelo usuário (ela pode ter sido excluída enquanto a operação aguardava o bloqueio);
5. cria uma transação candidata independente;
6. preserva o ID, a data e o proprietário originais;
7. substitui a transação somente em uma cópia do histórico do usuário;
8. reconstrói uma carteira temporária;
9. modifica e salva a entidade existente apenas quando o histórico simulado é válido;
10. retorna `200 OK`.

A entidade gerenciada pelo JPA não é modificada antes da validação da cópia.

Uma atualização que tornaria o histórico inconsistente lança `AlteracaoHistoricoInvalidaException` e retorna `409 Conflict`. Uma tentativa de alterar a transação de outro usuário retorna `404 Not Found` e não modifica o recurso.

### Exclusão

O endpoint:

```http
DELETE /transacoes/{id}
```

executa o seguinte fluxo:

1. inicia a transação e bloqueia o histórico do usuário;
2. busca a transação pelo ID e pelo usuário autenticado;
3. cria uma cópia do histórico desse usuário sem a transação;
4. reconstrói uma carteira temporária;
5. exclui a entidade apenas quando o histórico restante é válido;
6. retorna `204 No Content`.

Uma exclusão que tornaria o histórico inconsistente retorna `409 Conflict`. Uma tentativa de excluir a transação de outro usuário retorna `404 Not Found` e não remove o recurso.

---

## 8. Reconstrução da carteira

O estado atual da carteira não é armazenado diretamente no banco.

Sempre que um resumo ou simulação é solicitado, o sistema:

```text
Busca as transações do usuário em ordem cronológica
        ↓
Cria uma Carteira vazia
        ↓
Processa as transações individualmente
        ↓
Atualiza saldo e custo total de cada Moeda
        ↓
Produz o resultado solicitado
```

Esse modelo faz com que o histórico de transações seja a fonte principal dos dados financeiros.

### Vantagens

* o estado pode ser recalculado;
* evita duplicação entre transações e saldos;
* facilita auditoria do histórico;
* permite reconstruir a carteira após mudanças nas regras.

### Comportamento atual

- somente o histórico do usuário autenticado participa da reconstrução;
- o histórico é processado em ordem cronológica por data e ID;
- o ticker de cada transação é normalizado pelo `TickerNormalizer`;
- inconsistências durante a reconstrução interrompem o cálculo;
- a aplicação lança `HistoricoInconsistenteException`;
- a exceção identifica ID, ticker e tipo da transação;
- a causa original da inconsistência é preservada e registrada no log pelo `GlobalExceptionHandler`.

### Limitações atuais

- inconsistências do histórico vão para o log de erro (em JSON no docker-compose, com o ID da requisição) e para a métrica `criptovision.erros.internos`, mas ainda não disparam um alerta: isso depende de uma ferramenta de monitoramento, ainda não escolhida;
- a carteira é reconstruída repetidamente em diferentes endpoints.

---

## 9. Integração com a Binance

O subsistema `cotacao` consulta a Binance Public API por meio do `RestClient` do Spring, com timeouts de conexão e de leitura configuráveis.

URL-base padrão (endpoint público de dados de mercado):

```text
https://data-api.binance.vision/api/v3
```

Endpoints externos utilizados:

```text
/ticker/24hr
/klines
```

O `/ticker/24hr` é chamado com `symbol` (um par) ou `symbols` (lote de até 20 pares por requisição). O `/klines` traz as velas de um par (seção "Velas", abaixo).

A integração é utilizada para:

* consultar o preço atual;
* consultar a variação percentual das últimas 24 horas;
* validar a existência de um ticker.

### Pares utilizados

As criptomoedas são consultadas por meio de pares com USDT.

Exemplos:

```text
BTCUSDT
ETHUSDT
SOLUSDT
LINKUSDT
```

O ativo USDT não é consultado: o `CotacaoService` retorna preço `1` e variação `0`.

### Tratamento de respostas

* `400` da Binance é interpretado como ticker inválido (`TickerInvalidoException`);
* outros erros HTTP, timeouts, falhas de rede, respostas vazias ou dados inesperados geram `ServicoCotacaoIndisponivelException`. O status vai para o log: `451` é um ERROR que explica o bloqueio da região do servidor (a Binance recusa IPs dos EUA, entre outros), e `418`/`429` avisam que a Binance limitou as consultas;
* uma cotação com preço menor ou igual a zero é rejeitada;
* falhas do provedor nunca são convertidas em preço zero.

### Cache e fallback

O `CotacaoCache` mantém em memória a última cotação obtida para cada ticker:

```properties
cotacoes.cache.ttl=60s         # cotação considerada atual
cotacoes.cache.max-stale=15m   # idade máxima para uso como fallback
```

O fluxo de uma consulta é:

1. cotações dentro do TTL são servidas pelo cache;
2. os tickers restantes são consultados na Binance pela `ConsultaDeCotacoes`: em lote, ou com a consulta individual quando é um ticker só;
3. se o lote for rejeitado por ticker inválido (a Binance recusa o lote inteiro sem dizer qual), os tickers são consultados individualmente, e os inválidos são marcados como indisponíveis;
4. se a Binance estiver indisponível, é usada a última cotação com idade até `max-stale`, marcada como desatualizada;
5. sem cotação nem fallback, o ticker é marcado como indisponível.

### Proteções da consulta à Binance

A `ConsultaDeCotacoes` fica entre o `CotacaoService` (que decide o cache e o fallback) e o `CotacaoClient` (que faz o HTTP):

* **uma consulta por ticker.** Requisições simultâneas do mesmo ticker esperam a mesma chamada, em vez de cada uma ir à Binance quando o cache expira. Um lote que se sobrepõe a outro em andamento só busca o que falta. Quem espera a consulta de outra requisição desiste depois de 30 segundos, o que só acontece se algo travar;
* **consulta individual em paralelo e com prazo.** Antes, N tickers viravam N chamadas sequenciais de até 5 segundos cada. Agora são feitas em threads virtuais, até `cotacoes.individual.paralelismo` por vez (padrão 4, por causa do limite de requisições por IP da Binance), com prazo total de `cotacoes.individual.tempo-maximo` (padrão 5s). As que passam do prazo são interrompidas e usam a cotação anterior. Os logs dessas threads mantêm o ID da requisição;
* **circuit breaker (Resilience4j).** Configurado em `CotacaoConfiguration`:
    * janela das últimas 10 chamadas, decidindo a partir de 5: se metade delas falhar ou demorar mais que `cotacoes.circuit-breaker.chamada-lenta` (padrão 3s), o circuito abre;
    * aberto, as chamadas falham na hora, sem esperar os timeouts, e o resumo usa as cotações anteriores;
    * depois de `cotacoes.circuit-breaker.espera-aberto` (padrão 30s), 2 chamadas de teste decidem se ele fecha;
    * só a indisponibilidade conta como falha: um ticker inválido (`400`) é uma resposta normal;
    * as mudanças de estado vão para o log (WARN ao abrir);
    * o estado aparece na métrica `resilience4j.circuitbreaker.state{name="binance"}`, com as chamadas e a taxa de falhas.

O pior caso de uma requisição passou a ser limitado: o lote (até `connect-timeout` + `read-timeout`) e, se ele for recusado, a consulta individual (até `tempo-maximo`). Com a Binance fora do ar, o circuito abre depois de poucas falhas e as requisições seguintes respondem na hora.

Na validação de ticker durante a criação e a atualização de transações, uma cotação dentro da janela de fallback também é aceita quando o provedor está indisponível.

O cache é local a cada instância da aplicação e é perdido quando ela reinicia.

### Normalização de nomes

O `TickerNormalizer` remove espaços, converte para maiúsculas e mapeia alguns nomes conhecidos:

```text
BITCOIN → BTC
ETHEREUM → ETH
SOLANA → SOL
CHAINLINK → LINK
LNK → LINK
```

Tickers que não aparecem nessa lista são utilizados diretamente.

### Configuração

```properties
binance.api.base-url=${BINANCE_API_BASE_URL:https://data-api.binance.vision/api/v3}
cotacoes.http.connect-timeout=${COTACOES_CONNECT_TIMEOUT:3s}
cotacoes.http.read-timeout=${COTACOES_READ_TIMEOUT:5s}
cotacoes.cache.ttl=${COTACOES_CACHE_TTL:60s}
cotacoes.cache.max-stale=${COTACOES_CACHE_MAX_STALE:15m}
cotacoes.individual.paralelismo=${COTACOES_INDIVIDUAL_PARALELISMO:4}
cotacoes.individual.tempo-maximo=${COTACOES_INDIVIDUAL_TEMPO_MAXIMO:5s}
cotacoes.circuit-breaker.espera-aberto=${COTACOES_CIRCUIT_BREAKER_ESPERA:30s}
cotacoes.circuit-breaker.chamada-lenta=${COTACOES_CIRCUIT_BREAKER_CHAMADA_LENTA:3s}
```

### Região do servidor

A Binance recusa consultas de algumas regiões (os EUA, por exemplo) com HTTP `451`. Isso não tem conserto no código: o servidor precisa estar numa região aceita. O README mostra como conferir da VPS antes do deploy. Se acontecer em produção, o log mostra um ERROR com o `451`, o circuito abre e o resumo segue com as cotações anteriores, até elas passarem de 15 minutos.

### Velas

O `GET /api/v1/ativos/{ticker}/velas` (as regras estão na seção 22.1 de `docs/BUSINESS_RULES.md`) usa o `/klines` da Binance com as mesmas proteções das cotações:

* `BinanceVelasClient` (interface `VelasClient`): o mesmo `RestClient`, montado por `BinanceCotacaoClient.criarRestClient` com os timeouts de `cotacoes.http.*`, e o mesmo tratamento de status (`400` vira ticker inválido; `418`, `429` e `451` vão para o log e viram indisponibilidade). Cada vela vem como um array, com os instantes em milissegundos e os preços em texto, convertidos para `BigDecimal` exatos. Uma linha fora do formato ou com valor negativo é falha do provedor, nunca zero. É um bean separado do `BinanceCotacaoClient` para os testes trocarem um sem o outro;
* `ConsultaDeVelas`: consultas iguais e simultâneas (ticker, intervalo, início e limite) esperam a mesma chamada, e toda chamada passa pelo circuit breaker da Binance, o mesmo das cotações: velas e cotações abrem e fecham o circuito juntas, porque o limite de requisições da Binance é por IP;
* `VelasService`: o cache (Caffeine, até 2.000 pares de ticker e intervalo), com o tempo de cada intervalo em `IntervaloDeVela` (de 30 segundos no `15m` a 30 minutos no `1M`), medido pelo `Clock`. Cada consulta traz as 500 velas mais recentes, e um limite menor sai do mesmo cache. Com a Binance fora do ar, devolve a consulta anterior de até 1 dia, marcada como desatualizada; um ticker que a Binance não conhece fica guardado por 10 minutos. O USDT responde `400` antes de qualquer chamada.

A 2.4d usa o mesmo `VelasClient`, com o `startTime`, para carregar os fechamentos diários desde a primeira transação.

### Limitações atuais

* o cache, a coalescência das consultas e o circuit breaker são locais a cada instância;
* somente pares com USDT são suportados.

---

## 9.1 Câmbio USD/BRL (PTAX do Banco Central)

O pacote `cambio` guarda a PTAX de fechamento do dólar, a taxa oficial que o Banco Central publica uma vez por dia útil, por volta das 13h de Brasília (decisão N do `PLANO_ETAPAS.md`). Não é cotação em tempo real, e por isso a resposta sempre traz a data do boletim.

**Fonte.** A API Olinda, recurso `CotacaoDolarPeriodo`, que traz compra, venda e o horário de cada boletim (a SGS 1, usada pelo Carteira Geral, só tem a venda). Formato conferido em 2026-12-03:

```text
GET https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)
    ?@dataInicial='MM-dd-aaaa'&@dataFinalCotacao='MM-dd-aaaa'&$top=1000&$format=json&$select=cotacaoCompra,cotacaoVenda,dataHoraCotacao

{"value":[{"cotacaoCompra":5.59060,"cotacaoVenda":5.59120,"dataHoraCotacao":"2026-12-02 13:03:17.77758"}]}
```

As taxas são números JSON com até 5 casas, lidos direto como `BigDecimal`; o horário é de Brasília, com 1 a 6 dígitos de fração, e vira UTC. Um período sem dia útil devolve a lista vazia. A URI é montada como texto, porque a Olinda espera as aspas, a arroba e o cifrão literais. O `BcbPtaxClient` recusa a resposta inteira (`CambioIndisponivelException`) se um boletim vier sem data, com data fora do formato, com taxa não positiva ou fora do `DECIMAL(12, 6)`.

**Tabela.** `cambio_ptax` (V8): `data` (chave, o dia do boletim em Brasília), `compra` e `venda` em `DECIMAL(12, 6)` e `publicada_em` (UTC). O plano previa `DECIMAL(12, 4)`, a escala da PTAX oficial; a escala 6 guarda as 5 casas que a Olinda manda sem arredondar. Dia sem boletim (fim de semana, feriado) não tem linha, e não há calendário de feriados. É dado de mercado, não pessoal.

**Atualização.** O `AtualizacaoDoCambio` roda:

* na subida da API (`ApplicationReadyEvent`), no agendador do Spring, em segundo plano: a primeira carga não atrasa a API;
* nos dias úteis, a cada 30 minutos das 13h às 19h30 de Brasília (`cambio.atualizacao-cron`, `0 0,30 13-19 * * MON-FRI`, fuso `America/Sao_Paulo`).

Cada execução busca do dia seguinte ao último boletim gravado até hoje (em Brasília); com o boletim de hoje já gravado, não consulta nada. Na primeira vez, com a tabela vazia, busca desde 2009-01-01 em blocos de um ano (18 consultas), para cobrir qualquer data de transação aceita. Cada bloco é gravado assim que chega, então uma falha no meio da carga não perde os anteriores, e a próxima execução continua dali. A gravação é idempotente: datas já gravadas são ignoradas, porque o boletim de fechamento não muda. O `CambioService.atualizar` é `synchronized`, para a execução da subida e a agendada nunca se cruzarem; com mais de uma instância, entra a trava distribuída do #28.

**Falhas.** O Banco Central fica fora do circuit breaker da Binance e tem timeouts próprios (`CAMBIO_CONNECT_TIMEOUT`, 5 s, e `CAMBIO_READ_TIMEOUT`, 30 s, porque um bloco de um ano tem uns 250 boletins). Uma requisição de usuário nunca consulta o Banco Central, só o banco de dados. Uma falha não apaga nada: vai para o log (WARN), conta em `criptovision.cambio.atualizacao` com `resultado=falha` e a API segue com o último boletim gravado. Erro inesperado (do banco, por exemplo) vai para o log como ERROR e também para `criptovision.erros.internos`.

**Consulta.** `GET /api/v1/cambio/usd-brl` devolve o boletim mais recente: `data`, `venda`, `compra`, `variacao`, `dataAnterior` e `publicadaEm`. A variação compara a venda com a do boletim anterior gravado (não com o dia anterior do calendário): `(venda − vendaAnterior) × 100 ÷ vendaAnterior`, com 8 casas e `HALF_UP`, nula se não houver boletim anterior. Sem nenhum boletim gravado (a primeira carga não terminou), `503` em `ProblemDetail`.

`CambioService.ptaxEm(data)` dá a PTAX válida numa data: a do boletim do dia ou, sem ele (fim de semana, feriado, hoje antes da publicação), a do último dia anterior com boletim. A série em BRL do gráfico de patrimônio (2.4e) e o IR vão usá-la; nesta etapa, o histórico não tem endpoint.

### Configuração

```properties
cambio.bcb.base-url=${CAMBIO_BCB_BASE_URL:https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata}
cambio.http.connect-timeout=${CAMBIO_CONNECT_TIMEOUT:5s}
cambio.http.read-timeout=${CAMBIO_READ_TIMEOUT:30s}
cambio.atualizar-na-subida=${CAMBIO_ATUALIZAR_NA_SUBIDA:true}
cambio.atualizacao-cron=0 0,30 13-19 * * MON-FRI
```

Os dois perfis de teste apontam a URL para `http://localhost` e desligam a execução da subida e a agendada (`cambio.atualizacao-cron=-`): nenhum teste chama o Banco Central.

## 9.2 Preços diários

A série do gráfico de patrimônio (etapa 2.4e) precisa do preço de cada ativo em cada dia. A tabela `precos_diarios` (V10) guarda o fechamento diário de cada ativo em uso, no dia UTC (decisão AK do `PLANO_ETAPAS.md`), vindo das velas diárias da Binance:

```text
ticker      VARCHAR(20)      parte da chave
data        DATE             parte da chave (o dia UTC da vela)
fechamento  DECIMAL(38, 18)  CHECK > 0
```

É dado de mercado, compartilhado entre os usuários: não tem usuário nem nada pessoal, e por isso não entra na exportação nem na exclusão da conta. A entidade `PrecoDiario` implementa `Persistable`, como a `CambioPtax`, para o `saveAll` não fazer um SELECT antes de cada INSERT.

**Carga (`PrecosDiariosService.atualizar`).**

* Os tickers em uso vêm de `PrecoDiarioRepository.tickersEmUso`, com a data da primeira transação de cada um. É a única consulta de transações sem filtro de usuário, de propósito: o resultado é só o ticker e a data mais antiga, sem dizer de quem é nem quantas transações há. Os tickers passam pelo `TickerNormalizer` (`bitcoin` e `BTC` viram um só); o USDT e os fora do formato atual ficam de fora.
* Cada ticker é carregado desde o dia da primeira transação até ontem (UTC), em blocos de 1.000 dias: cada bloco é uma chamada ao `/klines` com `startTime`, pela `ConsultaDeVelas` (coalescência e o circuit breaker da Binance, seção 9). A vela de hoje, ainda em formação, nunca é gravada.
* Idempotente: só busca os dias depois do último gravado e, se uma transação retroativa trouxe o início para trás, os dias antes do primeiro. A gravação ainda ignora as datas que já existem. Um buraco no meio não é buscado de novo.
* Dias sem vela (antes da listagem do par, decisão AF, ou uma falha da Binance) ficam sem linha, nunca com zero. Um ativo usado antes da listagem custa uma chamada por execução, que confirma que não há dias antes do primeiro gravado. Na série (2.4e), esses dias usam o preço da última transação do usuário no ativo, marcados como estimados.
* Um ticker que a Binance não tem é pulado com um WARN, e os outros seguem. A Binance fora do ar interrompe a execução: os blocos já gravados ficam, e a próxima execução continua de onde parou.
* `synchronized`: a execução da subida e a agendada nunca rodam juntas na mesma instância. Com mais de uma instância, as duas podem buscar os mesmos dias, e a chave primária recusa a gravação em dobro (a execução falha e a próxima segue). Uma trava distribuída entra com o ShedLock (veja a dívida 14 da seção 15).

**Agendamento (`AtualizacaoDosPrecosDiarios`).** Na subida da API, em segundo plano pelo `TaskScheduler` (`precos.atualizar-na-subida`, `PRECOS_ATUALIZAR_NA_SUBIDA`, padrão `true`), e todo dia às 00h10 UTC (`precos.atualizacao-cron`, `0 10 0 * * *`), quando a vela de ontem já fechou. Cada execução conta em `criptovision.precos.atualizacao` (`resultado` `sucesso` ou `falha`); um erro inesperado também vai para `criptovision.erros.internos`.

**Leitura.** `PrecosDiariosService.fechamentosEntre(ticker, de, ate)` devolve um `NavigableMap` de data para fechamento, sem os dias sem preço. Quem lê é a série do patrimônio (seção 9.3), ao calcular os dias que ainda não viraram snapshot.

```properties
precos.atualizar-na-subida=${PRECOS_ATUALIZAR_NA_SUBIDA:true}
precos.atualizacao-cron=0 10 0 * * *
```

Os dois perfis de teste desligam a execução da subida e a agendada (`precos.atualizacao-cron=-`).

## 9.3 Evolução do patrimônio

`GET /api/v1/carteira/evolucao?periodo=24H|7D|30D|1A|TUDO&moeda=USD|BRL` (padrões `30D` e `USD`) devolve a série do gráfico de patrimônio: pontos `{ instante, valor, custo, estimado }`, do mais antigo ao de agora. `valor` é o saldo de cada ativo naquele momento × o preço dele, e `custo` é o custo das posições naquele momento (o mesmo `custoTotal` do replay). As regras de negócio estão na seção 22.3 do `BUSINESS_RULES.md`; aqui fica o funcionamento.

**Snapshots (`snapshots_patrimonio`, V11).** O fechamento de cada dia UTC da carteira de um usuário, em USDT:

```text
usuario_id  BIGINT           parte da chave, FK para usuarios com ON DELETE CASCADE
data        DATE             parte da chave (o dia UTC)
valor       DECIMAL(38, 18)  saldo × fechamento do dia, somado
custo       DECIMAL(38, 18)  custo das posições no fim do dia
compras     DECIMAL(38, 18)  o que entrou no dia em compras (quantidade × preço + taxa)
vendas      DECIMAL(38, 18)  o que saiu no dia em vendas (quantidade × preço − taxa)
```

O `CHECK` recusa valores negativos. `compras` e `vendas` ficam prontos para o TWR da 3.1. Os valores são arredondados a 18 casas (`HALF_UP`), a escala da coluna: o produto exato de um saldo de 18 casas por um preço de 18 casas teria 36. Os pontos que não vêm do banco recebem o mesmo arredondamento, para o valor de um dia não depender de ele estar no cache.

É um cache (decisão E): tudo sai das transações e de `precos_diarios`, que nunca mudam um dia já gravado. Por isso:

* criar, editar ou excluir uma transação apaga os snapshots a partir do dia afetado (seção 7);
* só é gravado o dia em que todos os ativos com saldo tinham preço diário. Um dia estimado (sem preço, decisão AF) não é gravado e é recalculado a cada leitura: o preço dele ainda pode chegar, numa carga atrasada ou depois de uma transação retroativa. Com isso, a carga dos preços diários não precisa invalidar nada. O plano previa uma coluna `estimado` na tabela; ela saiu, porque nenhum snapshot gravado seria estimado;
* o dia de hoje nunca é gravado: o último ponto é o ao vivo;
* não há job diário: os dias que faltam são calculados na leitura.

**Dias (30D, 1A e Tudo).** O período começa 30 ou 365 dias antes de hoje (UTC), ou no dia da primeira transação no Tudo, e nunca antes dela; termina ontem. O ponto de um dia tem o instante do fim do dia UTC (`D+1T00:00:00Z`, 21h de `D` em Brasília). `EvolucaoDoPatrimonioService`:

1. lê os snapshots do período, sem bloqueio. Se estão todos lá, a série sai deles;
2. senão, entra em `CarteiraService.executarComHistoricoBloqueado` (o `SELECT ... FOR UPDATE` do usuário como primeira consulta), relê o histórico e os snapshots, e calcula os dias que faltam numa passada só: reproduz o histórico até o primeiro dia que falta e segue dia a dia, aplicando as transações de cada dia (`CarteiraService.aplicarNaCarteira`, o mesmo passo do replay do resumo) e avaliando a carteira no fim dos dias que faltam, com os fechamentos de `PrecosDiariosService.fechamentosEntre`, lidos uma vez por ativo;
3. grava os dias não estimados e devolve a série. O ponto ao vivo usa o histórico lido com o bloqueio.

Com o bloqueio, uma leitura e uma escrita do mesmo usuário nunca se cruzam: ou a escrita termina antes (e a leitura enxerga a transação nova), ou a leitura grava antes (e a escrita apaga o que ficou velho). Duas leituras simultâneas também se serializam, e a segunda encontra os dias que a primeira gravou. Nada dentro do bloqueio chama a Binance: os preços diários estão no banco.

**Horas (24H e 7D).** Um ponto por hora (24 ou 168), no fechamento de cada vela de 1h (`abertaEm + 1h`), até a última hora cheia, sem gravar nada (decisão AJ). O saldo de cada hora sai do mesmo replay incremental, e o preço, das velas de 1h do `VelasService` (as 500 mais recentes, com o cache e o fallback da seção 9). Velas indisponíveis (Binance fora do ar sem consulta anterior, ou par que ela não tem) deixam os pontos do ativo estimados, com um WARN, sem derrubar a série.

**Ponto ao vivo.** O último ponto é agora: o histórico inteiro pelas cotações do `CotacaoService`, como o resumo. Um ativo sem cotação entra estimado. Um ponto encerrado no mesmo instante de agora sai, para os instantes da série serem estritamente crescentes.

**Estimativa (decisão AF).** Um ativo com saldo e sem preço num ponto entra pelo preço da última transação do usuário nele até ali, e o ponto sai com `estimado = true`. Nunca entra como zero. O USDT vale sempre 1.

**BRL.** Cada ponto é convertido pela PTAX de venda válida na data dele em Brasília (a do boletim daquele dia ou do último anterior, regra da 2.3). `CambioService.vendasValidasEntre` lê os boletins do período numa consulta só. Sem boletim para alguma data (a primeira carga do câmbio não terminou), `503`. O custo em BRL é o custo em USDT convertido pela PTAX do ponto, não o que foi pago em reais na compra (isso fica para o IR). USD são os valores em USDT, sem conversão, e a resposta traz `moeda: "USDT"`.

**Transação antiga sem data.** A coluna `data` aceita `NULL` (dívida 10). Uma transação assim fica depois de todos os pontos, como no replay (`nullsLast`), e só entra no ponto ao vivo; ela também não invalida snapshots.

---

## 10. Endpoints atuais

## Autenticação

```http
POST /auth/register
POST /auth/login
POST /auth/logout      (autenticado)
PUT  /auth/senha       (autenticado)
```

## Transações

```http
GET    /transacoes
POST   /transacoes
GET    /transacoes/{id}
PUT    /transacoes/{id}
DELETE /transacoes/{id}
```

## Carteira

```http
GET /carteira/total
GET /carteira/resumo
GET /carteira/simulador/dca?ticker=&aporte=&preco=
GET /carteira/simulador/venda?ticker=&precoAlvo=
```

## Análises

```http
GET /analise/aportes-por-moeda
```

## Conta

```http
GET  /conta/exportacao   (autenticado)
POST /conta/exclusao     (autenticado)
```

## Saúde

```http
GET /saude
```

Público, para um monitor de disponibilidade: responde `{"status":"UP"}` com `200`, ou `DOWN` com `503` quando o banco não responde, sem nenhum outro detalhe. O health completo e as métricas ficam na porta de gerenciamento (veja "Observabilidade" na seção 12).

Todos os endpoints de transações, carteira e análises exigem autenticação e operam exclusivamente sobre os dados do usuário identificado pelo JWT.

## API v1 (frontend)

```http
GET    /api/v1/carteira/resumo
GET    /api/v1/carteira/totais
GET    /api/v1/carteira/evolucao?periodo=&moeda=
GET    /api/v1/ativos/{ticker}
GET    /api/v1/ativos/{ticker}/velas?intervalo=&limite=
GET    /api/v1/cotacoes/{ticker}
GET    /api/v1/transacoes?ticker=&tipo=&de=&ate=&pagina=&tamanho=
POST   /api/v1/transacoes
GET    /api/v1/transacoes/{id}
PUT    /api/v1/transacoes/{id}
DELETE /api/v1/transacoes/{id}
POST   /api/v1/contas                 (público)
POST   /api/v1/sessao                 (público: login)
POST   /api/v1/sessao/renovacao       (cookie da sessão)
POST   /api/v1/sessao/encerramento    (cookie da sessão)
GET    /api/v1/cambio/usd-brl
```

Contrato do frontend novo, ao lado dos endpoints acima, que não mudam (o Carteira Geral consome `/auth/login` e `/carteira/resumo`). Os cálculos e as regras são os mesmos; muda a forma:

* todo valor financeiro é string decimal (`"0.015"`), na resposta e na entrada; número JSON na entrada responde 400;
* instantes em ISO 8601 UTC com `Z` (a coluna `data` guarda UTC sem fuso, e o DTO acrescenta o `Z`);
* nenhuma entidade na resposta;
* o resumo traz, por ativo, o `custoTotal` exato (as simulações do front partem dele, decisão F) e a variação de 24 horas também em valor (`variacao24hValor`);
* a listagem é paginada (`pagina` a partir de 0, `tamanho` de 1 a 100, padrão 20), da mais nova para a mais antiga, com filtros opcionais: `ticker` (normalizado como no cadastro), `tipo`, `de` (inclusivo) e `ate` (exclusivo), estes em ISO 8601 com fuso;
* `POST` responde 201 com `Location: /api/v1/transacoes/{id}`;
* o cadastro responde 201 só com o login, sem abrir a sessão: o frontend chama o login em seguida. A sessão está descrita em "Sessão do frontend" na seção 6;
* o câmbio traz a data do boletim como `AAAA-MM-DD`, sem hora (seção 9.1);
* a evolução do patrimônio traz os pontos do gráfico, em USDT ou BRL, marcando os estimados (seção 9.3).

O caminho é literal: os Caddyfiles repassam `/api/*` sem tirar o prefixo, e o front chama a mesma origem.

### Contrato versionado e cliente gerado

O documento do grupo `v1` fica versionado em `contratos/openapi-v1.json`, na raiz. O `ContratoOpenApiV1Test` gera o `/v3/api-docs/v1` e o compara com o arquivo (as chaves saem ordenadas por `springdoc.writer-with-order-by-keys`); mudar o contrato sem atualizar o arquivo quebra o build. Para atualizar de propósito:

```bash
cd backend && ./mvnw test -Dtest=ContratoOpenApiV1Test -Dcontrato.atualizar=true
cd ../frontend && npm run gerar:api
```

O Orval (`frontend/orval.config.ts`) lê esse arquivo e gera, em `frontend/src/api/gerado/`, as funções e os hooks do TanStack Query (com o cliente `src/api/cliente-http.ts`, que transforma um status de erro em `ErroDaApi` com o `ProblemDetail` e o `X-Request-Id`) e, em `src/api/gerado/zod/`, os schemas Zod. O gerado é versionado, e o job `frontend` do CI gera de novo e falha se algo mudar.

A documentação interativa fica em `/swagger-ui.html` (com um seletor entre os grupos `v1` e `atual`) e a especificação OpenAPI em `/v3/api-docs`, `/v3/api-docs/v1` e `/v3/api-docs/atual`.

---

## 11. Fluxo do resumo da carteira

O endpoint principal do dashboard é:

```http
GET /carteira/resumo
```

Fluxo:

```text
CarteiraController
        ↓
CarteiraService.obterResumoGeral
        ↓
Busca do histórico do usuário autenticado
        ↓
Reconstrução da carteira
        ↓
CotacaoService.buscarCotacoes (lote, cache e fallback)
        ↓
Cálculo das métricas por ativo
        ↓
Cálculo das métricas gerais
        ↓
ResumoCarteiraDTO
```

Para cada ativo com saldo positivo, o resumo contém atualmente:

```text
ticker
saldo
precoAtual
precoMedio
valorTotalUSD
porcentagemPNL
variacao24h
cotacaoDisponivel
cotacaoDesatualizada
cotacaoAtualizadaEm
```

Quando não há cotação nem fallback para um ativo, ele continua na lista com `cotacaoDisponivel = false`, e `precoAtual`, `valorTotalUSD`, `porcentagemPNL`, `variacao24h` e `cotacaoAtualizadaEm` ficam nulos.

O resumo geral contém:

```text
valorTotalCarteira          valor atual das posições com cotação
pnlGeral                    PNL não realizado das posições com cotação
variacao24hCarteira         variação estimada em 24 horas
ativos                      lista de ativos
cotacoesAtualizadasEm       horário da cotação mais antiga utilizada
cotacoesParciais            há ativos sem cotação ou com cotação de fallback
ativosSemCotacao            tickers sem cotação nem fallback
```

Uma falha de cotação não derruba o resumo: os demais ativos continuam sendo calculados e a resposta informa que os dados são parciais.

---

## 12. Docker

O repositório é um monorepo. A API fica em `backend/`, o frontend em `frontend/`, e a orquestração, na raiz:

```text
backend/Dockerfile
backend/.dockerignore
frontend/Dockerfile
frontend/.dockerignore
frontend/Caddyfile
docker-compose.yml
Caddyfile
backup/Dockerfile
backup/backup.sh
scripts/testar-stack.sh
```

O `docker-compose.yml` fixa o nome do projeto (`name: gerenciamento_investimentos_cripto`). O Compose prefixa os volumes com esse nome, então o volume do MySQL é o mesmo em qualquer pasta onde o repositório estiver. Sem o nome fixo, ele viria da pasta, e um clone em outra pasta criaria um volume novo e vazio.

O Docker Compose define:

* um container MySQL 8.0 (`db`);
* um container para a API construída a partir do código atual (`api`);
* um container para o frontend (`frontend`), publicado em `127.0.0.1:5173`;
* um container Caddy (`caddy`), só no perfil `producao`;
* volumes persistentes para o banco (`mysql_data`) e para os certificados do Caddy (`caddy_data` e `caddy_config`);
* credenciais, segredos e configuração recebidos por variáveis de ambiente.

Há dois modos de execução:

| Comando | Modo | Acesso |
| --- | --- | --- |
| `docker compose up --build` | desenvolvimento | API em `http://localhost:8080` e MySQL em `localhost:3307`, sem HTTPS |
| `docker compose --profile producao up -d --build` | produção (VPS) | Caddy em `80` e `443`, com HTTPS no domínio de `DOMINIO` |

O Compose monta `SESSAO_ORIGENS` a partir de `DOMINIO_APP` (`https://DOMINIO_APP`) ou, sem ele, usa o frontend local (`http://localhost:5173`), sem variável nova no `.env`.

Em ambos os modos, as portas da API e do MySQL são publicadas só em `127.0.0.1`. Na VPS, o único acesso de fora é pelo Caddy. Isso importa porque o Docker publica portas por fora do firewall do sistema (`ufw`). Na VPS, definir `COMPOSE_PROFILES=producao` no `.env` faz os comandos do Compose incluírem o Caddy sem o `--profile`.

### HTTPS com o Caddy

```text
Internet
   │ 443 (HTTPS)      80 → redireciona para 443
   ▼
Caddy ──HTTP, rede interna do Docker──▶ api:8080 ──▶ db:3306
```

O `Caddyfile` usa o domínio de `DOMINIO`. Para ele, o Caddy emite e renova sozinho o certificado do Let's Encrypt, que fica no volume `caddy_data`, e redireciona HTTP para HTTPS. Sem `DOMINIO`, o container do Caddy termina com uma mensagem pedindo a variável. A checagem fica no container, e não no Compose, porque o Compose interpola o arquivo inteiro mesmo sem o perfil ativo, e exigir a variável ali quebraria o modo de desenvolvimento.

O Caddy repassa para a API o IP real do cliente em `X-Forwarded-For` e o protocolo original em `X-Forwarded-Proto`, descartando os valores que o próprio cliente enviar. No Compose, a API roda com `SERVER_FORWARD_HEADERS_STRATEGY=native`: o Tomcat só aceita esses cabeçalhos vindos de IPs internos, como o do Caddy na rede do Docker. Com isso:

* os limites por IP do login e do cadastro usam o IP do cliente, e não o do Caddy;
* a API reconhece que a requisição chegou por HTTPS, e o Spring Security envia o cabeçalho `Strict-Transport-Security` (HSTS).

Fora do Compose, a propriedade `server.forward-headers-strategy` fica em `none` por padrão. Sem um proxy na frente, aceitar esses cabeçalhos permitiria a um cliente forjar o próprio IP. O `ProxyReversoHttpTest` e o `SemProxyReversoHttpTest` cobrem os dois casos num Tomcat real. O passo a passo de deploy numa VPS está no README.

### Frontend

O frontend (`frontend/`) é uma SPA em Vite, React e TypeScript strict, com npm e lockfile. A base veio na etapa 2.5, o login, o cadastro e a sessão na 2.6, a Visão geral na 2.7, os Ativos na 2.8, a Nova transação na 2.9a, as Transações na 2.9b e as Simulações na 2.10.

Organização de `frontend/src`, por assunto, com os testes (`*.test.ts(x)`) ao lado do código:

* `api/`: o cliente gerado pelo Orval (`gerado/`), o `cliente-http.ts` (o mutator, descrito abaixo em "Sessão no navegador"; um erro vira `ErroDaApi`, com o `ProblemDetail`, o `X-Request-Id` e, num `429`, os segundos do `Retry-After`), as mensagens de erro (`erros.ts`: o `detail` do `ProblemDetail` tem preferência; sem ele, uma frase pelo status; falha do `fetch` é falta de conexão) e o `QueryClient` (`cliente-de-consultas.ts`: repete só falha de rede e 5xx, até duas vezes; nunca repete escrita);
* `rotas.tsx`: todas as rotas do `react-router` em modo biblioteca (decisão AM), numa lista que os testes montam num roteador em memória. As privadas passam pela `RotaPrivada`, que mostra um esqueleto enquanto a sessão é verificada e manda ao `/entrar` sem sessão, guardando de onde o usuário veio (`caminhoDeVolta` só aceita caminho do próprio app: quem decide é o leitor de URL do navegador, com a origem do app como base, porque ele lê `//site`, uma barra invertida ou uma tabulação como outro site). As telas das etapas seguintes (Alocação, Alertas, Imposto de Renda) não têm rota nem item no menu até existirem;
* `sessao/`: o gerenciador da sessão (`gerenciador.ts`, descrito abaixo), o contexto do React que o acompanha (`sessao.tsx`, com `useSyncExternalStore`), a `RotaPrivada` e o `useSair`. A sessão está `verificando` (ao abrir o app), `anonima` (com o motivo: `sem-sessao`, `expirou` ou `saiu`), `autenticada` (com o login) ou `indisponivel` (a verificação ficou sem resposta: a tela mostra o erro e "Tentar de novo");
* `paginas/acesso/`: as telas de entrar (`/entrar`) e de criar conta (`/cadastro`), numa moldura comum que leva quem já está conectado de volta à tela pedida e mostra um esqueleto enquanto a sessão é verificada. Os formulários usam os schemas Zod gerados (`AbrirSessaoBody` e `CadastrarContaBody`, este com uma frase própria para o padrão do login), `method="post"` (se o JavaScript falhar, a senha não vai para a URL), os `autocomplete` dos gerenciadores de senha e o `CampoDeSenha`, com o botão "Mostrar" (`aria-pressed`). O `409` do cadastro vai para o campo do login; um `429` para o botão de enviar até o fim do `Retry-After` (`useContagemRegressiva`);
* `carteira/`: o que a Visão geral e os Ativos dividem. `carteira.ts` tem a parte sem React (carteira vazia, custo das posições pela soma dos `custoTotal`, ordem por valor, alocação, as duas maiores posições para as velas e os pontos dos gráficos), testada à parte. `atualizacao.ts` tem o `useResumo` e o `useDetalheDoAtivo`, com `refetchInterval` de 60 s (o TanStack Query para com a aba escondida): as duas telas usam o mesmo cache do resumo;
* `paginas/visao-geral/`: a Visão geral (2.7, regras em BUSINESS_RULES §22.4). A página busca o resumo pelo `useResumo` e mostra, em cada situação, um esqueleto, o erro com "Tentar de novo", a carteira vazia, ou os dados com um aviso se a atualização falhou. O gráfico de evolução (`GraficoDeEvolucao`) pede a série na moeda do seletor, mantém o gráfico anterior enquanto o novo período chega (`keepPreviousData`) e formata pela moeda da resposta, não pela do seletor. Cada mini vela (`MiniVelas`) e o gráfico de evolução têm o próprio carregamento e o próprio erro: um falhar não derruba o resto da tela. O ticker de cada ativo da tabela abre a tela dele;
* `paginas/ativos/`: os Ativos (2.8, regras em BUSINESS_RULES §22.5), em `/ativos` e `/ativos/:ticker`. `ativos.ts` tem a parte sem React (a lista, o ativo aberto por padrão, os intervalos das velas, os caminhos e os rótulos). A `PaginaAtivos` lê o resumo (`useResumo`) para a lista lateral (`ListaDeAtivos`, um `<nav>` com `aria-current` só no ativo da URL) e abre o `PainelDoAtivo` do ticker da URL ou da maior posição. O painel busca o detalhe (`useDetalheDoAtivo`) e tem o próprio carregamento, o erro e o `404` ("não está na sua carteira"); quando o backend normaliza um nome (`bitcoin` → `BTC`), ele grava o detalhe no cache do ticker e troca a URL com `replace`. O intervalo das velas fica na URL (`?intervalo=4h`) e acompanha a troca de ativo; o `GraficoDoAtivo` usa a validade de cada intervalo como `staleTime` e `refetchInterval`. Abaixo de 1024px, uma classe no layout esconde o detalhe em `/ativos` e a lista em `/ativos/:ticker` (só CSS: o detalhe de `/ativos` ainda é buscado no celular);
* `paginas/nova-transacao/`: a Nova transação (2.9a, regras em BUSINESS_RULES §22.6), em `/transacoes/nova`, dentro do `Dialogo`. `nova-transacao.ts` tem a parte sem React (validação de cada campo com as regras do backend, data com o fuso, quantidade a partir do total, o corpo da API, conferido no fim pelo `CadastrarTransacaoBody` gerado, e a prévia), testada à parte. O `FormularioDaTransacao` usa o `react-hook-form` com um `resolver` próprio sobre essa validação (o `react-hook-form` pega o `resolver` novo a cada render, então ele vê o saldo de hoje sem `ref`). O ticker é consultado só depois de 400 ms sem digitar (`useValorAtrasado`): a cotação (`useObterCotacao`) preenche o preço e a posição de hoje (`useObterAtivo`, com o `404` como posição vazia) alimenta a prévia e o saldo da venda. Registrada a transação, o cache do TanStack Query inteiro é invalidado (resumo, ativos, evolução e listas mudaram) e a tela vai para `/ativos/:ticker` com `replace`, levando no estado da navegação o que foi registrado, que a `PaginaAtivos` confirma com um `role="status"`. O formulário também serve à edição da 2.9b (`modo: 'edicao'`): abre com os valores da transação (`camposDaTransacao`), o preço registrado conta como digitado (a cotação não o troca), o saldo da venda não conta a transação editada (`saldoDisponivel`) e a prévia não mostra o efeito (decisão AX);
* `paginas/transacoes/`: as Transações (2.9b, regras em BUSINESS_RULES §22.7), em `/transacoes`. `transacoes.ts` tem a parte sem React (os filtros e a página na URL, o período em instantes com o fuso e os textos), testada à parte. A `PaginaTransacoes` lê os filtros da URL (`?ativo=BTC&tipo=VENDA&de=2026-01-01&ate=2026-06-30&pagina=2`) e busca a página com `useListarTransacoes` e `keepPreviousData`. Cada mudança de filtro parte da última busca pedida, guardada num `ref`, e não só da do último render: o `setSearchParams` do `react-router` monta a URL nova a partir da busca do render, e a navegação no navegador não é imediata, então dois filtros mudados em seguida perderiam o primeiro (achado na conferência no Edge). Os campos de data guardam o que a pessoa digita e só mudam a URL com um dia completo, de ano com 4 dígitos. A edição é uma rota filha (`/transacoes/:id/editar`, `PaginaEditarTransacao`), num `Dialogo` sobre a lista, que fica montada atrás (o `useOutlet` passa a ela o aviso de alterada). Ela busca a transação (`useBuscarTransacao`) e abre o mesmo `FormularioDaTransacao` da 2.9a no modo `edicao`, que manda o `PUT`. A exclusão é um `Dialogo` aberto pelo estado da lista (`ExclusaoDaTransacao`), sem rota. Depois de alterar ou excluir, o cache inteiro é invalidado, como no cadastro;
* `paginas/simulacoes/`: as Simulações (2.10, regras em BUSINESS_RULES §22.8), em `/simulacoes`. `simulacoes.ts` tem a parte sem React (os modos e o ativo na URL, os ativos simuláveis, os campos iniciais, a posição exata do resumo e as posições da régua), testada à parte. A `PaginaSimulacoes` lê só o resumo (`useResumo`): nenhuma simulação chama a API (decisão AA). O modo (`?modo=nova-compra`) escolhe um de três componentes (`ModoPrecoAlvo`, `ModoNovaCompra`, `ModoVendaParcial`), que fazem as contas de `calculos/` a cada render, sem `useMemo` (são poucas operações de `Decimal`). Os campos ficam num mapa por ticker na página, então trocar de ativo ou de modo não perde o que foi digitado; um ativo novo entra no mapa no próprio render (o ajuste de estado durante o render que a documentação do React indica), com a cotação daquele momento, e a atualização do resumo a cada minuto não muda os campos. A `Regua` posiciona as marcas com `style={{ left }}`, que o React aplica pelo CSSOM e a CSP permite (não é um `<style>` injetado); o rótulo de uma marca a menos de 14% da anterior sobe para cima da linha. O resultado em reais usa a PTAX de venda (`converterDeDolar`), como a Visão geral;
* `calculos/`: as contas financeiras do front, com as mesmas regras do backend (decisão F). `posicao.ts` tem a posição depois de uma compra ou de uma venda com as contas do replay (`aplicarCompra`, `aplicarVenda`, `precoMedio`), para a prévia da 2.9a e a venda parcial da 2.10. `simulacoes.ts` tem a nova compra (o `simularDCA`), o preço-alvo (o `simularPrecoAlvo`), o preço dos atalhos e a quantidade de uma fatia (cortada para baixo nas 18 casas). `aritmetica.ts` reproduz as operações do `BigDecimal`: somas e produtos exatos (`Exato`, um `Decimal` de 200 dígitos, como o `BigDecimal` sem `MathContext`); a divisão com `MathContext` de 34 dígitos `HALF_UP` é o `Decimal` da formatação; e a divisão com escala (`divide(divisor, casas, HALF_UP)`, a do preço médio e dos percentuais) é `dividirComCasas`, que primeiro corta o quociente em 200 dígitos e só depois arredonda nas casas pedidas, para não arredondar duas vezes. Com um `Decimal` de 34 dígitos, um quociente `…4499…` passaria a `…45` nos 34 dígitos e a `…5` nas casas pedidas, quando o Java, que arredonda o quociente exato uma vez só, dá `…4`. Cortar para baixo antes não muda o resultado: o que vem depois do corte nunca decide o `HALF_UP`. Os percentuais têm 8 casas. **Casos compartilhados:** os valores esperados ficam em `contratos/simulacoes/*.json` (compra, venda, nova compra e preço-alvo, com entradas e saídas em texto e os erros), que `casos-compartilhados.test.ts` lê com `import.meta.glob` (um `import` comum quebraria o `tsc -b` da imagem, cujo contexto é só `frontend/`) e confere com schemas Zod estritos; o backend roda os mesmos arquivos em `CasosSimulacaoCompartilhadosTest`. Os testes de `posicao.test.ts` ficaram só com o que é do front (formatação de entradas, as bordas da divisão e dos atalhos);
* `layout/`: cabeçalho (logo, navegação, dólar, BRL/USD, "Nova transação", menu da conta), barra inferior do celular e rodapé. Alocação, Alertas e Imposto de Renda ficam fora do menu até existirem (decisão I). Breakpoints de 640 e 1024px;
* `estilos/`: os tokens do `DESIGN.md` como variáveis CSS (`tokens.css`) e o CSS global mínimo (`base.css`: reset, foco visível em `accent`, `.somente-leitor`, `.numero`). O resto é CSS Modules (decisão AN). As cores também estão em `tokens.ts`, para os gráficos em canvas; um teste confere que os dois arquivos batem;
* `formatacao/`: `Decimal` com 34 dígitos e `HALF_UP`, o contexto do `DECIMAL128` do backend, e as regras do `DESIGN.md` §3 sem passar por `number` nem pelo `Intl`: pt-BR, sinal de menos U+2212, `+` só quando pedido, nunca `−0,00`, preço com 4 casas abaixo de 50, quantidade até 8 casas sem zeros à direita, datas `AAAA-MM-DD` sem `Date` (que mudaria o dia pelo fuso). Já os instantes da API (`tempo.ts`) são mostrados com `Date` e `Intl`, no fuso de quem usa o app;
* `moeda/`: a moeda de exibição (BRL por padrão), no `localStorage` até a 3.2 e sincronizada entre abas, e a conversão dos valores em USDT pela PTAX de venda (`useConversao`, `ValorEmMoeda`). Sem PTAX, em BRL, o valor aparece como um traço explicado, nunca convertido com taxa zero;
* `formularios/`: `react-hook-form` com os schemas Zod gerados, `CampoDeTexto` (rótulo, `aria-invalid`, erro em `aria-describedby`) e `aplicarErrosDaApi`, que põe os `erros` do `ProblemDetail` nos campos e o resto no erro geral. `numero-digitado.ts` lê os números digitados como `Decimal` (vírgula ou ponto, um separador só, decisão AU), os valida (`problemaDoValor`, com o limite de dígitos do banco; `valorDoCampo` devolve o número só se ele vale) e os escreve de volta no campo e na API, para a Nova transação e as Simulações; `useValorAtrasado` espera a pessoa parar de digitar. O Zod fala português (`locales.ptBR`, com frases próprias para tamanho e campo vazio) e roda `jitless`: sem isso, ele testaria `new Function`, e a CSP acusaria a violação;
* `graficos/`: o tema do `lightweight-charts` (decisão AG). Toda criação passa por `criarGrafico`, que desliga o `attributionLogo`: o logo injeta um `<style>`, que a CSP bloqueia. A atribuição que a licença pede fica no rodapé do layout (`AtribuicaoTradingView`, com `rel="noopener noreferrer"`). `GraficoDeArea` (a linha da carteira com a área em `accent` a 0.08, sem gradiente) e `GraficoDeVelas` (o mini, sem eixos nem cursor; com `detalhes`, o completo da tela do ativo, com eixos, cursor e a linha tracejada do preço médio por `createPriceLine`, que a escala automática inclui para a linha ficar à vista) criam o gráfico num efeito e o desfazem ao sair; a altura vem do CSS de quem usa, e o contêiner tem `role="img"` com a descrição. Os valores entram no canvas como `number`, só para desenhar: o texto que a pessoa lê vem da API, formatado por `formatacao/`. `DadosDoGrafico` mostra os dados num `<details>` com uma tabela, montada só quando aberta (o período Tudo tem milhares de pontos). `eixo-do-tempo.ts` resolve o fuso: a biblioteca trata todo horário como UTC e marcaria o dia e o mês na meia-noite UTC (a marca de 1º de dezembro sairia "nov." em Brasília), então cada instante é deslocado pelo fuso local e formatado como UTC, como a própria biblioteca recomenda; as velas diárias ficam no dia UTC, sem deslocar (decisão AK). Pontos com o mesmo horário local (a volta do horário de verão) viram um só, porque a biblioteca exige tempo estritamente crescente;
* `componentes/`: botões, controle segmentado (`aria-pressed`, também como chips de período, com classes a mais para a cor da Compra e da Venda), o `Dialogo` (o `<dialog>` nativo aberto com `showModal()` ao montar e fechado ao desmontar, decisão AN: o navegador prende o foco, deixa o resto inerte e o devolve ao fechar; o X e o Esc chamam `aoFechar`, e quem abriu decide para onde ir; em tela cheia abaixo de 640px, e a página de trás não rola), esqueleto, estados vazio e de erro (`role="alert"`, com o `X-Request-Id` como código para o suporte), caixa de aviso (sem `role="alert"`, porque acompanha dados que se atualizam sozinhos e seria repetida pelo leitor de tela), a cor de alta e baixa (`classeDaTendencia`, que só reforça o sinal do texto), o traço de "sem cotação" (`SemCotacao`) e ícones. Além do primário e do secundário, há o botão `destaque` (o Simular do ativo, em `accent-tint`).

Qualidade: `npm run lint` (ESLint com `typescript-eslint` `strictTypeChecked`, `react-hooks` e `jsx-a11y` `strict`), `npm run typecheck`, `npm test` (Vitest com jsdom e Testing Library, no fuso de São Paulo, fixado em `test.env.TZ` para o resultado não depender da máquina; o jsdom não tem canvas, então os testes das telas trocam os gráficos por um elemento com a descrição, e os dos gráficos trocam só o `createChart`; nem o `showModal()` e o `close()` do `<dialog>`, que o setup dos testes substitui por um liga e desliga do `open`, e o `scrollTo` dele só reclama, então o setup o troca por uma função vazia) e `npm run build`, todos no job `frontend` do CI. O TypeScript é o 6.0 porque o `typescript-eslint` ainda não aceita o 7 (decisão AO); o `package.json` tem um `overrides` que deixa o `eslint-plugin-jsx-a11y`, que ainda declara só o ESLint 9, rodar no 10 (decisão AP). O teste ponta a ponta (`npm run e2e`, Playwright, decisão AH) fica em `frontend/e2e`: um Chromium de verdade faz o fluxo da sessão (criar conta, entrar, recarregar, duas abas abertas juntas, sair, senha errada e entrar de novo) contra a stack do `scripts/testar-stack.sh`, que o roda com `E2E=1` no job `imagem` do CI. Ele falha em qualquer violação da CSP (o evento `securitypolicyviolation`, ouvido por um script que o Playwright injeta fora do alcance da CSP, e o console) e em erro de JavaScript; antes do fluxo, ele confere que um `<style>` injetado é mesmo recusado, para a vigilância não passar em branco. Sem `E2E_URL`, ele usa a stack local (`http://localhost:5173`).

#### Sessão no navegador

O `gerenciador.ts` usa a sessão do backend (seção 6, "Sessão do frontend"):

* **Token só em memória.** O token de acesso fica numa variável do gerenciador, nunca no `localStorage` nem no `sessionStorage`, onde um script injetado o leria. Ao abrir o app (`App.tsx`, antes da primeira tela), uma renovação recupera a sessão pelo cookie `HttpOnly`; o `iniciar` não repete a renovação se for chamado de novo (o `StrictMode` monta duas vezes).
* **Renovação antes de vencer.** A validade do token conta a partir da hora do servidor (cabeçalho `Date` da resposta), e o prazo é marcado no relógio da máquina: um relógio errado não faz renovar a cada chamada. A próxima chamada depois de `expiraEm − 30 s` renova antes. Uma validade estranha (negativa ou menor que 1 minuto) deixa a renovação só para o `401`. Uma aba parada não renova.
* **401.** O `clienteHttp` manda o token só para rotas da mesma origem que não sejam as públicas: `/api/v1/sessao*` e o cadastro, `/api/v1/contas` exato (uma rota de conta abaixo dele, como as da 3.2, leva o token). Um `401` pede ao gerenciador um token novo (`tokenRecusado`): se outra chamada já renovou, ele devolve o token novo sem renovar; senão, renova. A chamada é repetida uma vez; um segundo `401` vai para quem chamou. Chamadas recusadas juntas esperam a mesma renovação. Um `401` da renovação encerra a sessão (`expirou`).
* **Trava entre abas.** Login, renovação e encerramento rodam dentro de `navigator.locks.request('criptovision.sessao')`: duas abas nunca trocam o cookie ao mesmo tempo, porque o servidor trataria isso como reuso (decisão AB). Uma renovação que esperou a trava e encontra outro token (um login acabou de acontecer) não renova. Sem a Web Locks API, a trava vale só dentro da aba (`travaDaAba`). Login, renovação e encerramento têm prazo de 20 s (`AbortSignal.timeout`): sem ele, uma API travada seguraria a trava de todas as abas. O fim do prazo aparece como "O servidor demorou demais para responder".
* **Entre abas.** Entrar e sair avisam as outras abas pelo `BroadcastChannel('criptovision.sessao')`, só com `{tipo: 'entrou' | 'saiu'}`, sem token. Quem recebe `saiu` esquece o token; quem recebe `entrou` larga o que tinha e renova pelo cookie (pode ser outra conta). Mensagens de outro formato são ignoradas.
* **Sair.** O encerramento precisa ser confirmado pelo servidor: sem resposta, a sessão continua e o menu mostra o erro (`useSair`), porque o cookie seguiria valendo. Depois de sair, o `/entrar` não guarda a tela anterior.
* **Cache.** Sair, a sessão expirar, entrar e trocar de conta limpam o cache do TanStack Query (`aoTrocarDeConta`). Uma renovação que volta com outra conta (outra aba entrou nela e o aviso ainda não chegou) também limpa, antes de a conta nova aparecer.
* **CSRF.** O `enviarParaApi` manda o `X-CriptoVision-Sessao: 1` em toda chamada a `/api/v1/sessao*`; o navegador manda o `Origin`.

A imagem (`frontend/Dockerfile`) tem dois estágios. O de build, em `node:24-alpine`, roda `npm ci`, a checagem de tipos e o build do Vite (lint e testes rodam no CI, não na imagem). O de runtime é um `caddy:2-alpine` sem root (UID `10001`), com os arquivos do root, que serve `/srv` na porta 8080 pelo `frontend/Caddyfile`:

* CSP estrita: scripts, estilos, fontes e chamadas só do próprio site, sem nada inline. Também manda `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` e `Cross-Origin-Opener-Policy`;
* `/assets/*`, com hash no nome, em cache por um ano (`immutable`); o `index.html` sempre revalidado (`no-cache`);
* qualquer caminho que não seja arquivo devolve o `index.html`, para as rotas da SPA;
* `/api/*` repassado para `api:8080`, o que serve à stack local sem HTTPS.

As fontes IBM Plex (só o subconjunto latino) entram no build pelo `@fontsource`. Um CDN de fontes receberia o IP de cada usuário.

Em produção, o Caddy da borda atende `DOMINIO_APP`: manda `/api/*` direto para a API e o resto para o container do frontend, e acrescenta o HSTS. O `/api` não passa pelo Caddy do frontend porque ele trocaria o IP do cliente pelo próprio, e os limites de tentativas por IP valeriam para todos os usuários juntos. Como o frontend e a API ficam na mesma origem, o navegador não precisa de CORS para essas chamadas.

### Conexão da API com o MySQL

A conexão entre a API e o MySQL é cifrada com TLS:

* o MySQL roda com `--require-secure-transport=ON` e recusa qualquer conexão de rede sem TLS, inclusive de ferramentas locais em `localhost:3307`. A maioria dos clientes (o `mysql` de linha de comando, DBeaver, MySQL Workbench) já usa TLS por padrão. Conexões pelo socket local dentro do próprio container, como `docker compose exec db mysql`, continuam permitidas, porque não passam pela rede;
* a API conecta com `sslMode=REQUIRED`. Se o TLS não puder ser estabelecido, a conexão falha, em vez de seguir sem criptografia;
* o certificado do servidor é gerado pelo próprio MySQL 8 ao inicializar o banco e fica no volume `mysql_data`, então não há certificados para criar ou distribuir;
* sem `allowPublicKeyRetrieval`. O login padrão do MySQL 8 (`caching_sha2_password`) envia a senha dentro do TLS. Sem TLS, ele exigiria buscar a chave pública do servidor, e um servidor falso poderia entregar a própria chave e capturar a senha.

O modo `REQUIRED` cifra a conexão, mas não verifica o certificado do servidor. Aqui isso basta: a API e o MySQL estão no mesmo servidor e se falam pela rede interna do Docker, onde só um atacante que já controla a máquina conseguiria se passar pelo banco. Se o banco passar para outro servidor ou para um serviço gerenciado, use `sslMode=VERIFY_IDENTITY` com o certificado da autoridade do provedor num truststore.

Fora do Compose, a URL de `application.properties` não define `sslMode`, e o driver usa o padrão `PREFERRED` (TLS quando o servidor oferece). O `ConexaoSeguraMysqlIT` verifica, num MySQL que exige TLS, que o pool da aplicação conecta com TLS e que uma conexão sem TLS é recusada.

### Backup do MySQL

O serviço `backup` (perfis `producao` e `backup`) é construído a partir de `backup/Dockerfile`. A imagem parte da `mysql:8.0`, para que o `mysqldump` seja da mesma versão do servidor, e recebe o binário do rclone da imagem oficial `rclone/rclone`. Toda a lógica está em `backup/backup.sh`.

```text
todo dia em BACKUP_HORARIO (UTC)
        ↓
mysqldump --single-transaction (TLS, usuário da aplicação)
        ↓
gzip → gpg simétrico AES-256 com BACKUP_SENHA
        ↓
confere: decifra, descompacta e exige a linha final "-- Dump completed"
        ↓
volume mysql_backups (retenção BACKUP_RETENCAO_DIAS)
        ↓
rclone → bucket S3 (retenção BACKUP_RETENCAO_REMOTA_DIAS), se BACKUP_S3_BUCKET estiver definido
```

Decisões:

* **cifra antes de sair do servidor**: o bucket só recebe arquivos cifrados. A `BACKUP_SENHA` existe só no ambiente do container e nunca é enviada. O formato é OpenPGP padrão, então um backup pode ser decifrado com qualquer `gpg`, sem depender do rclone nem deste projeto;
* **nenhum backup é aceito sem conferência**: o arquivo é gerado com nome temporário e só ganha o nome final depois de ser decifrado e de mostrar que o dump terminou. Um `mysqldump` interrompido nunca vira um backup válido;
* **nenhuma falha silenciosa**: sem `BACKUP_SENHA`, o serviço não roda. Sem bucket, cada backup registra um aviso. Falhas aparecem no log como `ERRO`, e o `HEALTHCHECK` deixa o container `unhealthy` se o último backup tiver mais de 26 horas;
* **credencial mínima no bucket**: o rclone é configurado só por variáveis de ambiente, sem arquivo com as chaves, e com `no_check_bucket`, para que a credencial precise apenas ler e escrever no bucket;
* **a senha do banco vai por `MYSQL_PWD`**, e não por um arquivo de opções do MySQL, cujo leitor corta valores com `#`;
* **teste de restauração real**: `backup testar` cria um MySQL temporário dentro do container, restaura o backup, confere as tabelas `usuarios`, `transacoes` e `flyway_schema_history` e descarta tudo. Roda sozinho todo domingo;
* **restauração segura**: `backup restaurar` exige `--confirmar` e, antes de substituir os dados, faz um backup do estado atual. Se o arquivo não estiver no servidor, ele é baixado do bucket, como numa VPS nova.

Limitações atuais:

* o backup é diário: numa perda total, podem ficar de fora até 24 horas de transações. Não há recuperação até um instante qualquer (*point-in-time recovery*) com o binlog;
* o backup usa o usuário da aplicação, que também pode apagar dados. Um usuário só de leitura para o backup exigiria criá-lo no banco;
* com a credencial de leitura e escrita, quem invadir a VPS também pode apagar os backups do bucket. O README descreve a alternativa sem permissão de apagar, usando uma regra de ciclo de vida do bucket;
* a imagem do MySQL descarta `\` nas senhas ao criar o usuário (`MYSQL_PASSWORD`), então as senhas do banco não devem ter `\` nem `'`. O `.env.example` recomenda gerá-las com `openssl rand -hex`.

O `BackupMysqlIT` cobre o serviço com containers de verdade: um MySQL que exige TLS, com as migrations do Flyway, e um bucket S3 servido pelo `rclone serve s3`.

O ambiente utiliza um arquivo `.env`, ignorado pelo Git, para fornecer `MYSQL_ROOT_PASSWORD`, `DB_USER`, `DB_PASSWORD` e `JWT_SECRET`, além de `CORS_ALLOWED_ORIGINS` e `DOMINIO` em produção e das variáveis opcionais `BINANCE_API_BASE_URL`, `COTACOES_*` e `API_LIMITE_MEMORIA`. O arquivo `.env.example` serve de modelo. Dentro da rede do Compose, a API acessa o banco pelo hostname `db` e pela porta interna `3306`.

Fluxo atual:

```text
docker compose up --build
        ↓
estágio build: o Maven Wrapper baixa as dependências e gera o JAR (sem testes)
        ↓
estágio runtime: JRE + o JAR separado em camadas, com usuário sem privilégios
        ↓
MySQL fica healthy → a API sobe (depends_on com service_healthy)
        ↓
Flyway aplica as migrations pendentes → a API fica healthy
```

### Imagem da API

O `backend/Dockerfile` tem dois estágios:

* **build** (`eclipse-temurin:25-jdk-alpine`): copia primeiro o `pom.xml` e o Maven Wrapper e baixa as dependências (`dependency:go-offline`). Essa camada fica em cache enquanto o `pom.xml` não muda. Depois copia `src/main`, gera o JAR sem compilar os testes (o CI já os rodou) e o separa em camadas (`jarmode=tools extract --layers --launcher`). Não é preciso Java nem Maven na máquina, nem na VPS;
* **runtime** (`eclipse-temurin:25-jre-alpine`): só o JRE e as quatro camadas do JAR, da que muda menos (dependências) para a que muda mais (aplicação). Uma nova versão só troca a camada pequena da aplicação.

Na execução:

* a API roda com o usuário `criptovision` (UID `10001`), sem shell de login. Os arquivos em `/app` são do root, então a aplicação não consegue alterar o próprio código;
* o `ENTRYPOINT` em formato exec faz do Java o PID 1. Ele recebe o SIGTERM do `docker stop`, e o Spring encerra com graceful shutdown. O Compose dá 40 segundos (`stop_grace_period`), acima dos 30 segundos do Spring;
* `-XX:MaxRAMPercentage=75` limita o heap a 75% da memória do container (`mem_limit`, `API_LIMITE_MEMORIA`, padrão `1g`), deixando o resto para metaspace, threads e buffers. `-XX:+ExitOnOutOfMemoryError` encerra a JVM num `OutOfMemoryError`, e o `restart: always` a reinicia em vez de ela seguir num estado ruim;
* o `HEALTHCHECK` consulta `/actuator/health` na porta de gerenciamento, dentro do container (`wget` do Alpine). Como o health inclui o banco, o container fica `unhealthy` quando o MySQL não responde.

O contexto do build é a pasta `backend/`, e o `backend/.dockerignore` é uma lista de permissão: o build só recebe o `pom.xml`, o Maven Wrapper e `src/main`. O `.env`, o `.git` e o `target` nunca entram no contexto do build.

O MySQL tem um healthcheck (`mysqladmin ping` por TCP). Na primeira subida, a imagem do MySQL inicializa o volume com um servidor temporário sem rede, que não passa nesse teste. Por isso a API e o backup esperam o banco com `depends_on: condition: service_healthy`. Antes, a API subia antes do MySQL aceitar conexões, falhava e só funcionava depois de o Docker reiniciá-la. O Caddy continua dependendo só da API ter iniciado: se ela ficar `unhealthy`, o HTTPS segue no ar.

O `scripts/testar-stack.sh` testa tudo isso de uma vez. Ele sobe o `db` e a `api` do próprio `docker-compose.yml` num projeto isolado, com portas, volumes e senhas próprias, e confere:

* a imagem construída do zero;
* os dois containers `healthy`, com a API sem nenhum reinício;
* o `/saude`;
* o UID `10001` e os arquivos protegidos;
* a JVM como PID 1, com o heap entre 60% e 75% do limite do container;
* a porta de gerenciamento não publicada;
* os logs em JSON com o `requestId`;
* a saída com o código `143` (SIGTERM, e não `137` do SIGKILL), com o graceful shutdown concluído.

O CI o roda num job próprio (`Imagem Docker e stack`), em paralelo aos testes do Maven. A imagem é construída antes, pelo `docker/build-push-action`, com o cache do GitHub Actions (`type=gha,mode=max`), que guarda também as camadas do estágio de build. Depois, o script recebe a imagem pronta em `IMAGEM_API`. Sem o cache, cada execução baixava o Maven e as dependências do Maven Central, e um `429` de lá chegou a derrubar o job. No próprio Dockerfile, o download das dependências tem até 3 tentativas, para que um `429` passageiro não derrube um build sem cache, como na VPS.

O script lê os logs numa variável antes de procurar neles. Com `pipefail`, `docker compose logs | grep -q` dava falso negativo: o `grep` sai ao achar a linha, o `docker compose logs` leva SIGPIPE e o pipeline conta como erro.

### Observabilidade

O Actuator fica numa **porta de gerenciamento separada** (`8081`, `MANAGEMENT_SERVER_PORT`), que por padrão só escuta no loopback (`MANAGEMENT_SERVER_ADDRESS=127.0.0.1`). No docker-compose, isso quer dizer de dentro do próprio container: a porta não é publicada e o Caddy só repassa a `8080`. Por isso o Spring Security libera os endpoints do Actuator (`EndpointRequest.toAnyEndpoint()`): quem os alcança já está dentro do servidor. O `ConfiguracaoDeProducaoTest` trava esses padrões, porque os testes HTTP usam uma porta de gerenciamento aleatória e não os veriam.

| Onde | Caminho | Conteúdo |
| --- | --- | --- |
| porta da API (pública) | `GET /saude` | só `UP` (`200`) ou `DOWN` (`503`); inclui o banco |
| porta de gerenciamento | `/actuator/health` | health completo, com o banco, o disco e as probes |
| porta de gerenciamento | `/actuator/health/liveness` e `/actuator/health/readiness` | probes, para o `HEALTHCHECK` do container e orquestradores |
| porta de gerenciamento | `/actuator/metrics` e `/actuator/prometheus` | métricas, no formato do Spring e no do Prometheus |

Só `health`, `metrics` e `prometheus` são expostos. Endpoints como `env`, `configprops` e `heapdump` revelariam segredos ou a memória da JVM.

Dentro do container, as métricas podem ser lidas com:

```bash
docker compose exec api wget -qO- http://127.0.0.1:8081/actuator/prometheus
```

Além das métricas que o Spring já publica (`http_server_requests`, com o status de cada rota; JVM; pool de conexões do Hikari), o `MetricasCriptoVision` publica:

| Métrica | Tag | Quando sobe |
| --- | --- | --- |
| `criptovision.erros.internos` | `excecao` (tipo da exceção) | toda resposta `500`, inclusive `HistoricoInconsistenteException` |
| `criptovision.tentativas.bloqueadas` | `limite` (`login-por-ip`, `falhas-por-login`, `cadastro-por-ip`, `renovacao-por-ip`) | toda recusa `429` da proteção contra força bruta |
| `criptovision.sessoes.reuso` | nenhuma | todo reuso de um token de renovação (a família inteira é revogada): sinal de cookie copiado |
| `criptovision.cotacoes.provedor.indisponivel` | `resultado` (`cotacao_anterior`, `sem_cotacao`) | toda falha da Binance, pelo que a API fez: usou uma cotação anterior ou ficou sem cotação |
| `criptovision.cambio.atualizacao` | `resultado` (`sucesso`, `falha`) | cada execução da atualização da PTAX que consultou ou tentou consultar o Banco Central. Falhas seguidas num dia útil à tarde deixam o câmbio no boletim anterior |
| `criptovision.precos.atualizacao` | `resultado` (`sucesso`, `falha`) | cada execução da carga dos preços diários (seção 9.2). Uma falha deixa os dias que faltam para a próxima execução |

As tags nunca levam IDs, tickers ou logins, para que o número de séries não cresça sem limite. Ticker desconhecido (`400`) não conta como falha do provedor.

**Logs.** Cada linha de log de uma requisição leva o ID dela: no texto, como `[id] ` antes do nome da classe (`logging.pattern.correlation`); no docker-compose, em JSON no formato ECS (`LOGGING_STRUCTURED_FORMAT_CONSOLE=ecs`), um objeto por linha, com o ID no campo `requestId`. O SQL do Hibernate só vai para o log com `JPA_SHOW_SQL=true`, desligado por padrão. Todos os serviços do compose usam o driver `json-file` com rotação (5 arquivos de 10 MB por container), para que os logs não encham o disco da VPS.

**Alertas.** Ainda não há alerta ativo: os sinais estão prontos (a métrica `criptovision.erros.internos`, o `/saude` e os logs de `ERROR`) para quando houver uma ferramenta de monitoramento. Um monitor externo de disponibilidade (como o UptimeRobot) pode consultar `https://<DOMINIO>/saude` sem nenhuma mudança na API.

---

## 13. Testes automatizados

A aplicação possui testes de unidade, persistência e integração HTTP, além de testes de integração contra um MySQL real (veja "Testes de integração com MySQL" abaixo).

Os testes executados por `mvn test` usam o perfil `test` (`application-test.properties`):

* banco H2 em memória no modo MySQL;
* schema criado pelo Hibernate (`ddl-auto=create-drop`), com o Flyway desativado;
* segredo JWT fixo;
* URL da Binance apontando para `http://localhost`, para que nenhum teste dependa do provedor real.

Principais grupos:

* testes de unidade do motor financeiro e da criação, atualização e exclusão de transações no `CarteiraService`;
* `CarteiraServicePrecoMedioTest`, que verifica que o custo da posição não acumula erro de arredondamento: moedas de preço muito baixo, compras seguidas, venda parcial com divisão não exata, venda total e o PNL do resumo;
* `CotacaoServiceTest` para cache, lote, fallback e tickers indisponíveis;
* `ConsultaDeCotacoesTest`, com um provedor falso e barreiras em vez de tempos medidos:
    * uma consulta só para requisições simultâneas do mesmo ticker, e um lote sobreposto buscando só o que falta;
    * ninguém travado depois de um erro inesperado;
    * a consulta individual em paralelo, com o limite de paralelismo e o prazo, mantendo o ID da requisição nos logs;
    * o circuit breaker abrindo depois de falhas seguidas, ignorando tickers inválidos e fechando depois da espera, com relógio ajustável;
* `BinanceCotacaoClientTest` também cobre os logs do `451` (bloqueio de região) e do `429`;
* `BinanceCotacaoClientTest` com `MockRestServiceServer` para o mapeamento das respostas e dos erros da Binance;
* `CarteiraResumoCotacoesTest` para o resumo com cotações parciais;
* `TransacaoRepositoryUsuarioTest` (`@DataJpaTest`) para as consultas restritas ao proprietário;
* `IsolamentoTransacoesHttpTest`, que inicializa o contexto Spring Boot, autentica dois usuários com JWT e verifica por `MockMvc` que um usuário não lista, consulta, altera ou exclui transações do outro, nem acessa a carteira e as análises do outro;
* `ConcorrenciaTransacoesTest`, que usa duas threads para verificar que uma venda aguarda o bloqueio de outra venda em andamento e é rejeitada por saldo insuficiente depois do commit;
* `AutenticacaoServiceTest`, que verifica que um login inexistente lança `UsernameNotFoundException` e que o `DaoAuthenticationProvider` ainda compara a senha com o hash fictício, sem deixar o tempo de resposta revelar quais logins existem;
* `CarteiraServiceDataTest`, para as bordas da validação da data com relógio fixo (1 minuto de tolerância no futuro, o dia 2009-01-03, a data automática e a precisão de microssegundos); e `DataTransacaoHttpTest`, que verifica por `MockMvc` a conversão para UTC, a compra antiga lançada depois da venda, a venda antiga recusada com 409 por deixar uma venda posterior sem saldo, as datas recusadas (futuro, antes de 2009, sem fuso) e a alteração que move, mantém ou recusa a data;
* `CarteiraServiceTotaisTest`, para os totais de `/carteira/total` (custo das posições, total aportado e total recebido em vendas) com vários ativos, posição totalmente vendida, valores de 18 casas e histórico inconsistente; e `TotalCarteiraHttpTest`, que verifica o JSON com a moeda `USDT` e que o custo das posições não fica negativo depois de uma venda com lucro;
* `CasosSimulacaoCompartilhadosTest`, que roda os casos de `contratos/simulacoes/*.json` (compra e venda do replay, nova compra e preço-alvo) contra o `CarteiraService`, os mesmos que o Vitest roda contra as contas do front (decisão F). Os valores são comparados como texto sem os zeros à direita, e o arquivo precisa trazer o valor já nessa forma; um arquivo novo na pasta sem uma conta conhecida falha o teste;
* `CarteiraServiceSimulacaoTest`, para as simulações de DCA e de venda com valores exatos em `BigDecimal`: moeda de preço muito baixo, primeira compra sem posição, posição totalmente vendida, venda com lucro e prejuízo, arredondamento do percentual e venda sem saldo; e `SimuladoresHttpTest`, que verifica por `MockMvc` que os simuladores recusam valores zero, negativos, `NaN`, `Infinity` e parâmetros ausentes com `400`, e nunca devolvem `NaN`;
* `TokenServiceTest`, para a validação do `JWT_SECRET` na subida, a audiência, a versão, a assinatura e a expiração com relógio fixo; e `SessaoHttpTest`, que verifica por `MockMvc` que o logout revoga os tokens de todos os dispositivos, que a troca de senha revoga os tokens antigos e devolve um novo, os erros da troca de senha e o bloqueio por força bruta pela troca de senha;
* `LimiteDeTentativasTest`, para a janela fixa com relógio ajustável e para a atomicidade com tentativas simultâneas; `ProtecaoForcaBrutaTest`, para a normalização da chave do login, o tempo do `Retry-After` e a validação dos limites; e `ProtecaoForcaBrutaHttpTest`, que verifica por `MockMvc` os bloqueios por login e por IP, o reset depois de um login com sucesso e a resposta `429`;
* `ProxyReversoHttpTest` e `SemProxyReversoHttpTest`, que sobem um Tomcat real: com `server.forward-headers-strategy=native`, o limite por IP usa o IP informado pelo proxy e o HSTS é enviado em HTTPS; sem a propriedade, um `X-Forwarded-For` forjado é ignorado;
* `CorsPropertiesTest`, para a leitura e a validação de `CORS_ALLOWED_ORIGINS`, inclusive a falha na inicialização com uma origem inválida, e `CorsOrigensPadraoHttpTest` e `CorsOrigensConfiguradasHttpTest`, que verificam por `MockMvc` o preflight de origens permitidas e recusadas, com as origens padrão e com origens configuradas;
* `ObservabilidadeHttpTest`, que sobe um Tomcat real com as duas portas: o `/saude` público só com o status, o Actuator ausente da porta da API, e o health completo, as probes e as métricas do Prometheus na porta de gerenciamento; `ConfiguracaoDeProducaoTest`, que lê o `application.properties` e trava os padrões de produção (porta `8081` no loopback, só `health`, `metrics` e `prometheus` expostos, `/saude` sem detalhes, `show-sql` desligado); `IdentificadorRequisicaoHttpTest`, para o ID gerado, o aproveitado do cliente, o inseguro trocado e o `requestId` nos erros `400` e `401`; `ErrosInternosHttpTest`, que verifica que um `500` conta na métrica com o tipo da exceção e vai para o log com o ID da requisição; e `LogsEmJsonTest`, que usa o encoder do Spring Boot para garantir que o ID vira o campo `requestId` do JSON. As métricas da força bruta e das cotações são verificadas no `ProtecaoForcaBrutaHttpTest` e no `CotacaoServiceTest`;
* `ContaHttpTest`, que verifica por `MockMvc`:
    * a exportação: todas as transações em ordem, com datas em UTC, sem dados de outra conta nem segredos, como arquivo para download;
    * a exclusão: conta e transações apagadas, a outra conta intacta, o token sem valor, o login livre para novo cadastro;
    * a recusa com a senha errada ou ausente, sem apagar nada, e o bloqueio por força bruta;
* `CadastroUsuarioHttpTest`, `PadronizacaoErrosHttpTest` e `OpenApiDocumentationTest` para o cadastro, o login, o formato dos erros e a documentação;
* `ContratoCarteiraGeralHttpTest` para o contrato lido pelo Carteira Geral, outro projeto do autor: o campo `token` do `POST /auth/login` e, no `GET /carteira/resumo`, `valorTotalCarteira` e `variacao24hCarteira` como números, `cotacoesAtualizadasEm` em ISO 8601 e `cotacoesParciais` como booleano.
* `SessaoRefreshTest` (regras da entidade: validade de 7 dias, prazo de 30 dias da família, rotação, reuso e versão), `TokenDeRenovacaoTest` (tamanho, unicidade, vetor conhecido do SHA-256 e formato do cookie) e `SessaoPropertiesTest` (validação de `sessao.*`, atributos do cookie, o cookie sem `Secure` e a recusa de subir assim atrás de um proxy);
* `SessaoV1HttpTest`, que verifica por `MockMvc`, com um relógio ajustável no contexto: o cadastro sem sessão e o limite dividido com o `/auth/register`; o login com o cookie (`HttpOnly`, `Secure`, `SameSite=Strict`, `Path`), só o hash no banco, o token de acesso valendo nas rotas novas e antigas e expirando em 10 minutos; os contadores de falhas divididos com o `/auth/login`; a rotação; o reuso derrubando a família inteira, com a métrica; a validade de 7 dias renovada a cada uso e o prazo de 30 dias; o logout geral, a troca de senha e a exclusão da conta derrubando a renovação; o `403` sem `Origin`, com `Origin` de fora ou sem o cabeçalho próprio, sem gastar o token; o `429` da renovação; o encerramento de um dispositivo só; a limpeza; e as sessões na exportação, sem hash;
* `BcbPtaxClientTest` (`MockRestServiceServer`: a URI da Olinda com as datas, os valores exatos, o horário de Brasília convertido para UTC, inclusive no horário de verão de 2009, o período sem boletim e as respostas recusadas); `CambioServiceTest` (com relógio fixo: o dia de Brasília, segunda antes e depois das 13h, o boletim de hoje já gravado, a primeira carga em 18 blocos, a falha no meio da carga, a gravação sem repetir datas, a variação e o feriado); e `CambioV1HttpTest` (o JSON do `/api/v1/cambio/usd-brl`, a variação nula sem boletim anterior, o `503` sem boletim e o `401`);
* `BinanceVelasClientTest` (o formato do `/klines` com `MockRestServiceServer`, o `startTime`, o `400` da Binance como ticker inválido, `418`, `429` e `502` como indisponibilidade com log, e respostas fora do formato ou negativas nunca virando zero), `VelasServiceTest` (o limite saindo do mesmo cache, o tempo de cache por intervalo com o relógio ajustável, a consulta anterior com a Binance fora do ar e o limite de 1 dia dela, o `503` sem consulta anterior, o ticker inválido guardado por 10 minutos, o USDT e o limite recusados sem chamada, e a coalescência de consultas simultâneas com threads reais) e `VelasECotacaoV1HttpTest` (velas e cotação avulsa em texto, os padrões de intervalo e limite, as recusas com `400` sem chamar a Binance, o USDT, o `503` e o `401`);
* `CarteiraServicePnlRealizadoTest` (o realizado acumulado em vendas parciais, com taxas, depois de vender tudo e recomprar, sem resíduo da divisão, e no resumo, com os encerrados e sem cotação) e `AtivoV1HttpTest` (o detalhe do ativo com taxas, transações da mais nova para a mais antiga e ticker normalizado; ativo encerrado; sem cotação; `404` sem histórico ou com histórico só de outro usuário; `400` no ticker inválido; `401`; e o resumo v1 com `pnlRealizado`, `pnlTotal` e `encerrados`);
* `CarteiraServiceTaxaTest` (a taxa no custo da compra, a venda que não mexe no custo restante, a venda total, a taxa igual e maior que o valor da venda, a taxa negativa e o PNL do resumo) e `TaxaTransacaoHttpTest` (o cadastro no v1 com taxa, corretora e a origem do servidor, as recusas com `400`, o `PUT` do v1 substituindo e o atual preservando, o cadastro atual ignorando a taxa, os totais, os aportes por moeda e a exportação);
* `EvolucaoPatrimonioV1HttpTest`, com o relógio fixo: o fechamento de cada dia com taxa, venda e USDT, os snapshots gravados com as compras e vendas do dia e lidos na próxima leitura; o dia sem preço estimado pela última transação, sem gravar, até o preço chegar; o início de 30D, 1A e Tudo; a invalidação pela criação, edição (o dia mais antigo) e exclusão retroativas pelo `/api/v1`; a série de cada usuário; as horas pelas velas de 1h, com o saldo de cada hora e uma vela faltando; o 7D sem velas, todo estimado e nunca zero; o BRL com a PTAX de cada data (fim de semana, dia sem boletim e hoje); o `503` sem PTAX; o `400` e o `401`. `CarteiraServiceTransacaoTest` confere a invalidação a partir do dia certo, depois do bloqueio, e nenhuma invalidação quando a mudança é recusada, e o `ContaHttpTest`, os snapshots saindo com a conta;
* `ApiV1HttpTest`, que verifica por `MockMvc` o contrato do `/api/v1`: valores como texto (inclusive `"0"` e valores muito pequenos sem notação científica), datas com `Z`, o custo exato e os campos nulos de um ativo sem cotação no resumo, a paginação e a ordem da listagem, os filtros (ticker normalizado, tipo, período com fuso), os parâmetros inválidos, a recusa de número JSON e de texto fora do formato decimal, as validações e o `409` de sempre, e o `404` para transação de outro usuário em todas as operações; `DecimaisComoTextoV1Test`, que percorre os records de `dto.v1` e falha se algum `BigDecimal` estiver sem `@DecimalTexto` ou sem `@Schema(type = "string")`; e `ContratoOpenApiV1Test`, que compara o `/v3/api-docs/v1` com o `contratos/openapi-v1.json`.

Essa suíte rápida, que não precisa de banco externo nem de Docker, pode ser executada dentro de `backend/` com:

```powershell
.\mvnw.cmd clean test
```

### Testes de integração com MySQL

Os testes com sufixo `IT`, no pacote `br.com.criptovision.integracao`, rodam contra um MySQL 8 real, criado pelo Testcontainers com a mesma imagem do `docker-compose.yml` (`mysql:8.0`). Eles usam o perfil `integracao` (`application-integracao.properties`):

* o schema é criado pelas migrations do Flyway, como em produção;
* o Hibernate roda com `ddl-auto=validate`, então uma migration que divirja das entidades faz o teste falhar;
* a conexão vem do container por `@ServiceConnection` (`MysqlContainerConfiguration`), e um único container é compartilhado por todos os testes da execução.

Grupos atuais:

* `BackupMysqlIT`, que constrói a imagem de `backup/Dockerfile` (em `../backup`, porque o Maven roda em `backend/`) e verifica, contra um MySQL que exige TLS e um bucket S3 de teste (`rclone serve s3`): que o backup chega cifrado ao servidor e ao bucket, sem nenhum texto do banco legível; o teste de restauração num MySQL temporário; a restauração com os valores de 18 casas exatos; a exigência de `--confirmar`; a recusa de uma senha errada; a restauração a partir do bucket quando o servidor perdeu os arquivos; e a recusa de rodar sem `BACKUP_SENHA`;
* `ConexaoSeguraMysqlIT`, que verifica que o pool da aplicação conecta com TLS num MySQL que exige transporte seguro e que uma conexão sem TLS é recusada. O container dos testes roda com `--require-secure-transport=ON`, e a aplicação conecta com `sslMode=REQUIRED` e sem `allowPublicKeyRetrieval`, como no `docker-compose.yml`;
* `MigracoesMysqlIT`, que verifica que todas as migrations foram aplicadas, as colunas, os padrões e o `CHECK` da taxa da V9 (uma linha gravada sem as colunas novas fica com taxa zero e origem `MANUAL`), que `quantidade` e `preco_unitario` são `DECIMAL(38, 18)` (o `validate` do Hibernate não confere precisão nem escala), que valores no limite da validação são gravados e lidos sem perda e, na `sessoes_refresh`, o `ascii_bin`, o `DATETIME(6)`, os nulos, o hash único e o `CASCADE`;
* `PrecosDiariosServiceTest` (com uma Binance falsa, `VelasDiariasFalsas`: carga em blocos de 1.000 dias, a vela de hoje fora, a segunda execução sem chamada, o dia novo, os dias antes da listagem sem linha, um dia sem vela não buscado de novo, a transação retroativa de outro usuário, o ticker sem par pulado, a normalização e o USDT, a Binance fora do ar no meio e nenhuma chamada sem transações) e `AtualizacaoDosPrecosDiariosTest` (as métricas de sucesso e falha, o erro inesperado e o agendamento da subida);
* `PrecosDiariosMysqlIT`, que verifica no MySQL os tipos e a chave da V10, o `CHECK` do fechamento, a carga em blocos sem duplicar e as 18 casas do fechamento;
* `SnapshotsMysqlIT`, que verifica no MySQL os tipos, a chave, o `CASCADE` e o `CHECK` da V11 e as 18 casas, e a leitura da série concorrendo com escritas retroativas: uma determinística, em que a leitura que precisa calcular dias espera (no `PROCESSLIST`) o bloqueio de uma escrita parada no meio e depois grava os dias já com a transação nova, inclusive no ponto ao vivo; e 10 rodadas de duas leituras e uma venda retroativa simultâneas, depois das quais o cache é igual a um recálculo do zero;
* `CambioMysqlIT`, que verifica a gravação idempotente da PTAX (duas atualizações com os mesmos boletins não duplicam nem alteram nada), o `DECIMAL(12, 6)` e os microssegundos da V8 e a PTAX de um feriado e de um fim de semana;
* `RenovacaoConcorrenteMysqlIT`, com duas renovações do mesmo cookie: uma determinística, em que a segunda espera (no `PROCESSLIST`) a trava da primeira e depois encontra o token usado, e uma corrida real repetida 10 vezes. Em todas, só uma renovação passa, a outra é reuso, e o token que a vencedora criou também cai;
* `ConcorrenciaTransacoesMysqlIT`, que executa o mesmo cenário do `ConcorrenciaTransacoesTest` (os dois herdam de `CenarioConcorrenciaTransacoes`) sob o REPEATABLE READ do InnoDB. Só ele detecta uma leitura comum feita antes do `SELECT ... FOR UPDATE`, porque o H2 não reproduz o snapshot de leitura do MySQL.

Esses testes exigem Docker e rodam na fase `verify` do Maven, pelo plugin failsafe, também dentro de `backend/`:

```powershell
.\mvnw.cmd clean verify            # testes unitários e de integração (precisa de Docker)
.\mvnw.cmd clean verify -DskipITs  # somente os testes unitários
```

O GitHub Actions executa `clean verify` com JDK 25 em cada push e pull request para a branch `main`. O runner já tem Docker disponível.

---

## 14. Decisões arquiteturais atuais

As seguintes decisões serão preservadas inicialmente:

* histórico de transações como fonte dos cálculos;
* uso de `BigDecimal` no núcleo financeiro;
* separação entre controllers, services e repositories;
* autenticação stateless com JWT, e a sessão do frontend com o token de renovação rotativo num cookie `HttpOnly`;
* associação obrigatória de cada transação ao usuário autenticado;
* isolamento de históricos, cálculos e análises por usuário;
* MySQL como banco principal, com schema versionado pelo Flyway;
* Binance como fonte inicial de preços, isolada atrás da interface `CotacaoClient`;
* falhas do provedor de cotações tratadas explicitamente, sem preços zerados;
* respostas de erro no formato Problem Details;
* DTOs para respostas específicas;
* API REST independente do frontend.

---

## 15. Dívidas técnicas conhecidas

Os principais pontos identificados são:

1. o `AnaliseController` ainda acessa o repository diretamente;
2. a carteira é reconstruída repetidamente em diferentes endpoints;
3. inconsistências do histórico ainda não disparam alerta. Já vão para o log em JSON, com o ID da requisição, e para a métrica `criptovision.erros.internos`, mas o alerta depende de uma ferramenta de monitoramento, ainda não escolhida;
4. ~~as simulações de DCA e de venda e o endpoint `/carteira/total` ainda utilizam `double`~~ (resolvida: todo o cálculo financeiro usa `BigDecimal`);
5. parte da injeção de dependências ainda é realizada por atributos (`@Autowired` em `CarteiraController`, `TransacaoController` e `AnaliseController`; os controllers v1 já usam construtor);
6. ~~não há paginação ou filtros no histórico~~ (resolvida no `/api/v1/transacoes`; o `/transacoes` atual continua devolvendo a lista inteira, para não mudar o contrato);
7. ~~não há lucro realizado persistido ou consolidado~~ (resolvida na 2.4b: a `Moeda` acumula o realizado no replay, e o resumo v1 e o detalhe do ativo o expõem. Ele continua sem ser gravado, de propósito: sai do histórico, como o saldo);
8. ~~não há suporte a taxas~~ (resolvida na 2.4a: taxa em USDT na transação, migration V9);
9. `spring.jpa.open-in-view` ainda utiliza a configuração padrão;
10. as colunas de dados da tabela `transacoes` ainda aceitam `NULL` no banco;
11. ~~os testes usam schema gerado pelo Hibernate, então as migrations do Flyway não são exercitadas na suíte~~ (resolvida: os testes `*IT.java` aplicam as migrations num MySQL real; o `mvn test` continua usando o schema do Hibernate no H2);
12. o cache de cotações é local à instância;
13. ~~`/carteira/total` retorna texto simples com o rótulo "R$", embora os valores não sejam convertidos para reais~~ (resolvida: devolve JSON com o custo das posições, o total aportado, o total recebido em vendas e a moeda `USDT`);
14. a limpeza diária das sessões roda em toda instância: com mais de uma, todas apagam as mesmas linhas (sem erro, mas em dobro). Uma trava distribuída, como o ShedLock, entra junto com o cache distribuído de cotações (ROADMAP #28);
15. a renovação não tem janela de tolerância (decisão AB): uma resposta perdida na rede, ou duas abas renovando juntas sem coordenação, derruba a sessão. O frontend serializa a renovação entre abas com a Web Locks API (etapa 2.6).
16. o cadastro de transação não é idempotente: se a resposta do `POST /api/v1/transacoes` se perder depois de gravar (queda de rede) e a pessoa enviar de novo, a transação fica duplicada. Vale para a API toda. Uma chave de idempotência por envio (o servidor ignora a repetição) resolveria; apontado na revisão independente da 2.9a.
17. o preço unitário tem 4 casas abaixo de 50 (`formatarPreco`, DESIGN.md §3), então um ativo de preço muito baixo, como o PEPE (US$ 0,0000068), aparece como "US$ 0,0000" em todo o app (Visão geral, Ativos, Transações e Simulações). As contas não são afetadas, só o texto. Resolver pede mudar a regra do design (casas pelos dígitos significativos, por exemplo); apontado na 2.10.

Esses itens serão tratados em commits pequenos e independentes.
