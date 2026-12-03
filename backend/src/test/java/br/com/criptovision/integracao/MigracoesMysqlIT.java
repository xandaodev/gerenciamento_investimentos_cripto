package br.com.criptovision.integracao;

import br.com.criptovision.model.OrigemTransacao;
import br.com.criptovision.model.TipoTransacao;
import br.com.criptovision.model.Transacao;
import br.com.criptovision.model.SessaoRefresh;
import br.com.criptovision.model.Usuario;
import br.com.criptovision.repository.SessaoRefreshRepository;
import br.com.criptovision.repository.TransacaoRepository;
import br.com.criptovision.repository.UsuarioRepository;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Sobe a aplicação contra um MySQL 8 real, com o schema criado pelas migrations
 * do Flyway e o Hibernate em {@code ddl-auto=validate}, como em produção.
 *
 * <p>Se uma migration divergir das entidades, o contexto não sobe e todos os
 * testes desta classe falham, em vez de o erro aparecer só no deploy.
 */
@SpringBootTest
@ActiveProfiles("integracao")
@Import(MysqlContainerConfiguration.class)
class MigracoesMysqlIT {

    @Autowired
    private Flyway flyway;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private TransacaoRepository transacaoRepository;

    @Autowired
    private SessaoRefreshRepository sessaoRefreshRepository;

    @BeforeEach
    void limparBanco() {
        sessaoRefreshRepository.deleteAll();
        transacaoRepository.deleteAll();
        usuarioRepository.deleteAll();
    }

    @Test
    void deveAplicarTodasAsMigrationsComSucesso() {
        MigrationInfo[] todas = flyway.info().all();
        MigrationInfo[] aplicadas = flyway.info().applied();

        assertThat(todas).isNotEmpty();
        assertThat(flyway.info().pending()).isEmpty();
        assertThat(aplicadas).hasSameSizeAs(todas);
        assertThat(aplicadas)
            .allSatisfy(migration ->
                assertThat(migration.getState().isFailed()).isFalse()
            );
    }

    @Test
    void deveCriarColunasDeValoresComDezoitoCasasDecimais() {
        // o ddl-auto=validate do Hibernate não confere precisão nem escala,
        // então a garantia do V3 (DECIMAL(38, 18)) é verificada aqui
        List<Map<String, Object>> colunas = jdbcTemplate.queryForList("""
            SELECT COLUMN_NAME AS coluna,
                   NUMERIC_PRECISION AS precisao,
                   NUMERIC_SCALE AS escala
            FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'transacoes'
              AND COLUMN_NAME IN ('quantidade', 'preco_unitario')
            """);

        assertThat(colunas).hasSize(2);
        assertThat(colunas).allSatisfy(coluna -> {
            assertThat(((Number) coluna.get("precisao")).intValue())
                .as("precisão de %s", coluna.get("coluna"))
                .isEqualTo(38);
            assertThat(((Number) coluna.get("escala")).intValue())
                .as("escala de %s", coluna.get("coluna"))
                .isEqualTo(18);
        });
    }

    @Test
    void deveGuardarValoresNoLimiteDaValidacaoSemPerderPrecisao() {
        // 20 dígitos inteiros e 18 casas decimais: o máximo aceito pelo TransacaoRequestDTO
        BigDecimal quantidadeMaxima =
            new BigDecimal("12345678901234567890.123456789012345678");
        BigDecimal menorPreco = new BigDecimal("0.000000000000000001");

        Usuario usuario = usuarioRepository.saveAndFlush(
            new Usuario("alexandre", "senha-criptografada")
        );

        Transacao transacao = new Transacao(
            "PEPE",
            quantidadeMaxima,
            menorPreco,
            TipoTransacao.COMPRA
        );
        transacao.setUsuario(usuario);
        Long id = transacaoRepository.saveAndFlush(transacao).getId();

        // a busca roda em outra transação, então os valores vêm do MySQL
        Transacao lida = transacaoRepository.findById(id).orElseThrow();

        assertThat(lida.getQuantidade()).isEqualByComparingTo(quantidadeMaxima);
        assertThat(lida.getPrecoUnitario()).isEqualByComparingTo(menorPreco);
    }

