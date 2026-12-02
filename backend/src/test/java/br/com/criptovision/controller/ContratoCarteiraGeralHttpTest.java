package br.com.criptovision.controller;

import br.com.criptovision.cotacao.model.CotacaoMercado;
import br.com.criptovision.cotacao.model.ResultadoCotacoes;
import br.com.criptovision.cotacao.service.CotacaoService;
import br.com.criptovision.model.TipoTransacao;
import br.com.criptovision.model.Transacao;
import br.com.criptovision.model.Usuario;
import br.com.criptovision.repository.TransacaoRepository;
import br.com.criptovision.repository.UsuarioRepository;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Contrato consumido pelo Carteira Geral, outro projeto do autor, que consulta
 * esta API a cada 10 segundos: {@code POST /auth/login} com o campo
 * {@code token} e {@code GET /carteira/resumo} com {@code valorTotalCarteira},
 * {@code variacao24hCarteira}, {@code cotacoesAtualizadasEm} e
 * {@code cotacoesParciais}.
 *
 * <p>Os valores em dinheiro continuam números no JSON. A mudança para string
 * fica no {@code /api/v1} (decisão A do plano), sem tocar nestes endpoints.
 * Se este teste quebrar, o Carteira Geral quebra junto.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ContratoCarteiraGeralHttpTest {

    private static final String LOGIN = "contrato.carteira.geral";
    private static final String SENHA = "senha-do-contrato-123";
    private static final Instant ATUALIZADA_EM =
        Instant.parse("2026-12-02T15:00:00Z");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private TransacaoRepository transacaoRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @MockitoBean
    private CotacaoService cotacaoService;

    private Usuario usuario;

    @BeforeEach
    void prepararUsuario() {
        transacaoRepository.deleteAll();
        usuarioRepository.deleteAll();
        usuario = usuarioRepository.saveAndFlush(
            new Usuario(LOGIN, passwordEncoder.encode(SENHA))
        );

        when(cotacaoService.normalizarTicker(anyString()))
            .thenAnswer(invocacao ->
                invocacao.<String>getArgument(0).trim().toUpperCase()
            );
    }

    @Test
    void loginDeveDevolverOTokenNoCampoToken() throws Exception {
        String json = login();

        Object token = JsonPath.read(json, "$.token");
        assertThat(token).isInstanceOf(String.class);
        assertThat((String) token).isNotBlank();
    }

    @Test
    void resumoDeveManterNomesETiposDosCamposLidosPeloCarteiraGeral()
        throws Exception {

        registrarCompra("BTC", "0.5", "40000");
        when(cotacaoService.buscarCotacoes(any())).thenReturn(
            new ResultadoCotacoes(
                Map.of("BTC", new CotacaoMercado(
                    "BTC",
                    new BigDecimal("50000"),
                    new BigDecimal("2.5"),
                    ATUALIZADA_EM,
                    false
                )),
                Set.of()
            )
        );

        String json = consultarResumo(JsonPath.read(login(), "$.token"));

        assertThat(JsonPath.<Object>read(json, "$.valorTotalCarteira"))
            .isInstanceOf(Number.class);
        assertThat(numero(json, "$.valorTotalCarteira"))
            .isEqualByComparingTo("25000");

        assertThat(JsonPath.<Object>read(json, "$.variacao24hCarteira"))
            .isInstanceOf(Number.class);
        assertThat(numero(json, "$.variacao24hCarteira"))
            .isEqualByComparingTo("2.5");

        // ISO 8601 em UTC, que o Carteira Geral converte para data e hora
        Object atualizadaEm = JsonPath.read(json, "$.cotacoesAtualizadasEm");
        assertThat(atualizadaEm).isInstanceOf(String.class);
        assertThat(Instant.parse((String) atualizadaEm)).isEqualTo(ATUALIZADA_EM);

        assertThat(JsonPath.<Object>read(json, "$.cotacoesParciais"))
            .isEqualTo(false);
    }

    @Test
    void resumoDeveSinalizarCotacoesParciaisComoBooleano() throws Exception {
        registrarCompra("BTC", "1", "40000");
        when(cotacaoService.buscarCotacoes(any())).thenReturn(
            new ResultadoCotacoes(Map.of(), Set.of("BTC"))
        );

        String json = consultarResumo(JsonPath.read(login(), "$.token"));

        assertThat(JsonPath.<Object>read(json, "$.cotacoesParciais"))
            .isEqualTo(true);
        assertThat(JsonPath.<Object>read(json, "$.valorTotalCarteira"))
            .isInstanceOf(Number.class);
    }

    private String login() throws Exception {
        return mockMvc.perform(post("/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"login": "%s", "senha": "%s"}
                    """.formatted(LOGIN, SENHA)))
            .andExpect(status().isOk())
            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
            .andReturn().getResponse().getContentAsString();
    }

    private String consultarResumo(String token) throws Exception {
        return mockMvc.perform(get("/carteira/resumo")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
            .andReturn().getResponse().getContentAsString();
    }

    private void registrarCompra(String ticker, String quantidade, String preco) {
        Transacao transacao = new Transacao(
            ticker,
            new BigDecimal(quantidade),
            new BigDecimal(preco),
            TipoTransacao.COMPRA
        );
        transacao.setUsuario(usuario);
        transacaoRepository.saveAndFlush(transacao);
    }

    private static BigDecimal numero(String json, String caminho) {
        Object valor = JsonPath.read(json, caminho);
        assertThat(valor).as(caminho).isNotNull();
        return new BigDecimal(valor.toString());
    }
}
