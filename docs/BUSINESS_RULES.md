# Regras de Negócio do CriptoVision

## 1. Objetivo

Este documento registra as regras financeiras implementadas atualmente no CriptoVision.

Ele serve como referência para:

* criação de testes;
* identificação de inconsistências;
* refatoração segura;
* desenvolvimento do frontend;
* criação de novos recursos;
* validação dos resultados apresentados ao usuário.

As regras abaixo descrevem o comportamento atual. Quando uma regra ainda não está completamente implementada, isso é informado explicitamente.

---

## 2. Conceitos principais

### Transação

Representa uma operação de compra ou venda de criptomoeda.

Cada transação contém:

```text
ticker
quantidade
preço unitário
taxa
corretora (opcional)
origem
tipo
data
identificador
usuário proprietário
```

Cada transação pertence obrigatoriamente a um único usuário. O proprietário não é escolhido no corpo da requisição; ele é obtido do JWT autenticado.

### Taxa, corretora e origem

* **Taxa:** em USDT, como o preço (decisão AE do `PLANO_ETAPAS.md`). Maior ou igual a zero, com até 20 dígitos inteiros e 18 casas decimais. Na compra, soma ao custo (seção 6); na venda, sai do valor recebido (seção 10) e não pode passar do valor bruto da venda (quantidade × preço). Taxa cobrada em outra cripto (como BNB) fica para a importação: até lá, o usuário converte o valor para USDT ou lança a quantidade líquida. Sem taxa informada, ela é zero; as transações anteriores à etapa 2.4a ficaram com taxa zero, o que não mudou nenhum cálculo delas.
* **Corretora:** texto livre e opcional, até 60 caracteres, sem caracteres de controle. Os espaços das pontas são tirados, e uma corretora em branco vira "sem corretora". Não entra em nenhum cálculo.
* **Origem:** de onde a transação veio: `MANUAL` (lançada pelo usuário), `IMPORTACAO_CSV` ou `API` (a importação, ainda não implementada). É definida pelo servidor: o cliente não a envia, e um valor enviado é ignorado. Nunca muda depois da criação.
* **Onde entram:** só o `/api/v1` recebe a taxa e a corretora. O `POST /transacoes` atual grava taxa zero e nenhuma corretora, e o `PUT /transacoes/{id}` atual **preserva** as duas, em vez de zerá-las. No `/api/v1`, o `PUT` substitui as duas pelo que vier (sem elas, taxa zero e nenhuma corretora). As respostas do `/transacoes` atual ganharam os três campos (mudança aditiva, com números em JSON).

### Ticker

É o código utilizado para identificar uma criptomoeda.

Exemplos:

```text
BTC
ETH
SOL
LINK
```

### Saldo

É a quantidade atual de uma criptomoeda mantida na carteira.

### Preço médio

É o custo médio unitário das unidades que permanecem na carteira. Ele não é armazenado: é calculado a partir do custo da posição sempre que é lido.

```text
preço médio = custo da posição ÷ saldo atual
```

Sem saldo, o preço médio é zero.

### Custo da posição

É o custo de aquisição atribuído ao saldo atual. Ele é acumulado transação a transação, sem arredondamento nas compras (veja as seções 6 e 8).

### Valor atual da posição

É o valor de mercado do saldo atual.

```text
valor atual = saldo atual × preço atual
```

### PNL não realizado

É o lucro ou prejuízo que existiria caso todo o saldo atual fosse vendido pelo preço de mercado informado.

```text
PNL não realizado = valor atual - custo da posição
```

### Lucro realizado

É o lucro ou prejuízo concretizado por meio de uma venda.

Ele é recalculado a cada requisição, pelo replay do histórico (seção 10), e não é gravado no banco. Aparece no resumo do `/api/v1` e no detalhe do ativo (seção 20.1).

---

## 3. Isolamento por usuário

O CriptoVision mantém um histórico financeiro independente para cada usuário autenticado.

### Cadastro de conta

Uma conta é criada por `POST /auth/register` ou, no frontend, por `POST /api/v1/contas`, com login e senha. As regras são as mesmas nos dois caminhos:

- o login é obrigatório, possui de 3 a 100 caracteres e aceita somente letras, números, ponto, hífen e underline;
- o login é normalizado para letras minúsculas antes de ser salvo;
- a senha é obrigatória e possui de 8 a 64 caracteres;
- a senha é armazenada somente como hash BCrypt;
- um login já cadastrado é rejeitado com `409 Conflict`;
- o `POST /api/v1/contas` responde `201` só com o login e não abre a sessão: o frontend faz o login em seguida.

### Login

`POST /auth/login` recebe login e senha e devolve um token JWT válido por 2 horas. O frontend entra por `POST /api/v1/sessao`, que confere a senha do mesmo jeito e abre uma sessão com renovação (veja "Sessão do frontend" abaixo).

Um login inexistente e uma senha incorreta recebem exatamente a mesma resposta, `401 Unauthorized` com a mensagem "Login ou senha inválidos.", e levam um tempo de resposta equivalente. Assim, não é possível descobrir quais logins estão cadastrados tentando entrar.

### Limite de tentativas

Para frear ataques de força bruta, o login, o cadastro e a renovação da sessão têm limites de tentativas. Os dois caminhos de login (`/auth/login` e `/api/v1/sessao`) dividem os mesmos contadores, e os dois de cadastro (`/auth/register` e `/api/v1/contas`) também: trocar de rota não dá tentativas novas. Os valores padrão são:

| Limite | Padrão | O que conta |
| --- | --- | --- |
| Login por IP | 20 por minuto | toda tentativa de login vinda do IP |
| Falhas por login | 5 em 15 minutos | só as senhas erradas para aquele login |
| Cadastro por IP | 10 por hora | toda tentativa de cadastro vinda do IP, inclusive as recusadas com `409` |
| Renovação por IP | 60 por minuto | toda renovação da sessão do frontend vinda do IP |

Regras:

- depois de 5 senhas erradas, o login fica bloqueado até a janela de 15 minutos fechar, **mesmo que a senha certa seja informada**;
- um login com sucesso zera a contagem de falhas daquele login;
- `Alexandre`, ` alexandre ` e `ALEXANDRE` contam como o mesmo login, como no cadastro;
- um login inexistente é bloqueado do mesmo jeito que um existente, para que o bloqueio não revele quais contas existem;
- a janela começa na primeira tentativa, e tentativas recusadas não estendem o bloqueio;
- requisições recusadas pela validação (`400`) não contam.

Quando um limite é atingido, a API responde `429 Too Many Requests` com a mensagem "Muitas tentativas. Tente novamente em N minutos." (ou segundos) e o cabeçalho `Retry-After` em segundos. A resposta é a mesma para qualquer limite: ela não diz se o bloqueio veio do IP ou do login.

Os limites podem ser ajustados pelas propriedades `seguranca.tentativas.*`.

### Sessões, logout e troca de senha

- o token JWT do `/auth/login` vale por 2 horas;
- `POST /auth/logout` encerra **todas** as sessões do usuário, em todos os dispositivos: nenhum token emitido antes continua válido, e nenhuma sessão do frontend consegue renovar;
- `PUT /auth/senha` exige a senha atual e uma nova senha com 8 a 64 caracteres, diferente da atual. Depois da troca, todos os tokens emitidos antes deixam de valer, as sessões do frontend não renovam mais, e a resposta traz um token novo para a sessão atual continuar;
- uma senha atual errada responde `400` sem revogar nada, mas conta como falha de login: depois de 5 falhas em 15 minutos, a troca de senha e o login daquela conta ficam bloqueados com `429` até a janela fechar.

### Sessão do frontend

O login do frontend (`POST /api/v1/sessao`) devolve o login normalizado da conta e dois tokens:

- o **token de acesso**, no corpo, que vale por **10 minutos** e é aceito em todas as rotas, como o do `/auth/login`;
- o **token de renovação**, num cookie que o JavaScript não lê (`HttpOnly`), só enviado por HTTPS (`Secure`), nunca enviado por outro site (`SameSite=Strict`) e só para as rotas da sessão (`Path=/api/v1/sessao`).

Regras da renovação (`POST /api/v1/sessao/renovacao`):

- cada renovação troca o token de renovação por um novo e devolve um token de acesso novo. O token antigo deixa de valer na hora;
- um token de renovação vale **7 dias** desde que foi criado. Usar o app renova o prazo, mas uma sessão dura no máximo **30 dias** desde o login, mesmo com uso diário. Depois disso, o usuário entra de novo;
- **reuso:** apresentar um token que já foi trocado (ou de uma sessão encerrada) encerra a sessão inteira, inclusive o token mais novo, que pode estar com o dono. É o sinal de um cookie copiado: o ladrão e o dono não conseguem os dois continuar. Duas renovações simultâneas do mesmo cookie também contam como reuso, e não há tolerância para isso: o frontend renova uma vez só por vez;
- a renovação é recusada com `401` (e o cookie apagado) quando o token expirou, foi reusado, a conta foi excluída ou houve logout geral ou troca de senha depois do login. A mensagem é sempre a mesma: "A sessão expirou ou foi encerrada. Entre de novo.";
- a renovação e o encerramento só são aceitos com o cabeçalho `Origin` do próprio app e o cabeçalho `X-CriptoVision-Sessao: 1`. Sem eles, `403`, sem mexer no cookie. É a proteção contra outro site disparar essas rotas com o cookie do usuário (CSRF). O login confere o `Origin` quando ele vem;
- o banco guarda só um hash de cada token de renovação, nunca o valor.

`POST /api/v1/sessao/encerramento` encerra só a sessão deste dispositivo e apaga o cookie (`204`, mesmo se não havia sessão). Para encerrar todas, `POST /auth/logout`.

Os registros das sessões ficam no banco até 7 dias depois do prazo máximo de 30 dias (para que o reuso de um token antigo ainda seja reconhecido) e são apagados por uma limpeza diária.

### Sessão no navegador (etapa 2.6)

Como o app usa a sessão acima:

