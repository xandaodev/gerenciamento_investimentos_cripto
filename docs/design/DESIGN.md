# CriptoVision — Design do novo frontend

Especificação visual e de comportamento do frontend novo, construído do zero. Este documento é a referência principal; os arquivos em `telas/` são os protótipos de onde ele foi tirado.

- Protótipo original (canvas interativo): https://claude.ai/artifact/G63LSW4mmN8iwRsWMyhULc
- Todos os números das telas são **dados de exemplo**. A fonte da verdade dos cálculos é o backend.

## 1. Direção visual: "terminal gelo"

Um painel de instrumentos financeiro, escuro e preciso. Não é um SaaS genérico.

- Fundo azul-petróleo quase preto, um único acento ciano gelo.
- Números sempre em fonte monoespaçada tabular, alinhados à direita em tabelas.
- Bordas finas (1px), cantos quase retos (3–4px), divisórias em vez de sombras.
- **Proibido:** gradientes, glow, glassmorphism, sombras decorativas, cards muito arredondados, emoji na interface, roxo/azul "de IA", cara de Binance (preto + amarelo).

## 2. Tokens

### Cores

| Token | Hex | Uso |
|---|---|---|
| `bg` | `#0B1115` | Fundo da página |
| `surface` | `#111A1F` | Cards, painéis, tabelas, inputs secundários |
| `surface-raised` | `#142026` | Estados selecionados discretos, avatar |
| `border` | `#1E2A31` | Bordas e divisórias padrão |
| `border-strong` | `#2A3A42` | Bordas de inputs e botões secundários |
| `text` | `#E3ECEF` | Texto principal e números |
| `text-muted` | `#8FA3AD` | Rótulos, textos de apoio |
| `text-subtle` | `#7F939C` | Notas de rodapé, metadados |
| `accent` | `#8FD3E8` | Ação principal, item ativo, linha da carteira nos gráficos, foco |
| `on-accent` | `#08202A` | Texto sobre o `accent` |
| `accent-tint-bg` | `#0F1E25` | Fundo de cards/opções destacados com acento |
| `accent-tint-border` | `#23404C` | Borda desses cards |
| `up` | `#7FDBA6` | Alta, lucro, compra |
| `down` | `#F38D84` | Baixa, prejuízo, venda, gravação ativa |
| `warning` | `#F2B880` | Desvio de alocação, avisos (ex.: venda entra no IR) |
| `warning-bg` / `warning-border` | `#1F1A12` / `#4A3A22` | Caixa de aviso |
| `chart-grid` | `#1E2A31` | Linhas de grade |
| `bench-cdi` | `#C9D3D7` tracejado `2 4` | Linha do CDI |
| `bench-ibov` | `#F2B880` tracejado `7 4` | Linha do Ibovespa |
| `bench-btc` | `#7F939C` pontilhado `1 3` | Linha do BTC |
| `alloc-1..4` | `#8FD3E8`, `#5E9DB0`, `#3E6B7A`, `#2A3A42` | Barra de alocação por ativo |

Regras:
- Alta/baixa **nunca só pela cor**: sempre com sinal `+` ou `−` (sinal de menos tipográfico, U+2212) e, quando fizer sentido, seta.
- Área sob a linha da carteira: `accent` com opacidade 0.08.
- Contraste mínimo 4.5:1 para texto (as combinações acima já passam).

### Tipografia

- **IBM Plex Sans** (400, 500, 600): interface, títulos, rótulos.
- **IBM Plex Mono** (400, 500, 600): todos os números, tickers em badges, timeframes, valores em inputs numéricos. Usar `font-variant-numeric: tabular-nums`.

| Uso | Tamanho / peso |
|---|---|
| Patrimônio total (desktop) | Mono 44px / 500, `letter-spacing: -0.02em` |
| Patrimônio total (celular) | Mono 34px / 500 |
| Título de página | Sans 26px / 600 |
| Título de card | Sans 15px / 600 |
| Corpo | Sans 14px / 400 |
| Rótulos e metadados | Sans 12–13px, `text-muted`; rótulos de seção em maiúsculas com `letter-spacing: 0.08em` |
| Números em tabela | Mono 13px |

### Espaço, forma e toque

