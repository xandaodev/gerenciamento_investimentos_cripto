package br.com.criptovision.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Um ativo do usuário, aberto ou já vendido por inteiro, com os valores exatos. Os campos
 * de mercado ficam null sem cotação: nunca viram zero.
 *
 * @param totalComprado soma do custo de todas as compras (quantidade × preço + taxa)
 * @param pnlRealizado lucro realizado nas vendas, desde a primeira transação
 * @param primeiraCompraEm data da primeira compra, em UTC, ou null
 * @param transacoes as transações do ativo, da mais nova para a mais antiga
 */
public record DetalheDoAtivo(
    String ticker,
    BigDecimal saldo,
    BigDecimal custoTotal,
    BigDecimal precoMedio,
    BigDecimal totalComprado,
    BigDecimal pnlRealizado,
    BigDecimal precoAtual,
    BigDecimal valorAtual,
    BigDecimal pnlNaoRealizado,
    BigDecimal pnlPercentual,
    BigDecimal variacao24h,
    boolean cotacaoDesatualizada,
    Instant cotacaoAtualizadaEm,
    int quantidadeDeTransacoes,
    LocalDateTime primeiraCompraEm,
    List<Transacao> transacoes
) {

    public DetalheDoAtivo {
        transacoes = List.copyOf(transacoes);
    }

    public boolean cotacaoDisponivel() {
        return precoAtual != null;
    }

    /** Realizado + não realizado; null sem cotação. */
    public BigDecimal pnlTotal() {
        return pnlNaoRealizado == null ? null : pnlRealizado.add(pnlNaoRealizado);
    }
}
