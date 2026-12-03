package br.com.criptovision.security;

import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.http.ResponseCookie;

import java.time.Duration;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Validação de {@code sessao.*} na subida e os atributos do cookie da sessão. */
class SessaoPropertiesTest {

    private static final Duration DEZ_MINUTOS = Duration.ofMinutes(10);
    private static final Duration SETE_DIAS = Duration.ofDays(7);
    private static final Duration TRINTA_DIAS = Duration.ofDays(30);

    private final ApplicationContextRunner contexto =
        new ApplicationContextRunner()
            .withUserConfiguration(HabilitarSessaoProperties.class);

    @EnableConfigurationProperties(SessaoProperties.class)
    static class HabilitarSessaoProperties {
    }

    @Test
    void deveLerAsPropriedadesComOCookieSeguroPorPadrao() {
        contexto
            .withPropertyValues(
                "sessao.origens=https://app.criptovision.com.br/, http://localhost:5173",
                "sessao.validade-acesso=10m",
                "sessao.validade-renovacao=7d",
                "sessao.validade-maxima=30d",
                "sessao.retencao-apos-expirar=7d"
            )
            .run(ctx -> {
                SessaoProperties propriedades = ctx.getBean(SessaoProperties.class);

                assertThat(propriedades.origens()).containsExactly(
                    "https://app.criptovision.com.br",
                    "http://localhost:5173"
                );
                // sem a propriedade, o cookie nunca perde o Secure
                assertThat(propriedades.cookieSeguro()).isTrue();
                assertThat(propriedades.validadeAcesso()).isEqualTo(DEZ_MINUTOS);
                assertThat(propriedades.validadeRenovacao()).isEqualTo(SETE_DIAS);
                assertThat(propriedades.validadeMaxima()).isEqualTo(TRINTA_DIAS);
            });
    }

    @Test
    void deveImpedirASubidaComOrigemInvalida() {
        assertThatThrownBy(() -> propriedades(List.of("https://app.criptovision.com.br/painel"), true))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("\"https://app.criptovision.com.br/painel\"")
            .hasMessageContaining("SESSAO_ORIGENS");

        assertThatThrownBy(() -> propriedades(List.of(" "), true))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("SESSAO_ORIGENS");
    }

    @Test
    void deveImpedirASubidaComValidadeAusenteOuInvertida() {
        assertThatThrownBy(() -> new SessaoProperties(
            List.of("http://localhost:5173"), true, null, SETE_DIAS, TRINTA_DIAS, SETE_DIAS
        )).hasMessageContaining("sessao.validade-acesso");

        assertThatThrownBy(() -> new SessaoProperties(
            List.of("http://localhost:5173"), true, DEZ_MINUTOS, SETE_DIAS, TRINTA_DIAS, Duration.ZERO
        )).hasMessageContaining("sessao.retencao-apos-expirar");

        // um token de renovação que valesse mais que a família não faria sentido
        assertThatThrownBy(() -> new SessaoProperties(
            List.of("http://localhost:5173"), true, DEZ_MINUTOS, Duration.ofDays(40), TRINTA_DIAS, SETE_DIAS
        )).hasMessageContaining("sessao.validade-maxima");

        assertThatThrownBy(() -> new SessaoProperties(
            List.of("http://localhost:5173"), true, Duration.ofDays(8), SETE_DIAS, TRINTA_DIAS, SETE_DIAS
        )).hasMessageContaining("sessao.validade-renovacao");
    }

    @Test
    void cookieDeveSerHttpOnlySecureStrictESoDasRotasDaSessao() {
        CookieDeSessao cookie = new CookieDeSessao(propriedades(List.of("http://localhost:5173"), true), "none");

        String valor = cookie.criar("token-de-teste", SETE_DIAS).toString();

        assertThat(cookie.nome()).isEqualTo("__Secure-cv_refresh");
        assertThat(valor)
            .startsWith("__Secure-cv_refresh=token-de-teste;")
            .contains("Path=/api/v1/sessao")
            .contains("Max-Age=604800")
            .contains("HttpOnly")
            .contains("Secure")
            .contains("SameSite=Strict");
    }

    @Test
    void apagarDeveExpirarOMesmoCookie() {
        CookieDeSessao cookie = new CookieDeSessao(propriedades(List.of("http://localhost:5173"), true), "none");

        ResponseCookie apagado = cookie.apagar();

        assertThat(apagado.getName()).isEqualTo("__Secure-cv_refresh");
        assertThat(apagado.getValue()).isEmpty();
        assertThat(apagado.getMaxAge()).isEqualTo(Duration.ZERO);
        assertThat(apagado.getPath()).isEqualTo("/api/v1/sessao");
        assertThat(apagado.isSecure()).isTrue();
    }

    @Test
    void cookieNuncaDeveTerMaxAgeZeroAoSerCriado() {
        CookieDeSessao cookie = new CookieDeSessao(propriedades(List.of("http://localhost:5173"), true), "none");

        // zero apagaria o cookie no navegador
        assertThat(cookie.criar("token", Duration.ofMillis(300)).getMaxAge())
            .isEqualTo(Duration.ofSeconds(1));
    }

    @Test
    void semHttpsOCookiePerdeOSecureEOPrefixo() {
        CookieDeSessao cookie = new CookieDeSessao(propriedades(List.of("http://localhost:5173"), false), "none");

        String valor = cookie.criar("token-de-teste", SETE_DIAS).toString();

        // o navegador recusa um cookie __Secure- sem o atributo Secure
        assertThat(cookie.nome()).isEqualTo("cv_refresh");
        assertThat(valor)
            .startsWith("cv_refresh=token-de-teste;")
            .doesNotContain("Secure;")
            .doesNotEndWith("Secure")
            .contains("HttpOnly")
            .contains("SameSite=Strict");
    }

    @Test
    void deveImpedirASubidaSemCookieSeguroAtrasDeUmProxy() {
        SessaoProperties semSecure = propriedades(List.of("http://localhost:5173"), false);

        // SERVER_FORWARD_HEADERS_STRATEGY=native é como a API roda atrás do Caddy
        assertThatThrownBy(() -> new CookieDeSessao(semSecure, "native"))
            .isInstanceOf(IllegalStateException.class)
            .hasMessageContaining("SESSAO_COOKIE_SEGURO=false")
            .hasMessageContaining("SERVER_FORWARD_HEADERS_STRATEGY=native");

        assertThatThrownBy(() -> new CookieDeSessao(semSecure, "FRAMEWORK"))
            .isInstanceOf(IllegalStateException.class);

        // com o Secure, qualquer estratégia serve
        assertThat(new CookieDeSessao(propriedades(List.of("http://localhost:5173"), true), "native").seguro())
            .isTrue();
    }

    private static SessaoProperties propriedades(List<String> origens, boolean cookieSeguro) {
        return new SessaoProperties(origens, cookieSeguro, DEZ_MINUTOS, SETE_DIAS, TRINTA_DIAS, SETE_DIAS);
    }
}
