package br.com.criptovision.controller.v1;

import br.com.criptovision.cotacao.service.CotacaoService;
import br.com.criptovision.model.OrigemTransacao;
import br.com.criptovision.model.TipoTransacao;
import br.com.criptovision.model.Transacao;
import br.com.criptovision.model.Usuario;
import br.com.criptovision.repository.TransacaoRepository;
import br.com.criptovision.repository.UsuarioRepository;
import br.com.criptovision.security.TokenService;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Taxa, corretora e origem (etapa 2.4a): só o {@code /api/v1} recebe a taxa e a
 * corretora; o {@code PUT /transacoes/{id}} atual as preserva; a origem é do servidor.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class TaxaTransacaoHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private TransacaoRepository transacaoRepository;

    @Autowired
    private TokenService tokenService;

    @Autowired
    private org.springframework.jdbc.core.JdbcTemplate jdbcTemplate;

    @MockitoBean
    private CotacaoService cotacaoService;

    private Usuario usuario;
    private String token;

    @BeforeEach
    void preparar() {
        transacaoRepository.deleteAll();
        usuarioRepository.deleteAll();

        usuario = usuarioRepository.saveAndFlush(new Usuario("usuario.taxa", "hash"));
        token = tokenService.gerarToken(usuario);

        when(cotacaoService.normalizarTicker(anyString()))
            .thenAnswer(invocacao -> invocacao.<String>getArgument(0).trim().toUpperCase());
    }

    @Test
    void cadastroDeveGravarTaxaCorretoraEOrigemManual() throws Exception {
        String json = mockMvc.perform(autenticado(post("/api/v1/transacoes"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"ticker": "BTC", "tipo": "COMPRA", "quantidade": "0.5", "precoUnitario": "60000",
                     "taxa": "15.000", "corretora": "  Binance  ", "origem": "API"}
                    """))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.valorTotal").value("30000"))
            .andExpect(jsonPath("$.taxa").value("15"))
            .andExpect(jsonPath("$.corretora").value("Binance"))
            // o cliente não escolhe a origem
            .andExpect(jsonPath("$.origem").value("MANUAL"))
            .andReturn().getResponse().getContentAsString();

        Transacao salva = transacaoRepository.findById(((Number) JsonPath.read(json, "$.id")).longValue())
            .orElseThrow();
        assertThat(salva.getTaxa()).isEqualByComparingTo("15");
        assertThat(salva.getCorretora()).isEqualTo("Binance");
        assertThat(salva.getOrigem()).isEqualTo(OrigemTransacao.MANUAL);
        // no banco, o nome do enum, nunca o ordinal
        assertThat(jdbcTemplate.queryForObject(
            "SELECT origem FROM transacoes WHERE id = ?", String.class, salva.getId()
        )).isEqualTo("MANUAL");
    }

    @Test
    void cadastroSemTaxaNemCorretoraDeveGravarZeroESemCorretora() throws Exception {
        mockMvc.perform(autenticado(post("/api/v1/transacoes"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"ticker": "BTC", "tipo": "COMPRA", "quantidade": "1", "precoUnitario": "100",
                     "corretora": "   "}
                    """))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.taxa").value("0"))
            .andExpect(jsonPath("$.corretora").doesNotExist());
    }

    @Test
    void taxaInvalidaDeveResponder400SemGravarNada() throws Exception {
        // negativa
        cadastrar("""
            {"ticker": "BTC", "tipo": "COMPRA", "quantidade": "1", "precoUnitario": "100", "taxa": "-1"}
            """)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.erros[0].campo").value("taxa"));
        // número JSON no lugar do texto
        cadastrar("""
            {"ticker": "BTC", "tipo": "COMPRA", "quantidade": "1", "precoUnitario": "100", "taxa": 1}
            """)
            .andExpect(status().isBadRequest());
        // mais de 18 casas
        cadastrar("""
            {"ticker": "BTC", "tipo": "COMPRA", "quantidade": "1", "precoUnitario": "100",
             "taxa": "0.0000000000000000001"}
            """)
            .andExpect(status().isBadRequest());

        assertThat(transacaoRepository.count()).isZero();
    }

    @Test
    void taxaDaVendaMaiorQueOValorDaVendaDeveResponder400() throws Exception {
        registrar(TipoTransacao.COMPRA, "1", "100", "2026-01-01T10:00:00");

        cadastrar("""
            {"ticker": "BTC", "tipo": "VENDA", "quantidade": "0.5", "precoUnitario": "100", "taxa": "50.01"}
            """)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.detail").value(containsString("maior que o valor da venda")));

        assertThat(transacaoRepository.count()).isEqualTo(1);
    }

    @Test
    void corretoraLongaOuComControleDeveResponder400() throws Exception {
        cadastrar("""
            {"ticker": "BTC", "tipo": "COMPRA", "quantidade": "1", "precoUnitario": "100",
             "corretora": "%s"}
            """.formatted("x".repeat(61)))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.erros[0].campo").value("corretora"));
        cadastrar("""
            {"ticker": "BTC", "tipo": "COMPRA", "quantidade": "1", "precoUnitario": "100",
             "corretora": "Bin\\nance"}
            """)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.erros[0].campo").value("corretora"));
        // DEL (0x7F) também é caractere de controle, como no \p{Cntrl} de antes
        cadastrar("""
            {"ticker": "BTC", "tipo": "COMPRA", "quantidade": "1", "precoUnitario": "100",
             "corretora": "Bin\\u007fance"}
            """)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.erros[0].campo").value("corretora"));
    }

    @Test
    void alteracaoNoV1DeveSubstituirTaxaECorretora() throws Exception {
        long id = registrar(TipoTransacao.COMPRA, "1", "100", "2026-01-01T10:00:00", "2", "Binance");

        mockMvc.perform(autenticado(put("/api/v1/transacoes/" + id))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"ticker": "BTC", "tipo": "COMPRA", "quantidade": "1", "precoUnitario": "100", "taxa": "3"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.taxa").value("3"))
            .andExpect(jsonPath("$.corretora").doesNotExist());

        Transacao salva = transacaoRepository.findById(id).orElseThrow();
        assertThat(salva.getTaxa()).isEqualByComparingTo("3");
        assertThat(salva.getCorretora()).isNull();

        // sem taxa, a taxa vira zero
        mockMvc.perform(autenticado(put("/api/v1/transacoes/" + id))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"ticker": "BTC", "tipo": "COMPRA", "quantidade": "1", "precoUnitario": "100"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.taxa").value("0"));
    }

    @Test
    void alteracaoNoEndpointAtualDevePreservarTaxaECorretora() throws Exception {
        long id = registrar(TipoTransacao.COMPRA, "1", "100", "2026-01-01T10:00:00", "2", "Binance");

        mockMvc.perform(autenticado(put("/transacoes/" + id))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"ticker": "BTC", "tipo": "COMPRA", "quantidade": 2, "precoUnitario": 110, "taxa": 99}
                    """))
            .andExpect(status().isOk())
            // a resposta atual ganha os campos novos, como números
            .andExpect(jsonPath("$.taxa").value(2))
            .andExpect(jsonPath("$.corretora").value("Binance"))
            .andExpect(jsonPath("$.origem").value("MANUAL"));

        Transacao salva = transacaoRepository.findById(id).orElseThrow();
        assertThat(salva.getQuantidade()).isEqualByComparingTo("2");
        assertThat(salva.getTaxa()).isEqualByComparingTo("2");
        assertThat(salva.getCorretora()).isEqualTo("Binance");
    }

    @Test
    void alteracaoNoEndpointAtualQueDeixaATaxaMaiorQueAVendaDeveResponder400() throws Exception {
        registrar(TipoTransacao.COMPRA, "1", "100", "2026-01-01T10:00:00");
        long venda = registrar(TipoTransacao.VENDA, "1", "100", "2026-01-02T10:00:00", "60", null);

        // a venda passa a valer 50, menos que a taxa de 60 que ela preserva
        mockMvc.perform(autenticado(put("/transacoes/" + venda))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"ticker": "BTC", "tipo": "VENDA", "quantidade": 0.5, "precoUnitario": 100}
                    """))
            .andExpect(status().isBadRequest());

        assertThat(transacaoRepository.findById(venda).orElseThrow().getQuantidade()).isEqualByComparingTo("1");
    }

    @Test
    void cadastroNoEndpointAtualDeveIgnorarATaxa() throws Exception {
        mockMvc.perform(autenticado(post("/transacoes"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"ticker": "BTC", "tipo": "COMPRA", "quantidade": 1, "precoUnitario": 100,
                     "taxa": 5, "corretora": "Binance"}
                    """))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.taxa").value(0))
            .andExpect(jsonPath("$.corretora").doesNotExist());
    }

    @Test
    void resumoEOsTotaisDevemConsiderarATaxa() throws Exception {
        registrar(TipoTransacao.COMPRA, "1", "100", "2026-01-01T10:00:00", "1", null);
        registrar(TipoTransacao.VENDA, "0.5", "120", "2026-01-02T10:00:00", "0.6", null);

        mockMvc.perform(autenticado(get("/api/v1/carteira/totais")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalAportado").value("101"))
            .andExpect(jsonPath("$.totalRecebidoEmVendas").value("59.4"))
            .andExpect(jsonPath("$.custoDasPosicoes").value("50.5"));

        mockMvc.perform(autenticado(get("/analise/aportes-por-moeda")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].totalAportado").value(101.0));
    }

    @Test
    void exportacaoDeveTrazerTaxaCorretoraEOrigem() throws Exception {
        registrar(TipoTransacao.COMPRA, "1", "100", "2026-01-01T10:00:00", "1.5", "Mercado Bitcoin");

        mockMvc.perform(autenticado(get("/conta/exportacao")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.transacoes[0].taxa").value(1.5))
            .andExpect(jsonPath("$.transacoes[0].corretora").value("Mercado Bitcoin"))
            .andExpect(jsonPath("$.transacoes[0].origem").value("MANUAL"));
    }

    // --- apoio -------------------------------------------------------------------

    private MockHttpServletRequestBuilder autenticado(MockHttpServletRequestBuilder requisicao) {
        return requisicao.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }

    private org.springframework.test.web.servlet.ResultActions cadastrar(String corpo) throws Exception {
        return mockMvc.perform(autenticado(post("/api/v1/transacoes"))
            .contentType(MediaType.APPLICATION_JSON)
            .content(corpo));
    }

    private long registrar(TipoTransacao tipo, String quantidade, String preco, String dataUtc) {
        return registrar(tipo, quantidade, preco, dataUtc, "0", null);
    }

    private long registrar(
        TipoTransacao tipo,
        String quantidade,
        String preco,
        String dataUtc,
        String taxa,
        String corretora
    ) {
        Transacao transacao = new Transacao("BTC", new BigDecimal(quantidade), new BigDecimal(preco), tipo);
        transacao.setData(LocalDateTime.parse(dataUtc));
        transacao.setTaxa(new BigDecimal(taxa));
        transacao.setCorretora(corretora);
        transacao.setUsuario(usuario);
        return transacaoRepository.saveAndFlush(transacao).getId();
    }
}
