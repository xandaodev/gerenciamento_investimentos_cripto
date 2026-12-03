package br.com.criptovision.cotacao.client;

import br.com.criptovision.cotacao.model.IntervaloDeVela;
import br.com.criptovision.cotacao.model.Vela;

import java.time.Instant;
import java.util.List;

/** As velas do par de um ativo contra o USDT, no provedor de cotações. */
public interface VelasClient {

    /**
     * As velas do ticker, da mais antiga para a mais nova.
     *
     * @param inicio a primeira vela que pode vir (a que contém esse instante), ou null para
     *               as mais recentes
     * @param limite quantas velas no máximo (até 1.000 na Binance)
     * @throws br.com.criptovision.exception.TickerInvalidoException se o par não existir
     * @throws br.com.criptovision.exception.ServicoCotacaoIndisponivelException se o
     *         provedor falhar
     */
    List<Vela> buscarVelas(String ticker, IntervaloDeVela intervalo, Instant inicio, int limite);
}
