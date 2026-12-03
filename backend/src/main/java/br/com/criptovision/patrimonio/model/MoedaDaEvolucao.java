package br.com.criptovision.patrimonio.model;

import java.util.Arrays;
import java.util.Optional;

/**
 * A moeda da série. USD são os valores em USDT, a moeda dos preços, sem conversão (1
 * USDT = 1 dólar, como no resto da API). BRL converte cada ponto pela PTAX de venda da
 * data dele, em Brasília.
 */
public enum MoedaDaEvolucao {

    USD("USDT"),
    BRL("BRL");

    public static final String CODIGOS = "USD|BRL";

    private final String unidade;

    MoedaDaEvolucao(String unidade) {
        this.unidade = unidade;
    }

    /** A unidade dos valores da resposta: USDT ou BRL. */
    public String unidade() {
        return unidade;
    }

    public static Optional<MoedaDaEvolucao> doCodigo(String codigo) {
        return Arrays.stream(values())
            .filter(moeda -> moeda.name().equals(codigo))
            .findFirst();
    }
}
