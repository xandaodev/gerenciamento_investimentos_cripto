package br.com.criptovision.dto.v1;

import br.com.criptovision.patrimonio.model.EvolucaoDoPatrimonio;
import io.swagger.v3.oas.annotations.media.Schema;

import java.util.List;

@Schema(
    name = "EvolucaoDoPatrimonio",
    description = "A série do gráfico de patrimônio, do ponto mais antigo ao de agora. Começa depois "
        + "da primeira transação; sem transações, não há pontos."
)
public record EvolucaoDoPatrimonioV1DTO(

    @Schema(description = "Período pedido.", example = "30D", allowableValues = {"24H", "7D", "30D", "1A", "TUDO"})
    String periodo,

    @Schema(
        description = "Unidade dos valores: USDT (o pedido em USD, sem conversão) ou BRL (cada ponto "
            + "convertido pela PTAX de venda da data dele, em Brasília).",
        example = "USDT",
        allowableValues = {"USDT", "BRL"}
    )
    String moeda,

    @Schema(description = "Os pontos, do mais antigo ao de agora.")
    List<PontoDoPatrimonioV1DTO> pontos
) {

    public static EvolucaoDoPatrimonioV1DTO de(EvolucaoDoPatrimonio evolucao) {
        return new EvolucaoDoPatrimonioV1DTO(
            evolucao.periodo().codigo(),
            evolucao.moeda().unidade(),
            evolucao.pontos().stream().map(PontoDoPatrimonioV1DTO::de).toList()
        );
    }
}
