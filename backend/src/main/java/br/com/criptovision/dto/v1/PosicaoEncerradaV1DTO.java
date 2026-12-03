package br.com.criptovision.dto.v1;

import br.com.criptovision.model.ResumoCalculado;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;

@Schema(
    name = "PosicaoEncerrada",
    description = "Um ativo já vendido por inteiro. Fica no resumo para o PNL histórico não "
        + "perder o que já foi realizado."
)
public record PosicaoEncerradaV1DTO(

    @Schema(description = "Ticker do ativo.", example = "SOL")
    String ticker,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Lucro (ou prejuízo, negativo) realizado nas vendas do ativo.",
        example = "-42.75"
    )
    BigDecimal pnlRealizado
) {

    public static PosicaoEncerradaV1DTO de(ResumoCalculado.PosicaoEncerrada encerrada) {
        return new PosicaoEncerradaV1DTO(encerrada.ticker(), encerrada.pnlRealizado());
    }
}
