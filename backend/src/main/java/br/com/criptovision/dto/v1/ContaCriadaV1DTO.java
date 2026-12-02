package br.com.criptovision.dto.v1;

import br.com.criptovision.model.Usuario;
import io.swagger.v3.oas.annotations.media.Schema;

/**
 * Resposta do cadastro no {@code /api/v1}. Só o login normalizado: o ID interno da conta
 * não serve ao frontend e revelaria quantas contas existem.
 */
@Schema(
    name = "ContaCriada",
    description = "A conta criada. A sessão não é aberta: o frontend faz o login em seguida."
)
public record ContaCriadaV1DTO(

    @Schema(description = "Login normalizado da conta.", example = "alexandre.dev")
    String login
) {

    public static ContaCriadaV1DTO de(Usuario usuario) {
        return new ContaCriadaV1DTO(usuario.getLogin());
    }
}
