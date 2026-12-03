package br.com.criptovision.cotacao.model;

import java.time.Duration;
import java.util.Arrays;
import java.util.Optional;

/**
 * Os intervalos de vela aceitos, com o código da Binance e por quanto tempo uma consulta
 * fica no cache. O TTL cresce com o intervalo: uma vela de 15 minutos muda a cada
 * negócio, e a série diária quase não muda em 5 minutos.
 */
public enum IntervaloDeVela {

    QUINZE_MINUTOS("15m", Duration.ofSeconds(30)),
    UMA_HORA("1h", Duration.ofMinutes(1)),
    QUATRO_HORAS("4h", Duration.ofMinutes(2)),
    UM_DIA("1d", Duration.ofMinutes(5)),
    UMA_SEMANA("1w", Duration.ofMinutes(15)),
    UM_MES("1M", Duration.ofMinutes(30));

    /** Os códigos, na ordem, para validar a requisição e documentar o contrato. */
    public static final String CODIGOS = "15m|1h|4h|1d|1w|1M";

    private final String codigo;
    private final Duration tempoNoCache;

    IntervaloDeVela(String codigo, Duration tempoNoCache) {
        this.codigo = codigo;
        this.tempoNoCache = tempoNoCache;
    }

    public String codigo() {
        return codigo;
    }

    public Duration tempoNoCache() {
        return tempoNoCache;
    }

    /** O intervalo do código, com maiúsculas e minúsculas exatas ({@code 1M} é mês, {@code 1m} não existe aqui). */
    public static Optional<IntervaloDeVela> doCodigo(String codigo) {
        return Arrays.stream(values())
            .filter(intervalo -> intervalo.codigo.equals(codigo))
            .findFirst();
    }
}
