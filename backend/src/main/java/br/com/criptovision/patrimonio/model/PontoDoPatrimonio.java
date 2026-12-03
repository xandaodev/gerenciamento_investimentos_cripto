package br.com.criptovision.patrimonio.model;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * O patrimônio num instante.
 *
 * @param instante o momento medido: o fechamento da hora ou do dia UTC, ou agora no
 *                 último ponto
 * @param valor    o saldo de cada ativo naquele momento × o preço dele
 * @param custo    o custo das posições naquele momento
 * @param estimado se algum ativo não tinha preço e entrou pelo preço da última transação
 *                 do usuário nele (decisão AF)
 */
public record PontoDoPatrimonio(
    Instant instante,
    BigDecimal valor,
    BigDecimal custo,
    boolean estimado
) {
}
