package br.com.criptovision.patrimonio.model;

import java.util.Arrays;
import java.util.Optional;

/**
 * Os períodos do gráfico de evolução do patrimônio. 24H e 7D têm um ponto por hora,
 * calculado na hora com as velas de 1h (decisão AJ); 30D, 1A e Tudo têm um ponto por
 * dia UTC, dos snapshots. Todos terminam no ponto ao vivo.
 */
public enum PeriodoDaEvolucao {

    VINTE_E_QUATRO_HORAS("24H", true, 24),
    SETE_DIAS("7D", true, 7 * 24),
    TRINTA_DIAS("30D", false, 30),
    UM_ANO("1A", false, 365),
    TUDO("TUDO", false, 0);

    /** Os códigos, na ordem, para validar a requisição e documentar o contrato. */
    public static final String CODIGOS = "24H|7D|30D|1A|TUDO";

    private final String codigo;
    private final boolean porHora;
    private final int pontosAntesDoAtual;

    PeriodoDaEvolucao(String codigo, boolean porHora, int pontosAntesDoAtual) {
        this.codigo = codigo;
        this.porHora = porHora;
        this.pontosAntesDoAtual = pontosAntesDoAtual;
    }

    public String codigo() {
        return codigo;
    }

    /** Um ponto por hora (velas de 1h) ou por dia UTC (snapshots). */
    public boolean porHora() {
        return porHora;
    }

    /**
     * Quantas horas ou dias encerrados vêm antes do ponto ao vivo. Zero no Tudo, que
     * começa no dia da primeira transação.
     */
    public int pontosAntesDoAtual() {
        return pontosAntesDoAtual;
    }

    public static Optional<PeriodoDaEvolucao> doCodigo(String codigo) {
        return Arrays.stream(values())
            .filter(periodo -> periodo.codigo.equals(codigo))
            .findFirst();
    }
}
