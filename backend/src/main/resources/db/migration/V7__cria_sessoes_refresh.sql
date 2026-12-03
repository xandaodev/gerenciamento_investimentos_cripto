-- Sessões do frontend (etapa 2.2): cada linha é um token de renovação (refresh),
-- guardado só pelo SHA-256 (hash_token). Os tokens de um mesmo login formam uma
-- família: cada renovação marca o token usado (usada_em) e cria o próximo na mesma
-- família. Um token já usado ou revogado que volte a ser apresentado revoga a família
-- inteira (reuso, sinal de roubo do cookie).
--
-- versao_token é a versão dos tokens do usuário quando a família nasceu: logout geral
-- e troca de senha a incrementam em usuarios, e a renovação recusa a família antiga.
-- Sem IP nem navegador, por minimização (entram com a tela de sessões ativas).
--
-- O ON DELETE CASCADE apaga as sessões junto com a conta, como em transacoes (V5).
CREATE TABLE sessoes_refresh
(
    id                BIGINT      NOT NULL AUTO_INCREMENT,
    usuario_id        BIGINT      NOT NULL,
    familia           VARCHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    hash_token        VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    versao_token      BIGINT      NOT NULL,
    criada_em         DATETIME(6) NOT NULL,
    expira_em         DATETIME(6) NOT NULL,
    familia_expira_em DATETIME(6) NOT NULL,
    usada_em          DATETIME(6) NULL,
    revogada_em       DATETIME(6) NULL,

    PRIMARY KEY (id),

    CONSTRAINT uk_sessoes_refresh_hash_token UNIQUE (hash_token),

    -- a FK usa este índice; a exportação também lista as sessões por usuário
    INDEX idx_sessoes_refresh_usuario_id (usuario_id),
    -- revogação da família inteira (encerramento e reuso)
    INDEX idx_sessoes_refresh_familia (familia),
    -- limpeza diária das famílias expiradas
    INDEX idx_sessoes_refresh_familia_expira_em (familia_expira_em),

    CONSTRAINT fk_sessoes_refresh_usuario
        FOREIGN KEY (usuario_id)
            REFERENCES usuarios (id)
            ON DELETE CASCADE
) ENGINE = InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;
