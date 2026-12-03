package br.com.criptovision.cotacao.model;

import java.time.Instant;
import java.util.List;

/**
 * As velas de um ativo num intervalo, da mais antiga para a mais nova.
 *
 * @param obtidasEm quando a Binance as devolveu
 * @param desatualizadas se a Binance estava fora do ar e as velas são de uma consulta
 *                       anterior, já fora do tempo de cache
 */
public record VelasDoAtivo(
    String ticker,
    IntervaloDeVela intervalo,
    List<Vela> velas,
    Instant obtidasEm,
    boolean desatualizadas
) {

    public VelasDoAtivo {
        velas = List.copyOf(velas);
    }
}
