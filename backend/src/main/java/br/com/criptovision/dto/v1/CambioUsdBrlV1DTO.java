package br.com.criptovision.dto.v1;

import br.com.criptovision.cambio.model.CambioUsdBrl;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Schema(
    name = "CambioUsdBrl",
    description = "PTAX de fechamento do Banco Central: a taxa oficial do dólar, publicada "
        + "uma vez por dia útil, por volta das 13h de Brasília. Não é cotação em tempo real; "
        + "a interface sempre mostra a data do boletim."
)
public record CambioUsdBrlV1DTO(

    @Schema(description = "Dia do boletim (Brasília).", example = "2026-12-02")
    LocalDate data,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Taxa de venda, em reais por dólar. É a taxa exibida e usada nas conversões.",
        example = "5.5912"
    )
    BigDecimal venda,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Taxa de compra, em reais por dólar.",
        example = "5.5906"
    )
    BigDecimal compra,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Variação percentual da venda sobre o boletim anterior (2.5 = 2,5%). "
            + "Nula se não houver boletim anterior.",
        example = "0.40584707",
        nullable = true
    )
    BigDecimal variacao,

    @Schema(
        description = "Dia do boletim anterior, base da variação. Nulo se não houver.",
        example = "2026-12-01",
        nullable = true
    )
    LocalDate dataAnterior,

    @Schema(description = "Instante do boletim, em UTC.", example = "2026-12-02T16:03:17.77758Z")
    Instant publicadaEm
) {

    public static CambioUsdBrlV1DTO de(CambioUsdBrl cambio) {
        return new CambioUsdBrlV1DTO(
            cambio.data(),
            cambio.venda(),
            cambio.compra(),
            cambio.variacao(),
            cambio.dataAnterior(),
            cambio.publicadaEm()
        );
    }
}
