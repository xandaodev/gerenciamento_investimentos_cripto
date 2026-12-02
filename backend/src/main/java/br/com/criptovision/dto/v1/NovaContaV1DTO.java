package br.com.criptovision.dto.v1;

import br.com.criptovision.dto.DadosCadastroUsuario;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.Locale;

/**
 * Cadastro de conta no {@code /api/v1}. As regras são as do {@link DadosCadastroUsuario}
 * ({@code POST /auth/register}), para o qual ele é convertido.
 */
@Schema(
    name = "DadosDaNovaConta",
    description = "Login e senha da conta a criar."
)
public record NovaContaV1DTO(

    @Schema(
        description = "Login único, de 3 a 100 caracteres: letras, números, ponto, hífen e "
            + "underline. É normalizado para letras minúsculas.",
        example = "alexandre.dev",
        minLength = 3,
        maxLength = 100,
        pattern = "^[a-zA-Z0-9._-]+$"
    )
    @NotBlank(message = "O login é obrigatório.")
    @Size(
        min = 3,
        max = 100,
        message = "O login deve possuir entre 3 e 100 caracteres."
    )
    @Pattern(
        regexp = "^[a-zA-Z0-9._-]+$",
        message = "O login pode conter somente letras, números, ponto, hífen e underline."
    )
    String login,

    @Schema(
        description = "Senha com 8 a 64 caracteres.",
        example = "SenhaSegura@2026",
        minLength = 8,
        maxLength = 64,
        accessMode = Schema.AccessMode.WRITE_ONLY
    )
    @NotBlank(message = "A senha é obrigatória.")
    @Size(
        min = 8,
        max = 64,
        message = "A senha deve possuir entre 8 e 64 caracteres."
    )
    String senha
) {

    public NovaContaV1DTO {
        if (login != null) {
            login = login.trim().toLowerCase(Locale.ROOT);
        }
    }

    public DadosCadastroUsuario paraCadastroAtual() {
        return new DadosCadastroUsuario(login, senha);
    }

    // a senha nunca vai para um log por engano
    @Override
    public String toString() {
        return "NovaContaV1DTO[login=" + login + "]";
    }
}
