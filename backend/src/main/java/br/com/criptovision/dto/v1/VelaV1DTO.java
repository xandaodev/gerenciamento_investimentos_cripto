package br.com.criptovision.dto.v1;

import br.com.criptovision.cotacao.model.Vela;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.Instant;

@Schema(name = "Vela", description = "Uma vela do par do ativo contra o USDT. Preços em USDT, como texto decimal.")
public record VelaV1DTO(

    @Schema(description = "Início do intervalo, em UTC.", example = "2026-12-03T00:00:00Z")
    Instant abertaEm,

    @DecimalTexto
    @Schema(type = "string", format = "decimal", description = "Preço de abertura.", example = "64210.5")
    BigDecimal abertura,

    @DecimalTexto
    @Schema(type = "string", format = "decimal", description = "Preço máximo.", example = "65400")
    BigDecimal maxima,

    @DecimalTexto
    @Schema(type = "string", format = "decimal", description = "Preço mínimo.", example = "63980.01")
    BigDecimal minima,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Preço de fechamento. Na vela mais recente, ainda em formação, é o último preço.",
        example = "65012.3"
    )
    BigDecimal fechamento,

    @DecimalTexto
    @Schema(type = "string", format = "decimal", description = "Volume negociado, na quantidade do ativo.", example = "1520.448")
    BigDecimal volume
) {

    public static VelaV1DTO de(Vela vela) {
        return new VelaV1DTO(
            vela.abertaEm(),
            vela.abertura(),
            vela.maxima(),
            vela.minima(),
            vela.fechamento(),
            vela.volume()
        );
    }
}
