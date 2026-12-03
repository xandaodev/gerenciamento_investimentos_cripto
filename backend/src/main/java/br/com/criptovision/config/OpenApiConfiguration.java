package br.com.criptovision.config;

import io.swagger.v3.oas.annotations.ExternalDocumentation;
import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.info.Contact;
import io.swagger.v3.oas.annotations.info.Info;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.tags.Tag;
import io.swagger.v3.oas.models.servers.Server;
import org.springdoc.core.models.GroupedOpenApi;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;

@Configuration
@OpenAPIDefinition(
    info = @Info(
        title = "CriptoVision API",
        version = "1.0.0",
        description = "API REST para cadastro de usuários, autenticação JWT, "
            + "registro de transações e análise de carteiras de criptomoedas.",
        contact = @Contact(
            name = "Alexandre Vital",
            url = "https://github.com/xandaodev"
        )
    ),
    tags = {
        @Tag(
            name = "Autenticação",
            description = "Cadastro de usuários e emissão de tokens JWT."
        ),
        @Tag(
            name = "Transações",
            description = "Cadastro, consulta, alteração e exclusão de transações."
        ),
        @Tag(
            name = "Carteira",
            description = "Resumo, patrimônio e simulações da carteira autenticada."
        ),
        @Tag(
            name = "Análises",
            description = "Indicadores agregados das transações do usuário autenticado."
        )
    },
    externalDocs = @ExternalDocumentation(
        description = "Código-fonte do CriptoVision",
        url = "https://github.com/xandaodev/gerenciamento_investimentos_cripto"
    )
)
@SecurityScheme(
    name = OpenApiConfiguration.BEARER_AUTH,
    description = "Informe o token JWT retornado por POST /auth/login ou o tokenAcesso "
        + "de POST /api/v1/sessao.",
    type = SecuritySchemeType.HTTP,
    scheme = "bearer",
    bearerFormat = "JWT"
)
public class OpenApiConfiguration {

    public static final String BEARER_AUTH = "bearerAuth";

    /** Prefixo do contrato do frontend novo. */
    public static final String CAMINHOS_V1 = "/api/v1/**";

    /**
     * Contrato do frontend novo ({@code /v3/api-docs/v1}). É dele que sai o
     * {@code contratos/openapi-v1.json}, de onde o Orval gera o cliente TypeScript. O
     * servidor é relativo ("/"): o mesmo documento vale na origem do app, que repassa
     * {@code /api} para a API, e no domínio da API.
     */
    @Bean
    public GroupedOpenApi grupoV1() {
        return GroupedOpenApi.builder()
            .group("v1")
            .displayName("v1 (frontend)")
            .pathsToMatch(CAMINHOS_V1)
            .addOpenApiCustomizer(openApi -> {
                openApi.setServers(
                    List.of(new Server().url("/").description("Mesma origem"))
                );
                openApi.setTags(tagsUsadas(openApi));
            })
            .build();
    }

    // a lista global de tags (@OpenAPIDefinition) descreve os endpoints atuais. No v1
    // ficam só as tags das operações do grupo, com a descrição do controller v1, que o
    // springdoc acrescenta depois das globais
    private static List<io.swagger.v3.oas.models.tags.Tag> tagsUsadas(
        io.swagger.v3.oas.models.OpenAPI openApi
    ) {
        java.util.Set<String> usadas = new java.util.HashSet<>();
        openApi.getPaths().values().forEach(caminho ->
            caminho.readOperations().forEach(operacao -> {
                if (operacao.getTags() != null) {
                    usadas.addAll(operacao.getTags());
                }
            })
        );

        java.util.Map<String, io.swagger.v3.oas.models.tags.Tag> porNome =
            new java.util.TreeMap<>();
        if (openApi.getTags() != null) {
            openApi.getTags().stream()
                .filter(tag -> usadas.contains(tag.getName()))
                .forEach(tag -> porNome.put(tag.getName(), tag));
        }

        return List.copyOf(porNome.values());
    }

    /** Os endpoints de antes do /api/v1, que o Carteira Geral consome ({@code /v3/api-docs/atual}). */
    @Bean
    public GroupedOpenApi grupoAtual() {
        return GroupedOpenApi.builder()
            .group("atual")
            .displayName("atual")
            .pathsToExclude(CAMINHOS_V1)
            .build();
    }

}