- o token de acesso fica só na memória da aba, nunca no `localStorage` nem no `sessionStorage`. Ao abrir ou recarregar o app, uma renovação recupera a sessão pelo cookie; sem cookie válido, a tela de entrar;
- o token é renovado 30 segundos antes de vencer, na próxima chamada (uma aba parada não renova), com a validade contada pela hora do servidor, para um relógio errado no computador não renovar a cada chamada. Se uma chamada recebe `401`, o app renova uma vez e repete a chamada uma vez; se a renovação também é recusada, a sessão acabou: a tela de entrar avisa "Sua sessão expirou" e, depois do login, volta à tela em que o usuário estava;
- **uma renovação por vez, em todas as abas:** como duas renovações do mesmo cookie derrubam a sessão (reuso), toda troca do cookie (entrar, renovar e sair) passa por uma trava do navegador entre as abas do app (Web Locks API). Sem ela (navegador antigo), a trava vale dentro da aba;
- **sair vale para todas as abas** deste navegador, e entrar numa aba faz as outras pegarem a sessão nova (inclusive se for outra conta). O aviso entre abas não leva token nenhum;
- **sair só conta se o servidor confirmar:** sem resposta do encerramento, a sessão continua e o app mostra o erro, porque o cookie seguiria valendo e um recarregamento a traria de volta. Depois de sair, a tela de entrar não lembra a tela anterior: quem entrar em seguida (outra pessoa, talvez) começa do início;
- sair, a sessão expirar e trocar de conta apagam o cache das consultas, para nenhum dado de uma conta aparecer para outra;
- as telas de entrar e de criar conta mandam o login sem espaços nas pontas e em minúsculas, como a API o guarda. Depois de um `429`, o botão de enviar fica parado até o fim do `Retry-After`, com a contagem na tela;
- criar a conta não abre a sessão (regra do `POST /api/v1/contas`): a tela entra em seguida com o mesmo login e a mesma senha. Se a conta foi criada mas a sessão não abriu, a tela de entrar avisa e já traz o login.

### Exportação dos dados e exclusão da conta

Os direitos do titular da LGPD (art. 18) funcionam pela própria conta:

- `GET /conta/exportacao` devolve, num arquivo JSON, todos os dados guardados sobre o usuário: o login, todas as transações, em ordem cronológica, e os registros das sessões do frontend (quando cada token foi criado, até quando valia, quando foi trocado e quando a sessão foi encerrada), com as datas em UTC. O hash da senha, a versão dos tokens e os hashes dos tokens de renovação não entram;
- `POST /conta/exclusao` exclui a conta, de forma definitiva, depois de conferir a senha atual. Todas as transações, sessões e snapshots do patrimônio saem junto, todos os tokens deixam de valer e o login fica livre para um novo cadastro. Um token da conta excluída não abre a conta nova, mesmo com o login igual, porque ele carrega o ID da conta. A exclusão não pode ser desfeita: o usuário deve exportar os dados antes, se quiser guardá-los;
- uma senha errada na exclusão responde `400`, não apaga nada e conta como falha de login, como na troca de senha;
- os backups cifrados que ainda contêm a conta expiram em até 14 dias no servidor e 30 dias no bucket. Esse prazo é informado na política de privacidade (`docs/POLITICA_DE_PRIVACIDADE.md`, ainda em rascunho).

### Associação obrigatória

Cada transação possui um proprietário obrigatório:

```text
Transacao.usuario → Usuario
transacoes.usuario_id → usuarios.id
```

A coluna `usuario_id` não aceita valor nulo. Na criação, a aplicação associa a transação ao `Usuario` presente no contexto de segurança.

O cliente não envia `usuarioId` e não pode registrar uma transação em nome de outra conta.

### Escopo das operações

As seguintes operações utilizam somente os dados do usuário autenticado:

* criação e listagem de transações;
* busca de transação por ID;
* atualização e exclusão;
* reconstrução da carteira;
* cálculo do total histórico;
* resumo da carteira;
* simulação de DCA;
* simulação de venda;
* total aportado por moeda.

A busca, a atualização e a exclusão exigem simultaneamente o ID da transação e o proprietário.

### Acesso a dados de outra conta

Quando um usuário tenta consultar, alterar ou excluir uma transação pertencente a outra conta, a API retorna:

```text
404 Not Found
```

A API usa `404`, em vez de revelar que o ID existe para outro usuário. Nenhuma alteração é realizada no recurso.

### Proteção das respostas

O campo `usuario` da entidade `Transacao` não é serializado nas respostas JSON. Dados como login e senha não são expostos junto das transações.

---

## 4. Tipos de transação

O sistema representa o tipo pelo enum `TipoTransacao`.

Valores permitidos:

```text
COMPRA
VENDA
```

No motor financeiro, as comparações são feitas com `TipoTransacao.COMPRA` e `TipoTransacao.VENDA`, e não com textos livres.

Na entrada JSON, valores como `"compra"` e `" Compra "` são normalizados. Qualquer outro valor, como `"TROCA"`, é rejeitado antes de chegar ao service e produz resposta `400 Bad Request`.

---

## 5. Normalização e validação de entrada

### Normalização do ticker

O `TransacaoRequestDTO` remove espaços nas extremidades e converte o ticker para letras maiúsculas.

Exemplo:

```text
" btc " → "BTC"
```

O ticker deve conter somente letras e números e possuir no máximo 20 caracteres.

Depois da validação do DTO, o `TickerNormalizer` converte alguns nomes conhecidos para o ticker oficial:

```text
BITCOIN   → BTC
ETHEREUM  → ETH
SOLANA    → SOL
CHAINLINK → LINK
LNK       → LINK
```

Essa conversão é aplicada na criação, na atualização, na reconstrução da carteira, nas simulações e nas consultas de cotação. Assim, uma transação enviada com `"bitcoin"` é salva com o ticker `BTC`. Os demais valores são usados como informados, em maiúsculas.

### USDT

O USDT recebe tratamento especial no `CotacaoService` e nunca é consultado na Binance:

```text
preço = 1
variação de 24 horas = 0
```

### Validação da criação e da atualização

Os endpoints `POST /transacoes` e `PUT /transacoes/{id}` utilizam `TransacaoRequestDTO` e exigem:

- ticker obrigatório;
- ticker com no máximo 20 caracteres;
- ticker formado somente por letras e números;
- quantidade obrigatória e maior que zero, com no máximo 20 dígitos inteiros e 18 casas decimais;
- preço unitário obrigatório e maior que zero, com no máximo 20 dígitos inteiros e 18 casas decimais;
- tipo obrigatório;
- tipo restrito a `COMPRA` ou `VENDA`;
- data opcional, com as regras da seção "Data da operação" abaixo.

No `/api/v1`, também a taxa (opcional, maior ou igual a zero, 20 dígitos inteiros e 18 casas decimais, como texto) e a corretora (opcional, até 60 caracteres). Taxa negativa, taxa de venda maior que o valor da venda ou corretora inválida respondem `400`, e nada é gravado. No `PUT /transacoes/{id}` atual, que preserva a taxa, uma alteração que deixaria a taxa preservada maior que o valor da venda também responde `400`.

O ID não é recebido pelo DTO: na criação ele é gerado pelo banco, e na atualização o original é preservado.

### Data da operação

O campo `data` permite lançar uma operação com a data real em que ela aconteceu, como uma compra antiga:

- o formato é ISO 8601 **com fuso**, como `2025-03-10T14:00:00-03:00` ou `2025-03-10T17:00:00Z`. Uma data sem fuso responde `400`, porque valeria horários diferentes conforme o lugar;
- a data é convertida e guardada em **UTC**, com precisão de microssegundos. As respostas mostram a data em UTC;
- na criação, sem `data`, vale o momento do cadastro, também em UTC;
- na alteração, sem `data`, a transação **mantém a data que já tinha**. Uma edição nunca move uma compra antiga para o momento atual sem querer;
- a data não pode estar no futuro, com 1 minuto de tolerância para a diferença entre o relógio do cliente e o do servidor;
- a data não pode ser anterior a 2009-01-03, quando o Bitcoin foi criado. Isso pega erros de digitação, como o ano 0202;
- uma data fora dessas regras responde `400 Data inválida`.

A carteira é sempre reconstruída na ordem dessas datas (seção 12), então uma operação lançada depois, mas com data anterior, entra no meio do histórico.

### Validação externa do ticker

Além da validação de formato, o ticker precisa existir como par com USDT na Binance:

- ticker rejeitado pela Binance → `400 Bad Request` ("Ticker inválido");
- Binance indisponível, mas com cotação do ticker obtida há no máximo `cotacoes.cache.max-stale` (15 minutos por padrão) → o ticker é aceito;
- Binance indisponível e sem cotação recente → `503 Service Unavailable`, e a transação não é salva.

Uma indisponibilidade do provedor não é mais confundida com ticker inexistente.

---

## 6. Regra de compra

Uma compra aumenta o saldo e o custo da posição. O preço médio muda como consequência.

Considere:

```text
SA = saldo atual
CA = custo da posição atual
QC = quantidade comprada
PC = preço unitário da compra
TC = taxa da compra (zero se não houver)
```

### Custo da nova compra

```text
custo da nova compra = QC × PC + TC
```

A taxa faz parte do que foi pago pela posição, então sobe o custo e o preço médio. Exemplo: 0,5 BTC a 60.000 USDT com 15 USDT de taxa custam 30.015 USDT, e o preço médio fica em 60.030 USDT.

### Novo saldo

```text
novo saldo = SA + QC
```

### Novo custo da posição

```text
novo custo = CA + custo da nova compra
```

### Novo preço médio

```text
novo preço médio = novo custo ÷ novo saldo
```

### Precisão

Multiplicação e soma em `BigDecimal` são exatas, então o custo da posição é acumulado sem nenhum arredondamento.

O preço médio só é arredondado quando é lido:

```text
escala = 18 casas decimais (a mesma do preço unitário no banco)
modo = HALF_UP
```

Esse valor arredondado serve apenas para exibição e nunca volta para o cálculo da transação seguinte. Por isso, o erro de arredondamento não se acumula de uma compra para outra, o que é decisivo em moedas de preço muito baixo.

### Exemplo

Posição atual:

```text
Saldo: 1 BTC
Custo da posição: 50.000 USDT
Preço médio: 50.000 USDT
```

Nova compra:

