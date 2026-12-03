package br.com.criptovision.controller.v1;

import br.com.criptovision.cambio.model.CambioPtax;
import br.com.criptovision.cambio.repository.CambioPtaxRepository;
import br.com.criptovision.cotacao.model.CotacaoMercado;
import br.com.criptovision.cotacao.model.IntervaloDeVela;
import br.com.criptovision.cotacao.model.ResultadoCotacoes;
import br.com.criptovision.cotacao.model.Vela;
import br.com.criptovision.cotacao.model.VelasDoAtivo;
import br.com.criptovision.cotacao.service.CotacaoService;
import br.com.criptovision.cotacao.service.VelasService;
import br.com.criptovision.exception.ServicoCotacaoIndisponivelException;
import br.com.criptovision.model.TipoTransacao;
import br.com.criptovision.model.Transacao;
import br.com.criptovision.model.Usuario;
import br.com.criptovision.patrimonio.model.SnapshotPatrimonio;
import br.com.criptovision.patrimonio.repository.SnapshotPatrimonioRepository;
import br.com.criptovision.precos.model.PrecoDiario;
import br.com.criptovision.precos.repository.PrecoDiarioRepository;
import br.com.criptovision.repository.TransacaoRepository;
import br.com.criptovision.repository.UsuarioRepository;
import br.com.criptovision.security.TokenService;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Snapshots e série do gráfico de patrimônio (etapa 2.4e), com o relógio fixo numa
 * quinta-feira, 2026-12-03T15:30:00Z (12h30 em Brasília).
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class EvolucaoPatrimonioV1HttpTest {

    private static final Instant AGORA = Instant.parse("2026-12-03T15:30:00Z");

    @TestConfiguration
    static class ConfiguracaoDoRelogio {

        @Bean
        @Primary
        Clock relogioFixo() {
            return Clock.fixed(AGORA, ZoneOffset.UTC);
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private TransacaoRepository transacaoRepository;

    @Autowired
    private PrecoDiarioRepository precoDiarioRepository;

    @Autowired
    private CambioPtaxRepository cambioPtaxRepository;

    @Autowired
    private SnapshotPatrimonioRepository snapshotRepository;

    @Autowired
    private TokenService tokenService;

    @MockitoBean
    private CotacaoService cotacaoService;

    @MockitoBean
    private VelasService velasService;

    private Usuario usuario;
    private String token;

    @BeforeEach
    void preparar() {
        snapshotRepository.deleteAll();
        precoDiarioRepository.deleteAll();
        cambioPtaxRepository.deleteAll();
        transacaoRepository.deleteAll();
        usuarioRepository.deleteAll();

        usuario = usuarioRepository.saveAndFlush(new Usuario("usuario.evolucao", "hash"));
        token = tokenService.gerarToken(usuario);

        when(cotacaoService.normalizarTicker(anyString()))
            .thenAnswer(invocacao -> invocacao.<String>getArgument(0).trim().toUpperCase());
        when(cotacaoService.buscarCotacoes(any())).thenReturn(new ResultadoCotacoes(Map.of(), Set.of()));
    }

    // ---------------------------------------------------------------- dias

    @Test
    void trintaDiasDeveTerOFechamentoDeCadaDiaEOPontoAoVivoEGravarOsSnapshots() throws Exception {
        registrar(usuario, "BTC", TipoTransacao.COMPRA, "1", "50000", "10", "2026-11-30T10:00:00");
        registrar(usuario, "BTC", TipoTransacao.VENDA, "0.5", "60000", "5", "2026-12-01T12:00:00");
        registrar(usuario, "USDT", TipoTransacao.COMPRA, "100", "1", "0", "2026-12-02T00:00:00");
        precos("BTC", Map.of("2026-11-30", "51000", "2026-12-01", "52000", "2026-12-02", "53000"));
        cotar("BTC", "54000");

        // a série começa no dia da primeira transação, não 30 dias atrás
        evolucao("30D", "USD")
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.periodo").value("30D"))
            .andExpect(jsonPath("$.moeda").value("USDT"))
            .andExpect(jsonPath("$.pontos", hasSize(4)))
            // fim de 30/11: 1 BTC a 51.000, custo 50.000 + 10 de taxa
            .andExpect(jsonPath("$.pontos[0].instante").value("2026-12-01T00:00:00Z"))
            .andExpect(jsonPath("$.pontos[0].valor").value("51000"))
            .andExpect(jsonPath("$.pontos[0].custo").value("50010"))
            .andExpect(jsonPath("$.pontos[0].estimado").value(false))
            // fim de 01/12: metade vendida, o custo cai à metade
            .andExpect(jsonPath("$.pontos[1].valor").value("26000"))
            .andExpect(jsonPath("$.pontos[1].custo").value("25005"))
            // fim de 02/12: 0,5 BTC a 53.000 + 100 USDT (sempre 1)
            .andExpect(jsonPath("$.pontos[2].instante").value("2026-12-03T00:00:00Z"))
            .andExpect(jsonPath("$.pontos[2].valor").value("26600"))
            .andExpect(jsonPath("$.pontos[2].custo").value("25105"))
            // agora, pela cotação ao vivo
            .andExpect(jsonPath("$.pontos[3].instante").value("2026-12-03T15:30:00Z"))
            .andExpect(jsonPath("$.pontos[3].valor").value("27100"))
            .andExpect(jsonPath("$.pontos[3].estimado").value(false));

        // os três dias viraram snapshots, com o que entrou e saiu em cada um; hoje não
        assertThat(snapshotRepository.doUsuarioEntre(usuario.getId(), LocalDate.of(2000, 1, 1), LocalDate.of(2100, 1, 1)))
            .extracting(
                snapshot -> snapshot.getData().toString(),
                snapshot -> snapshot.getCompras().stripTrailingZeros().toPlainString(),
                snapshot -> snapshot.getVendas().stripTrailingZeros().toPlainString()
            )
            .containsExactly(
                org.assertj.core.groups.Tuple.tuple("2026-11-30", "50010", "0"),
                org.assertj.core.groups.Tuple.tuple("2026-12-01", "0", "29995"),
                org.assertj.core.groups.Tuple.tuple("2026-12-02", "100", "0")
            );

        // a próxima leitura vem dos snapshots: sem os preços diários, os valores ficam
        precoDiarioRepository.deleteAll();
        evolucao("30D", "USD")
            .andExpect(jsonPath("$.pontos[1].valor").value("26000"))
            .andExpect(jsonPath("$.pontos[1].estimado").value(false));
    }

    @Test
    void diaSemPrecoDeveUsarOPrecoDaUltimaTransacaoSemGravarAteOPrecoChegar() throws Exception {
        registrar(usuario, "BTC", TipoTransacao.COMPRA, "2", "100", "0", "2026-11-30T10:00:00");
        // 30/11 sem preço (antes da listagem, ou a carga ainda não chegou)
        precos("BTC", Map.of("2026-12-01", "150", "2026-12-02", "160"));

        evolucao("30D", "USD")
            .andExpect(jsonPath("$.pontos[0].valor").value("200"))
            .andExpect(jsonPath("$.pontos[0].estimado").value(true))
            .andExpect(jsonPath("$.pontos[1].valor").value("300"))
            .andExpect(jsonPath("$.pontos[1].estimado").value(false))
            // sem cotação ao vivo: também estimado, nunca zero
            .andExpect(jsonPath("$.pontos[3].valor").value("200"))
            .andExpect(jsonPath("$.pontos[3].estimado").value(true));

        // o dia estimado não é gravado: o preço ainda pode chegar
        assertThat(datasGravadas()).containsExactly("2026-12-01", "2026-12-02");

        precos("BTC", Map.of("2026-11-30", "120"));

        evolucao("30D", "USD")
            .andExpect(jsonPath("$.pontos[0].valor").value("240"))
            .andExpect(jsonPath("$.pontos[0].estimado").value(false));
        assertThat(datasGravadas()).containsExactly("2026-11-30", "2026-12-01", "2026-12-02");
    }

    @Test
    void periodosDeveCortarOInicioEOTudoDeveComecarNaPrimeiraTransacao() throws Exception {
        registrar(usuario, "USDT", TipoTransacao.COMPRA, "10", "1", "0", "2025-01-10T10:00:00");

        evolucao("30D", "USD")
            .andExpect(jsonPath("$.pontos", hasSize(31)))
            .andExpect(jsonPath("$.pontos[0].instante").value("2026-11-04T00:00:00Z"));
        evolucao("1A", "USD")
            .andExpect(jsonPath("$.pontos", hasSize(366)))
            .andExpect(jsonPath("$.pontos[0].instante").value("2025-12-04T00:00:00Z"));
        evolucao("TUDO", "USD")
            .andExpect(jsonPath("$.pontos[0].instante").value("2025-01-11T00:00:00Z"))
            .andExpect(jsonPath("$.pontos[0].valor").value("10"));
    }

    @Test
    void criacaoEdicaoEExclusaoRetroativasDevemInvalidarAPartirDoDiaAfetado() throws Exception {
        registrar(usuario, "BTC", TipoTransacao.COMPRA, "1", "100", "0", "2026-11-25T10:00:00");
        Map<String, String> precos = new java.util.HashMap<>();
        for (LocalDate dia = LocalDate.parse("2026-11-25"); dia.isBefore(LocalDate.parse("2026-12-03")); dia = dia.plusDays(1)) {
            precos.put(dia.toString(), "200");
        }
        precos("BTC", precos);
        evolucao("30D", "USD").andExpect(status().isOk());
        assertThat(datasGravadas()).hasSize(8);

        // venda retroativa em 28/11: do dia 28 em diante sai do cache
        String criada = mockMvc.perform(autenticado(post("/api/v1/transacoes"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"ticker": "BTC", "tipo": "VENDA", "quantidade": "0.5", "precoUnitario": "150",
                     "data": "2026-11-28T10:00:00Z"}
                    """))
            .andExpect(status().isCreated())
            .andReturn().getResponse().getContentAsString();
        Number id = JsonPath.read(criada, "$.id");
        assertThat(datasGravadas()).containsExactly("2026-11-25", "2026-11-26", "2026-11-27");

        // recalculada com a venda
        evolucao("30D", "USD")
            .andExpect(jsonPath("$.pontos[2].valor").value("200"))
            .andExpect(jsonPath("$.pontos[3].valor").value("100"));
        assertThat(datasGravadas()).hasSize(8);

        // a venda vai para 30/11: vale o dia antigo (28/11), o mais antigo dos dois
        mockMvc.perform(autenticado(put("/api/v1/transacoes/" + id))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"ticker": "BTC", "tipo": "VENDA", "quantidade": "0.5", "precoUnitario": "150",
                     "data": "2026-11-30T10:00:00Z"}
                    """))
            .andExpect(status().isOk());
        assertThat(datasGravadas()).containsExactly("2026-11-25", "2026-11-26", "2026-11-27");

        evolucao("30D", "USD")
            .andExpect(jsonPath("$.pontos[3].valor").value("200"))
            .andExpect(jsonPath("$.pontos[5].valor").value("100"));

        // exclusão: do dia da venda (30/11) em diante
        mockMvc.perform(autenticado(delete("/api/v1/transacoes/" + id)))
            .andExpect(status().isNoContent());
        assertThat(datasGravadas())
            .containsExactly("2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29");

        evolucao("30D", "USD")
            .andExpect(jsonPath("$.pontos[5].valor").value("200"));
    }

    @Test
    void cadaUsuarioDeveVerSoAPropriaSerie() throws Exception {
        Usuario outro = usuarioRepository.saveAndFlush(new Usuario("outro.evolucao", "hash"));
        registrar(outro, "USDT", TipoTransacao.COMPRA, "500", "1", "0", "2026-11-30T10:00:00");
        snapshotRepository.saveAndFlush(new SnapshotPatrimonio(
            outro.getId(), LocalDate.parse("2026-12-01"),
            new BigDecimal("500"), new BigDecimal("500"), BigDecimal.ZERO, BigDecimal.ZERO
        ));

        // sem transações, não há pontos
        evolucao("TUDO", "USD")
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.pontos", hasSize(0)));

        registrar(usuario, "USDT", TipoTransacao.COMPRA, "7", "1", "0", "2026-12-01T10:00:00");
        evolucao("TUDO", "USD")
            .andExpect(jsonPath("$.pontos", hasSize(3)))
            .andExpect(jsonPath("$.pontos[0].valor").value("7"));
    }

    // ---------------------------------------------------------------- horas

    @Test
    void vinteQuatroHorasDeveUsarAsVelasDe1hEOSaldoDeCadaHora() throws Exception {
        registrar(usuario, "BTC", TipoTransacao.COMPRA, "1", "100", "0", "2026-12-01T10:00:00");
        // compra no meio da janela: conta a partir do fechamento das 11h
        registrar(usuario, "BTC", TipoTransacao.COMPRA, "1", "200", "0", "2026-12-03T10:30:00");
        // sem a vela das 05h (fecha às 06h): o ponto das 06h fica estimado
        velasDe1h("BTC", Instant.parse("2026-12-03T05:00:00Z"));
        cotar("BTC", "3000");

        evolucao("24H", "USD")
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.pontos", hasSize(25)))
            // de 16h de ontem até 15h de hoje, de hora em hora
            .andExpect(jsonPath("$.pontos[0].instante").value("2026-12-02T16:00:00Z"))
            .andExpect(jsonPath("$.pontos[0].valor").value(fechamentoDaHora("2026-12-02T16:00:00Z")))
            .andExpect(jsonPath("$.pontos[0].custo").value("100"))
            // 06h: sem vela, pelo preço da última transação até ali (100)
            .andExpect(jsonPath("$.pontos[14].instante").value("2026-12-03T06:00:00Z"))
            .andExpect(jsonPath("$.pontos[14].valor").value("100"))
            .andExpect(jsonPath("$.pontos[14].estimado").value(true))
            // 10h: a compra das 10h30 ainda não conta
            .andExpect(jsonPath("$.pontos[18].instante").value("2026-12-03T10:00:00Z"))
            .andExpect(jsonPath("$.pontos[18].custo").value("100"))
            // 11h: 2 BTC
            .andExpect(jsonPath("$.pontos[19].instante").value("2026-12-03T11:00:00Z"))
            .andExpect(jsonPath("$.pontos[19].valor").value(dobro(fechamentoDaHora("2026-12-03T11:00:00Z"))))
            .andExpect(jsonPath("$.pontos[19].custo").value("300"))
            .andExpect(jsonPath("$.pontos[23].instante").value("2026-12-03T15:00:00Z"))
            .andExpect(jsonPath("$.pontos[24].instante").value("2026-12-03T15:30:00Z"))
            .andExpect(jsonPath("$.pontos[24].valor").value("6000"));

        // nada é gravado nos períodos por hora
        assertThat(snapshotRepository.count()).isZero();
    }

    @Test
    void seteDiasSemVelasDevemSerEstimadosENuncaZero() throws Exception {
        registrar(usuario, "BTC", TipoTransacao.COMPRA, "1", "100", "0", "2026-11-01T10:00:00");
        when(velasService.buscar(anyString(), eq(IntervaloDeVela.UMA_HORA), anyInt()))
            .thenThrow(new ServicoCotacaoIndisponivelException());

        String json = evolucao("7D", "USD")
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.pontos", hasSize(169)))
            .andReturn().getResponse().getContentAsString();

        List<String> valores = JsonPath.read(json, "$.pontos[*].valor");
        List<Boolean> estimados = JsonPath.read(json, "$.pontos[*].estimado");
        assertThat(valores).containsOnly("100");
        assertThat(estimados).containsOnly(true);
    }

    // ---------------------------------------------------------------- BRL

    @Test
    void emReaisCadaPontoDeveUsarAPtaxDaDataDeleEmBrasilia() throws Exception {
        // sexta, 27/11
        registrar(usuario, "USDT", TipoTransacao.COMPRA, "100", "1", "0", "2026-11-27T10:00:00");
        ptax("2026-11-26", "5.0");
        ptax("2026-11-27", "5.5");
        ptax("2026-11-30", "6.0");
        ptax("2026-12-02", "6.2");
        ptax("2026-12-03", "6.3");

        evolucao("30D", "BRL")
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.moeda").value("BRL"))
            // fim de 27/11 UTC = 21h de 27/11 em Brasília: PTAX de 27/11
            .andExpect(jsonPath("$.pontos[0].instante").value("2026-11-28T00:00:00Z"))
            .andExpect(jsonPath("$.pontos[0].valor").value("550"))
            .andExpect(jsonPath("$.pontos[0].custo").value("550"))
            // sábado e domingo: a PTAX de sexta
            .andExpect(jsonPath("$.pontos[1].valor").value("550"))
            .andExpect(jsonPath("$.pontos[2].valor").value("550"))
            .andExpect(jsonPath("$.pontos[3].valor").value("600"))
            // 01/12 sem boletim: a de 30/11
            .andExpect(jsonPath("$.pontos[4].valor").value("600"))
            .andExpect(jsonPath("$.pontos[5].valor").value("620"))
            // agora (12h30 em Brasília): a de hoje
            .andExpect(jsonPath("$.pontos[6].valor").value("630"));
    }

    @Test
    void emReaisSemPtaxDeveResponder503() throws Exception {
        registrar(usuario, "USDT", TipoTransacao.COMPRA, "100", "1", "0", "2026-11-27T10:00:00");

        evolucao("30D", "BRL")
            .andExpect(status().isServiceUnavailable())
            .andExpect(jsonPath("$.requestId").exists());
    }

    @Test
    void periodoOuMoedaInvalidosDevemResponder400() throws Exception {
        evolucao("2D", "USD").andExpect(status().isBadRequest());
        evolucao("30D", "EUR").andExpect(status().isBadRequest());
        evolucao("30d", "USD").andExpect(status().isBadRequest());
    }

    @Test
    void semTokenDeveResponder401() throws Exception {
        mockMvc.perform(get("/api/v1/carteira/evolucao"))
            .andExpect(status().isUnauthorized());
    }

    // ---------------------------------------------------------------- apoio

    private ResultActions evolucao(String periodo, String moeda) throws Exception {
        return mockMvc.perform(autenticado(get("/api/v1/carteira/evolucao"))
            .param("periodo", periodo)
            .param("moeda", moeda));
    }

    private MockHttpServletRequestBuilder autenticado(MockHttpServletRequestBuilder requisicao) {
        return requisicao.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }

    private void registrar(
        Usuario dono,
        String ticker,
        TipoTransacao tipo,
        String quantidade,
        String preco,
        String taxa,
        String dataUtc
    ) {
        Transacao transacao = new Transacao(ticker, new BigDecimal(quantidade), new BigDecimal(preco), tipo);
        transacao.setTaxa(new BigDecimal(taxa));
        transacao.setData(LocalDateTime.parse(dataUtc));
        transacao.setUsuario(dono);
        transacaoRepository.saveAndFlush(transacao);
    }

    private void precos(String ticker, Map<String, String> fechamentos) {
        fechamentos.forEach((dia, fechamento) -> precoDiarioRepository.saveAndFlush(
            new PrecoDiario(ticker, LocalDate.parse(dia), new BigDecimal(fechamento))
        ));
    }

    private void ptax(String dia, String venda) {
        cambioPtaxRepository.saveAndFlush(new CambioPtax(
            LocalDate.parse(dia),
            new BigDecimal(venda),
            new BigDecimal(venda),
            LocalDate.parse(dia).atTime(16, 0)
        ));
    }

    private void cotar(String ticker, String preco) {
        when(cotacaoService.buscarCotacoes(any())).thenReturn(new ResultadoCotacoes(
            Map.of(ticker, new CotacaoMercado(ticker, new BigDecimal(preco), BigDecimal.ZERO, AGORA, false)),
            Set.of()
        ));
    }

    // as velas de 1h das últimas 48 horas, com o fechamento de fechamentoDaHora, sem a
    // vela aberta no instante pedido
    private void velasDe1h(String ticker, Instant semVelaAbertaEm) {
        List<Vela> velas = new ArrayList<>();
        Instant abertura = AGORA.truncatedTo(java.time.temporal.ChronoUnit.HOURS).minus(Duration.ofHours(48));
        while (!abertura.isAfter(AGORA)) {
            if (!abertura.equals(semVelaAbertaEm)) {
                BigDecimal fechamento = new BigDecimal(fechamentoDaHora(abertura.plus(Duration.ofHours(1)).toString()));
                velas.add(new Vela(
                    abertura, fechamento, fechamento, fechamento, fechamento, BigDecimal.ONE,
                    abertura.plus(Duration.ofHours(1)).minusMillis(1)
                ));
            }
            abertura = abertura.plus(Duration.ofHours(1));
        }
        when(velasService.buscar(eq(ticker), eq(IntervaloDeVela.UMA_HORA), anyInt()))
            .thenReturn(new VelasDoAtivo(ticker, IntervaloDeVela.UMA_HORA, velas, AGORA, false));
    }

    // um fechamento diferente para cada hora: 1000 + horas desde 01/12 00h
    private static String fechamentoDaHora(String fechamentoUtc) {
        long horas = Duration.between(Instant.parse("2026-12-01T00:00:00Z"), Instant.parse(fechamentoUtc)).toHours();
        return String.valueOf(1000 + horas);
    }

    private static String dobro(String valor) {
        return new BigDecimal(valor).multiply(BigDecimal.TWO).toPlainString();
    }

    private List<String> datasGravadas() {
        return snapshotRepository.doUsuarioEntre(usuario.getId(), LocalDate.of(2000, 1, 1), LocalDate.of(2100, 1, 1)).stream()
            .map(snapshot -> snapshot.getData().toString())
            .toList();
    }
}
