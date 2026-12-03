package br.com.criptovision.controller.v1;

import br.com.criptovision.cotacao.client.VelasClient;
import br.com.criptovision.cotacao.model.CotacaoMercado;
import br.com.criptovision.cotacao.model.IntervaloDeVela;
import br.com.criptovision.cotacao.model.Vela;
import br.com.criptovision.cotacao.service.CotacaoService;
import br.com.criptovision.exception.ServicoCotacaoIndisponivelException;
import br.com.criptovision.exception.TickerInvalidoException;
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
import java.util.List;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Velas e cotação avulsa do {@code /api/v1} (etapa 2.4c). O cliente das velas é falso, e o
 * resto (consulta, circuit breaker e cache) é o real. O cache vive no contexto, então cada
 * teste usa um ticker próprio.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class VelasECotacaoV1HttpTest {

    private static final Instant ABERTA_EM = Instant.parse("2026-12-03T00:00:00Z");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private TransacaoRepository transacaoRepository;

    @Autowired
    private TokenService tokenService;

    @MockitoBean
    private VelasClient velasClient;

    @MockitoBean
    private CotacaoService cotacaoService;

    private String token;

    @BeforeEach
    void preparar() {
        transacaoRepository.deleteAll();
        usuarioRepository.deleteAll();
        Usuario usuario = usuarioRepository.saveAndFlush(new Usuario("usuario.velas", "hash"));
        token = tokenService.gerarToken(usuario);
    }

    @Test
    void velasDevemVirEmTextoComOsPadroesDeIntervaloELimite() throws Exception {
        when(velasClient.buscarVelas(eq("BTC"), eq(IntervaloDeVela.UM_DIA), isNull(), eq(500)))
            .thenReturn(List.of(vela("91000", "93500.5", "90100.01", "92950.1", "15234.12345")));

        // sem a carteira ter BTC: as velas são dado de mercado
        mockMvc.perform(autenticado(get("/api/v1/ativos/bitcoin/velas")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.ticker").value("BTC"))
            .andExpect(jsonPath("$.moeda").value("USDT"))
            .andExpect(jsonPath("$.intervalo").value("1d"))
            .andExpect(jsonPath("$.desatualizadas").value(false))
            .andExpect(jsonPath("$.velas", hasSize(1)))
            .andExpect(jsonPath("$.velas[0].abertaEm").value("2026-12-03T00:00:00Z"))
            .andExpect(jsonPath("$.velas[0].abertura").value("91000"))
            .andExpect(jsonPath("$.velas[0].maxima").value("93500.5"))
            .andExpect(jsonPath("$.velas[0].minima").value("90100.01"))
            .andExpect(jsonPath("$.velas[0].fechamento").value("92950.1"))
            .andExpect(jsonPath("$.velas[0].volume").value("15234.12345"));
    }

    @Test
    void intervaloELimiteDevemSerRespeitados() throws Exception {
        when(velasClient.buscarVelas(eq("ETH"), eq(IntervaloDeVela.UM_MES), isNull(), eq(500)))
            .thenReturn(List.of(
                vela("1", "1", "1", "1", "1"),
                vela("2", "2", "2", "2", "2"),
                vela("3", "3", "3", "3", "3")
            ));

        mockMvc.perform(autenticado(get("/api/v1/ativos/ETH/velas").param("intervalo", "1M").param("limite", "2")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.intervalo").value("1M"))
            .andExpect(jsonPath("$.velas", hasSize(2)))
            .andExpect(jsonPath("$.velas[0].fechamento").value("2"))
            .andExpect(jsonPath("$.velas[1].fechamento").value("3"));
    }

    @Test
    void parametrosInvalidosDevemResponder400SemChamarABinance() throws Exception {
        mockMvc.perform(autenticado(get("/api/v1/ativos/BTC/velas").param("intervalo", "1m")))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.erros[0].campo").value("intervalo"));
        mockMvc.perform(autenticado(get("/api/v1/ativos/BTC/velas").param("limite", "501")))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.erros[0].campo").value("limite"));
        mockMvc.perform(autenticado(get("/api/v1/ativos/BTC/velas").param("limite", "0")))
            .andExpect(status().isBadRequest());
        mockMvc.perform(autenticado(get("/api/v1/ativos/BTC-USD/velas")))
            .andExpect(status().isBadRequest());

        verify(velasClient, never()).buscarVelas(any(), any(), any(), anyInt());
    }

    @Test
    void usdtDeveResponder400ComMensagemClara() throws Exception {
        mockMvc.perform(autenticado(get("/api/v1/ativos/USDT/velas")))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.detail").value(containsString("vale sempre 1")));

        verify(velasClient, never()).buscarVelas(any(), any(), any(), anyInt());
    }

    @Test
    void parQueABinanceNaoTemDeveResponder400() throws Exception {
        when(velasClient.buscarVelas(eq("NAOEXISTE"), any(), any(), anyInt()))
            .thenThrow(new TickerInvalidoException("NAOEXISTE"));

        mockMvc.perform(autenticado(get("/api/v1/ativos/NAOEXISTE/velas")))
            .andExpect(status().isBadRequest());
    }

    @Test
    void binanceForaDoArSemConsultaAnteriorDeveResponder503() throws Exception {
        when(velasClient.buscarVelas(eq("ADA"), any(), any(), anyInt()))
            .thenThrow(new ServicoCotacaoIndisponivelException());

        mockMvc.perform(autenticado(get("/api/v1/ativos/ADA/velas")))
            .andExpect(status().isServiceUnavailable());
    }

    @Test
    void cotacaoAvulsaDeveVirEmTexto() throws Exception {
        when(cotacaoService.buscarCotacao("pepe")).thenReturn(new CotacaoMercado(
            "PEPE",
            new BigDecimal("0.00000712"),
            new BigDecimal("-3.5"),
            Instant.parse("2026-12-03T15:00:00Z"),
            false
        ));

        mockMvc.perform(autenticado(get("/api/v1/cotacoes/pepe")))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.ticker").value("PEPE"))
            .andExpect(jsonPath("$.moeda").value("USDT"))
            .andExpect(jsonPath("$.preco").value("0.00000712"))
            .andExpect(jsonPath("$.variacao24hPercentual").value("-3.5"))
            .andExpect(jsonPath("$.atualizadaEm").value("2026-12-03T15:00:00Z"))
            .andExpect(jsonPath("$.desatualizada").value(false));
    }

    @Test
    void cotacaoDeTickerInvalidoOuComABinanceForaDeveResponder400Ou503() throws Exception {
        when(cotacaoService.buscarCotacao("NAOEXISTE")).thenThrow(new TickerInvalidoException("NAOEXISTE"));
        when(cotacaoService.buscarCotacao("BTC")).thenThrow(new ServicoCotacaoIndisponivelException());

        mockMvc.perform(autenticado(get("/api/v1/cotacoes/NAOEXISTE")))
            .andExpect(status().isBadRequest());
        mockMvc.perform(autenticado(get("/api/v1/cotacoes/BTC")))
            .andExpect(status().isServiceUnavailable());
        mockMvc.perform(autenticado(get("/api/v1/cotacoes/B%20TC")))
            .andExpect(status().isBadRequest());
    }

    @Test
    void semTokenDeveResponder401() throws Exception {
        mockMvc.perform(get("/api/v1/ativos/BTC/velas"))
            .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/cotacoes/BTC"))
            .andExpect(status().isUnauthorized());
    }

    private MockHttpServletRequestBuilder autenticado(MockHttpServletRequestBuilder requisicao) {
        return requisicao.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }

    private static Vela vela(String abertura, String maxima, String minima, String fechamento, String volume) {
        return new Vela(
            ABERTA_EM,
            new BigDecimal(abertura),
            new BigDecimal(maxima),
            new BigDecimal(minima),
            new BigDecimal(fechamento),
            new BigDecimal(volume),
            ABERTA_EM.plusSeconds(86_399)
        );
    }
}