```text
Quantidade: 1 BTC
Preço: 60.000 USDT
```

Cálculo:

```text
Custo da compra = 1 × 60.000 = 60.000
Novo saldo = 1 + 1 = 2
Novo custo = 50.000 + 60.000 = 110.000
Novo preço médio = 110.000 ÷ 2 = 55.000
```

Resultado:

```text
Saldo: 2 BTC
Custo da posição: 110.000 USDT
Preço médio: 55.000 USDT
```

### Exemplo com preço muito baixo

```text
Compra: 1.000.000 PEPE a 0,0000012345 USDT
Custo da posição = 1.000.000 × 0,0000012345 = 1,2345
Preço médio = 1,2345 ÷ 1.000.000 = 0,0000012345
```

Com apenas 8 casas decimais, esse preço médio seria exibido como `0,00000123`.

---

## 7. Validações da compra

Nas requisições HTTP de criação e atualização, o `TransacaoRequestDTO` rejeita quantidade e preço nulos, iguais a zero ou negativos. Também rejeita ticker e tipo ausentes.

O método interno `processarTransacao`, isoladamente, não repete todas essas verificações para compras. Portanto, a proteção completa depende atualmente de a criação e a atualização entrarem pelos fluxos validados do controller e do service.

Essa duplicação de proteção no núcleo financeiro ainda pode ser adicionada futuramente como defesa adicional.

---

## 8. Regra de venda

Uma venda reduz o saldo do ativo e o custo da posição.

Considere:

```text
SA = saldo atual
CA = custo da posição atual
QV = quantidade vendida
PV = preço unitário da venda
```

### Novo saldo

```text
novo saldo = SA - QV
```

### Novo custo da posição

O custo é reduzido na mesma proporção do saldo:

```text
novo custo = CA × novo saldo ÷ SA
```

A taxa da venda não muda o custo do que fica: ela só reduz o valor recebido (seção 10).

Essa é a única divisão do motor financeiro. Ela é feita com 34 dígitos significativos e `HALF_UP`, então o erro dela é desprezível. Quando todo o saldo é vendido, o novo custo é exatamente zero (veja a seção 11).

### Preço médio após a venda

Como saldo e custo diminuem na mesma proporção, o preço médio das unidades restantes não é alterado.

Exemplo:

```text
Antes da venda:
Saldo = 2 BTC
Custo da posição = 100.000 USDT
Preço médio = 50.000 USDT

Venda:
Quantidade = 0,5 BTC

Depois da venda:
Saldo = 1,5 BTC
Custo da posição = 100.000 × 1,5 ÷ 2 = 75.000 USDT
Preço médio = 75.000 ÷ 1,5 = 50.000 USDT
```

Essa é a regra utilizada atualmente pelo sistema.

---

## 9. Validações atuais de venda

### Quantidade positiva

A quantidade vendida deve ser maior que zero.

```text
quantidade da venda > 0
```

Caso contrário, o sistema lança uma exceção.

### Saldo suficiente

A quantidade vendida não pode ser maior que o saldo atual.

```text
quantidade vendida ≤ saldo atual
```

Caso contrário, o sistema lança `SaldoInsuficienteException`.

Exemplo inválido:

```text
Saldo: 0,5 BTC
Tentativa de venda: 1 BTC
```

---

## 10. Lucro realizado de uma venda

Durante o processamento da venda, o sistema calcula:

### Custo da parte vendida

```text
custo da parte vendida = custo da posição antes da venda - novo custo
```

Isso equivale a quantidade vendida × preço médio, mas sem usar o preço médio arredondado.

### Valor recebido

```text
valor recebido = quantidade vendida × preço da venda − taxa da venda
```

O valor recebido é o líquido, depois da taxa, e nunca é negativo: a taxa da venda não pode passar do valor bruto (quantidade × preço).

### Lucro da operação

```text
lucro realizado = valor recebido - custo da parte vendida
```

### Exemplo

```text
Preço médio: 50.000 USDT
Quantidade vendida: 0,5 BTC
Preço da venda: 60.000 USDT
```

Cálculo:

```text
Custo da parte vendida = 0,5 × 50.000 = 25.000
Valor recebido = 0,5 × 60.000 = 30.000
Lucro realizado = 30.000 - 25.000 = 5.000
```

Com taxas: comprar 1 BTC a 50.000 com 50 de taxa dá custo de 50.050. Vender 0,5 a 60.000 com 30 de taxa dá valor recebido de 29.970 e custo da parte vendida de 25.025, então o lucro realizado é 4.945.

### Acúmulo por ativo

O lucro realizado de cada venda se soma no ativo, desde a primeira transação:

```text
lucro realizado do ativo = soma do lucro realizado de cada venda do ativo
```

Regras:

* o acúmulo é exato (`BigDecimal`), sem arredondamento, e pode ser negativo (prejuízo);
* ele continua depois de vender a posição inteira: recomprar o ativo depois começa uma posição nova, mas o realizado anterior fica;
* ele não depende de cotação: aparece mesmo quando a Binance está fora do ar;
* ele não é gravado no banco: sai do replay do histórico, como o saldo e o custo. Uma transação alterada ou excluída muda o realizado na próxima requisição;
* vender tudo pelo mesmo custo dá realizado zero exato, sem resíduo da divisão, porque a venda total leva o custo restante inteiro.

No mesmo replay, cada ativo também acumula o **total comprado** (a soma de quantidade × preço + taxa de todas as compras, que não diminui com as vendas), o **número de transações** e a **data da primeira compra**.

---

## 11. Venda total da posição

Quando todo o saldo é vendido:

```text
novo saldo = 0
novo custo = 0
preço médio = 0
```

O ativo deixa de aparecer no resumo, porque somente moedas com saldo maior que zero são incluídas. Uma compra posterior começa uma posição nova, sem herdar o custo nem o preço médio da anterior.

---

## 12. Reconstrução da carteira

A carteira atual é calculada a partir do histórico completo do usuário autenticado.

Fluxo:

```text
Carteira vazia
    ↓
Primeira transação
    ↓
Segunda transação
    ↓
Terceira transação
    ↓
Estado atual da carteira
```

Para cada transação:

1. o ticker é normalizado pelo `TickerNormalizer`;
2. o ativo é obtido ou criado na carteira;
3. a transação é processada sem ser salva novamente.

### Fonte de verdade

O histórico de transações do usuário autenticado é atualmente a fonte de verdade para:

* saldo;
* preço médio;
* posição atual;
* resumo;
* simulações.

### Ordenação determinística

O histórico utilizado pelo `CarteiraService` contém somente as transações do usuário autenticado e é consultado em ordem crescente por `data` e `id`.

Além disso, `reconstruirCarteira` ordena uma cópia da lista recebida antes de processá-la. Assim, o resultado não depende da ordem acidental fornecida pelo banco ou por um teste.

### Tratamento de inconsistências

Quando uma transação não pode ser processada durante a reconstrução,
o cálculo é interrompido.

A aplicação lança `HistoricoInconsistenteException`, informando:

- ID da transação;
- ticker;
- tipo;
- motivo original da falha.

Uma transação inválida não é mais ignorada silenciosamente.

A resposta é um `500` com uma mensagem genérica e o `requestId` da requisição. A causa vai para o log de erro, com o mesmo ID, e cada ocorrência incrementa a métrica `criptovision.erros.internos` (tag `excecao=HistoricoInconsistenteException`). Assim, um histórico corrompido aparece no monitoramento em vez de ficar escondido, e o usuário pode informar o ID para localizar o caso.

---

## 13. Registro de nova transação

Antes de registrar uma nova transação, o sistema:

1. identifica o usuário autenticado;
2. associa a nova transação a esse usuário;
3. normaliza o ticker e valida sua existência na Binance;
4. define a data: a informada, validada e convertida para UTC, ou o momento do cadastro;
5. busca somente o histórico do usuário;
6. reconstrói a carteira **até a data da nova transação** e a processa nesse ponto;
7. reproduz o histórico inteiro com a nova transação na posição da data dela;
8. salva a transação no banco.

O passo 6 recusa uma venda sem saldo **naquela data** com `400 Saldo insuficiente`, como antes. O passo 7 existe por causa das datas retroativas: uma venda antiga pode caber no saldo da data dela e ainda assim deixar uma venda posterior sem saldo. Nesse caso, nada é salvo e a API responde `409 Conflict`, como na alteração e na exclusão.

Exemplo rejeitado:

```text
Histórico:
1. 2025-01-01  compra de 1 BTC
2. 2025-03-01  venda de 1 BTC

Tentativa:
2025-02-01  venda de 0,5 BTC
```

Em fevereiro havia 1 BTC, mas a venda de março ficaria sem saldo.

Exemplo aceito: lançar hoje uma compra com data de janeiro e, depois, uma venda com data de junho. A compra entra antes da venda no histórico, mesmo cadastrada depois.

### Operações simultâneas

Criação, atualização e exclusão de transações de um mesmo usuário são executadas uma de cada vez. Cada operação bloqueia o registro do usuário no banco antes de ler o histórico, e as demais aguardam o término dela.

Assim, quando duas vendas de 1 BTC chegam ao mesmo tempo para um saldo de 1 BTC, a segunda é validada depois que a primeira foi salva e é rejeitada por saldo insuficiente.

Operações de usuários diferentes não bloqueiam umas às outras.

A atualização e a exclusão também simulam o histórico resultante antes de confirmar qualquer mudança no banco.

---

## 14. Atualização de transação

Uma transação somente pode ser atualizada quando o histórico resultante continuar financeiramente consistente.

O endpoint recebe um `TransacaoRequestDTO`, portanto os novos valores passam pelas mesmas validações da criação.

Durante a atualização:

1. a transação é buscada pelo ID e pelo usuário autenticado;
2. o novo ticker é normalizado e validado;
3. uma transação candidata independente é criada;
4. o ID original é preservado;
5. a data muda se uma nova for informada (validada e convertida para UTC) e, caso contrário, é preservada;
6. o proprietário original é preservado;
7. somente ticker, quantidade, preço unitário, tipo e data podem mudar;
8. a candidata substitui a original somente em uma cópia do histórico do usuário;
9. a carteira temporária é reconstruída;
10. a entidade persistida só é modificada e salva quando a simulação é válida.

