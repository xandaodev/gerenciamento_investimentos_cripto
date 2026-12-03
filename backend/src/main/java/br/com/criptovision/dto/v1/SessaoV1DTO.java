package br.com.criptovision.dto.v1;

import br.com.criptovision.security.SessaoService.SessaoAberta;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;

/**
 * O token de acesso da sessão do frontend. O token de renovação não vem aqui: ele vai no
 * cookie {@code HttpOnly}, que o JavaScript não lê.
 */
@Schema(
    name = "SessaoAberta",
    description = "Token de acesso, para o cabeçalho Authorization: Bearer. Ele vale por "
        + "pouco tempo; antes de expirar, o frontend chama a renovação, e o cookie da "
        + "sessão traz um novo."
)
public record SessaoV1DTO(

    @Schema(
        description = "Login normalizado da conta da sessão. O frontend o mostra no menu "
            + "da conta, também quando a sessão é recuperada pelo cookie.",
        example = "alexandre.dev"
    )
    String login,

    @Schema(
        description = "Token de acesso (JWT). Fica só na memória do frontend, nunca no "
            + "localStorage.",
        example = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.exemplo.assinatura"
    )
    String tokenAcesso,

    @Schema(description = "Quando o token de acesso expira, em UTC.", example = "2026-12-02T17:40:00Z")
    Instant expiraEm
) {

    public static SessaoV1DTO de(SessaoAberta sessao) {
        return new SessaoV1DTO(sessao.login(), sessao.tokenAcesso(), sessao.acessoExpiraEm());
    }

    // o token nunca vai para um log por engano
    @Override
    public String toString() {
        return "SessaoV1DTO[expiraEm=" + expiraEm + "]";
    }
}
