package br.com.criptovision.dto.v1;

import br.com.criptovision.model.ResumoCalculado;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.Instant;

@Schema(
    name = "PosicaoDaCarteira",
    description = "Um ativo com saldo positivo. Os campos que dependem da cotação vêm nulos "
        + "quando ela não está disponível: nunca como zero."
)
public record PosicaoV1DTO(

    @Schema(description = "Ticker do ativo.", example = "BTC")
    String ticker,

    @DecimalTexto
    @Schema(type = "string", format = "decimal", description = "Quantidade atual.", example = "0.025")
    BigDecimal saldo,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Custo exato da posição, pelo preço pago. As simulações partem dele, "
            + "e não do preço médio arredondado, para chegar ao mesmo resultado do backend.",
        example = "1475"
    )
    BigDecimal custoTotal,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Preço médio de aquisição (custo ÷ saldo, 18 casas).",
        example = "59000"
    )
    BigDecimal precoMedio,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Cotação atual. Nula sem cotação.",
        example = "65000",
        nullable = true
    )
    BigDecimal precoAtual,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Valor atual da posição (saldo × cotação). Nulo sem cotação.",
        example = "1625",
        nullable = true
    )
    BigDecimal valorAtual,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Lucro ou prejuízo não realizado (valor atual − custo). Nulo sem cotação.",
        example = "150",
        nullable = true
    )
    BigDecimal pnlNaoRealizado,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "PNL não realizado sobre o custo, em percentual. Nulo sem cotação.",
        example = "10.16949153",
        nullable = true
    )
    BigDecimal pnlPercentual,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Variação da cotação nas últimas 24 horas, em percentual. Nula sem cotação.",
        example = "2.35",
        nullable = true
    )
    BigDecimal variacao24hPercentual,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Lucro realizado nas vendas deste ativo, desde a primeira transação "
            + "(valor recebido líquido − custo da parte vendida). Não depende de cotação.",
        example = "320.5"
    )
    BigDecimal pnlRealizado,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "PNL total do ativo (realizado + não realizado). Nulo sem cotação.",
        example = "470.5",
        nullable = true
    )
    BigDecimal pnlTotal,

    @Schema(description = "Se há cotação utilizável.", example = "true")
    boolean cotacaoDisponivel,

    @Schema(description = "Se a cotação é um valor anterior guardado.", example = "false")
    boolean cotacaoDesatualizada,

    @Schema(
        description = "Horário da cotação, em UTC. Nulo sem cotação.",
        example = "2026-12-02T14:30:00Z",
        nullable = true
    )
    Instant cotacaoAtualizadaEm
) {

    public static PosicaoV1DTO de(ResumoCalculado.Posicao posicao) {
        return new PosicaoV1DTO(
            posicao.ticker(),
            posicao.saldo(),
            posicao.custoTotal(),
            posicao.precoMedio(),
            posicao.precoAtual(),
            posicao.valorAtual(),
            posicao.pnlNaoRealizado(),
            posicao.pnlPercentual(),
            posicao.variacao24h(),
            posicao.pnlRealizado(),
            posicao.pnlTotal(),
            posicao.cotacaoDisponivel(),
            posicao.cotacaoDesatualizada(),
            posicao.cotacaoAtualizadaEm()
        );
    }
}
