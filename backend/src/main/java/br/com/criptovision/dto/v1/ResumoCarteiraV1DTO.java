package br.com.criptovision.dto.v1;

import br.com.criptovision.model.ResumoCalculado;
import br.com.criptovision.service.CarteiraService;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

@Schema(
    name = "ResumoDaCarteira",
    description = "Resumo da carteira pelas cotações atuais. Valores em USDT, como texto decimal."
)
public record ResumoCarteiraV1DTO(

    @Schema(description = "Moeda de todos os valores.", example = "USDT")
    String moeda,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Valor atual das posições com cotação disponível.",
        example = "3850.75"
    )
    BigDecimal valorTotal,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Lucro ou prejuízo não realizado das posições com cotação disponível.",
        example = "425.3"
    )
    BigDecimal pnlNaoRealizado,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Variação estimada da carteira nas últimas 24 horas, em percentual.",
        example = "1.82"
    )
    BigDecimal variacao24hPercentual,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "A mesma variação de 24 horas, em valor.",
        example = "68.82"
    )
    BigDecimal variacao24hValor,

    @Schema(description = "Ativos com saldo positivo, com ou sem cotação.")
    List<PosicaoV1DTO> ativos,

    @Schema(
        description = "Horário da cotação mais antiga usada no resumo, em UTC.",
        example = "2026-12-02T14:30:00Z",
        nullable = true
    )
    Instant cotacoesAtualizadasEm,

    @Schema(
        description = "Se alguma cotação faltou ou veio de um valor anterior guardado.",
        example = "false"
    )
    boolean cotacoesParciais,

    @Schema(description = "Tickers sem cotação nem valor anterior guardado.")
    List<String> ativosSemCotacao
) {

    public static ResumoCarteiraV1DTO de(ResumoCalculado resumo) {
        return new ResumoCarteiraV1DTO(
            CarteiraService.MOEDA_DE_REFERENCIA,
            resumo.valorTotal(),
            resumo.pnlNaoRealizado(),
            resumo.variacao24hPercentual(),
            resumo.variacao24hValor(),
            resumo.posicoes().stream().map(PosicaoV1DTO::de).toList(),
            resumo.cotacoesAtualizadasEm(),
            resumo.cotacoesParciais(),
            resumo.tickersSemCotacao()
        );
    }
}