- Espaçamento em múltiplos de 4: 4, 8, 12, 16, 20, 24, 32. Gap padrão entre cards: 20px. Padding de card: 18–24px.
- Raio: 4px em cards/botões/inputs, 3px em chips e badges, 50% só em avatar, knob de switch e pontos.
- Altura mínima de alvo de toque: 44px (botões principais 44–52px; chips 32–36px no desktop).
- Largura máxima do conteúdo: 1376px (Visão geral e Ativos), 1180–1240px (Simulações, Alocação, Alertas).
- Breakpoints: celular até 640px, tablet até 1024px, desktop acima. No celular, colunas viram pilha e a navegação vai para a barra inferior.

## 3. Formatação de valores

- Locale `pt-BR` sempre: `R$ 45.986,40`, `US$ 68.420,00`, `+1,62%`, `0,0412 BTC`.
- Seletor **BRL/USD** global no cabeçalho; converte todos os valores monetários pelo câmbio USD/BRL atual vindo do backend.
- Cotação do dólar sempre visível no cabeçalho, **sempre com a data do boletim**: `US$ 1 = R$ 5,40 +0,32% · PTAX de 02/12` (no celular, `USD R$ 5,40 · 02/12`). É a PTAX de fechamento do Banco Central (`GET /api/v1/cambio/usd-brl`, taxa de venda), publicada uma vez por dia útil por volta das 13h, não uma cotação em tempo real; uma dica (tooltip) explica isso. A variação compara com o boletim anterior (decisão N do `PLANO_ETAPAS.md`, com o ajuste do autor).
- Preços abaixo de 50 (na moeda exibida) com 4 casas; demais com 2. Quantidades com até 6–8 casas, sem zeros à direita.
- Desvios de alocação em pontos percentuais: `+7,5 p.p.`
- **Modo privacidade:** botão de olho no cabeçalho. Ativo, troca todo valor monetário e toda quantidade por `••••••` (inclusive eixos e tooltips de gráficos). Porcentagens continuam visíveis. A preferência é salva por usuário no backend.

## 4. Componentes

- **Cabeçalho (desktop):** logo `cripto` + `vision` (a segunda parte em Mono e `accent`); navegação: Visão geral, Ativos, Transações, Simulações, Alocação, Alertas, Imposto de Renda (item ativo com sublinhado de 2px em `accent`); à direita: botão de privacidade, cotação do dólar, seletor BRL/USD, botão primário "Nova transação", avatar.
- **Barra inferior (celular):** Início, Ativos, botão central quadrado `accent` de nova transação, Simular, Mais.
- **Botão primário:** fundo `accent`, texto `on-accent`, peso 600. Um por tela.
- **Botão secundário:** transparente, borda `border-strong`.
- **Card de destaque** (ex.: atalho "Simular"): fundo `accent-tint-bg`, borda `accent-tint-border`, rótulo em `accent`.
- **Controle segmentado** (BRL/USD, Compra/Venda, modos): borda `border-strong`, item ativo com fundo `border` ou cor semântica (Compra = `up`, Venda = `down`).
- **Chips de período** (24H, 7D, 30D, 1A, Tudo) e de timeframe: Mono 12px; ativo com fundo `accent`.
- **Tabela:** cabeçalho em `text-muted` peso 500; linhas separadas por `border`; números em Mono alinhados à direita; tabelas largas rolam horizontalmente dentro de um contêiner.
- **Grade de métricas:** células separadas por 1px de `border` (gap 1px sobre fundo `border`), rótulo pequeno + valor Mono.
- **Gráfico de velas:** corpo e pavio na cor `up`/`down`; na tela do ativo, linha tracejada horizontal no preço médio do usuário com etiqueta.
- **Switch:** 44×26px, trilho com borda; ligado = borda e knob `accent`.
- **Caixa de aviso:** `warning` sobre `warning-bg`.
- Ícones: traço fino (1.5–1.6px), sem preenchimento. Botões só com ícone sempre têm `aria-label`.

## 5. Telas

Arquivos em `telas/`. Desktop são páginas fluidas (projetadas em 1440px); celular em 390px.

