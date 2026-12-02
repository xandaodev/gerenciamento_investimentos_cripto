package br.com.criptovision.security;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

/**
 * Origens do frontend autorizadas a chamar a API pelo navegador (CORS).
 *
 * <p>Vem de {@code cors.allowed-origins}, alimentada pela variável de ambiente
 * {@code CORS_ALLOWED_ORIGINS} (origens separadas por vírgula). Uma configuração
 * inválida impede a aplicação de subir: uma origem mal escrita nunca casaria com
 * o cabeçalho {@code Origin} do navegador, e o frontend falharia sem explicação.
 */
@ConfigurationProperties(prefix = "cors")
public record CorsProperties(List<String> allowedOrigins) {

    public CorsProperties {
        allowedOrigins = OrigensHttp.normalizar(
            allowedOrigins,
            "de CORS",
            "cors.allowed-origins",
            "CORS_ALLOWED_ORIGINS"
        );
    }
}
