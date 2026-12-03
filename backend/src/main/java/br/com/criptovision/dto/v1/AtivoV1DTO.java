package br.com.criptovision.dto.v1;

import br.com.criptovision.model.DetalheDoAtivo;
import br.com.criptovision.service.CarteiraService;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;

@Schema(
    name = "DetalheDoAtivo",
    description = "Um ativo da carteira, aberto ou já vendido por inteiro, com as transações "
        + "dele. Valores em USDT, como texto decimal. Os campos de mercado vêm nulos sem "
        + "cotação: nunca como zero."
)
public record AtivoV1DTO(

    @Schema(description = "Ticker do ativo.", example = "BTC")
    String ticker,

    @Schema(description = "Moeda dos valores.", example = "USDT")
    String moeda,

    @DecimalTexto
    @Schema(type = "string", format = "decimal", description = "Quantidade atual (zero se vendido por inteiro).", example = "0.025")
    BigDecimal saldo,

    @DecimalTexto
    @Schema(type = "string", format = "decimal", description = "Preço médio de aquisição (custo ÷ saldo, 18 casas; zero sem saldo).", example = "59000")
    BigDecimal precoMedio,

    @DecimalTexto
    @Schema(type = "string", format = "decimal", description = "Custo exato da posição atual, pelo preço pago, com as taxas.", example = "1475")
    BigDecimal custoTotal,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Soma de todas as compras do ativo (quantidade × preço + taxa). Não diminui com as vendas.",
        example = "2950"
    )
    BigDecimal totalComprado,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Lucro realizado nas vendas, desde a primeira transação. Não depende de cotação.",
        example = "320.5"
    )
    BigDecimal pnlRealizado,

    @DecimalTexto
    @Schema(type = "string", format = "decimal", description = "Cotação atual. Nula sem cotação.", example = "65000", nullable = true)
    BigDecimal precoAtual,

    @DecimalTexto
    @Schema(type = "string", format = "decimal", description = "Valor atual (saldo × cotação). Nulo sem cotação.", example = "1625", nullable = true)
    BigDecimal valorAtual,

    @DecimalTexto
    @Schema(type = "string", format = "decimal", description = "PNL não realizado (valor atual − custo). Nulo sem cotação.", example = "150", nullable = true)
    BigDecimal pnlNaoRealizado,

    @DecimalTexto
    @Schema(type = "string", format = "decimal", description = "PNL não realizado sobre o custo, em percentual. Nulo sem cotação.", example = "10.16949153", nullable = true)
    BigDecimal pnlPercentual,

    @DecimalTexto
    @Schema(type = "string", format = "decimal", description = "PNL total (realizado + não realizado). Nulo sem cotação.", example = "470.5", nullable = true)
    BigDecimal pnlTotal,

    @DecimalTexto
    @Schema(type = "string", format = "decimal", description = "Variação da cotação em 24 horas, em percentual. Nula sem cotação.", example = "2.35", nullable = true)
    BigDecimal variacao24hPercentual,

    @Schema(description = "Se há cotação utilizável.", example = "true")
    boolean cotacaoDisponivel,

    @Schema(description = "Se a cotação é um valor anterior guardado.", example = "false")
    boolean cotacaoDesatualizada,

    @Schema(description = "Horário da cotação, em UTC. Nulo sem cotação.", example = "2026-12-02T14:30:00Z", nullable = true)
    Instant cotacaoAtualizadaEm,

    @Schema(description = "Número de transações do ativo (compras e vendas).", example = "4")
    int quantidadeDeTransacoes,

    @Schema(description = "Data da primeira compra, em UTC. Nula se não houve compra.", example = "2025-03-10T17:00:00Z", nullable = true)
    Instant primeiraCompraEm,

    @Schema(description = "As transações do ativo, da mais nova para a mais antiga.")
    List<TransacaoV1DTO> transacoes
) {

    public static AtivoV1DTO de(DetalheDoAtivo ativo) {
        return new AtivoV1DTO(
            ativo.ticker(),
            CarteiraService.MOEDA_DE_REFERENCIA,
            ativo.saldo(),
            ativo.precoMedio(),
            ativo.custoTotal(),
            ativo.totalComprado(),
            ativo.pnlRealizado(),
            ativo.precoAtual(),
            ativo.valorAtual(),
            ativo.pnlNaoRealizado(),
            ativo.pnlPercentual(),
            ativo.pnlTotal(),
            ativo.variacao24h(),
            ativo.cotacaoDisponivel(),
            ativo.cotacaoDesatualizada(),
            ativo.cotacaoAtualizadaEm(),
            ativo.quantidadeDeTransacoes(),
            ativo.primeiraCompraEm() == null ? null : ativo.primeiraCompraEm().toInstant(ZoneOffset.UTC),
            ativo.transacoes().stream().map(TransacaoV1DTO::de).toList()
        );
    }
}
