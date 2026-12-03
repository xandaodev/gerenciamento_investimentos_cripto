-- Taxa, corretora e origem de cada transação (etapa 2.4a, decisões G e H).
--
-- taxa: em USDT, como o preço (decisão AE). Na compra, soma ao custo; na venda, sai do
-- valor recebido. Nunca negativa. As transações já gravadas ficam com taxa zero, o que
-- não muda nenhum saldo, custo ou PNL calculado antes.
-- corretora: texto livre e opcional (até 60 caracteres).
-- origem: de onde a transação veio. Definida pelo servidor, nunca pelo cliente: MANUAL
-- (os endpoints atuais), IMPORTACAO_CSV e API (a importação, depois da Fase 4). Texto, e
-- não ENUM, para um valor novo não exigir migration; o enum OrigemTransacao limita os
-- valores.
ALTER TABLE transacoes
    ADD COLUMN taxa      DECIMAL(38, 18) NOT NULL DEFAULT 0,
    ADD COLUMN corretora VARCHAR(60)     NULL,
    ADD COLUMN origem    VARCHAR(20)     NOT NULL DEFAULT 'MANUAL',
    ADD CONSTRAINT ck_transacoes_taxa_nao_negativa CHECK (taxa >= 0);
