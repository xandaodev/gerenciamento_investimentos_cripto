-- Índice do histórico de cada usuário na ordem da reconstrução da carteira
-- (data, depois id) e da listagem paginada do /api/v1/transacoes (a mesma ordem,
-- invertida). Sem ele, o MySQL ordena em memória todas as transações do usuário a
-- cada consulta (item #17 do ROADMAP).
--
-- O idx_transacoes_usuario_id da V1 fica: a chave estrangeira o usa, e trocá-lo
-- não traz ganho que justifique mexer na FK.
CREATE INDEX idx_transacoes_usuario_data_id
    ON transacoes (usuario_id, data, id);
