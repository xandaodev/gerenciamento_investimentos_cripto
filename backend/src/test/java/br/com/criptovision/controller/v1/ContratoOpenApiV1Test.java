package br.com.criptovision.controller.v1;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Trava o contrato do {@code /api/v1}: o documento gerado pelo springdoc precisa ser
 * igual ao {@code contratos/openapi-v1.json}, de onde o Orval gera o cliente do
 * frontend. Mudou o contrato de propósito? Regenere o arquivo com
 * {@code ./mvnw test -Dtest=ContratoOpenApiV1Test -Dcontrato.atualizar=true} e o
 * cliente com {@code npm run gerar:api} (em {@code frontend/}), e revise o diff.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ContratoOpenApiV1Test {

    // o Maven roda os testes em backend/; o contrato fica na raiz do monorepo
    static final Path ARQUIVO_DO_CONTRATO = Path.of("..", "contratos", "openapi-v1.json");

    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Autowired
    private MockMvc mockMvc;

    @Test
    void documentoGeradoDeveSerIgualAoContratoVersionado() throws Exception {
        String gerado = formatar(
            mockMvc.perform(get("/v3/api-docs/v1"))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString(StandardCharsets.UTF_8)
        );

        if (Boolean.getBoolean("contrato.atualizar")) {
            Files.createDirectories(ARQUIVO_DO_CONTRATO.getParent());
            Files.writeString(ARQUIVO_DO_CONTRATO, gerado, StandardCharsets.UTF_8);
        }

        assertTrue(
            Files.exists(ARQUIVO_DO_CONTRATO),
            "Falta o " + ARQUIVO_DO_CONTRATO + ". Gere com -Dcontrato.atualizar=true."
        );

        String versionado = Files.readString(ARQUIVO_DO_CONTRATO, StandardCharsets.UTF_8)
            .replace("\r\n", "\n");

        assertEquals(
            versionado,
            gerado,
            "O contrato do /api/v1 mudou e o contratos/openapi-v1.json não foi atualizado. "
                + "Se a mudança foi de propósito, rode este teste com -Dcontrato.atualizar=true, "
                + "depois npm run gerar:api no frontend, e revise o diff."
        );
    }

    // o springdoc já ordena as chaves (springdoc.writer-with-order-by-keys); aqui o
    // documento só ganha indentação e quebras de linha LF, iguais em qualquer sistema
    private static String formatar(String json) {
        return JSON.writerWithDefaultPrettyPrinter()
            .writeValueAsString(JSON.readTree(json))
            .replace("\r\n", "\n") + "\n";
    }
}
