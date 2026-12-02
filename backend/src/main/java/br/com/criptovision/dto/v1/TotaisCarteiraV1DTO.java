package br.com.criptovision.dto.v1;

import br.com.criptovision.dto.TotaisCarteiraDTO;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;

@Schema(
    name = "TotaisDaCarteira",
    description = "Totais pelos preços das operações (não pelo preço de mercado, que está no "
        + "resumo). Valores em USDT, como texto decimal."
)
public record TotaisCarteiraV1DTO(

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Custo das posições abertas, pelo preço pago. Zero depois de vender tudo.",
        example = "25000"
    )
    BigDecimal custoDasPosicoes,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Soma de todas as compras desde o início. Não diminui com as vendas.",
        example = "50000"
    )
    BigDecimal totalAportado,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Soma de todas as vendas.",
        example = "20000"
    )
    BigDecimal totalRecebidoEmVendas,

    @Schema(description = "Moeda dos valores.", example = "USDT")
    String moeda
) {

    public static TotaisCarteiraV1DTO de(TotaisCarteiraDTO totais) {
        return new TotaisCarteiraV1DTO(
            totais.custoDasPosicoes(),
            totais.totalAportado(),
            totais.totalRecebidoEmVendas(),
            totais.moeda()
        );
    }
}