### Visão geral — `Main.dc.html` (desktop) e `MobileHome.dc.html` (celular)
- Patrimônio total, variação 24h (valor e %), total investido (custo das posições), PNL não realizado, PNL total histórico.
- Gráfico de evolução do patrimônio com períodos 24H/7D/30D/1A/Tudo e **comparação** liga/desliga com CDI, Ibovespa e BTC; cada botão mostra o retorno do período; retorno da carteira (TWR) à direita.
- Dois mini gráficos de velas configuráveis pelo usuário (par e timeframe).
- Tabela de ativos: quantidade, preço médio, preço atual, 24h, valor, PNL (valor e %), barra de alocação.
- Coluna lateral: atalho para Simulações, alertas ativos, card "Alocação vs alvo" (barra empilhada + ativos fora do alvo), meta com barra de progresso, resumo do IR do mês.
- Celular: mesma hierarquia em pilha; métricas em grade 2×2; mini velas lado a lado; lista de ativos em linhas.
- Como ficou na etapa 2.7: quatro métricas (o PNL realizado entrou para fechar o 2×2 do celular e explicar o PNL total); a alocação virou uma coluna da tabela, com o percentual e a barra; os ativos não têm nome além do ticker; a coluna lateral tem só o atalho para Simulações. A comparação e o TWR esperam a 3.1, e a configuração das mini velas, a 3.2 (até lá, as duas maiores posições em `1d`). Alertas, alocação vs alvo, meta e IR ficam ocultos até existirem (decisão I).

### Simulações — `Simulador.dc.html`
Três modos em abas grandes, cálculo instantâneo enquanto digita:
1. **Preço-alvo:** escolhe o ativo, digita o preço ou usa atalhos (−20%, −10%, +10%, +25%, +50%, +100%). Resultado: lucro/prejuízo sobre o preço médio (`(alvo − médio) × qtd`), posição hoje vs no alvo, distância do preço atual. Régua com marcadores de preço médio, hoje e alvo.
2. **Nova compra:** valor em US$ e preço (preenchido com a cotação). Resultado: novo preço médio `(qtd × médio + valor) / (qtd + valor/preço)`, variação do médio, quantidade comprada, nova quantidade, total investido, PNL logo após.
3. **Venda parcial:** slider de 5% a 100% da posição. Resultado: lucro realizado `(preço − médio) × qtd vendida`, valor recebido, o que sobra, preço médio restante (não muda), valor que entra no IR do mês.
Ações: "Criar alerta neste preço", "Salvar cenário". Aviso: não considera taxas nem impostos.
- Como ficou na etapa 2.10: os modos são três botões com o título e a descrição (no celular, só o título, numa linha); a escolha do ativo e a posição de hoje ficam no topo do card das entradas, e só entram as posições abertas, sem o USDT. Os valores ficam em dólar, e o destaque do preço-alvo e da venda parcial também em reais, pela PTAX (decisão AZ). Na nova compra, o "PNL logo após" deu lugar à distância do preço da compra até o novo médio (decisão AY). A venda parcial usa a cotação de hoje e mostra também o custo da parte vendida; a régua dela vai de 0% a 100%. Nas réguas, o rótulo de uma marca perto demais da anterior sobe para cima da linha. "Criar alerta neste preço", "Salvar cenário" e o valor do IR do mês ficam ocultos (decisão I).

### Ativos — `Ativos.dc.html`
- Lista lateral de ativos (valor, % da carteira, variação 24h); o selecionado tem fundo `accent-tint-bg` e marca de 2px à esquerda.
- Detalhe: preço, variação, ações (Simular, Criar alerta, Comprar/vender), gráfico de velas com timeframes 15m–1M e linha do preço médio.
- Grade de métricas: quantidade, preço médio, total investido, valor atual, PNL não realizado, PNL realizado, número de transações, primeira compra.
- Transações do ativo: data, tipo, quantidade, preço, total, origem (Binance/Manual) e **Diário** (nota da operação; indica quando veio de áudio).
- Como ficou na etapa 2.8: o ativo aparece só pelo ticker, sem o nome; o gráfico abre nas velas diárias (decisão AT), e não nas de 4 horas; a lista lateral ganhou os ativos encerrados, com o lucro realizado; as transações têm também a taxa e a corretora, sempre em dólar (decisão AS). No celular, `/ativos` mostra a lista, e cada ativo abre o detalhe em tela própria, com o caminho de volta. "Criar alerta" e a coluna Diário ficam ocultos até a 3.5 e a 3.4.

