package br.com.criptovision.dto.v1;

import br.com.criptovision.model.TipoTransacao;
import br.com.criptovision.model.Transacao;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneOffset;

@Schema(
    name = "TransacaoDoUsuario",
    description = "Uma compra ou venda registrada. Valores em USDT, como texto decimal."
)
public record TransacaoV1DTO(

    @Schema(description = "Identificador da transação.", example = "42")
    long id,

    @Schema(description = "Ticker do ativo.", example = "BTC")
    String ticker,

    @Schema(description = "Tipo da operação.", example = "COMPRA")
    TipoTransacao tipo,

    @DecimalTexto
    @Schema(type = "string", format = "decimal", description = "Quantidade negociada.", example = "0.015")
    BigDecimal quantidade,

    @DecimalTexto
    @Schema(type = "string", format = "decimal", description = "Preço unitário.", example = "64000")
    BigDecimal precoUnitario,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Valor da operação (quantidade × preço unitário).",
        example = "960"
    )
    BigDecimal valorTotal,

    @Schema(description = "Data e hora da operação, em UTC.", example = "2026-12-02T17:30:00Z")
    Instant data
) {

    public static TransacaoV1DTO de(Transacao transacao) {
        return new TransacaoV1DTO(
            transacao.getId(),
            transacao.getTicker(),
            transacao.getTipo(),
            transacao.getQuantidade(),
            transacao.getPrecoUnitario(),
            transacao.getQuantidade().multiply(transacao.getPrecoUnitario()),
            // a coluna guarda a data em UTC, sem fuso: aqui ela ganha o "Z"
            transacao.getData().toInstant(ZoneOffset.UTC)
        );
    }
}
