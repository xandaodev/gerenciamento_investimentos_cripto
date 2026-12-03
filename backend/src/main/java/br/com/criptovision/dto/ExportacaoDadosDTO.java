package br.com.criptovision.dto;

import br.com.criptovision.model.OrigemTransacao;
import br.com.criptovision.model.TipoTransacao;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * Todos os dados pessoais que a API guarda sobre o usuário, num formato
 * estruturado (LGPD, art. 18, II e V: acesso e portabilidade). Ficam de fora só
 * o hash da senha, a versão interna dos tokens e o hash dos tokens de renovação,
 * que não são informação sobre o titular e enfraqueceriam a segurança se
 * circulassem num arquivo.
 */
@Schema(
    name = "ExportacaoDados",
    description = "Todos os dados guardados sobre o usuário: a conta, o histórico completo "
        + "de transações e o registro das sessões do aplicativo."
)
public record ExportacaoDadosDTO(
    @Schema(description = "Momento da exportação, em UTC.", example = "2026-11-27T22:00:00Z")
    OffsetDateTime exportadoEm,

    ContaExportada conta,

    @Schema(description = "Todas as transações, em ordem cronológica.")
    List<TransacaoExportada> transacoes,

    @Schema(
        description = "Os tokens de renovação das sessões do aplicativo ainda guardados, em "
            + "ordem cronológica: um por login e um por renovação. Os da mesma sessão têm a "
            + "mesma família."
    )
    List<SessaoExportada> sessoes
) {

    @Schema(name = "ContaExportada", description = "Dados da conta.")
    public record ContaExportada(
        @Schema(description = "Login do usuário.", example = "alexandre")
        String login
    ) {
    }

    @Schema(name = "TransacaoExportada", description = "Uma compra ou venda registrada.")
    public record TransacaoExportada(
        @Schema(example = "1")
        Long id,

        @Schema(example = "BTC")
        String ticker,

        @Schema(example = "COMPRA")
        TipoTransacao tipo,

        @Schema(example = "0.5")
        BigDecimal quantidade,

        @Schema(description = "Preço unitário, em USDT.", example = "65000.00")
        BigDecimal precoUnitario,

        @Schema(description = "Data da operação, em UTC.", example = "2025-03-10T17:00:00Z")
        OffsetDateTime data,

        @Schema(description = "Taxa da operação, em USDT.", example = "0.5")
        BigDecimal taxa,

        @Schema(description = "Corretora informada.", example = "Binance", nullable = true)
        String corretora,

        @Schema(description = "De onde veio a transação.", example = "MANUAL")
        OrigemTransacao origem
    ) {
    }

    @Schema(
        name = "SessaoExportada",
        description = "Um token de renovação de uma sessão do aplicativo. O valor do token "
            + "não é guardado, só um hash dele, que não sai na exportação."
    )
    public record SessaoExportada(
        @Schema(
            description = "Identifica a sessão (um login). Cada renovação cria um token novo "
                + "na mesma família.",
            example = "3f1c2a9e-8b7d-4c6e-9f0a-1b2c3d4e5f60"
        )
        String familia,

        @Schema(description = "Quando o token foi criado, em UTC.", example = "2026-12-02T17:30:00Z")
        OffsetDateTime criadaEm,

        @Schema(description = "Até quando o token valia, em UTC.", example = "2026-12-09T17:30:00Z")
        OffsetDateTime expiraEm,

        @Schema(
            description = "Até quando a sessão podia ser renovada, em UTC.",
            example = "2027-01-01T17:30:00Z"
        )
        OffsetDateTime familiaExpiraEm,

        @Schema(
            description = "Quando o token foi trocado por outro, em UTC. Nulo se não foi.",
            example = "2026-12-02T17:39:00Z",
            nullable = true
        )
        OffsetDateTime usadaEm,

        @Schema(
            description = "Quando a sessão foi encerrada, em UTC. Nulo se não foi.",
            example = "2026-12-02T18:00:00Z",
            nullable = true
        )
        OffsetDateTime revogadaEm
    ) {
    }
}
