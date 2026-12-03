package br.com.criptovision.dto.v1;

import br.com.criptovision.cotacao.model.VelasDoAtivo;
import br.com.criptovision.service.CarteiraService;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.List;

@Schema(name = "VelasDoAtivo", description = "As velas de um ativo, da mais antiga para a mais nova.")
public record VelasV1DTO(

    @Schema(description = "Ticker do ativo.", example = "BTC")
    String ticker,

    @Schema(description = "Moeda dos preços.", example = "USDT")
    String moeda,

    @Schema(description = "Intervalo de cada vela.", example = "1d", allowableValues = {"15m", "1h", "4h", "1d", "1w", "1M"})
    String intervalo,

    @Schema(description = "As velas, da mais antiga para a mais nova.")
    List<VelaV1DTO> velas,

    @Schema(description = "Quando a Binance devolveu estas velas, em UTC.", example = "2026-12-03T15:00:00Z")
    Instant obtidasEm,

    @Schema(
        description = "Se a Binance estava indisponível e as velas são de uma consulta anterior.",
        example = "false"
    )
    boolean desatualizadas
) {

    public static VelasV1DTO de(VelasDoAtivo velas) {
        return new VelasV1DTO(
            velas.ticker(),
            CarteiraService.MOEDA_DE_REFERENCIA,
            velas.intervalo().codigo(),
            velas.velas().stream().map(VelaV1DTO::de).toList(),
            velas.obtidasEm(),
            velas.desatualizadas()
        );
    }
}
