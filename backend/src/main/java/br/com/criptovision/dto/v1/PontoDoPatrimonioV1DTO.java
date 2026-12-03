package br.com.criptovision.dto.v1;

import br.com.criptovision.patrimonio.model.PontoDoPatrimonio;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.Instant;

@Schema(name = "PontoDoPatrimonio", description = "O patrimônio num instante, com valores em texto decimal.")
public record PontoDoPatrimonioV1DTO(

    @Schema(
        description = "O momento medido, em UTC: o fim da hora (24H e 7D) ou do dia UTC (30D, 1A e "
            + "Tudo; o dia 02/12 vale em 2026-12-03T00:00:00Z, 21h de 02/12 em Brasília). O último "
            + "ponto é agora, pelas cotações ao vivo.",
        example = "2026-12-03T00:00:00Z"
    )
    Instant instante,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Valor da carteira: o saldo de cada ativo naquele momento × o preço dele.",
        example = "15230.5"
    )
    BigDecimal valor,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Custo das posições naquele momento, pelo preço pago, com as taxas.",
        example = "12000"
    )
    BigDecimal custo,

    @Schema(
        description = "Se algum ativo não tinha preço naquele momento (antes da listagem na Binance, "
            + "ou a Binance fora do ar) e entrou pelo preço da última transação do usuário nele. "
            + "Nunca entra como zero.",
        example = "false"
    )
    boolean estimado
) {

    public static PontoDoPatrimonioV1DTO de(PontoDoPatrimonio ponto) {
        return new PontoDoPatrimonioV1DTO(ponto.instante(), ponto.valor(), ponto.custo(), ponto.estimado());
    }
}
