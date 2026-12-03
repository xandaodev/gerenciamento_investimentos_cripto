package br.com.criptovision.controller.v1;

import br.com.criptovision.dto.ProblemaApiDTO;
import br.com.criptovision.dto.v1.ContaCriadaV1DTO;
import br.com.criptovision.dto.v1.NovaContaV1DTO;
import br.com.criptovision.model.Usuario;
import br.com.criptovision.security.ProtecaoForcaBruta;
import br.com.criptovision.service.UsuarioService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Cadastro de conta no contrato do frontend. As regras são as do
 * {@code POST /auth/register}, com o mesmo limite de cadastros por IP (o mesmo
 * contador). A sessão não é aberta aqui: o frontend chama {@code POST /api/v1/sessao}
 * em seguida.
 */
@RestController
@RequestMapping("/api/v1/contas")
@Tag(name = "Contas", description = "Cadastro de contas.")
public class ContaV1Controller {

    private final UsuarioService usuarioService;
    private final ProtecaoForcaBruta protecaoForcaBruta;

    public ContaV1Controller(
        UsuarioService usuarioService,
        ProtecaoForcaBruta protecaoForcaBruta
    ) {
        this.usuarioService = usuarioService;
        this.protecaoForcaBruta = protecaoForcaBruta;
    }

    @PostMapping
    @Operation(
        summary = "Cadastrar conta",
        description = "Cria uma conta com login único e a senha guardada só como hash. Não "
            + "abre a sessão.",
        operationId = "cadastrarConta"
    )
    @ApiResponse(responseCode = "201", description = "Conta criada.")
    @ApiResponse(
        responseCode = "400",
        description = "Login ou senha fora das regras.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    @ApiResponse(
        responseCode = "409",
        description = "O login já está cadastrado.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    @ApiResponse(
        responseCode = "429",
        description = "Muitos cadastros a partir deste IP. "
            + "O cabeçalho Retry-After informa em quantos segundos tentar de novo.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    public ResponseEntity<ContaCriadaV1DTO> cadastrarConta(
        @Valid @RequestBody NovaContaV1DTO dados,
        HttpServletRequest request
    ) {
        // conta também os cadastros recusados com 409, que revelariam
        // quais logins existem se pudessem ser feitos à vontade
        protecaoForcaBruta.verificarCadastro(request.getRemoteAddr());

        Usuario usuario = usuarioService.cadastrar(dados.paraCadastroAtual());

        return ResponseEntity
            .status(HttpStatus.CREATED)
            .body(ContaCriadaV1DTO.de(usuario));
    }
}
