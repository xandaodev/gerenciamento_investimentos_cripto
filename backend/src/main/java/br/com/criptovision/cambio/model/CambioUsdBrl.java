package br.com.criptovision.cambio.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/**
 * A PTAX mais recente e a variação em relação ao boletim anterior.
 *
 * @param variacao     variação percentual da venda sobre o boletim anterior, ou
 *                     {@code null} se não houver boletim anterior gravado
 * @param dataAnterior data do boletim anterior, ou {@code null}
 */
public record CambioUsdBrl(
    LocalDate data,
    BigDecimal venda,
    BigDecimal compra,
    BigDecimal variacao,
    LocalDate dataAnterior,
    Instant publicadaEm
) {
}
