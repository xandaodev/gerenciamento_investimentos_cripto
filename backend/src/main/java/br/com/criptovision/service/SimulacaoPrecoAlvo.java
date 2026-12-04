package br.com.criptovision.service;

import java.math.BigDecimal;

/**
 * Resultado da simulação de preço-alvo (BUSINESS_RULES §24.1): o que a posição inteira
 * daria se o ativo chegasse ao preço-alvo, sobre o custo exato, e a distância para o
 * preço de hoje. A tela de Simulações (2.10) faz a mesma conta com decimal.js, e os
 * casos de {@code contratos/simulacoes/preco-alvo.json} conferem os dois.
 *
 * @param lucro               saldo × preço-alvo − custo da posição (exato)
 * @param percentual          lucro ÷ custo × 100, com 8 casas e HALF_UP
 * @param valorNoAlvo         saldo × preço-alvo (exato)
 * @param valorAtual          saldo × preço atual (exato); nulo sem preço atual
 * @param distanciaPercentual (preço-alvo − preço atual) ÷ preço atual × 100, com 8
 *                            casas e HALF_UP; nulo sem preço atual positivo
 * @param ganhoSobreHoje      valor no alvo − valor atual (exato); nulo sem preço atual
 */
public record SimulacaoPrecoAlvo(
    BigDecimal lucro,
    BigDecimal percentual,
    BigDecimal valorNoAlvo,
    BigDecimal valorAtual,
    BigDecimal distanciaPercentual,
    BigDecimal ganhoSobreHoje
) {
}