    @Test
    void chaveEstrangeiraDasTransacoesDeveExcluirEmCascata() {
        // o ddl-auto=validate também não confere a regra da FK: a garantia do V5 é aqui
        String regra = jdbcTemplate.queryForObject("""
            SELECT DELETE_RULE
            FROM information_schema.REFERENTIAL_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA = DATABASE()
              AND CONSTRAINT_NAME = 'fk_transacoes_usuario'
            """, String.class);

        assertThat(regra).isEqualTo("CASCADE");
    }

    @Test
    void historicoDeveTerIndicePorUsuarioDataEId() {
        // o ddl-auto=validate não confere índices: a garantia da V6 é aqui
        List<String> colunas = jdbcTemplate.queryForList("""
            SELECT COLUMN_NAME
            FROM information_schema.STATISTICS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'transacoes'
              AND INDEX_NAME = 'idx_transacoes_usuario_data_id'
            ORDER BY SEQ_IN_INDEX
            """, String.class);

        assertThat(colunas).containsExactly("usuario_id", "data", "id");
    }

    @Test
    void transacoesDevemTerTaxaCorretoraEOrigemComOsPadroesDaV9() {
        // o ddl-auto=validate não confere padrão, tamanho nem CHECK: a garantia da V9 é aqui
        List<Map<String, Object>> colunas = jdbcTemplate.queryForList("""
            SELECT COLUMN_NAME AS coluna, DATA_TYPE AS tipo, IS_NULLABLE AS nulavel,
                   COLUMN_DEFAULT AS padrao, CHARACTER_MAXIMUM_LENGTH AS tamanho,
                   NUMERIC_PRECISION AS precisao, NUMERIC_SCALE AS escala
            FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'transacoes'
              AND COLUMN_NAME IN ('taxa', 'corretora', 'origem')
            ORDER BY COLUMN_NAME
            """);

        assertThat(colunas).hasSize(3);
        Map<String, Object> corretora = colunas.get(0);
        Map<String, Object> origem = colunas.get(1);
        Map<String, Object> taxa = colunas.get(2);

        assertThat(corretora.get("tipo")).isEqualTo("varchar");
        assertThat(((Number) corretora.get("tamanho")).intValue()).isEqualTo(60);
        assertThat(corretora.get("nulavel")).isEqualTo("YES");

        assertThat(origem.get("tipo")).isEqualTo("varchar");
        assertThat(((Number) origem.get("tamanho")).intValue()).isEqualTo(20);
        assertThat(origem.get("nulavel")).isEqualTo("NO");
        assertThat(origem.get("padrao")).isEqualTo("MANUAL");

        assertThat(taxa.get("tipo")).isEqualTo("decimal");
        assertThat(((Number) taxa.get("precisao")).intValue()).isEqualTo(38);
        assertThat(((Number) taxa.get("escala")).intValue()).isEqualTo(18);
        assertThat(taxa.get("nulavel")).isEqualTo("NO");
        assertThat(new BigDecimal(String.valueOf(taxa.get("padrao")))).isEqualByComparingTo("0");
    }

    @Test
    void transacaoGravadaSemAsColunasNovasDeveFicarComTaxaZeroEOrigemManual() {
        // como as linhas que já existiam quando a V9 rodou
        Usuario usuario = usuarioRepository.saveAndFlush(
            new Usuario("conta.v9", "senha-criptografada")
        );
        jdbcTemplate.update("""
            INSERT INTO transacoes (ticker, quantidade, preco_unitario, data, tipo, usuario_id)
            VALUES ('BTC', 1, 100, '2026-01-01 10:00:00', 'COMPRA', ?)
            """, usuario.getId());

        Transacao lida = transacaoRepository.findAllByUsuarioOrderByDataAscIdAsc(usuario).getFirst();
        assertThat(lida.getTaxa()).isEqualByComparingTo("0");
        assertThat(lida.getCorretora()).isNull();
        assertThat(lida.getOrigem()).isEqualTo(OrigemTransacao.MANUAL);

        // o CHECK recusa uma taxa negativa gravada direto no banco
        assertThatThrownBy(() -> jdbcTemplate.update(
            "UPDATE transacoes SET taxa = -1 WHERE id = ?", lida.getId()
        )).isInstanceOf(org.springframework.dao.DataAccessException.class)
            .hasMessageContaining("ck_transacoes_taxa_nao_negativa");
    }

