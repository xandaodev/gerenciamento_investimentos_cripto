-- Câmbio USD/BRL (etapa 2.3): um boletim de fechamento da PTAX do Banco Central por
-- dia útil. Dia sem boletim (fim de semana, feriado) simplesmente não tem linha, e a
-- PTAX de uma data qualquer é a do último dia com boletim até ela.
--
-- A data é a do boletim em Brasília. compra e venda vêm da API Olinda com até 5
-- casas (a PTAX oficial tem 4); a escala 6 guarda o que vier sem arredondar.
-- publicada_em é o instante do boletim, em UTC. Não é dado pessoal.
CREATE TABLE cambio_ptax
(
    data         DATE          NOT NULL,
    compra       DECIMAL(12, 6) NOT NULL,
    venda        DECIMAL(12, 6) NOT NULL,
    publicada_em DATETIME(6)   NOT NULL,

    -- a data é a chave: gravar o mesmo boletim de novo não cria outra linha
    PRIMARY KEY (data)
) ENGINE = InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;
