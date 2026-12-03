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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.Set;

import static org.hamcrest.Matchers.hasSize;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Detalhe do ativo e PNL realizado no resumo do {@code /api/v1} (etapa 2.4b). */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AtivoV1HttpTest {

    private static final Instant COTADA_EM = Instant.parse("2026-12-03T15:00:00Z");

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

    @BeforeEach
    void preparar() {
        transacaoRepository.deleteAll();
        usuarioRepository.deleteAll();

        usuario = usuarioRepository.saveAndFlush(new Usuario("usuario.ativo", "hash"));
        outroUsuario = usuarioRepository.saveAndFlush(new Usuario("outro.ativo", "hash"));
        token = tokenService.gerarToken(usuario);
    }

    @Test
    void detalheDeveTrazerPosicaoPnlEstatisticasETransacoes() throws Exception {
        registrar(usuario, "BTC", TipoTransacao.COMPRA, "1", "50000", "50", "2026-01-01T10:00:00");
        registrar(usuario, "BTC", TipoTransacao.VENDA, "0.5", "60000", "30", "2026-02-01T10:00:00");
        registrar(usuario, "BTC", TipoTransacao.COMPRA, "0.5", "40000", "0", "2026-03-01T10:00:00");
        // de outro ativo: não entra
        registrar(usuario, "ETH", TipoTransacao.COMPRA, "1", "2000", "0", "2026-01-05T10:00:00");
        cotar("BTC", "70000");

        // custo depois da venda: 25.025; com a recompra: 45.025, saldo 1
        mockMvc.perform(autenticado(get("/api/v1/ativos/bitcoin")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.ticker").value("BTC"))
            .andExpect(jsonPath("$.moeda").value("USDT"))
            .andExpect(jsonPath("$.saldo").value("1"))
            .andExpect(jsonPath("$.custoTotal").value("45025"))
            .andExpect(jsonPath("$.precoMedio").value("45025"))
            .andExpect(jsonPath("$.totalComprado").value("70050"))
            // 29.970 − 25.025
            .andExpect(jsonPath("$.pnlRealizado").value("4945"))
            .andExpect(jsonPath("$.precoAtual").value("70000"))
            .andExpect(jsonPath("$.valorAtual").value("70000"))
            .andExpect(jsonPath("$.pnlNaoRealizado").value("24975"))
            .andExpect(jsonPath("$.pnlTotal").value("29920"))
            .andExpect(jsonPath("$.cotacaoDisponivel").value(true))
            .andExpect(jsonPath("$.quantidadeDeTransacoes").value(3))
            .andExpect(jsonPath("$.primeiraCompraEm").value("2026-01-01T10:00:00Z"))
            .andExpect(jsonPath("$.transacoes", hasSize(3)))
            // da mais nova para a mais antiga
            .andExpect(jsonPath("$.transacoes[0].data").value("2026-03-01T10:00:00Z"))
            .andExpect(jsonPath("$.transacoes[2].taxa").value("50"));
    }

    @Test
    void ativoVendidoPorInteiroDeveTerDetalheComSaldoZero() throws Exception {
        registrar(usuario, "SOL", TipoTransacao.COMPRA, "2", "100", "0", "2026-01-01T10:00:00");
        registrar(usuario, "SOL", TipoTransacao.VENDA, "2", "90", "0", "2026-01-02T10:00:00");
        cotar("SOL", "120");

        mockMvc.perform(autenticado(get("/api/v1/ativos/SOL")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.saldo").value("0"))
            .andExpect(jsonPath("$.custoTotal").value("0"))
            .andExpect(jsonPath("$.pnlRealizado").value("-20"))
            .andExpect(jsonPath("$.pnlNaoRealizado").value("0"))
            .andExpect(jsonPath("$.pnlTotal").value("-20"));
    }

    @Test
    void semCotacaoOsCamposDeMercadoDevemVirNulosENuncaZero() throws Exception {
        registrar(usuario, "BTC", TipoTransacao.COMPRA, "1", "50000", "0", "2026-01-01T10:00:00");
        when(cotacaoService.buscarCotacoes(any())).thenReturn(new ResultadoCotacoes(Map.of(), Set.of("BTC")));

        mockMvc.perform(autenticado(get("/api/v1/ativos/BTC")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.cotacaoDisponivel").value(false))
            .andExpect(jsonPath("$.precoAtual").doesNotExist())
            .andExpect(jsonPath("$.pnlNaoRealizado").doesNotExist())
            .andExpect(jsonPath("$.pnlTotal").doesNotExist())
            .andExpect(jsonPath("$.pnlRealizado").value("0"));
    }

    @Test
    void ativoSemTransacoesOuDeOutroUsuarioDeveResponder404() throws Exception {
        registrar(outroUsuario, "BTC", TipoTransacao.COMPRA, "1", "50000", "0", "2026-01-01T10:00:00");

        mockMvc.perform(autenticado(get("/api/v1/ativos/BTC")))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.title").value("Recurso não encontrado"));
    }

    @Test
    void tickerForaDoFormatoDeveResponder400() throws Exception {
        mockMvc.perform(autenticado(get("/api/v1/ativos/BTC-USD")))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.erros[0].campo").value("ticker"));
        mockMvc.perform(autenticado(get("/api/v1/ativos/" + "A".repeat(21))))
            .andExpect(status().isBadRequest());
    }

    @Test
    void semTokenDeveResponder401() throws Exception {
        mockMvc.perform(get("/api/v1/ativos/BTC"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void resumoDeveTrazerPnlRealizadoTotalEEncerrados() throws Exception {
        registrar(usuario, "BTC", TipoTransacao.COMPRA, "2", "100", "0", "2026-01-01T10:00:00");
        registrar(usuario, "BTC", TipoTransacao.VENDA, "1", "130", "0", "2026-01-02T10:00:00");
        registrar(usuario, "SOL", TipoTransacao.COMPRA, "1", "50", "0", "2026-01-01T10:00:00");
        registrar(usuario, "SOL", TipoTransacao.VENDA, "1", "40", "0", "2026-01-02T10:00:00");
        cotar("BTC", "150");

        mockMvc.perform(autenticado(get("/api/v1/carteira/resumo")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.pnlRealizado").value("20"))
            .andExpect(jsonPath("$.pnlNaoRealizado").value("50"))
            .andExpect(jsonPath("$.pnlTotal").value("70"))
            .andExpect(jsonPath("$.ativos", hasSize(1)))
            .andExpect(jsonPath("$.ativos[0].pnlRealizado").value("30"))
            .andExpect(jsonPath("$.ativos[0].pnlTotal").value("80"))
            .andExpect(jsonPath("$.encerrados", hasSize(1)))
            .andExpect(jsonPath("$.encerrados[0].ticker").value("SOL"))
            .andExpect(jsonPath("$.encerrados[0].pnlRealizado").value("-10"));
    }

    // --- apoio -------------------------------------------------------------------

    private MockHttpServletRequestBuilder autenticado(MockHttpServletRequestBuilder requisicao) {
        return requisicao.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }

    private void cotar(String ticker, String preco) {
        when(cotacaoService.buscarCotacoes(any())).thenReturn(new ResultadoCotacoes(
            Map.of(ticker, new CotacaoMercado(ticker, new BigDecimal(preco), BigDecimal.ZERO, COTADA_EM, false)),
            Set.of()
        ));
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
        transacao.setData(LocalDateTime.parse(dataUtc));
        transacao.setTaxa(new BigDecimal(taxa));
        transacao.setUsuario(dono);
        transacaoRepository.saveAndFlush(transacao);
    }
}
