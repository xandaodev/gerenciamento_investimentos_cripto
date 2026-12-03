package br.com.criptovision.integracao;

import br.com.criptovision.cambio.client.PtaxClient;
import br.com.criptovision.cambio.model.BoletimPtax;
import br.com.criptovision.cambio.model.CambioPtax;
import br.com.criptovision.cambio.repository.CambioPtaxRepository;
import br.com.criptovision.cambio.service.CambioService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

/**
 * A tabela da PTAX contra o MySQL real (V8): gravação idempotente pela data, os tipos
 * das colunas e a busca do último boletim até uma data. O Banco Central é simulado.
 */
@SpringBootTest
@ActiveProfiles("integracao")
@Import(MysqlContainerConfiguration.class)
class CambioMysqlIT {

    @Autowired
    private CambioService cambioService;

    @Autowired
    private CambioPtaxRepository repository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockitoBean
    private PtaxClient ptaxClient;

    private static final LocalDate QUINTA = LocalDate.of(2020, 12, 24);
    private static final LocalDate SEGUNDA = LocalDate.of(2020, 12, 28);

    @BeforeEach
    void limpar() {
        repository.deleteAll();
    }

    @Test
    void atualizarDuasVezesComOsMesmosBoletinsNaoDeveDuplicarNada() {
        // a fonte devolve sempre os mesmos dois boletins, em qualquer período pedido:
        // na segunda atualização eles já estão gravados e são ignorados
        when(ptaxClient.buscarPeriodo(any(), any())).thenReturn(List.of(
            boletim(QUINTA, "5.70010", "5.70070", "2020-12-24T14:05:01.123456Z"),
            boletim(SEGUNDA, "5.71000", "5.71060", "2020-12-28T16:02:00Z")
        ));

        assertThat(cambioService.atualizar()).isEqualTo(2);
        assertThat(cambioService.atualizar()).isZero();
        assertThat(cambioService.gravar(List.of(
            boletim(SEGUNDA, "9", "9", "2020-12-28T20:00:00Z")
        ))).isZero();

        assertThat(repository.count()).isEqualTo(2);
        // o boletim gravado primeiro continua o mesmo
        assertThat(repository.findById(SEGUNDA).orElseThrow().getVenda()).isEqualByComparingTo("5.7106");
    }

    @Test
    void deveGuardarAsTaxasSemArredondarEOInstanteEmMicrossegundos() {
        cambioService.gravar(List.of(
            boletim(QUINTA, "5.12345", "5.123456", "2020-12-24T14:05:01.123456Z")
        ));

        CambioPtax lida = repository.findById(QUINTA).orElseThrow();
        assertThat(lida.getCompra()).isEqualByComparingTo("5.12345");
        assertThat(lida.getVenda()).isEqualByComparingTo("5.123456");
        assertThat(lida.getPublicadaEm()).isEqualTo(LocalDateTime.parse("2020-12-24T14:05:01.123456"));

        // o ddl-auto=validate não confere precisão nem escala: a garantia da V8 é aqui
        List<Map<String, Object>> colunas = jdbcTemplate.queryForList("""
            SELECT COLUMN_NAME AS coluna, NUMERIC_PRECISION AS precisao, NUMERIC_SCALE AS escala
            FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'cambio_ptax'
              AND COLUMN_NAME IN ('compra', 'venda')
            """);
        assertThat(colunas).hasSize(2).allSatisfy(coluna -> {
            assertThat(((Number) coluna.get("precisao")).intValue()).isEqualTo(12);
            assertThat(((Number) coluna.get("escala")).intValue()).isEqualTo(6);
        });
    }

    @Test
    void ptaxDoFeriadoEDoFimDeSemanaDeveSerADoUltimoDiaComBoletim() {
        cambioService.gravar(List.of(
            boletim(QUINTA, "5.7001", "5.7007", "2020-12-24T14:05:00Z"),
            boletim(SEGUNDA, "5.71", "5.7106", "2020-12-28T16:02:00Z")
        ));

        // Natal (sexta), sábado e domingo: vale o boletim da véspera de Natal
        assertThat(cambioService.ptaxEm(LocalDate.of(2020, 12, 25))).get()
            .extracting(CambioPtax::getData).isEqualTo(QUINTA);
        assertThat(cambioService.ptaxEm(LocalDate.of(2020, 12, 27))).get()
            .extracting(CambioPtax::getData).isEqualTo(QUINTA);
        assertThat(cambioService.ptaxEm(SEGUNDA)).get()
            .extracting(CambioPtax::getData).isEqualTo(SEGUNDA);
        // antes do primeiro boletim gravado, nada
        assertThat(cambioService.ptaxEm(LocalDate.of(2020, 12, 23))).isEmpty();

        // a variação compara com o boletim anterior, não com o dia anterior
        assertThat(cambioService.obterAtual().dataAnterior()).isEqualTo(QUINTA);
    }

    private static BoletimPtax boletim(LocalDate data, String compra, String venda, String publicadaEm) {
        return new BoletimPtax(data, new BigDecimal(compra), new BigDecimal(venda), Instant.parse(publicadaEm));
    }
}
