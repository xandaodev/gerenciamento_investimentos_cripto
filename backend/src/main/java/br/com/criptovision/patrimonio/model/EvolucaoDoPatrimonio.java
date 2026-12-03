package br.com.criptovision.patrimonio.model;

import java.util.List;

/** A série do gráfico de patrimônio, do ponto mais antigo ao ponto ao vivo. */
public record EvolucaoDoPatrimonio(
    PeriodoDaEvolucao periodo,
    MoedaDaEvolucao moeda,
    List<PontoDoPatrimonio> pontos
) {

    public EvolucaoDoPatrimonio {
        pontos = List.copyOf(pontos);
    }
}
