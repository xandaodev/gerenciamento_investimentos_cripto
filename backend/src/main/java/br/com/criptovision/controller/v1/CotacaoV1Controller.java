package br.com.criptovision.controller.v1;

import br.com.criptovision.config.OpenApiConfiguration;
import br.com.criptovision.cotacao.service.CotacaoService;
import br.com.criptovision.dto.ProblemaApiDTO;
import br.com.criptovision.dto.v1.CotacaoV1DTO;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Pattern;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Cotação avulsa: a Nova transação precisa do preço de um ativo que o usuário ainda não tem. */
@RestController
@RequestMapping("/api/v1/cotacoes")
@Tag(name = "Cotações", description = "Cotação atual de qualquer ativo negociado contra o USDT.")
@SecurityRequirement(name = OpenApiConfiguration.BEARER_AUTH)
@ApiResponse(
    responseCode = "401",
    description = "Token ausente, inválido ou expirado.",
    content = @Content(
        mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
        schema = @Schema(implementation = ProblemaApiDTO.class)
    )
)
public class CotacaoV1Controller {

    private final CotacaoService cotacaoService;

    public CotacaoV1Controller(CotacaoService cotacaoService) {
        this.cotacaoService = cotacaoService;
    }

    @GetMapping("/{ticker}")
    @Operation(
        summary = "Obter a cotação de um ativo",
        description = "Preço e variação de 24 horas, com o mesmo cache e a mesma tolerância a falhas "
            + "do resumo: com a Binance fora do ar, a última cotação guardada, marcada como "
            + "desatualizada. O ticker é normalizado (bitcoin → BTC); o USDT vale sempre 1.",
        operationId = "obterCotacao"
    )
    @ApiResponse(responseCode = "200", description = "Cotação encontrada.")
    @ApiResponse(
        responseCode = "400",
        description = "Ticker fora do formato ou que a Binance não negocia contra o USDT.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    @ApiResponse(
        responseCode = "503",
        description = "Binance indisponível e nenhuma cotação anterior guardada.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    public CotacaoV1DTO obterCotacao(
        @Parameter(description = "Ticker do ativo.", example = "BTC")
        @PathVariable
        @Pattern(regexp = AtivoV1Controller.FORMATO_DO_TICKER, message = "O ticker deve ter de 1 a 20 letras e números.")
        String ticker
    ) {
        return CotacaoV1DTO.de(cotacaoService.buscarCotacao(ticker));
    }
}