Exemplo rejeitado:

```text
Histórico:
1. Compra de 2 BTC
2. Venda de 1 BTC

Tentativa:
Alterar a compra para 0,5 BTC
```

A alteração produziria uma venda superior ao saldo disponível. O mesmo acontece ao mover a data da compra para depois da venda. Nesse caso, nada é salvo e a API retorna:

```text
409 Conflict
```

Um ID inexistente ou pertencente a outro usuário retorna `404 Not Found`. A validação do ticker na Binance ocorre antes da transação no banco; a simulação e a gravação ocorrem numa transação com o histórico do usuário bloqueado.

---

## 15. Exclusão de transação

Uma transação somente pode ser excluída quando o histórico restante continuar consistente.

Fluxo:

1. a transação é buscada pelo ID e pelo usuário autenticado;
2. uma cópia do histórico desse usuário é criada sem a transação;
3. a carteira temporária é reconstruída;
4. a exclusão é executada somente quando a simulação é válida.

Exemplo rejeitado:

```text
1. Compra de 1 BTC
2. Venda de 1 BTC
```

Excluir a compra deixaria uma venda sem saldo correspondente. Nesse caso, nenhuma exclusão ocorre e a API retorna:

```text
409 Conflict
```

Um ID inexistente ou pertencente a outro usuário retorna `404 Not Found`. A operação é executada numa transação com o histórico do usuário bloqueado.

---

## 16. Cálculo de lucro potencial

O lucro potencial representa o PNL não realizado.

Se o saldo for menor ou igual a zero:

```text
lucro potencial = 0
```

Caso exista saldo:

```text
valor investido = custo da posição
valor atual = saldo × preço atual
lucro potencial = valor atual - valor investido
```

### Exemplo de lucro

```text
Saldo: 2 ETH
Preço médio: 2.000 USDT
Preço atual: 2.500 USDT
```

```text
Valor investido = 2 × 2.000 = 4.000
Valor atual = 2 × 2.500 = 5.000
PNL = 5.000 - 4.000 = 1.000
```

### Exemplo de prejuízo

```text
Saldo: 2 ETH
Preço médio: 2.000 USDT
Preço atual: 1.500 USDT
```

```text
Valor investido = 4.000
Valor atual = 3.000
PNL = 3.000 - 4.000 = -1.000
```

---

## 17. Porcentagem de PNL

Para cada ativo:

```text
porcentagem de PNL =
(PNL não realizado ÷ custo da posição) × 100
```

Caso o custo da posição seja zero, a porcentagem retornada é zero.

---

## 18. Valor atual da carteira

No resumo da carteira, o valor atual é calculado somando o valor de mercado dos ativos com saldo positivo e com cotação disponível (atual ou de fallback).

Para cada ativo:

```text
valor do ativo = saldo × preço atual
```

Valor total:

```text
valor total da carteira =
soma do valor atual de todos os ativos
```

Os preços são consultados em pares com USDT.

Portanto, o valor resultante é atualmente denominado principalmente em USDT, tratado de forma aproximada como USD.

---

## 19. Endpoint `/carteira/total`

O endpoint devolve, em JSON, três totais calculados pelos preços das operações do usuário autenticado. Ele não usa o preço atual de mercado: o valor atual da carteira está no resumo (seção 20).

```json
{
  "custoDasPosicoes": 25000.00,
  "totalAportado": 50000.00,
  "totalRecebidoEmVendas": 20000.00,
  "moeda": "USDT"
}
```

| Campo | Regra |
| --- | --- |
| `custoDasPosicoes` | soma do custo da posição (seção 2) de cada ativo ainda na carteira: quanto do dinheiro está aplicado hoje, pelo preço pago |
| `totalAportado` | soma de quantidade × preço unitário + taxa de todas as compras desde o início: o que saiu do bolso |
| `totalRecebidoEmVendas` | soma de quantidade × preço unitário − taxa de todas as vendas: o que entrou, já sem as taxas |
| `moeda` | sempre `USDT`, a moeda dos preços (seção 26). Não há conversão para reais |

Exemplo: comprar 1 BTC por 50.000 USDT e depois vender 0,5 BTC por 40.000 USDT dá custo das posições de 25.000 (o custo do 0,5 BTC restante), total aportado de 50.000 e total recebido em vendas de 20.000.

Regras:

* o custo das posições nunca é negativo, e é zero depois de vender toda a posição, mesmo que a venda tenha dado lucro;
* o total aportado não diminui com as vendas;
* o custo das posições vem da carteira reconstruída. Por isso, um histórico inconsistente responde `500`, como nos outros endpoints da carteira;
* todos os valores são exatos (`BigDecimal`), sem arredondamento.

O cálculo antigo era compras menos vendas ao preço de venda, chamado de "Patrimônio Total Investido: R$". Ele ficava menor, ou até negativo, depois de uma venda com lucro, e mostrava "R$" para valores em USDT.

O lucro realizado está no resumo do `/api/v1` (seção 21) e no detalhe do ativo (seção 20.1). Ele não é a diferença entre o recebido e o aportado: essa diferença mistura o custo do que ainda está na carteira.

---

## 20. Resumo por ativo

Cada ativo com saldo positivo possui no resumo:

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

### Cotações usadas no resumo

As cotações são obtidas pelo `CotacaoService`:

- uma cotação com até 60 segundos (`cotacoes.cache.ttl`) é reutilizada do cache;
- as demais são consultadas em lote na Binance;
- se a Binance estiver indisponível, é usada a última cotação com até 15 minutos (`cotacoes.cache.max-stale`), e o ativo fica com `cotacaoDesatualizada = true`;
- se não houver cotação nem fallback, o ativo continua no resumo com `cotacaoDisponivel = false`, e `precoAtual`, `valorTotalUSD`, `porcentagemPNL`, `variacao24h` e `cotacaoAtualizadaEm` ficam nulos.

Uma cotação nunca é substituída por preço zero.

A espera pela Binance é limitada: os tickers que não respondem dentro do prazo da consulta individual (5 segundos) entram como indisponíveis e usam a cotação anterior, como num provedor fora do ar. Com a Binance falhando seguidamente, o circuit breaker faz o resumo responder na hora com as cotações anteriores, em vez de esperar os timeouts. A regra é a mesma: cotação anterior marcada como desatualizada, ou ativo sem cotação, e nunca preço zero.

Além dos ativos, o resumo informa:

- `cotacoesAtualizadasEm`: horário da cotação mais antiga utilizada;
- `cotacoesParciais`: verdadeiro quando algum ativo está sem cotação ou usa fallback;
- `ativosSemCotacao`: tickers sem cotação nem fallback.

### Valor total do ativo

```text
valorTotalUSD = saldo × preço atual
```

### Porcentagem de PNL

```text
porcentagemPNL =
((valor atual - custo da posição) ÷ custo da posição) × 100
```

### Variação de 24 horas

É a variação percentual informada pela Binance para o par do ativo com USDT.

---

## 20.1 Detalhe do ativo

O `GET /api/v1/ativos/{ticker}` devolve um ativo do usuário autenticado:

* saldo, preço médio, custo da posição e total comprado;
* lucro realizado;
* cotação, valor atual, PNL não realizado (valor e percentual), PNL total e variação de 24 horas, todos nulos sem cotação;
* número de transações e data da primeira compra;
* as transações do ativo, da mais nova para a mais antiga.

Regras:

* o ticker é normalizado como no cadastro (`bitcoin` vira `BTC`) e precisa ter de 1 a 20 letras e números (`400` fora disso);
* o cálculo é o mesmo do resumo: o replay só das transações do ativo dá o mesmo resultado, porque um ativo não afeta o outro;
* um ativo já vendido por inteiro também tem detalhe, com saldo, custo e preço médio zero, PNL não realizado zero e o realizado;
* sem nenhuma transação do ativo, a resposta é `404`, a mesma de um ativo que só outro usuário tem: a resposta nunca revela o histórico de outra conta;
* como no resumo, uma cotação indisponível não vira zero nem derruba a resposta.

---

## 21. PNL total da carteira

O PNL total é a soma do PNL não realizado de todos os ativos com saldo positivo e com cotação disponível. Ativos sem cotação ficam fora dessa soma.

```text
PNL total =
soma dos lucros e prejuízos não realizados
```

Esse é o PNL total do resumo atual (`/carteira/resumo`). As taxas entram nele pelo custo da posição (seção 6). O lucro realizado não entra: ele está no resumo do `/api/v1`, abaixo.

### PNL realizado e total no resumo do `/api/v1`

O `/api/v1/carteira/resumo` também devolve:

| Campo | Regra |
| --- | --- |
| `pnlRealizado` | soma do lucro realizado (seção 10) de todos os ativos: os da carteira e os já vendidos por inteiro |
| `pnlTotal` | `pnlRealizado + pnlNaoRealizado`: o resultado histórico da carteira |
| `ativos[].pnlRealizado` | o lucro realizado do ativo |
| `ativos[].pnlTotal` | realizado + não realizado do ativo; nulo sem cotação, porque falta o não realizado |
| `encerrados` | os ativos com transações e saldo zero, com o `pnlRealizado` de cada um, em ordem de ticker |

Sem a lista de encerrados, um ativo vendido por inteiro sumiria do resumo e levaria junto o lucro realizado dele. Com cotações parciais, o `pnlTotal` inclui todo o realizado, mas só o não realizado das posições com cotação, como o `pnlNaoRealizado` (veja `cotacoesParciais`). O resumo atual (`/carteira/resumo`, lido pelo Carteira Geral) não muda.

Nenhum dos dois inclui:

* impostos;
* spread;
* custos de saque;
* conversão cambial.

---

## 22. Variação estimada da carteira em 24 horas

Para cada ativo, o sistema estima o valor anterior utilizando:

```text
valor anterior estimado =
valor atual ÷ (1 + variação percentual ÷ 100)
```

O patrimônio anterior total é a soma dos valores anteriores estimados.

Depois:

```text
variação total =
((patrimônio atual - patrimônio anterior)
÷ patrimônio anterior) × 100
```

### Observação

A métrica considera o peso atual de cada ativo e a variação de 24 horas recebida da Binance.

