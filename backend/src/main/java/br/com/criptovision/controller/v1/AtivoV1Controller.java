package br.com.criptovision.controller.v1;

import br.com.criptovision.config.OpenApiConfiguration;
import br.com.criptovision.dto.ProblemaApiDTO;
import br.com.criptovision.dto.v1.AtivoV1DTO;
import br.com.criptovision.model.Usuario;
import br.com.criptovision.service.CarteiraService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Pattern;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Ativos da carteira, um a um: a tela de Ativos do frontend. */
@RestController
@RequestMapping("/api/v1/ativos")
@Tag(name = "Ativos", description = "Detalhe de cada ativo da carteira autenticada.")
@SecurityRequirement(name = OpenApiConfiguration.BEARER_AUTH)
@ApiResponse(
    responseCode = "401",
    description = "Token ausente, inválido ou expirado.",
    content = @Content(
        mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
        schema = @Schema(implementation = ProblemaApiDTO.class)
    )
)
public class AtivoV1Controller {

    /** Ticker no caminho: letras e números, como no cadastro (normalizado depois). */
    static final String FORMATO_DO_TICKER = "^[A-Za-z0-9]{1,20}$";

    private final CarteiraService carteiraService;

    public AtivoV1Controller(CarteiraService carteiraService) {
        this.carteiraService = carteiraService;
    }

    @GetMapping("/{ticker}")
    @Operation(
        summary = "Obter o detalhe de um ativo",
        description = "Posição, preço médio, custo, PNL realizado e não realizado, número de "
            + "transações, primeira compra e as transações do ativo. O ticker é normalizado como "
            + "no cadastro (bitcoin → BTC). Um ativo já vendido por inteiro também tem detalhe.",
        operationId = "obterAtivo"
    )
    @ApiResponse(responseCode = "200", description = "Ativo encontrado.")
    @ApiResponse(
        responseCode = "400",
        description = "Ticker fora do formato.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    @ApiResponse(
        responseCode = "404",
        description = "Nenhuma transação do ativo na carteira.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    public AtivoV1DTO obterAtivo(
        @AuthenticationPrincipal Usuario usuario,
        @Parameter(description = "Ticker do ativo.", example = "BTC")
        @PathVariable
        @Pattern(regexp = FORMATO_DO_TICKER, message = "O ticker deve ter de 1 a 20 letras e números.")
        String ticker
    ) {
        return AtivoV1DTO.de(carteiraService.detalharAtivo(usuario, ticker));
    }
}
