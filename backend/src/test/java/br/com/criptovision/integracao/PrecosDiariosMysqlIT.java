package br.com.criptovision.integracao;

import br.com.criptovision.config.CotacaoConfiguration;
import br.com.criptovision.cotacao.service.ConsultaDeVelas;
import br.com.criptovision.model.TipoTransacao;
import br.com.criptovision.model.Transacao;
import br.com.criptovision.model.Usuario;
import br.com.criptovision.precos.VelasDiariasFalsas;
import br.com.criptovision.precos.model.PrecoDiario;
import br.com.criptovision.precos.repository.PrecoDiarioRepository;
import br.com.criptovision.precos.service.PrecosDiariosService;
import br.com.criptovision.repository.TransacaoRepository;
import br.com.criptovision.repository.UsuarioRepository;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Preços diários no MySQL real, com a V10 do Flyway: tipos, chave e CHECK da tabela, a
 * carga em blocos com a precisão de 18 casas e a idempotência.
 */
@SpringBootTest
@ActiveProfiles("integracao")
@Import(MysqlContainerConfiguration.class)
class PrecosDiariosMysqlIT {

    private static final LocalDate HOJE = LocalDate.of(2026, 12, 3);

    @Autowired
    private PrecoDiarioRepository precoDiarioRepository;

    @Autowired
    private TransacaoRepository transacaoRepository;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private VelasDiariasFalsas binance;
    private PrecosDiariosService servico;

    @BeforeEach
    void preparar() {
        precoDiarioRepository.deleteAll();
        transacaoRepository.deleteAll();
        usuarioRepository.deleteAll();

        binance = new VelasDiariasFalsas(HOJE);
        Clock relogio = Clock.fixed(
            HOJE.atStartOfDay(ZoneOffset.UTC).toInstant().plus(Duration.ofMinutes(10)),
            ZoneOffset.UTC
        );
        servico = new PrecosDiariosService(
            precoDiarioRepository,
            new ConsultaDeVelas(binance, CotacaoConfiguration.criarCircuitBreakerDaBinance(
                Duration.ofSeconds(30), Duration.ofSeconds(3), relogio, new SimpleMeterRegistry()
            )),
            transactionManager,
            relogio
        );
    }

    @Test
    void tabelaDeveTerOsTiposEAChaveDaV10() {
        List<Map<String, Object>> colunas = jdbcTemplate.queryForList("""
            SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_KEY
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'precos_diarios'
            ORDER BY ORDINAL_POSITION
            """);

        assertThat(colunas).extracting(coluna -> coluna.get("COLUMN_NAME") + " " + coluna.get("COLUMN_TYPE")
                + " " + coluna.get("IS_NULLABLE") + " " + coluna.get("COLUMN_KEY"))
            .containsExactly(
                "ticker varchar(20) NO PRI",
                "data date NO PRI",
                "fechamento decimal(38,18) NO "
            );
    }

    @Test
    void fechamentoZeroOuNegativoDeveSerRecusadoPeloBanco() {
        assertThatThrownBy(() -> jdbcTemplate.update(
            "INSERT INTO precos_diarios (ticker, data, fechamento) VALUES ('BTC', '2026-01-01', 0)"
        ))
            .isInstanceOf(DataAccessException.class)
            .hasMessageContaining("ck_precos_diarios_fechamento_positivo");
    }

    @Test
    void cargaEmBlocosDeveGravarComAPrecisaoInteiraESemDuplicar() {
        Usuario usuario = usuarioRepository.saveAndFlush(new Usuario("usuario.precos.it", "hash"));
        binance.listar("BTC", LocalDate.of(2017, 8, 17));
        comprar(usuario, "2023-06-15T12:00:00");

        PrecosDiariosService.Resultado primeira = servico.atualizar();
        PrecosDiariosService.Resultado segunda = servico.atualizar();

        long dias = ChronoUnit.DAYS.between(LocalDate.of(2023, 6, 15), HOJE);
        assertThat(primeira.diasGravados()).isEqualTo(dias);
        assertThat(segunda.diasGravados()).isZero();
        assertThat(precoDiarioRepository.count()).isEqualTo(dias);
        assertThat(binance.chamadas()).hasSize(2);

        // gravar de novo um dia que já existe não muda nada nem viola a chave
        LocalDate dia = LocalDate.of(2024, 2, 29);
        PrecoDiario gravado = precoDiarioRepository.findById(new PrecoDiario.Chave("BTC", dia)).orElseThrow();
        assertThat(gravado.getFechamento()).isEqualByComparingTo(VelasDiariasFalsas.fechamento(dia));

        jdbcTemplate.update(
            "UPDATE precos_diarios SET fechamento = ? WHERE ticker = 'BTC' AND data = ?",
            new BigDecimal("0.000000000000000001"),
            dia
        );
        assertThat(servico.fechamentosEntre("BTC", dia, dia).get(dia).toPlainString())
            .isEqualTo("0.000000000000000001");
    }

    private void comprar(Usuario dono, String dataUtc) {
        Transacao compra = new Transacao("BTC", BigDecimal.ONE, BigDecimal.TEN, TipoTransacao.COMPRA);
        compra.setData(LocalDateTime.parse(dataUtc));
        compra.setUsuario(dono);
        transacaoRepository.saveAndFlush(compra);
    }
}