Ela é uma estimativa e não utiliza snapshots históricos próprios da carteira.

Somente ativos com cotação disponível participam do cálculo. Quando o patrimônio anterior estimado é zero, a variação retornada é zero.

O `/api/v1/carteira/resumo` também devolve a variação em valor (`variacao24hValor`):

```text
variação em valor = patrimônio atual − patrimônio anterior
```

com o patrimônio anterior na mesma escala de 12 casas usada no percentual, e zero quando o patrimônio anterior estimado é zero.

---

## 22.1 Velas e cotação avulsa

São dados de mercado, sem relação com a carteira: qualquer usuário autenticado consulta qualquer ativo, mesmo sem tê-lo.

### Velas (`GET /api/v1/ativos/{ticker}/velas`)

As velas do par do ativo contra o USDT na Binance, da mais antiga para a mais nova, com o instante de abertura (UTC), a abertura, a máxima, a mínima, o fechamento e o volume, em texto exato.

* **Intervalos:** `15m`, `1h`, `4h`, `1d` (padrão), `1w` e `1M` (mês; `1m` minúsculo é recusado). **Limite:** de 1 a 500 velas, as mais recentes (padrão 200). Fora disso, `400`.
* A vela mais recente pode ainda estar em formação: o fechamento dela é o último preço.
* **Cache por ticker e intervalo**, com tempo que cresce com o intervalo: 30 segundos no `15m`, 1 minuto no `1h`, 2 minutos no `4h`, 5 minutos no `1d`, 15 minutos no `1w` e 30 minutos no `1M`. Cada consulta à Binance traz as 500 velas mais recentes, e um limite menor sai do mesmo cache.
* **Binance fora do ar:** as velas da consulta anterior, de até 1 dia, marcadas com `desatualizadas: true` e com o `obtidasEm` daquela consulta. Sem consulta anterior, `503`. Nunca uma série vazia ou zerada.
* **Par que a Binance não tem:** `400`. O ticker fica guardado como inválido por 10 minutos, para tickers inventados não virarem uma consulta cada.
* **USDT:** `400` com mensagem clara. É a moeda de referência, vale sempre 1 e não tem par.

### Cotação avulsa (`GET /api/v1/cotacoes/{ticker}`)

O preço e a variação de 24 horas de qualquer ativo, com as mesmas regras do resumo (seção 20): cache, cotação anterior marcada como desatualizada com a Binance fora do ar, `400` para ticker que a Binance não tem e `503` sem cotação anterior. O USDT vale 1, com variação zero. A tela de nova transação usa este endpoint para o preço de um ativo que o usuário ainda não tem.

Nos dois endpoints, o ticker é normalizado como no cadastro (`bitcoin` vira `BTC`) e precisa ter de 1 a 20 letras e números.

---

## 22.2 Preços diários

O CriptoVision guarda o preço de fechamento de cada ativo em uso, por dia, para a série do gráfico de patrimônio (etapa 2.4e). As regras:

* **Dia UTC:** o fechamento de um dia é o da vela diária da Binance, que vai de 00h00 a 23h59 UTC (decisão AK). É o mesmo dia que a Binance mostra. No horário de Brasília, o dia do preço começa às 21h do dia anterior.
* **Desde quando:** desde o dia da primeira transação do ativo, de qualquer usuário. Uma transação retroativa traz o início para trás na próxima carga.
* **Quando:** na subida da API e todo dia às 00h10 UTC (21h10 em Brasília), quando a vela de ontem já fechou. O dia de hoje nunca é gravado, porque a vela dele ainda muda: o preço de hoje é a cotação ao vivo.
* **Sem preço não é zero:** um dia sem vela (antes de o par ser listado na Binance, decisão AF, ou por uma falha dela) fica sem preço. A série do gráfico usa, nesses dias, o preço da última transação do usuário no ativo e marca o ponto como estimado.
* **Ativo que a Binance não tem:** fica sem preço diário, sem impedir os outros.
* **Não é dado pessoal:** a tabela não diz quem tem cada ativo. Por isso não entra na exportação da conta nem é apagada com ela.
* O fechamento é guardado com até 18 casas decimais, exato, como a Binance o informa.

---

## 22.3 Evolução do patrimônio

O gráfico de evolução do patrimônio (`GET /api/v1/carteira/evolucao`) mostra, em cada ponto, o **valor** da carteira e o **custo** das posições naquele momento.

### Pontos

* **24H e 7D:** um ponto por hora (24 ou 168), no fim de cada hora, até a última hora cheia (decisão AJ);
* **30D, 1A e Tudo:** um ponto por dia UTC (decisão AK), no fim do dia: o dia 02/12 vale às 00h00 UTC de 03/12, que são 21h de 02/12 em Brasília. 30D e 1A cobrem os 30 ou 365 dias antes de hoje; o Tudo começa no dia da primeira transação;
* **o último ponto é agora**, pelas cotações ao vivo, com as mesmas regras do resumo (seção 20);
* a série nunca começa antes da primeira transação: não há pontos zerados de antes de o usuário ter qualquer ativo. Sem transações, a série não tem pontos.

### Valor e custo de um ponto

```text
valor = Σ (saldo do ativo no momento × preço do ativo no momento)
custo = Σ custo da posição de cada ativo no momento (seção 2, "Custo da posição")
```

O saldo e o custo saem do mesmo replay do resumo, só com as transações anteriores ao momento do ponto: uma transação às 10h30 conta a partir do ponto das 11h. O preço é:

* no ponto de um dia, o fechamento diário do ativo (seção 22.2);
* no ponto de uma hora, o fechamento da vela de 1h da Binance que termina naquele momento;
* no ponto de agora, a cotação atual;
* para o USDT, sempre 1.

Os valores são guardados e devolvidos com até 18 casas decimais (`HALF_UP`).

### Ponto estimado (decisão AF)

Um ativo com saldo que **não tem preço** num ponto (antes de o par ser listado na Binance, um dia cujo preço ainda não foi carregado, a Binance fora do ar ou um par que ela não tem) entra pelo **preço da última transação do usuário nesse ativo** até aquele momento, e o ponto vem marcado como `estimado`. Um ativo nunca entra no valor como zero.

### Snapshots (decisão E)

O fechamento de cada dia de um usuário fica guardado (`snapshots_patrimonio`), com o valor, o custo e o que entrou em compras (quantidade × preço + taxa) e saiu em vendas (quantidade × preço − taxa) naquele dia, para a comparação com TWR da etapa 3.1. É uma cópia de trabalho, nunca a fonte da verdade:

* criar, editar ou excluir uma transação apaga os snapshots **a partir do dia afetado**: o da transação criada ou excluída e, na edição, o mais antigo entre o dia antigo e o novo. A próxima leitura calcula esses dias de novo;
* só é guardado o dia em que todos os ativos tinham preço: um dia estimado é calculado de novo a cada leitura, até o preço chegar;
* o dia de hoje e os pontos por hora nunca são guardados.

Recalcular todos os snapshots a partir das transações dá sempre o mesmo resultado que o guardado.

### Em reais

Em BRL, cada ponto é convertido pela **PTAX de venda da data dele em Brasília** (seção 26): a do boletim daquele dia ou a do último anterior (fim de semana, feriado, ou hoje antes da publicação). O custo em reais é o custo em USDT convertido pela PTAX do ponto, e não o que foi pago em reais na compra. Sem nenhuma PTAX para alguma data da série, a resposta é `503`. Em USD, os valores são os em USDT, sem conversão.

### Privacidade

Os snapshots são derivados das transações: saem com a conta, mas não entram na exportação, que já traz as transações de onde eles vêm.

## 22.4 Visão geral (tela do frontend, etapa 2.7)

A tela não faz nenhum cálculo financeiro novo: mostra os valores do resumo do `/api/v1` (seções 20 a 22), da evolução (22.3) e das velas (22.1), somando, ordenando e dividindo só para exibir, com `decimal.js`.

* **Patrimônio:** o `valorTotal` do resumo, só das posições com cotação. Abaixo, a variação de 24 horas em valor e em percentual (seção 22).
* **Total investido:** o custo das posições abertas, pelo preço pago, com as taxas: a soma do `custoTotal` de cada posição do resumo, igual ao `custoDasPosicoes` do `/carteira/total` (seção 19). Inclui as posições sem cotação, porque o custo não depende dela. Não é o total aportado: uma venda reduz o custo da posição.
* **PNL não realizado, PNL realizado e PNL total (histórico):** os do resumo (seção 21). As quatro métricas ficam em 2×2 no celular.
* **Moeda:** em BRL, os valores atuais são convertidos pela PTAX de venda do boletim mais recente (seção 26). Sem PTAX, aparece um traço com a explicação, nunca um valor convertido por uma taxa zero ou inventada. O gráfico de evolução é pedido na moeda escolhida, e o backend converte cada ponto pela PTAX da data dele.
* **Ativo sem cotação:** aparece na tabela com a quantidade e o preço médio, e com "sem cotação" (ou um traço) no preço atual, na variação, no valor, no PNL e na alocação. Nunca como zero. Quando o resumo vem com `cotacoesParciais`, um aviso diz quais ativos estão sem cotação (e ficam fora do patrimônio e do PNL não realizado) e quais usam a última cotação guardada, com o horário dela. Na tabela, a cotação guardada é marcada como "cotação anterior".
* **Tabela de ativos:** as posições abertas, do maior valor atual para o menor, e as sem cotação no fim, por ticker. A alocação é o valor atual do ativo ÷ o patrimônio × 100, só com cotação e com o patrimônio acima de zero. No celular, a tabela vira uma lista com o ticker, a variação, o preço médio, o valor e o PNL.
* **Mini gráficos de velas:** os das duas maiores posições pelo valor atual, entre as que têm cotação e par na Binance (o USDT não tem). São as 40 últimas velas diárias, no dia UTC da Binance, com os preços do par em dólar; o card mostra o preço atual na moeda escolhida e a variação de 24 horas. Até a 3.2, o par e o intervalo não são configuráveis. Sem posição elegível, os mini gráficos não aparecem.
* **Gráfico de evolução:** começa no período de 30 dias, com 24H, 7D, 30D, 1A e Tudo. Os horários ficam no fuso de quem usa o app (um ponto diário, medido no fim do dia UTC, aparece em Brasília às 21h do mesmo dia). Pontos estimados (decisão AF) têm um aviso, e os dados do gráfico, inclusive o custo de cada ponto, também ficam numa tabela. A comparação com CDI, Ibovespa e BTC e o retorno do período (TWR) ficam ocultos até a 3.1.
* **Atualização:** o resumo é refeito a cada 60 segundos com a aba visível, o mesmo tempo do cache de cotações; com a aba escondida, ele para. Se uma atualização falhar, os valores anteriores continuam na tela com um aviso do horário deles. O rodapé mostra o horário das cotações usadas.
* **Carteira vazia:** sem nenhuma transação, a tela convida a registrar a primeira, sem pedir a evolução nem as velas. Com todos os ativos vendidos, ela mostra o PNL histórico e a evolução, e a tabela diz que não há posição aberta.

