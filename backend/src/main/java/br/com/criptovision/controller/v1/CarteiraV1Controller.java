package br.com.criptovision.controller.v1;

import br.com.criptovision.config.OpenApiConfiguration;
import br.com.criptovision.dto.ProblemaApiDTO;
import br.com.criptovision.dto.v1.ResumoCarteiraV1DTO;
import br.com.criptovision.dto.v1.TotaisCarteiraV1DTO;
import br.com.criptovision.model.Usuario;
import br.com.criptovision.service.CarteiraService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Carteira no contrato do frontend: os mesmos cálculos de /carteira, com valores em texto. */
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

    public CarteiraV1Controller(CarteiraService carteiraService) {
        this.carteiraService = carteiraService;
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
}
