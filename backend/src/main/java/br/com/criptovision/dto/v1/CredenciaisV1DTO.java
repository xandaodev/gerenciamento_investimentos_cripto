package br.com.criptovision.dto.v1;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;

/** Login e senha para abrir a sessão do frontend ({@code POST /api/v1/sessao}). */
@Schema(
    name = "Credenciais",
    description = "Login e senha da conta."
)
public record CredenciaisV1DTO(

    @Schema(description = "Login da conta.", example = "alexandre")
    @NotBlank(message = "O login é obrigatório.")
    String login,

    @Schema(
        description = "Senha da conta.",
        example = "SenhaSegura@2026",
        accessMode = Schema.AccessMode.WRITE_ONLY
    )
    @NotBlank(message = "A senha é obrigatória.")
    String senha
) {

    // a senha nunca vai para um log por engano
    @Override
    public String toString() {
        return "CredenciaisV1DTO[login=" + login + "]";
    }
}
