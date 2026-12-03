package br.com.criptovision.cambio.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Objects;

/**
 * Um boletim de fechamento da PTAX como veio da fonte, já validado.
 *
 * @param data        dia do boletim em Brasília
 * @param compra      taxa de compra, em reais por dólar
 * @param venda       taxa de venda, em reais por dólar
 * @param publicadaEm instante do boletim
 */
public record BoletimPtax(
    LocalDate data,
    BigDecimal compra,
    BigDecimal venda,
    Instant publicadaEm
) {

    public BoletimPtax {
        Objects.requireNonNull(data, "data");
        Objects.requireNonNull(compra, "compra");
        Objects.requireNonNull(venda, "venda");
        Objects.requireNonNull(publicadaEm, "publicadaEm");
    }
}
