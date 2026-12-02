package br.com.criptovision.controller.v1;

import br.com.criptovision.cotacao.model.CotacaoMercado;
import br.com.criptovision.cotacao.model.ResultadoCotacoes;
import br.com.criptovision.cotacao.service.CotacaoService;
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
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Contrato do /api/v1 (etapa 2.1): valores em texto decimal, datas com "Z",
 * listagem paginada e as mesmas regras de isolamento e de histórico de /transacoes.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ApiV1HttpTest {

    private static final Instant COTADA_EM = Instant.parse("2026-12-02T15:00:00Z");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private TransacaoRepository transacaoRepository;

    @Autowired
    private TokenService tokenService;

    @MockitoBean
    private CotacaoService cotacaoService;

    private Usuario usuario;
    private Usuario outroUsuario;
    private String token;
    private String tokenDoOutro;

    @BeforeEach
    void preparar() {
        transacaoRepository.deleteAll();
        usuarioRepository.deleteAll();

        usuario = usuarioRepository.saveAndFlush(new Usuario("usuario.v1", "hash"));
        outroUsuario = usuarioRepository.saveAndFlush(new Usuario("outro.v1", "hash"));
        token = tokenService.gerarToken(usuario);
        tokenDoOutro = tokenService.gerarToken(outroUsuario);

        when(cotacaoService.normalizarTicker(anyString()))
            .thenAnswer(invocacao -> invocacao.<String>getArgument(0).trim().toUpperCase());
    }

    // --- resumo e totais ---------------------------------------------------------

    @Test
    void resumoDeveTrazerValoresEmTextoECustoExatoDaPosicao() throws Exception {
        registrar(usuario, "BTC", TipoTransacao.COMPRA, "0.5", "40000", "2026-01-10T12:00:00");
        registrar(usuario, "ETH", TipoTransacao.COMPRA, "2", "1500.25", "2026-01-11T12:00:00");
        when(cotacaoService.buscarCotacoes(any())).thenReturn(new ResultadoCotacoes(
            Map.of("BTC", new CotacaoMercado("BTC", new BigDecimal("50000"), new BigDecimal("2.5"), COTADA_EM, false)),
            Set.of("ETH")
        ));

        String json = mockMvc.perform(autenticado(get("/api/v1/carteira/resumo"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.moeda").value("USDT"))
            .andExpect(jsonPath("$.valorTotal").value("25000"))
            .andExpect(jsonPath("$.pnlNaoRealizado").value("5000"))
            .andExpect(jsonPath("$.variacao24hPercentual").value("2.5"))
            // 25000 − 25000 ÷ 1,025 (12 casas)
            .andExpect(jsonPath("$.variacao24hValor").value("609.756097560976"))
            .andExpect(jsonPath("$.cotacoesAtualizadasEm").value("2026-12-02T15:00:00Z"))
            .andExpect(jsonPath("$.cotacoesParciais").value(true))
            .andExpect(jsonPath("$.ativosSemCotacao[0]").value("ETH"))
            .andExpect(jsonPath("$.ativos", hasSize(2)))
            .andReturn().getResponse().getContentAsString();

        Map<String, Object> btc = posicao(json, "BTC");
        assertThat(btc)
            .containsEntry("saldo", "0.5")
            .containsEntry("custoTotal", "20000")
            .containsEntry("precoMedio", "40000")
            .containsEntry("precoAtual", "50000")
            .containsEntry("valorAtual", "25000")
            .containsEntry("pnlNaoRealizado", "5000")
            .containsEntry("pnlPercentual", "25")
            .containsEntry("variacao24hPercentual", "2.5")
            .containsEntry("cotacaoDisponivel", true)
            .containsEntry("cotacaoAtualizadaEm", "2026-12-02T15:00:00Z");

        // sem cotação: os campos de mercado vêm nulos, nunca zero; o custo continua
        Map<String, Object> eth = posicao(json, "ETH");
        assertThat(eth)
            .containsEntry("custoTotal", "3000.5")
            .containsEntry("precoMedio", "1500.25")
            .containsEntry("cotacaoDisponivel", false)
            .containsEntry("precoAtual", null)
            .containsEntry("valorAtual", null)
            .containsEntry("pnlNaoRealizado", null);
    }

    @Test
    void totaisDevemVirEmTextoEZeroSemNotacaoCientifica() throws Exception {
        mockMvc.perform(autenticado(get("/api/v1/carteira/totais"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.custoDasPosicoes").value("0"))
            .andExpect(jsonPath("$.totalAportado").value("0"))
            .andExpect(jsonPath("$.totalRecebidoEmVendas").value("0"))
            .andExpect(jsonPath("$.moeda").value("USDT"));

        registrar(usuario, "BTC", TipoTransacao.COMPRA, "0.00000001", "50000", "2026-01-10T12:00:00");

        mockMvc.perform(autenticado(get("/api/v1/carteira/totais"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.custoDasPosicoes").value("0.0005"))
            .andExpect(jsonPath("$.totalAportado").value("0.0005"));
    }

    @Test
    void semTokenDeveResponder401() throws Exception {
        mockMvc.perform(get("/api/v1/carteira/resumo")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/transacoes")).andExpect(status().isUnauthorized());
    }

    // --- listagem ----------------------------------------------------------------

    @Test
    void listagemDeveVirDaMaisNovaParaAMaisAntigaEmPaginas() throws Exception {
        long primeira = registrar(usuario, "BTC", TipoTransacao.COMPRA, "1", "30000", "2026-01-01T10:00:00");
        long segunda = registrar(usuario, "ETH", TipoTransacao.COMPRA, "2", "2000", "2026-02-01T10:00:00");
        long terceira = registrar(usuario, "BTC", TipoTransacao.VENDA, "0.5", "40000", "2026-03-01T10:00:00");
        // mesma data da terceira: o id desempata
        long quarta = registrar(usuario, "SOL", TipoTransacao.COMPRA, "10", "100", "2026-03-01T10:00:00");
        registrar(outroUsuario, "BTC", TipoTransacao.COMPRA, "5", "1000", "2026-04-01T10:00:00");

        mockMvc.perform(autenticado(get("/api/v1/transacoes").param("tamanho", "3"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.pagina").value(0))
            .andExpect(jsonPath("$.tamanho").value(3))
            .andExpect(jsonPath("$.totalItens").value(4))
            .andExpect(jsonPath("$.totalPaginas").value(2))
            .andExpect(jsonPath("$.itens[0].id").value(quarta))
            .andExpect(jsonPath("$.itens[1].id").value(terceira))
            .andExpect(jsonPath("$.itens[2].id").value(segunda))
            .andExpect(jsonPath("$.itens[1].tipo").value("VENDA"))
            .andExpect(jsonPath("$.itens[1].quantidade").value("0.5"))
            .andExpect(jsonPath("$.itens[1].precoUnitario").value("40000"))
            .andExpect(jsonPath("$.itens[1].valorTotal").value("20000"))
            .andExpect(jsonPath("$.itens[1].data").value("2026-03-01T10:00:00Z"))
            .andExpect(jsonPath("$.itens[1].usuario").doesNotExist());

        mockMvc.perform(autenticado(get("/api/v1/transacoes")
                .param("tamanho", "3").param("pagina", "1"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.itens", hasSize(1)))
            .andExpect(jsonPath("$.itens[0].id").value(primeira));
    }

    @Test
    void listagemDeveFiltrarPorTickerTipoEPeriodo() throws Exception {
        registrar(usuario, "BTC", TipoTransacao.COMPRA, "1", "30000", "2026-01-01T10:00:00");
        long vendaDeFevereiro = registrar(usuario, "BTC", TipoTransacao.VENDA, "0.1", "35000", "2026-02-10T10:00:00");
        registrar(usuario, "BTC", TipoTransacao.VENDA, "0.1", "36000", "2026-03-10T10:00:00");
        registrar(usuario, "ETH", TipoTransacao.COMPRA, "1", "2000", "2026-02-15T10:00:00");

        // "bitcoin" passa pela mesma normalização do cadastro; "de" é inclusivo e
        // "ate", exclusivo, com o fuso de quem pergunta
        mockMvc.perform(autenticado(get("/api/v1/transacoes")
                .param("ticker", "bitcoin")
                .param("tipo", "VENDA")
                .param("de", "2026-02-01T00:00:00-03:00")
                .param("ate", "2026-03-01T00:00:00-03:00"), token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalItens").value(1))
            .andExpect(jsonPath("$.itens[0].id").value(vendaDeFevereiro));

        mockMvc.perform(autenticado(get("/api/v1/transacoes").param("ticker", "ETH"), token))
            .andExpect(jsonPath("$.totalItens").value(1));
    }

    @Test
    void parametrosInvalidosDaListagemDevemResponder400() throws Exception {
        mockMvc.perform(autenticado(get("/api/v1/transacoes").param("tamanho", "101"), token))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.requestId").exists());
        mockMvc.perform(autenticado(get("/api/v1/transacoes").param("tamanho", "0"), token))
            .andExpect(status().isBadRequest());
        mockMvc.perform(autenticado(get("/api/v1/transacoes").param("pagina", "-1"), token))
            .andExpect(status().isBadRequest());
        mockMvc.perform(autenticado(get("/api/v1/transacoes").param("tipo", "TROCA"), token))
            .andExpect(status().isBadRequest());
        mockMvc.perform(autenticado(get("/api/v1/transacoes").param("de", "ontem"), token))
            .andExpect(status().isBadRequest());
    }

    // --- cadastro, alteração e exclusão -----------------------------------------

    @Test
    void cadastroDeveAceitarValoresEmTextoEResponderComLocation() throws Exception {
        String json = mockMvc.perform(autenticado(post("/api/v1/transacoes"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"ticker": " btc ", "tipo": "COMPRA", "quantidade": "0.015",
                     "precoUnitario": "64000.50", "data": "2026-03-10T14:00:00-03:00"}
                    """))
            .andExpect(status().isCreated())
            .andExpect(header().string(HttpHeaders.LOCATION, containsString("/api/v1/transacoes/")))
            .andExpect(jsonPath("$.ticker").value("BTC"))
            .andExpect(jsonPath("$.quantidade").value("0.015"))
            .andExpect(jsonPath("$.precoUnitario").value("64000.5"))
            .andExpect(jsonPath("$.valorTotal").value("960.0075"))
            .andExpect(jsonPath("$.data").value("2026-03-10T17:00:00Z"))
            .andReturn().getResponse().getContentAsString();

        long id = ((Number) JsonPath.read(json, "$.id")).longValue();
        Transacao salva = transacaoRepository.findById(id).orElseThrow();
        assertThat(salva.getQuantidade()).isEqualByComparingTo("0.015");
        assertThat(salva.getPrecoUnitario()).isEqualByComparingTo("64000.50");
        assertThat(salva.getUsuario().getId()).isEqualTo(usuario.getId());
    }

    @Test
    void cadastroDeveRecusarNumeroJsonNoLugarDoTexto() throws Exception {
        mockMvc.perform(autenticado(post("/api/v1/transacoes"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"ticker": "BTC", "tipo": "COMPRA", "quantidade": 0.015, "precoUnitario": "64000"}
                    """))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.detail").value(containsString("como texto")));

        assertThat(transacaoRepository.count()).isZero();
    }

    @Test
    void cadastroDeveRecusarTextoForaDoFormatoDecimal() throws Exception {
        for (String invalido : List.of("1e5", "1.000,50", "+5", "abc", "")) {
            mockMvc.perform(autenticado(post("/api/v1/transacoes"), token)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""
                        {"ticker": "BTC", "tipo": "COMPRA", "quantidade": "%s", "precoUnitario": "64000"}
                        """.formatted(invalido)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("Valor decimal inválido")));
        }

        assertThat(transacaoRepository.count()).isZero();
    }

    @Test
    void cadastroDeveAplicarAsMesmasValidacoesDeHoje() throws Exception {
        mockMvc.perform(autenticado(post("/api/v1/transacoes"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"ticker": "BTC", "tipo": "COMPRA", "quantidade": "-1", "precoUnitario": "64000"}
                    """))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.erros[0].campo").value("quantidade"));

        // venda sem saldo na data: 400, como em /transacoes
        mockMvc.perform(autenticado(post("/api/v1/transacoes"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"ticker": "BTC", "tipo": "VENDA", "quantidade": "1", "precoUnitario": "64000"}
                    """))
            .andExpect(status().isBadRequest());
    }

    @Test
    void alteracaoDeveDevolverATransacaoAtualizada() throws Exception {
        long id = registrar(usuario, "BTC", TipoTransacao.COMPRA, "1", "30000", "2026-01-01T10:00:00");

        mockMvc.perform(autenticado(put("/api/v1/transacoes/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"ticker": "BTC", "tipo": "COMPRA", "quantidade": "2", "precoUnitario": "31000"}
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(id))
            .andExpect(jsonPath("$.quantidade").value("2"))
            // sem data, mantém a que tinha
            .andExpect(jsonPath("$.data").value("2026-01-01T10:00:00Z"));
    }

    @Test
    void exclusaoQueDeixariaUmaVendaSemSaldoDeveResponder409() throws Exception {
        long compra = registrar(usuario, "BTC", TipoTransacao.COMPRA, "1", "30000", "2026-01-01T10:00:00");
        registrar(usuario, "BTC", TipoTransacao.VENDA, "1", "35000", "2026-02-01T10:00:00");

        mockMvc.perform(autenticado(delete("/api/v1/transacoes/" + compra), token))
            .andExpect(status().isConflict());

        assertThat(transacaoRepository.existsById(compra)).isTrue();
    }

    @Test
    void exclusaoDeveResponder204() throws Exception {
        long id = registrar(usuario, "BTC", TipoTransacao.COMPRA, "1", "30000", "2026-01-01T10:00:00");

        mockMvc.perform(autenticado(delete("/api/v1/transacoes/" + id), token))
            .andExpect(status().isNoContent());

        assertThat(transacaoRepository.existsById(id)).isFalse();
    }

    @Test
    void transacaoDeOutroUsuarioDeveResponder404EmTodasAsOperacoes() throws Exception {
        long id = registrar(outroUsuario, "BTC", TipoTransacao.COMPRA, "1", "30000", "2026-01-01T10:00:00");

        mockMvc.perform(autenticado(get("/api/v1/transacoes/" + id), token))
            .andExpect(status().isNotFound());
        mockMvc.perform(autenticado(put("/api/v1/transacoes/" + id), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"ticker": "BTC", "tipo": "COMPRA", "quantidade": "9", "precoUnitario": "1"}
                    """))
            .andExpect(status().isNotFound());
        mockMvc.perform(autenticado(delete("/api/v1/transacoes/" + id), token))
            .andExpect(status().isNotFound());

        // o dono continua vendo a transação intacta
        mockMvc.perform(autenticado(get("/api/v1/transacoes/" + id), tokenDoOutro))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.quantidade").value("1"))
            .andExpect(jsonPath("$.usuario").doesNotExist());
    }

    // --- apoio -------------------------------------------------------------------

    private static MockHttpServletRequestBuilder autenticado(
        MockHttpServletRequestBuilder requisicao,
        String token
    ) {
        return requisicao.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }

    private long registrar(
        Usuario dono,
        String ticker,
        TipoTransacao tipo,
        String quantidade,
        String preco,
        String dataUtc
    ) {
        Transacao transacao = new Transacao(ticker, new BigDecimal(quantidade), new BigDecimal(preco), tipo);
        transacao.setData(LocalDateTime.parse(dataUtc));
        transacao.setUsuario(dono);
        return transacaoRepository.saveAndFlush(transacao).getId();
    }

    private static Map<String, Object> posicao(String json, String ticker) {
        List<Map<String, Object>> encontradas =
            JsonPath.read(json, "$.ativos[?(@.ticker == '" + ticker + "')]");
        assertThat(encontradas).hasSize(1);
        return encontradas.getFirst();
    }
}