## 22.5 Ativos (tela do frontend, etapa 2.8)

Como a Visão geral (22.4), a tela não faz nenhum cálculo financeiro novo: mostra o resumo do `/api/v1` (seções 20 a 22), o detalhe do ativo (20.1) e as velas (22.1).

* **Lista lateral:** as posições abertas, na ordem da tabela da Visão geral (do maior valor atual para o menor, e as sem cotação no fim, por ticker), com o valor atual, a fatia da carteira (a mesma alocação da 22.4, ou "sem cotação") e a variação de 24 horas. Depois, em "Encerrados", os ativos vendidos por inteiro, por ticker, com o lucro realizado.
* **Qual ativo abre:** `/ativos/{ticker}` abre o ativo da URL, em maiúsculas. Um nome que o backend normaliza (`bitcoin` vira `BTC`) troca a URL pelo ticker. `/ativos` abre a maior posição ou, sem posição aberta, o primeiro encerrado. Um ativo sem nenhuma transação do usuário (`404`) mostra o convite para registrar uma compra dele. Com a carteira vazia, `/ativos` convida a registrar a primeira transação. No celular, `/ativos` mostra só a lista, e `/ativos/{ticker}` só o detalhe, com o caminho de volta.
* **Cotação:** o preço atual e a variação de 24 horas, na moeda escolhida (PTAX de venda do boletim mais recente, como na 22.4). Sem cotação, um aviso, nunca zero. Com a cotação guardada (Binance fora do ar), o horário dela.
* **Gráfico:** as velas do par contra o USDT, em dólar, como a Binance as dá: 15 minutos, 1 hora, 4 horas, 1 dia (o padrão, decisão AT), 1 semana e 1 mês, as 90 mais recentes. As de horas e minutos ficam no fuso de quem usa o app; as de um dia ou mais, no dia UTC (decisão AK). Com posição aberta, uma linha tracejada marca o preço médio do usuário (em USDT, o mesmo `precoMedio` da seção 2), e a escala do gráfico sempre a inclui. O USDT não tem gráfico (vale sempre 1). Velas de uma consulta anterior (Binance fora do ar) vêm com o horário dela. As velas são buscadas de novo no tempo do cache de cada intervalo (de 1 minuto no `15m` e no `1h` a 30 minutos no `1M`), e os dados também ficam numa tabela.
* **Métricas:** quantidade, preço médio (um traço sem posição aberta), total investido (o custo da posição atual, `custoTotal`, igual ao da 22.4), valor atual, PNL não realizado (valor e percentual), PNL realizado, número de transações e data da primeira compra (no fuso de quem usa o app). Os valores em dinheiro seguem a moeda escolhida.
* **Transações do ativo:** todas, da mais nova para a mais antiga, as 10 primeiras e o resto a pedido, com data e hora, tipo, quantidade, preço, taxa, total (quantidade × preço, sem a taxa), origem e corretora. **Sempre em dólar (USDT), como foram registradas** (decisão AS): convertê-las pela PTAX de hoje daria um valor em reais que ninguém pagou. A coluna Diário espera a 3.4.
* **Ações:** "Simular" (só com posição aberta, e nunca no USDT) leva a `/simulacoes?ativo=BTC`; "Comprar / vender" leva a `/transacoes/nova?ativo=BTC`; "Ver em Transações", a `/transacoes?ativo=BTC`. A Nova transação (2.9a), as Transações (2.9b) e as Simulações (2.10) leem o mesmo parâmetro `ativo`. "Criar alerta" fica oculto até a 3.5.
* **Atualização:** o resumo e o detalhe são refeitos a cada 60 segundos com a aba visível, como na 22.4. Se uma atualização do detalhe falhar, os valores anteriores continuam com o aviso do horário deles.
* Na Visão geral, o ticker de cada ativo da tabela abre a tela dele.

## 22.6 Nova transação (tela do frontend, etapa 2.9a)

Registra uma compra ou uma venda pelo `POST /api/v1/transacoes`, com as regras das seções 5 a 13. O backend é quem decide: a tela repete as validações dele para mostrar o erro ao lado do campo antes de enviar, e a prévia só antecipa o resultado.

* **Onde abre:** em `/transacoes/nova`, pelo botão "Nova transação" do cabeçalho, pelo botão central da barra do celular e pelo "Comprar / vender" do ativo, que chega com `?ativo=BTC`. É um diálogo modal (`<dialog>` nativo, decisão AN) sobre o app, em tela cheia no celular. O X e o Esc voltam para a tela anterior; aberta direto pelo endereço, para o início. Registrada a transação, abre a tela do ativo com a confirmação ("Compra de BTC registrada.").
* **Valores em dólar (USDT):** quantidade, preço, taxa, total e prévia, na moeda em que a transação é gravada (decisão AS), qualquer que seja a moeda escolhida no cabeçalho.
* **Ativo:** o ticker é digitado (em maiúsculas) ou escolhido entre os da carteira. Quando a pessoa para de digitar, a tela busca a cotação (`GET /api/v1/cotacoes/{ticker}`) e a posição de hoje (`GET /api/v1/ativos/{ticker}`; um `404` é posição vazia). Um nome que o backend normaliza (`solana`) vira o ticker (`SOL`). Ativo desconhecido na Binance: a mensagem do servidor aparece no campo. Sem cotação, a pessoa digita o preço.
* **Preço unitário:** preenchido com a cotação do ativo escolhido e editável. Um preço digitado para um ativo (ou para o nome que vira o ticker dele, como `bitcoin` → `BTC`) não é trocado pela cotação dele; escolher outro ativo, inclusive o primeiro depois de digitar o preço, traz a cotação do novo. Um preço a mais de 50% da cotação de hoje, para cima ou para baixo, ganha um aviso, sem bloquear: numa data antiga é normal, mas no dia é quase sempre o separador trocado (decisão AU).
* **Números digitados (decisão AU):** vírgula ou ponto como separador decimal, um só por número, sem separador de milhar. `68.420` é 68,42, e um número com dois separadores (`68.420,50`) é recusado com uma mensagem, nunca adivinhado. Quantidade, preço e taxa têm até 20 dígitos inteiros e 18 casas; quantidade, preço e total, maiores que zero; a taxa, vazia ou zero quando não houver.
* **Quantidade ou valor total:** informado o valor total, a quantidade é total ÷ preço **cortada para baixo** nas 18 casas da coluna (decisão AW), para nunca passar do valor digitado (nem do saldo, numa venda de tudo pelo valor). A prévia mostra essa quantidade inteira, que é a que será gravada. Um total pequeno demais para o preço (quantidade zero) é recusado. Trocar o modo preenche o outro campo com o equivalente **exato** (o total é quantidade × preço sem arredondar, com até 36 casas), então trocar de modo nunca muda a quantidade gravada: "Vender tudo" seguido de "Valor total" continua vendendo o saldo exato.
* **Venda:** a tela mostra o saldo de hoje ("Na carteira") e o botão "Vender tudo". Uma venda maior que o saldo de hoje é recusada antes de enviar ("Você tem só 0,0412 BTC"): em nenhuma data ela caberia, porque deixaria o saldo final negativo. A taxa da venda não pode passar de quantidade × preço.
* **Data e hora (decisão AV):** o campo abre com a hora atual, no fuso do navegador. Sem mudar o campo, a data não é enviada e vale o momento do registro, com os segundos do servidor: duas transações registradas no mesmo minuto mantêm a ordem em que foram feitas. Mudada, ela vai com o deslocamento do fuso naquela data (`2018-01-10T09:00:00-02:00`, no antigo horário de verão), não pode passar de 1 minuto no futuro nem ser anterior a 03/01/2009 (em UTC), como no backend.
* **Corretora:** opcional, até 60 caracteres, sem caracteres de controle; em branco, não é enviada.
* **Prévia:** total (quantidade × preço, sem a taxa), quantidade e, com taxa, o custo com a taxa (compra) ou o valor recebido sem a taxa (venda). Na compra, o novo preço médio, com o anterior; na venda, o lucro realizado (valor recebido líquido − custo da parte vendida) e o que fica na carteira. As contas são as do replay (seções 6, 8 e 10): somas e produtos exatos, o custo que fica numa venda parcial com 34 dígitos e `HALF_UP`, o preço médio com 18 casas e `HALF_UP`, conferidas nos testes contra o `BigDecimal` do Java. A prévia parte da posição de hoje, então vale para uma transação depois da última do ativo, o caso comum (inclusive sem mudar a data). Com uma data anterior à última transação do ativo, o efeito depende das operações seguintes: a tela diz isso, em vez de mostrar um número que o histórico mudaria.
* **Erros do servidor:** um erro de campo (`erros` do `ProblemDetail`) aparece ao lado do campo; o resto, com a mensagem do servidor, acima do botão. Assim aparecem a venda sem saldo na data escolhida (`400`) e a transação que quebraria uma posterior (`409`).
* Diário e Importar ficam ocultos até a 3.4 e a importação.

## 22.7 Transações (tela do frontend, etapa 2.9b)

O histórico inteiro do usuário, pelo `GET /api/v1/transacoes`, com a edição (`PUT /api/v1/transacoes/{id}`) e a exclusão (`DELETE`) das seções 14 e 15. A tela não faz nenhum cálculo financeiro novo: quem refaz o histórico e decide se a mudança vale é o backend.

