package br.com.criptovision.dto.v1;

import br.com.criptovision.cotacao.model.CotacaoMercado;
import br.com.criptovision.service.CarteiraService;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.Instant;

@Schema(name = "CotacaoDoAtivo", description = "A cotação atual de um ativo, em USDT, como texto decimal.")
public record CotacaoV1DTO(

    @Schema(description = "Ticker do ativo.", example = "BTC")
    String ticker,

    @Schema(description = "Moeda do preço.", example = "USDT")
    String moeda,

    @DecimalTexto
    @Schema(type = "string", format = "decimal", description = "Último preço. O USDT vale sempre 1.", example = "65012.3")
    BigDecimal preco,

    @DecimalTexto
    @Schema(type = "string", format = "decimal", description = "Variação nas últimas 24 horas, em percentual.", example = "2.35")
    BigDecimal variacao24hPercentual,

    @Schema(description = "Horário da cotação, em UTC.", example = "2026-12-03T15:00:00Z")
    Instant atualizadaEm,

    @Schema(description = "Se a cotação é um valor anterior guardado, porque a Binance está indisponível.", example = "false")
    boolean desatualizada
) {

    public static CotacaoV1DTO de(CotacaoMercado cotacao) {
        return new CotacaoV1DTO(
            cotacao.ticker(),
            CarteiraService.MOEDA_DE_REFERENCIA,
            cotacao.preco(),
            cotacao.variacao24h(),
            cotacao.atualizadaEm(),
            cotacao.desatualizada()
        );
    }
}
