-- Fechamento diário de cada ativo em uso, no dia UTC (decisão AK), vindo das velas
-- diárias da Binance. É dado de mercado: não tem usuário nem nada pessoal.
-- Um dia sem linha é um dia sem preço (por exemplo, antes da listagem do par na
-- Binance, decisão AF): nunca um zero.
CREATE TABLE precos_diarios (
    ticker     VARCHAR(20)     NOT NULL,
    data       DATE            NOT NULL,
    fechamento DECIMAL(38, 18) NOT NULL,
    CONSTRAINT pk_precos_diarios PRIMARY KEY (ticker, data),
    CONSTRAINT ck_precos_diarios_fechamento_positivo CHECK (fechamento > 0)
);