* **Lista:** da transação mais nova para a mais antiga, como a API manda, 20 por página, com data e hora (no fuso de quem usa o app), ativo (que abre a tela dele), tipo, quantidade, preço, taxa, total (quantidade × preço, sem a taxa), origem e corretora. **Sempre em dólar (USDT), como foram registradas** (decisão AS). O total de transações que atendem aos filtros fica acima da tabela; "Anterior" e "Próxima", embaixo, com "Página 2 de 3". No celular, em linhas, com as ações embaixo de cada uma.
* **Filtros:** ativo (os da carteira, abertos e encerrados, por ticker), tipo (todas, compras ou vendas) e período ("De" e "Até", **os dois dias inclusivos**). O período vai para a API como instantes com o deslocamento do fuso do navegador naquela data: "De" é o começo do dia, e "Até", o começo do dia seguinte (o fim é exclusivo na API), então o dia final entra inteiro. Num dia em que o horário de verão começava à meia-noite, o dia começa à 01:00. Um período ao contrário não é buscado: o erro aparece no campo "Até". Filtros sem resultado mostram "Limpar filtros"; sem nenhuma transação, o convite para registrar a primeira.
* **URL:** os filtros e a página ficam na URL (`/transacoes?ativo=BTC&tipo=VENDA&de=2026-01-01&ate=2026-06-30&pagina=2`, a página contada a partir de 1), para sobreviverem a recarregar e a voltar da edição. O "Ver em Transações" da tela do ativo usa o mesmo `?ativo=` da Nova transação. Um valor que não serve (tipo desconhecido, dia inexistente) é ignorado. Mudar um filtro volta à primeira página. Uma página além da última (a última transação dela foi excluída, ou o endereço veio assim) vai para a última que existe.
* **Editar:** abre o formulário da Nova transação (22.6, com as mesmas validações) num diálogo sobre a lista, em `/transacoes/{id}/editar`, com os filtros da lista na URL. Ele abre com os valores exatos da transação e a data dela no fuso do navegador, até o minuto. O preço registrado não é trocado pela cotação de hoje (trocar o ativo traz a cotação do novo, como na 22.6). O `PUT` substitui tudo, inclusive a taxa e a corretora. **Sem mudar a data, ela não é enviada, e a transação mantém a que tinha, com os segundos** (a mesma regra da decisão AV). Numa venda, o saldo que ela pode usar é o de hoje **sem a transação editada**: uma venda editada volta ao saldo, e uma compra editada para venda sai dele. A tela o mostra ("Na carteira, sem esta transação"), o "Vender tudo" o usa, e uma venda acima dele é recusada antes de enviar, porque deixaria o saldo final negativo. Com esse saldo zero ou negativo (uma compra de que as vendas seguintes dependem), "Você não tem BTC para vender". Salvo, volta à lista com a confirmação ("Venda de BTC alterada."). Transação inexistente ou de outra conta (`404`): "Transação não encontrada".
* **Prévia da edição (decisão AX):** o total, a quantidade e, com taxa, o custo com a taxa ou o recebido sem ela, como na 22.6. **Sem o novo preço médio nem o lucro realizado:** a transação editada já está na posição de hoje, e o efeito da mudança depende de refazer o histórico do ativo, o que só o backend faz. A tela diz que eles aparecem na tela do ativo depois de salvar.
* **Excluir:** pede confirmação num diálogo com a transação (tipo, quantidade, ativo, data, total e preço) e o aviso de que o histórico do ativo é refeito sem ela e que não dá para desfazer. Excluída, a lista é buscada de novo, com a confirmação ("Compra de BTC excluída.").
* **Erros do servidor:** a mudança que deixaria uma venda posterior sem saldo (`409`, seções 14 e 15) mostra a mensagem do servidor, com o diálogo aberto, na edição e na exclusão. Os outros erros, também com a mensagem dele.

## 22.8 Simulações (tela do frontend, etapa 2.10)

Três simulações sobre as posições abertas, calculadas na hora, enquanto a pessoa digita, **sem chamar a API** (decisão AA): a tela só lê o resumo v1 (`GET /api/v1/carteira/resumo`) e faz as contas com `decimal.js`. Nada aqui grava ou muda transações.

* **Mesmas contas do backend (decisão F):** as simulações partem do `saldo` e do `custoTotal` **exatos** do resumo, e não do preço médio arredondado. As contas do front (`calculos/simulacoes.ts` e `calculos/posicao.ts`) e as do backend (`CarteiraService.simularDCA`, `simularPrecoAlvo` e a venda do replay) rodam os mesmos casos, em `contratos/simulacoes/*.json`: `CasosSimulacaoCompartilhadosTest` no JUnit e `casos-compartilhados.test.ts` no Vitest. Os números são texto nos dois lados e são comparados sem os zeros à direita. Uma mudança numa conta do backend quebra o teste do front até os dois voltarem a concordar.
* **Ativos:** as posições abertas (saldo maior que zero), na ordem da Visão geral, sem o USDT, que vale sempre 1. O ativo e o modo ficam na URL (`/simulacoes?ativo=BTC&modo=nova-compra`). O "Simular" da tela do ativo usa o mesmo `?ativo=`. Sem `?ativo=`, abre a maior posição. Um ativo sem posição aberta abre a maior posição, com o aviso "Sem posição aberta em SOL". Sem nenhuma posição aberta, a tela convida a registrar uma compra.
* **Campos:** os de cada ativo são guardados ao trocar de ativo ou de modo, enquanto a tela está aberta. Um ativo abre com o preço-alvo na cotação + 25%, a compra de US$ 500 na cotação e a venda de 25%. A cotação refeita a cada minuto não muda o que está na tela. Os números seguem a decisão AU (vírgula ou ponto decimal, até 20 dígitos inteiros e 18 casas, maiores que zero). Um campo vazio não mostra erro: o card do resultado diz o que falta.
* **Moeda (decisão AZ):** os valores digitados e o resultado ficam em dólar (US$), como as cotações, qualquer que seja a moeda escolhida no cabeçalho. O valor em destaque do preço-alvo e da venda parcial também aparece em reais, pela PTAX de venda do boletim mais recente (a conversão da Visão geral). Sem PTAX, só em dólar.
* **Sem cotação** (`precoAtual` nulo, nunca zero): o preço-alvo e o preço da compra abrem vazios, para a pessoa digitar, e os valores "de hoje" mostram "sem cotação". A venda parcial precisa da cotação e diz isso. Com a cotação de fallback (`cotacaoDesatualizada`), a tela avisa a hora dela.
* **Aviso:** a simulação não considera taxas da corretora nem impostos. "Criar alerta neste preço", "Salvar cenário" e o valor que entra no IR do mês ficam ocultos até as etapas deles (decisão I).

### Preço-alvo

O resultado de vender todo o saldo num preço (seção 24.1). Atalhos sobre a cotação de hoje: −20%, −10%, +10%, +25%, +50% e +100%, com o preço exato (cotação × (100 + atalho) ÷ 100, arredondado em 18 casas com `HALF_UP` só quando passa delas). Mostra:

* o resultado sobre o custo (`saldo × alvo − custoTotal`), em dólar e em reais, com o percentual sobre o custo;
* a posição hoje e no alvo, a distância do alvo para o preço de hoje e o ganho ou a perda em relação a hoje;
* uma régua com o preço médio, o de hoje e o alvo, nas posições proporcionais aos valores. A régua é só desenho: os valores estão no texto, e o leitor de tela lê a descrição dela.

### Nova compra

O simulador de DCA (seção 23): comprar um valor em dólar a um preço, que abre com a cotação e pode ser mudado (para simular uma ordem limite). Mostra:

* o novo preço médio, com a variação sobre o atual ("sobe 1,76% (era US$ 61.250,00)"). Em verde quando cai e em vermelho quando sobe, como no design;
* a quantidade comprada e a nova quantidade total;
* o total investido: o custo da posição mais o aporte, exato;
* a distância do preço da compra até o novo médio ("Do preço da compra ao novo médio", a `valorizacaoNecessaria` da seção 23), no lugar do "PNL logo após a compra" do design (decisão AY);
* a régua com o médio atual, o novo médio e o preço da compra.

### Venda parcial

Vender uma fatia da posição (de 5% a 100%, de 5 em 5) na cotação de hoje, sem taxa. A quantidade é `saldo × fatia ÷ 100`, **cortada para baixo** nas 18 casas, como a quantidade tirada do valor total na Nova transação (decisão AW): nunca passa da fatia, e 100% é o saldo exato. A conta é a venda do replay (seções 8 e 10, a mesma da prévia da Nova transação). Mostra:

* o lucro realizado (valor recebido − custo da parte vendida), em dólar e em reais;
* o valor recebido, o custo da parte vendida e o que fica na posição;
* o preço médio que fica. Ele não muda numa venda parcial, e não existe quando se vende tudo.

Uma posição com tão poucas casas que a fatia, cortada, dá zero mostra que a posição é pequena demais para aquela fatia.

---

## 23. Simulação de DCA

A simulação de DCA calcula o efeito de um novo aporte no preço médio da carteira do usuário autenticado.

Entradas:

```text
ticker
valor do aporte
preço de mercado usado na simulação
```

O preço de mercado é informado pelo cliente; a simulação não consulta a Binance nem valida a existência do ticker.

### Quantidade comprada

```text
quantidade comprada =
valor do aporte ÷ preço de mercado
```

### Custo atual

```text
custo atual =
custo da posição atual
```

### Novo saldo

```text
novo saldo =
saldo atual + quantidade comprada
```

### Novo custo

```text
novo custo =
custo atual + valor do aporte
```

### Novo preço médio

```text
novo preço médio =
novo custo ÷ novo saldo
```

### Diferença percentual do preço médio

```text
diferença do preço médio =
((novo preço médio - preço médio atual)
÷ preço médio atual) × 100
```

### Valorização necessária para o break-even

```text
valorização necessária =
((novo preço médio ÷ preço de mercado) - 1) × 100
```

### Validação das entradas

