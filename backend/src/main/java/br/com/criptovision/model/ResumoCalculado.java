package br.com.criptovision.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * Resumo da carteira com todos os valores exatos, antes de virar resposta HTTP.
 *
 * <p>O {@code CarteiraService} calcula o resumo uma vez só, e cada contrato monta a
 * própria resposta a partir dele: o {@code ResumoCarteiraDTO} dos endpoints atuais
 * (consumido pelo Carteira Geral) e o resumo do {@code /api/v1}, que também precisa do
 * custo exato de cada posição e da variação de 24 horas em valor.
 *
 * @param valorTotal valor atual das posições com cotação, em USDT
 * @param pnlNaoRealizado lucro ou prejuízo não realizado das posições com cotação
 * @param variacao24hPercentual variação estimada da carteira em 24 horas, em percentual
 * @param variacao24hValor a mesma variação, em USDT
 * @param posicoes ativos com saldo positivo, com ou sem cotação
 * @param cotacoesAtualizadasEm horário da cotação mais antiga usada, ou null
 * @param cotacoesParciais se alguma cotação faltou ou veio do fallback
 * @param tickersSemCotacao tickers sem cotação nem fallback
 * @param pnlRealizado lucro realizado de todas as vendas, das posições abertas e das
 *                     encerradas. Não depende de cotação
 * @param encerrados ativos já vendidos por inteiro, com o lucro realizado deles, em
 *                   ordem de ticker: sem eles, o PNL histórico perderia o que já foi vendido
 */
public record ResumoCalculado(
    BigDecimal valorTotal,
    BigDecimal pnlNaoRealizado,
    BigDecimal variacao24hPercentual,
    BigDecimal variacao24hValor,
    List<Posicao> posicoes,
    Instant cotacoesAtualizadasEm,
    boolean cotacoesParciais,
    List<String> tickersSemCotacao,
    BigDecimal pnlRealizado,
    List<PosicaoEncerrada> encerrados
) {

    public ResumoCalculado {
        posicoes = List.copyOf(posicoes);
        tickersSemCotacao = List.copyOf(tickersSemCotacao);
        encerrados = List.copyOf(encerrados);
    }

    /**
     * PNL total histórico: o realizado mais o não realizado das posições com cotação.
     * Com cotações parciais, o não realizado das posições sem cotação fica de fora.
     */
    public BigDecimal pnlTotal() {
        return pnlRealizado.add(pnlNaoRealizado);
    }

    /** Um ativo sem saldo que já teve transações, com o lucro realizado dele. */
    public record PosicaoEncerrada(String ticker, BigDecimal pnlRealizado) {
    }

    /**
     * Uma posição da carteira. Os campos que dependem da cotação ficam null quando
     * ela não está disponível: nunca viram zero.
     *
     * @param ticker ativo
     * @param saldo quantidade atual
     * @param custoTotal custo exato da posição ({@link Moeda#getCustoTotal()})
     * @param precoMedio preço médio derivado do custo ({@link Moeda#getPrecoMedio()})
     * @param precoAtual cotação usada, ou null
     * @param valorAtual saldo × cotação, ou null
     * @param pnlNaoRealizado valor atual − custo, ou null
     * @param pnlPercentual PNL sobre o custo, em percentual com 8 casas, ou null
     * @param variacao24h variação da cotação em 24 horas, em percentual, ou null
     * @param cotacaoDesatualizada se a cotação veio do fallback
     * @param cotacaoAtualizadaEm horário da cotação, ou null
     * @param pnlRealizado lucro realizado nas vendas deste ativo, desde o início
     */
    public record Posicao(
        String ticker,
        BigDecimal saldo,
        BigDecimal custoTotal,
        BigDecimal precoMedio,
        BigDecimal precoAtual,
        BigDecimal valorAtual,
        BigDecimal pnlNaoRealizado,
        BigDecimal pnlPercentual,
        BigDecimal variacao24h,
        boolean cotacaoDesatualizada,
        Instant cotacaoAtualizadaEm,
        BigDecimal pnlRealizado
    ) {

        public boolean cotacaoDisponivel() {
            return precoAtual != null;
        }

        /** Realizado + não realizado; null sem cotação, porque falta o não realizado. */
        public BigDecimal pnlTotal() {
            return pnlNaoRealizado == null ? null : pnlRealizado.add(pnlNaoRealizado);
        }
    }
}
