package br.com.criptovision.controller.v1;

import br.com.criptovision.cambio.client.PtaxClient;
import br.com.criptovision.cambio.model.CambioPtax;
import br.com.criptovision.cambio.repository.CambioPtaxRepository;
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

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** {@code GET /api/v1/cambio/usd-brl} (etapa 2.3): lê só o que está gravado. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CambioV1HttpTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private TransacaoRepository transacaoRepository;

    @Autowired
    private CambioPtaxRepository cambioPtaxRepository;

    @Autowired
    private TokenService tokenService;

    // a consulta nunca chama o Banco Central: o cliente só existe para provar isso
    @MockitoBean
    private PtaxClient ptaxClient;

    private String token;

    @BeforeEach
    void preparar() {
        cambioPtaxRepository.deleteAll();
        transacaoRepository.deleteAll();
        usuarioRepository.deleteAll();

        Usuario usuario = usuarioRepository.saveAndFlush(new Usuario("usuario.cambio", "hash"));
        token = tokenService.gerarToken(usuario);
    }

    @Test
    void deveTrazerAUltimaPtaxComValoresEmTextoEAVariacaoSobreOBoletimAnterior() throws Exception {
        gravar(LocalDate.of(2026, 12, 1), "5.5680", "5.5686", "2026-12-01T16:08:23.32688");
        gravar(LocalDate.of(2026, 12, 2), "5.5906", "5.5912", "2026-12-02T16:03:17.77758");

        mockMvc.perform(get("/api/v1/cambio/usd-brl")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data").value("2026-12-02"))
            .andExpect(jsonPath("$.venda").value("5.5912"))
            .andExpect(jsonPath("$.compra").value("5.5906"))
            // (5.5912 − 5.5686) × 100 ÷ 5.5686
            .andExpect(jsonPath("$.variacao").value("0.40584707"))
            .andExpect(jsonPath("$.dataAnterior").value("2026-12-01"))
            .andExpect(jsonPath("$.publicadaEm").value("2026-12-02T16:03:17.777580Z"));

        verifyNoInteractions(ptaxClient);
    }

    @Test
    void comUmBoletimSoAVariacaoEADataAnteriorDevemVirNulas() throws Exception {
        gravar(LocalDate.of(2026, 12, 2), "5.5906", "5.5912", "2026-12-02T16:03:17");

        mockMvc.perform(get("/api/v1/cambio/usd-brl")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.variacao").doesNotExist())
            .andExpect(jsonPath("$.dataAnterior").doesNotExist());
    }

    @Test
    void semNenhumBoletimDeveResponder503EmProblemDetail() throws Exception {
        mockMvc.perform(get("/api/v1/cambio/usd-brl")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
            .andExpect(status().isServiceUnavailable())
            .andExpect(jsonPath("$.title").value("Câmbio indisponível"))
            .andExpect(jsonPath("$.requestId").exists());
    }

    @Test
    void semTokenDeveResponder401() throws Exception {
        mockMvc.perform(get("/api/v1/cambio/usd-brl"))
            .andExpect(status().isUnauthorized());
    }

    private void gravar(LocalDate data, String compra, String venda, String publicadaEmUtc) {
        cambioPtaxRepository.saveAndFlush(new CambioPtax(
            data,
            new BigDecimal(compra),
            new BigDecimal(venda),
            LocalDateTime.parse(publicadaEmUtc)
        ));
    }
}