    @Test
    void excluirOUsuarioDiretoNoBancoDeveLevarAsTransacoesJunto() {
        Usuario usuario = usuarioRepository.saveAndFlush(
            new Usuario("conta.cascata", "senha-criptografada")
        );
        Transacao transacao = new Transacao(
            "BTC",
            BigDecimal.ONE,
            new BigDecimal("65000"),
            TipoTransacao.COMPRA
        );
        transacao.setUsuario(usuario);
        transacaoRepository.saveAndFlush(transacao);

        // como um administrador faria, sem passar pelo ContaService
        jdbcTemplate.update("DELETE FROM usuarios WHERE id = ?", usuario.getId());

        assertThat(jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM transacoes WHERE usuario_id = ?",
            Long.class,
            usuario.getId()
        )).isZero();
    }

    @Test
    void sessoesDevemGuardarHashEFamiliaEmAsciiBinarioEDatasEmMicrossegundos() {
        // o ddl-auto=validate não confere collation nem precisão: a garantia da V7 é aqui.
        // ascii_bin compara byte a byte: um hash nunca casa com outro por maiúsculas
        List<Map<String, Object>> colunas = jdbcTemplate.queryForList("""
            SELECT COLUMN_NAME AS coluna,
                   COLLATION_NAME AS collation,
                   DATETIME_PRECISION AS precisao,
                   IS_NULLABLE AS nulavel
            FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'sessoes_refresh'
            """);

        assertThat(colunas).extracting(coluna -> coluna.get("coluna")).containsExactlyInAnyOrder(
            "id", "usuario_id", "familia", "hash_token", "versao_token", "criada_em",
            "expira_em", "familia_expira_em", "usada_em", "revogada_em"
        );
        assertThat(colunas).allSatisfy(coluna -> {
            String nome = (String) coluna.get("coluna");

            if (nome.equals("familia") || nome.equals("hash_token")) {
                assertThat(coluna.get("collation")).as(nome).isEqualTo("ascii_bin");
            }
            if (nome.endsWith("_em")) {
                assertThat(((Number) coluna.get("precisao")).intValue()).as(nome).isEqualTo(6);
            }
            // só os dois momentos opcionais aceitam nulo
            assertThat(coluna.get("nulavel")).as(nome)
                .isEqualTo(nome.equals("usada_em") || nome.equals("revogada_em") ? "YES" : "NO");
        });
    }

    @Test
    void hashDoTokenDeRenovacaoDeveSerUnico() {
        Usuario usuario = usuarioRepository.saveAndFlush(
            new Usuario("conta.sessao", "senha-criptografada")
        );
        LocalDateTime agora = LocalDateTime.parse("2026-12-02T12:00:00.123456");
        String hash = "a".repeat(64);

        SessaoRefresh primeira = sessaoRefreshRepository.saveAndFlush(SessaoRefresh.abrir(
            usuario, hash, agora, Duration.ofDays(7), Duration.ofDays(30)
        ));

        // os microssegundos voltam do banco como foram gravados
        assertThat(sessaoRefreshRepository.findById(primeira.getId()).orElseThrow().getCriadaEm())
            .isEqualTo(agora);

        assertThatThrownBy(() -> sessaoRefreshRepository.saveAndFlush(SessaoRefresh.abrir(
            usuario, hash, agora, Duration.ofDays(7), Duration.ofDays(30)
        ))).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void sessoesDevemSairJuntoComAContaDiretoNoBanco() {
        String regra = jdbcTemplate.queryForObject("""
            SELECT DELETE_RULE
            FROM information_schema.REFERENTIAL_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA = DATABASE()
              AND CONSTRAINT_NAME = 'fk_sessoes_refresh_usuario'
            """, String.class);
        assertThat(regra).isEqualTo("CASCADE");

        Usuario usuario = usuarioRepository.saveAndFlush(
            new Usuario("conta.sessao.cascata", "senha-criptografada")
        );
        sessaoRefreshRepository.saveAndFlush(SessaoRefresh.abrir(
            usuario, "b".repeat(64), LocalDateTime.parse("2026-12-02T12:00:00"),
            Duration.ofDays(7), Duration.ofDays(30)
        ));

        // como um administrador faria, sem passar pelo ContaService
        jdbcTemplate.update("DELETE FROM usuarios WHERE id = ?", usuario.getId());

        assertThat(jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM sessoes_refresh WHERE usuario_id = ?",
            Long.class,
            usuario.getId()
        )).isZero();
    }
}
