package br.com.criptovision.cotacao.model;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Uma vela (candle) do par do ativo contra o USDT, como a Binance a devolve.
 *
 * @param abertaEm início do intervalo, em UTC
 * @param fechadaEm último instante do intervalo, em UTC. A vela mais recente pode ainda
 *                  estar em formação: o fechamento dela é o último preço
 * @param volume volume negociado, na quantidade do ativo
 */
public record Vela(
    Instant abertaEm,
    BigDecimal abertura,
    BigDecimal maxima,
    BigDecimal minima,
    BigDecimal fechamento,
    BigDecimal volume,
    Instant fechadaEm
) {
}
