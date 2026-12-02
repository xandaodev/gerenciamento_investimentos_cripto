package br.com.criptovision.security;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Sem CORS_ALLOWED_ORIGINS, a API aceita só o frontend local do Vite.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CorsOrigensPadraoHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void devePermitirPreflightDoFrontendLocal() throws Exception {
        mockMvc.perform(options("/transacoes")
                .header(HttpHeaders.ORIGIN, "http://localhost:5173")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST"))
            .andExpect(status().isOk())
            .andExpect(header().string(
                HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN,
                "http://localhost:5173"
            ))
            // sem credenciais: outro site nunca lê, com o cookie da sessão, uma resposta
            .andExpect(header().doesNotExist(
                HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS
            ));
    }

    @Test
    void renovacaoDaSessaoNaoDeveAceitarCredenciaisDeOutraOrigem() throws Exception {
        mockMvc.perform(options("/api/v1/sessao/renovacao")
                .header(HttpHeaders.ORIGIN, "http://localhost:5173")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "x-criptovision-sessao"))
            .andExpect(status().isOk())
            .andExpect(header().doesNotExist(
                HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS
            ));
    }

    @Test
    void deveRecusarPreflightDeOrigemNaoConfigurada() throws Exception {
        mockMvc.perform(options("/transacoes")
                .header(HttpHeaders.ORIGIN, "https://site-qualquer.com")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST"))
            .andExpect(status().isForbidden())
            .andExpect(header().doesNotExist(
                HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN
            ));
    }
}
