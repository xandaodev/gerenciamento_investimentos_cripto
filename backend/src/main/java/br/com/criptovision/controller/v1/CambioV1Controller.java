package br.com.criptovision.controller.v1;

import br.com.criptovision.cambio.service.CambioService;
import br.com.criptovision.config.OpenApiConfiguration;
import br.com.criptovision.dto.ProblemaApiDTO;
import br.com.criptovision.dto.v1.CambioUsdBrlV1DTO;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Câmbio do dólar para o cabeçalho e as conversões em BRL do frontend. */
@RestController
@RequestMapping("/api/v1/cambio")
@Tag(name = "Câmbio", description = "Câmbio USD/BRL pela PTAX do Banco Central.")
@SecurityRequirement(name = OpenApiConfiguration.BEARER_AUTH)
@ApiResponse(
    responseCode = "401",
    description = "Token ausente, inválido ou expirado.",
    content = @Content(
        mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
        schema = @Schema(implementation = ProblemaApiDTO.class)
    )
)
public class CambioV1Controller {

    private final CambioService cambioService;

    public CambioV1Controller(CambioService cambioService) {
        this.cambioService = cambioService;
    }

    @GetMapping("/usd-brl")
    @Operation(
        summary = "Obter o câmbio USD/BRL",
        description = "A PTAX de fechamento mais recente (taxa de venda, exibida, e de compra), "
            + "com a variação sobre o boletim anterior. É a taxa oficial do Banco Central, "
            + "publicada uma vez por dia útil: não é tempo real, por isso traz a data do boletim.",
        operationId = "obterCambioUsdBrl"
    )
    @ApiResponse(responseCode = "200", description = "Último boletim gravado.")
    @ApiResponse(
        responseCode = "503",
        description = "Nenhum boletim gravado ainda (a primeira carga não terminou).",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    public CambioUsdBrlV1DTO obterCambioUsdBrl() {
        return CambioUsdBrlV1DTO.de(cambioService.obterAtual());
    }
}