O aporte e o preço de mercado precisam ser números maiores que zero, com no máximo 20 dígitos inteiros e 18 casas decimais. Valores zero ou negativos respondem `400 Dados inválidos`, com o parâmetro na lista `erros`. Textos que não são números finitos, como `NaN`, `Infinity` e `abc`, respondem `400 Parâmetro inválido`. A API nunca devolve `NaN` nem `Infinity`.

### Ativo sem posição

Sem posição anterior, seja porque o ativo nunca foi comprado ou porque foi totalmente vendido, a simulação é a de uma primeira compra:

```text
preço médio atual = null
diferença do preço médio = null
novo preço médio = preço de mercado
valorização necessária = 0
```

### Precisão

O cálculo usa `BigDecimal` e parte do custo exato da posição. As divisões usam 34 dígitos significativos. A quantidade, o novo saldo e o novo preço médio são devolvidos com 18 casas, e os percentuais com 8 casas, todos com `HALF_UP`. A diferença do preço médio é calculada sobre o preço médio exato, e não sobre o valor arredondado para exibição.

A "Nova compra" da tela de Simulações (seção 22.8) faz a mesma conta no front, e os casos de `contratos/simulacoes/nova-compra.json` conferem as duas.

---

## 24. Simulação de venda futura

A simulação de venda utiliza:

```text
ticker
preço-alvo
```

O sistema reconstrói a carteira do usuário autenticado, consulta o preço atual pelo `CotacaoService` (com cache e fallback) e calcula quanto a posição valeria no preço-alvo.

Se não houver cotação atual nem de fallback, a simulação retorna `503 Service Unavailable`. Um ticker rejeitado pela Binance retorna `400 Bad Request`.

### Lucro simulado

```text
lucro simulado =
valor da posição no preço-alvo - custo da posição
```

### Percentual simulado

```text
percentual simulado =
(lucro simulado ÷ custo da posição) × 100
```

### Valor total no preço-alvo

```text
valor futuro =
saldo × preço-alvo
```

### Valor total atual

```text
valor atual =
saldo × preço atual de mercado
```

### Validação e ativo sem saldo

O preço-alvo precisa ser um número maior que zero, com no máximo 20 dígitos inteiros e 18 casas decimais. Os erros respondem como na simulação de DCA.

Sem saldo do ativo, não há o que vender: a simulação responde `400 Sem saldo para simular`, antes de consultar a cotação.

### Precisão

O cálculo usa `BigDecimal` e o custo exato da posição. O lucro e os valores totais são exatos, e o percentual tem 8 casas com `HALF_UP`.

### Limitação atual

O endpoint considera a venda de todo o saldo e não recebe uma quantidade parcial. A venda de uma parte da posição é simulada na tela de Simulações (seção 22.8), com a conta da venda do replay.

## 24.1 Preço-alvo como função pura

Desde a etapa 2.10, a conta da seção 24 é `CarteiraService.simularPrecoAlvo(moeda, precoAlvo, precoAtual)`, sem consultar a Binance nem o banco: recebe a posição já reconstruída e o preço de hoje, que pode ser nulo. O `GET /carteira/simulador/venda` passou a usá-la, com a mesma resposta de antes. A tela de Simulações tem a mesma função no front, e os casos compartilhados (seção 22.8) conferem as duas.

Além dos quatro valores da seção 24, ela calcula:

```text
distância do preço de hoje =
((preço-alvo − preço atual) ÷ preço atual) × 100

ganho ou perda em relação a hoje =
valor no preço-alvo − valor atual
```

A distância tem 8 casas com `HALF_UP`, e o ganho é exato. Sem preço atual, o valor atual, a distância e o ganho são nulos, e o lucro e o percentual sobre o custo continuam calculados. Sem saldo, a função recusa (`SemSaldoParaSimularException`), e um preço-alvo que não seja positivo também (`IllegalArgumentException`): a validação do endpoint já barra esse caso antes, com `400`.

---

## 25. Total aportado por moeda

O endpoint de análise agrupa por ticker somente as compras do usuário autenticado.

Para cada ativo:

```text
total aportado =
soma de quantidade × preço unitário + taxa das compras
```

Somente transações do tipo `COMPRA` são consideradas.

### Limitação conceitual

Essa métrica representa o total histórico de compras.

Ela não desconta:

* vendas;
* retiradas;
* lucro realizado;
* posição já encerrada.

Portanto, ela não representa o custo atual da posição.

---

## 26. Moeda de referência

A maior parte das cotações utiliza pares com USDT.

Consequentemente, as métricas são calculadas principalmente em:

```text
USDT
```

Alguns nomes de DTOs e textos utilizam `USD`, tratando USDT como aproximação do dólar.

### Limitação atual

Não existe uma definição centralizada de moeda de referência.

Os valores atuais (resumo, preços, PNL) chegam em USDT e o frontend os converte para BRL com a PTAX de venda mais recente, abaixo (seção 22.4). A série do gráfico de patrimônio em BRL é convertida no backend, com a PTAX de cada data (seção 22.3).

### Câmbio USD/BRL (PTAX)

O câmbio do dólar em reais é a **PTAX de fechamento** do Banco Central, a taxa oficial publicada uma vez por dia útil, por volta das 13h de Brasília. Não é cotação em tempo real.

* **Taxa exibida:** a de **venda**. A de compra também fica gravada, para o Imposto de Renda;
* **Data sempre visível:** como a PTAX não é tempo real, a interface sempre mostra a data do boletim, como em `US$ 1 = R$ 5,40 +0,32% · PTAX de 02/12` (no celular, `USD R$ 5,40 · 02/12`), com uma dica explicando que é a taxa oficial de fechamento do Banco Central;
* **Variação:** compara a venda com a do boletim anterior gravado, e não com o dia anterior do calendário (na segunda-feira, compara com a sexta):

```text
variação (%) = (venda − venda do boletim anterior) × 100 ÷ venda do boletim anterior
```

com 8 casas decimais e `HALF_UP`. Sem boletim anterior, a variação é nula;
* **PTAX de uma data qualquer:** a do boletim daquela data ou, se não houver (fim de semana, feriado, ou o dia de hoje antes da publicação), a do último dia anterior com boletim. Não há calendário de feriados: um dia sem boletim só não existe na tabela. Antes do primeiro boletim gravado, não há PTAX;
* **O dia do boletim** é o de Brasília. Às 22h de Brasília, que já é o dia seguinte em UTC, "hoje" ainda é o dia de Brasília;
* **Valores exatos:** compra e venda são gravadas como vêm do Banco Central (até 5 casas na API Olinda), sem arredondar e sem passar por `double`;
* **Falha da fonte:** nada é apagado, e a API segue com o último boletim gravado. Sem nenhum boletim gravado ainda (a primeira carga, desde 2009, roda em segundo plano na primeira subida), a consulta responde `503`. Nunca se usa uma taxa zero ou inventada no lugar da que falta;
* **Histórico:** fica gravado desde 2009 (antes da primeira data de transação aceita, 2009-01-03), para a série em BRL (seção 22.3) e o IR.

---

## 27. Precisão numérica

As entidades `Transacao` e `Moeda` utilizam `BigDecimal`. No banco, quantidade e preço unitário são armazenados como `DECIMAL(38, 18)`.

Também utilizam `BigDecimal`:

* o custo da posição, acumulado sem arredondamento nas compras;
* o preço médio, derivado do custo só na leitura (escala 18, `HALF_UP`);
* as cotações recebidas da Binance;
* o resumo da carteira: valor dos ativos, PNL, percentuais e variação de 24 horas;
* as simulações de DCA e de venda;
* os totais de `/carteira/total`;
* o total aportado por moeda.

Todo o cálculo financeiro usa `BigDecimal` de ponta a ponta. Nenhum valor passa por `double`.

### Valores no `/api/v1`

No `/api/v1`, o contrato do frontend novo, todo valor financeiro trafega como texto decimal, na resposta e na entrada, porque um número JSON vira `double` no JavaScript:

* na resposta, o valor sai em notação comum e sem zeros à direita: `"64000.5"`, `"0.00000001"`, `"0"`; nunca em notação científica;
* na entrada, só é aceito texto com dígitos e ponto decimal, com sinal de menos opcional (`"0.015"`). Número JSON, expoente (`"1e5"`), sinal de mais, separador de milhar ou vírgula respondem 400 com a explicação, e nada é gravado;
* as demais validações (positivo, 20 dígitos inteiros e 18 casas decimais) são as mesmas da criação e da atualização (seção 5);
* o arredondamento continua só no backend: o texto devolvido é o mesmo `BigDecimal` dos cálculos.

No frontend, os valores são tratados com `decimal.js`, configurado com 34 dígitos e `ROUND_HALF_UP` (o mesmo contexto do `MathContext.DECIMAL128` do backend).

Os endpoints anteriores ao `/api/v1` continuam devolvendo números JSON, porque o Carteira Geral os consome.

---

## 28. Regras ainda não implementadas

A aplicação ainda não possui regras completas para:

* taxas de saque;
* taxas cobradas em outra criptomoeda (como BNB): até a importação, o usuário converte o valor para USDT;
* impostos;
* custo por exchange;
* transferências entre carteiras;
* depósitos;
* retiradas;
* conversão entre duas criptomoedas;
* staking;
* rendimentos;
* airdrops;
* compras em reais;
* conversão cambial histórica dos valores além da série do patrimônio (a série em BRL já usa a PTAX de cada data, seção 22.3; o custo em reais pago em cada compra fica para o IR);
* múltiplas carteiras para um mesmo usuário.

Esses recursos deverão ser definidos antes de serem implementados.

---

## 29. Princípios para futuras alterações

As próximas mudanças devem respeitar os seguintes princípios:

1. nenhuma transação inválida deve ser ignorada silenciosamente;
2. o histórico deve ser processado em ordem determinística;
3. toda alteração deve preservar a consistência do histórico;
4. criação, edição e exclusão devem passar pelo service;
5. cálculos financeiros devem evitar `double` quando precisão monetária for necessária;
6. falhas externas não devem ser transformadas silenciosamente em preço zero;
7. o isolamento entre usuários deve ser preservado em toda consulta, cálculo e alteração;
8. regras financeiras devem possuir testes automatizados;
9. migrations devem controlar a evolução do banco;
10. a documentação deve ser atualizada junto com as regras.
