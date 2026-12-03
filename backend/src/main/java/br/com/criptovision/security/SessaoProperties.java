package br.com.criptovision.security;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;
import java.util.List;

/**
 * Sessão do frontend ({@code /api/v1/sessao}), nas propriedades {@code sessao.*}.
 *
 * @param origens             origens do app que podem renovar e encerrar a sessão
 *                            (cabeçalho {@code Origin}), de {@code SESSAO_ORIGENS}
 * @param cookieSeguro        {@code false} tira o {@code Secure} e o prefixo
 *                            {@code __Secure-} do cookie, só para navegadores que não
 *                            aceitam cookie seguro em {@code http://localhost}
 * @param validadeAcesso      validade do token de acesso (JWT) devolvido no corpo
 * @param validadeRenovacao   validade de cada token de renovação, contada de novo a cada uso
 * @param validadeMaxima      prazo máximo de uma família (um login), mesmo com uso contínuo
 * @param retencaoAposExpirar por quanto tempo uma família expirada fica no banco antes
 *                            da limpeza diária
 */
@ConfigurationProperties(prefix = "sessao")
public record SessaoProperties(
    List<String> origens,
    @DefaultValue("true") boolean cookieSeguro,
    Duration validadeAcesso,
    Duration validadeRenovacao,
    Duration validadeMaxima,
    Duration retencaoAposExpirar
) {

    public SessaoProperties {
        origens = OrigensHttp.normalizar(
            origens,
            "da sessão",
            "sessao.origens",
            "SESSAO_ORIGENS"
        );

        exigirPositiva(validadeAcesso, "validade-acesso");
        exigirPositiva(validadeRenovacao, "validade-renovacao");
        exigirPositiva(validadeMaxima, "validade-maxima");
        exigirPositiva(retencaoAposExpirar, "retencao-apos-expirar");

        if (validadeAcesso.compareTo(validadeRenovacao) > 0) {
            throw new IllegalArgumentException(
                "sessao.validade-acesso (" + validadeAcesso + ") não pode passar de "
                    + "sessao.validade-renovacao (" + validadeRenovacao + ")."
            );
        }

        if (validadeRenovacao.compareTo(validadeMaxima) > 0) {
            throw new IllegalArgumentException(
                "sessao.validade-renovacao (" + validadeRenovacao + ") não pode passar de "
                    + "sessao.validade-maxima (" + validadeMaxima + ")."
            );
        }
    }

    private static void exigirPositiva(Duration duracao, String nome) {
        if (duracao == null || duracao.isZero() || duracao.isNegative()) {
            throw new IllegalArgumentException(
                "Defina sessao." + nome + " com uma duração positiva: " + duracao
            );
        }
    }
}
