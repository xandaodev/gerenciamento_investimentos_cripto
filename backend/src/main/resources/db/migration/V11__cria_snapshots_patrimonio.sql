-- Snapshots do patrimônio (etapa 2.4e): o fechamento de cada dia UTC da carteira de um
-- usuário, em USDT, para o gráfico de evolução (30D, 1A e Tudo) e, na 3.1, o TWR.
--
-- É um cache (decisão E): tudo aqui sai das transações e de precos_diarios. Criar,
-- editar ou excluir uma transação apaga os snapshots a partir do dia afetado, e a
-- leitura da série recalcula os que faltam. Só entra aqui o dia com preço real de
-- todos os ativos: um dia estimado (sem preço diário, decisão AF) é recalculado a
-- cada leitura, porque o preço ainda pode chegar.
--
-- valor   saldo de cada ativo no fim do dia × fechamento do dia
-- custo   custo das posições no fim do dia
-- compras o que entrou no dia em compras (quantidade × preço + taxa)
-- vendas  o que saiu no dia em vendas (quantidade × preço − taxa)
--
-- O ON DELETE CASCADE apaga os snapshots junto com a conta, como em transacoes (V5).
CREATE TABLE snapshots_patrimonio
(
    usuario_id BIGINT          NOT NULL,
    data       DATE            NOT NULL,
    valor      DECIMAL(38, 18) NOT NULL,
    custo      DECIMAL(38, 18) NOT NULL,
    compras    DECIMAL(38, 18) NOT NULL,
    vendas     DECIMAL(38, 18) NOT NULL,

    -- um snapshot por usuário e dia; a chave também serve à FK e à leitura por período
    PRIMARY KEY (usuario_id, data),

    CONSTRAINT ck_snapshots_patrimonio_nao_negativos
        CHECK (valor >= 0 AND custo >= 0 AND compras >= 0 AND vendas >= 0),

    CONSTRAINT fk_snapshots_patrimonio_usuario
        FOREIGN KEY (usuario_id)
            REFERENCES usuarios (id)
            ON DELETE CASCADE
) ENGINE = InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;
