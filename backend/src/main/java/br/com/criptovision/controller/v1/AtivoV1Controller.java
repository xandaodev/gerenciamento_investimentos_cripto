package br.com.criptovision.controller.v1;

import br.com.criptovision.config.OpenApiConfiguration;
import br.com.criptovision.dto.ProblemaApiDTO;
import br.com.criptovision.cotacao.model.IntervaloDeVela;
import br.com.criptovision.cotacao.service.VelasService;
import br.com.criptovision.dto.v1.AtivoV1DTO;
import br.com.criptovision.dto.v1.VelasV1DTO;
import br.com.criptovision.model.Usuario;
import br.com.criptovision.service.CarteiraService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Ativos, um a um: o detalhe de um ativo da carteira e as velas do gráfico. */
@RestController
@RequestMapping("/api/v1/ativos")
@Tag(name = "Ativos", description = "Detalhe de cada ativo da carteira autenticada e as velas do gráfico.")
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
    private final VelasService velasService;

    public AtivoV1Controller(CarteiraService carteiraService, VelasService velasService) {
        this.carteiraService = carteiraService;
        this.velasService = velasService;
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

    @GetMapping("/{ticker}/velas")
    @Operation(
        summary = "Obter as velas de um ativo",
        description = "As velas do par do ativo contra o USDT na Binance, da mais antiga para a mais "
            + "nova, para o gráfico. Não exige que o ativo esteja na carteira. Ficam em cache por "
            + "ticker e intervalo, de 30 segundos (15m) a 30 minutos (1M); com a Binance fora do ar, "
            + "vêm as da consulta anterior, marcadas como desatualizadas. O USDT não tem velas (400).",
        operationId = "obterVelas"
    )
    @ApiResponse(responseCode = "200", description = "Velas encontradas.")
    @ApiResponse(
        responseCode = "400",
        description = "Ticker, intervalo ou limite inválido, USDT, ou par que a Binance não negocia.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    @ApiResponse(
        responseCode = "503",
        description = "Binance indisponível e nenhuma consulta anterior guardada.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    public VelasV1DTO obterVelas(
        @Parameter(description = "Ticker do ativo.", example = "BTC")
        @PathVariable
        @Pattern(regexp = FORMATO_DO_TICKER, message = "O ticker deve ter de 1 a 20 letras e números.")
        String ticker,
        @Parameter(
            description = "Intervalo de cada vela.",
            schema = @Schema(allowableValues = {"15m", "1h", "4h", "1d", "1w", "1M"}, defaultValue = "1d")
        )
        @RequestParam(defaultValue = "1d")
        @Pattern(regexp = "^(" + IntervaloDeVela.CODIGOS + ")$", message = "O intervalo deve ser 15m, 1h, 4h, 1d, 1w ou 1M.")
        String intervalo,
        @Parameter(description = "Quantas velas, as mais recentes (de 1 a 500).", example = "200")
        @RequestParam(defaultValue = "" + VelasService.LIMITE_PADRAO)
        @Min(value = 1, message = "O limite deve ser ao menos 1.")
        @Max(value = VelasService.VELAS_POR_CONSULTA, message = "O limite deve ser no máximo 500.")
        int limite
    ) {
        IntervaloDeVela intervaloDeVela = IntervaloDeVela.doCodigo(intervalo).orElseThrow();
        return VelasV1DTO.de(velasService.buscar(ticker, intervaloDeVela, limite));
    }
}
