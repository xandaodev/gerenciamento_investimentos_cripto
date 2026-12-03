package br.com.criptovision.controller.v1;

import br.com.criptovision.config.OpenApiConfiguration;
import br.com.criptovision.dto.ProblemaApiDTO;
import br.com.criptovision.dto.v1.EvolucaoDoPatrimonioV1DTO;
import br.com.criptovision.dto.v1.ResumoCarteiraV1DTO;
import br.com.criptovision.dto.v1.TotaisCarteiraV1DTO;
import br.com.criptovision.model.Usuario;
import br.com.criptovision.patrimonio.model.MoedaDaEvolucao;
import br.com.criptovision.patrimonio.model.PeriodoDaEvolucao;
import br.com.criptovision.patrimonio.service.EvolucaoDoPatrimonioService;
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
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Carteira no contrato do frontend: os mesmos cálculos de /carteira, com valores em texto,
 * e a série do gráfico de patrimônio.
 */
@RestController
@RequestMapping("/api/v1/carteira")
@Tag(name = "Carteira", description = "Resumo e totais da carteira autenticada.")
@SecurityRequirement(name = OpenApiConfiguration.BEARER_AUTH)
@ApiResponse(
    responseCode = "401",
    description = "Token ausente, inválido ou expirado.",
    content = @Content(
        mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
        schema = @Schema(implementation = ProblemaApiDTO.class)
    )
)
public class CarteiraV1Controller {

    private final CarteiraService carteiraService;
    private final EvolucaoDoPatrimonioService evolucaoDoPatrimonioService;

    public CarteiraV1Controller(
        CarteiraService carteiraService,
        EvolucaoDoPatrimonioService evolucaoDoPatrimonioService
    ) {
        this.carteiraService = carteiraService;
        this.evolucaoDoPatrimonioService = evolucaoDoPatrimonioService;
    }

    @GetMapping("/resumo")
    @Operation(
        summary = "Obter o resumo da carteira",
        description = "Posições pelas cotações atuais. Um ativo sem cotação vem com os campos "
            + "de mercado nulos e entra em ativosSemCotacao; o resumo nunca usa zero no lugar "
            + "de uma cotação que falta.",
        operationId = "obterResumo"
    )
    @ApiResponse(responseCode = "200", description = "Resumo calculado.")
    public ResumoCarteiraV1DTO obterResumo(
        @AuthenticationPrincipal Usuario usuario
    ) {
        return ResumoCarteiraV1DTO.de(
            carteiraService.calcularResumoGeral(usuario)
        );
    }

    @GetMapping("/totais")
    @Operation(
        summary = "Obter os totais da carteira",
        description = "Custo das posições, total aportado e total recebido em vendas, pelos "
            + "preços das operações.",
        operationId = "obterTotais"
    )
    @ApiResponse(responseCode = "200", description = "Totais calculados.")
    public TotaisCarteiraV1DTO obterTotais(
        @AuthenticationPrincipal Usuario usuario
    ) {
        return TotaisCarteiraV1DTO.de(
            carteiraService.calcularTotais(usuario)
        );
    }

    @GetMapping("/evolucao")
    @Operation(
        summary = "Obter a evolução do patrimônio",
        description = "A série do gráfico de patrimônio: valor e custo da carteira em cada ponto. "
            + "24H e 7D têm um ponto por hora, pelas velas de 1h; 30D, 1A e Tudo, um ponto por dia "
            + "UTC, o fechamento do dia. O último ponto é agora, pelas cotações ao vivo. Um ativo "
            + "sem preço num ponto entra pelo preço da última transação do usuário nele, e o ponto "
            + "vem marcado como estimado. Em BRL, cada ponto usa a PTAX de venda da data dele.",
        operationId = "obterEvolucao"
    )
    @ApiResponse(responseCode = "200", description = "Série calculada.")
    @ApiResponse(
        responseCode = "400",
        description = "Período ou moeda inválidos.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    @ApiResponse(
        responseCode = "503",
        description = "Em BRL, sem PTAX gravada para alguma data da série (a primeira carga do "
            + "câmbio não terminou).",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    public EvolucaoDoPatrimonioV1DTO obterEvolucao(
        @AuthenticationPrincipal Usuario usuario,
        @Parameter(
            description = "Período da série.",
            schema = @Schema(allowableValues = {"24H", "7D", "30D", "1A", "TUDO"}, defaultValue = "30D")
        )
        @RequestParam(defaultValue = "30D")
        @Pattern(
            regexp = "^(" + PeriodoDaEvolucao.CODIGOS + ")$",
            message = "O período deve ser 24H, 7D, 30D, 1A ou TUDO."
        )
        String periodo,
        @Parameter(
            description = "Moeda dos valores: USD (em USDT, sem conversão) ou BRL (pela PTAX de cada data).",
            schema = @Schema(allowableValues = {"USD", "BRL"}, defaultValue = "USD")
        )
        @RequestParam(defaultValue = "USD")
        @Pattern(regexp = "^(" + MoedaDaEvolucao.CODIGOS + ")$", message = "A moeda deve ser USD ou BRL.")
        String moeda
    ) {
        return EvolucaoDoPatrimonioV1DTO.de(evolucaoDoPatrimonioService.calcular(
            usuario,
            PeriodoDaEvolucao.doCodigo(periodo).orElseThrow(),
            MoedaDaEvolucao.doCodigo(moeda).orElseThrow()
        ));
    }
}