### Nova transação — `NovaTransacao.dc.html` (celular; no desktop abre como painel/modal com o mesmo conteúdo)
- Compra/Venda; seletor de ativo com cotação; informar por **quantidade ou valor total**; preço unitário (preenchido com a cotação, editável); taxa; **data e hora editáveis** (permite lançar compras antigas); corretora.
- Prévia antes de salvar: total, quantidade e **novo preço médio** (compra) ou **lucro realizado** (venda).
- **Diário:** campo "por que você fez essa operação?" (opcional) com botão de microfone. Toque para gravar (estado vermelho com tempo), toque de novo para parar; o texto transcrito aparece no campo e pode ser editado.
- Link "Importar" no topo (importação de extrato, fase futura).
- Como ficou na etapa 2.9a: no desktop, o mesmo conteúdo num diálogo de 520px no centro, sobre o app escurecido; no celular, em tela cheia. O ativo é um campo de texto com os tickers da carteira como sugestão, a cotação e a variação abaixo e, quando há posição, "Na carteira" com a quantidade (e "Vender tudo" na venda). Tudo em dólar (decisão AS). A prévia ganhou o custo com a taxa (compra) ou o recebido sem ela (venda) e, na venda, o que fica na carteira; com uma data anterior à última transação do ativo, ela explica que o efeito depende do histórico. Diário e Importar ficam ocultos até a 3.4 e a importação.

### Alocação e rebalanceamento — `Alocacao.dc.html`
- Por ativo: % atual, alvo editável, desvio em p.p., barra com marcador do alvo. Desvio acima da tolerância (padrão 5 p.p.) fica em `warning`. Mostra a soma dos alvos (tem que dar 100%).
- "Como voltar ao alvo", dois modos:
  - **Só com novo aporte:** valor em R$; distribui primeiro para os ativos abaixo do alvo, sem vender.
  - **Comprando e vendendo:** compras e vendas para chegar exatamente ao alvo, com aviso de que vendas com lucro entram no IR.
- Lista de ações (Comprar/Vender, valor e quantidade) e o maior desvio que sobra depois. Ação "Levar para o simulador".
- Aviso: sugestão de cálculo, não recomendação de investimento.

### Alertas — `Alertas.dc.html`
- Lista dos alertas com tipo, descrição, canais e recorrência, e switch de ligar/desligar.
- Tipos: **Preço** (acima/abaixo), **Variação** (% num período), **Preço médio** (volta ou se afasta do médio do usuário), **Alocação** (desvio do alvo), **Carteira** (queda do patrimônio no dia).
- Criar alerta: tipo, ativo, valor, prévia em linguagem natural ("Avisa quando…"), canais (push no navegador, e-mail, Telegram), "avisar de novo sempre que acontecer (no máximo 1 vez por dia)".
- Histórico dos alertas disparados com data e canal.

## 6. Telas ainda não desenhadas

Seguem este mesmo sistema quando forem feitas. Login e cadastro já existem (etapa 2.6, sem desenho): um cartão estreito no centro (`surface`, borda `border`; no celular, sem a moldura), logo, título, campos com rótulo, a senha com o botão "Mostrar" e um botão primário na largura toda. As Transações (etapa 2.9b) também: título, filtros numa linha (ativo num seletor, tipo num controle segmentado de três opções e o período em dois campos de data; no tablet e no celular, em duas colunas), um card com o total e a nota de que os valores são em dólar, a tabela no estilo da de transações do ativo, com a coluna do ativo e as ações de texto "Editar" (`accent`) e "Excluir" (`down`) e, embaixo, "Anterior", "Página 1 de 3" e "Próxima". No celular, linhas como as do ativo, com as ações embaixo de cada uma. Editar abre o diálogo da Nova transação com o título "Editar transação" e o botão "Salvar alteração"; excluir, um diálogo com o resumo da transação, "Cancelar" e "Excluir" (primário em `down`). Faltam: Imposto de Renda, Configurações (perfil, privacidade, canais de alerta, sessões, exportar/excluir dados), estados vazios e de erro e carregamento (skeletons com `surface`).

## 7. Como ler os arquivos `telas/*.dc.html`

São protótipos do editor de design do Claude (formato Design Component): HTML com estilos inline, `{{ variáveis }}`, `<sc-for>` (laços) e `<sc-if>` (condições), e uma classe JavaScript no fim que calcula os valores de exemplo e a interação. **Não rodam sozinhos no navegador** (dependem do runtime do editor). Use-os como referência exata de estrutura, cores, espaçamentos, textos e da lógica de exemplo das simulações e do rebalanceamento; para ver funcionando, abra o link do canvas no topo deste documento.

## 8. Acessibilidade

- Elementos reais: `<button>`, `<a href>`, `<input>` com `<label>`; nada de `onClick` em `div`.
- `aria-label` em botões só com ícone; `aria-pressed` em toggles; `role="switch"` + `aria-checked` nos switches.
- Foco visível: contorno de 2px em `accent`.
- Gráficos com `role="img"` e descrição; dados de gráfico também acessíveis em texto/tabela.
- Cor nunca é o único sinal (sinais +/−, rótulos, padrões de linha nos benchmarks).
