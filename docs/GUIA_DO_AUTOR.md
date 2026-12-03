# Guia do autor: como trabalhar com o Claude Code neste projeto

Regras de trabalho do autor com o Claude Code, sem ajuda externa. O estado do projeto fica nos arquivos e no Git, nunca só na conversa.

## 1. Sessões

- Uma sessão por item ou PR. Depois do merge, use `/clear` e comece o próximo.
- Toda sessão nova começa com:
  > Lê o CLAUDE.md e o docs/PLANO_ETAPAS.md e me diz em 5 linhas onde paramos e o que vem agora.
- Não retome conversa grande. Se o aviso de retomada mostrar custo alto, escolha "Start a new conversation".
- Se bater o limite no meio de um item, abra uma sessão nova e diga:
  > A sessão anterior parou no meio do item X; confere a branch (git status, diff, commits, PR) e continua.
- Antes de fechar o terminal: "atualiza a Situação do PLANO_ETAPAS.md".

## 2. Qual modelo usar

| Tarefa | Modelo | Esforço |
|---|---|---|
| Escrever o plano detalhado de uma etapa | Opus | high |
| Segurança (login, sessão, senha, tokens, criptografia), cálculo financeiro (TWR, rebalanceamento, PNL), concorrência, migrations que mexem em dados reais | Opus | xhigh |
| Revisão independente de PR sensível | Opus | high |
| Telas do front, endpoints simples, documentação, refatoração seguindo o plano | Sonnet | high |
| Coisa pequena (pergunta sobre o código, ajuste de texto, renomear) | Sonnet | medium |

- Para trocar: `/model opus` ou `/model sonnet`, e `/effort high`, `/effort xhigh` ou `/effort medium`.
- **Opusplan:** não precisa. No modo autônomo ele não entra no plan mode, então rodaria quase tudo no Sonnet. A divisão "Opus planeja, Sonnet executa" já acontece trocando de modelo entre sessões.
- **Fable e fast mode:** não use neste projeto. Saem caros e não fazem falta aqui.

## 3. Revisor independente (no lugar da revisão externa)

Para PRs sensíveis (os que ficam abertos esperando o autor), abra uma sessão nova com Opus high e mande:

> Revisa o PR #N como um revisor independente que não escreveu o código. Procura bugs, falhas de segurança, cálculo errado e desvios do PLANO_ETAPAS.md. Me explica em linguagem simples o que está bom, o que é risco aceitável e o que precisa corrigir antes do merge.

Como a sessão é nova, o revisor não está "defendendo" o próprio trabalho.

## 4. Decisões que o Claude pergunta

- Peça sempre: "explica cada decisão em linguagem simples, com prós, contras e a sua recomendação".
- Aceite a recomendação, **exceto** quando a decisão envolve:
  - dinheiro (serviço pago, VPS, domínio);
  - dados reais (apagar ou migrar);
  - mudar o que o Carteira Geral usa.

  Nesses casos, pense com calma: são as decisões que não dá para desfazer fácil.

## 5. Segurança e máquina

- `.senha.txt` ou qualquer segredo vai para o gerenciador de senhas e depois é apagado. Nunca cole senha no chat.
- Antes de qualquer coisa arriscada com o banco, faça backup e confira se ele restaura.
- Docker: use sempre `docker compose up -d --build`. Nunca feche o terminal com Ctrl+C num `up` sem `-d`.
- Para rodar testes pesados localmente, use `docker compose stop` antes: a máquina fica sem memória.
- Uma vez por mês: "roda o gitleaks no histórico e confere dependências desatualizadas ou vulneráveis". O repositório é público.

## 6. Limite de uso

- `/usage` mostra quanto do limite já foi gasto, e `/context` mostra o tamanho da conversa.
- Não comece uma tarefa de Opus xhigh com o limite quase no fim. Espere renovar.
- Peça para commitar a cada parte concluída. Se o limite cortar, quase nada se perde.
