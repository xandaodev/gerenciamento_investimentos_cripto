package br.com.criptovision.cotacao.service;

import br.com.criptovision.cotacao.model.IntervaloDeVela;
import br.com.criptovision.cotacao.model.Vela;
import br.com.criptovision.cotacao.model.VelasDoAtivo;
import br.com.criptovision.cotacao.util.TickerNormalizer;
import br.com.criptovision.exception.ServicoCotacaoIndisponivelException;
import br.com.criptovision.exception.TickerInvalidoException;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * As velas de um ativo para o gráfico, com cache por ticker e intervalo.
 *
 * <ul>
 *   <li>cada consulta à Binance traz as {@value #VELAS_POR_CONSULTA} velas mais recentes, e
 *       os pedidos com limite menor saem do mesmo cache: um gráfico de 100 e outro de 500
 *       velas custam uma chamada só;</li>
 *   <li>o tempo no cache depende do intervalo ({@link IntervaloDeVela#tempoNoCache()}),
 *       medido pelo {@link Clock};</li>
 *   <li>com a Binance fora do ar, devolve as velas da consulta anterior, marcadas como
 *       desatualizadas, por até {@link #VALIDADE_DO_FALLBACK}. Sem consulta anterior, 503:
 *       nunca uma série vazia ou zerada;</li>
 *   <li>um ticker que a Binance não conhece fica guardado por
 *       {@link #VALIDADE_DO_TICKER_INVALIDO}, para tickers inventados não virarem uma
 *       chamada cada;</li>
 *   <li>o USDT é a moeda de referência e não tem par: 400.</li>
 * </ul>
 */
@Service
public class VelasService {

    private static final Logger LOGGER = LoggerFactory.getLogger(VelasService.class);

    public static final int VELAS_POR_CONSULTA = 500;
    public static final int LIMITE_PADRAO = 200;

    static final Duration VALIDADE_DO_FALLBACK = Duration.ofDays(1);
    static final Duration VALIDADE_DO_TICKER_INVALIDO = Duration.ofMinutes(10);

    private final ConsultaDeVelas consulta;
    private final Clock clock;

    private final Cache<Chave, Consulta> cache = Caffeine.newBuilder()
        .maximumSize(2_000)
        .build();

    private final Cache<String, Instant> tickersInvalidos = Caffeine.newBuilder()
        .maximumSize(10_000)
        .build();

    public VelasService(ConsultaDeVelas consulta, Clock clock) {
        this.consulta = consulta;
        this.clock = clock;
    }

    private record Chave(String ticker, IntervaloDeVela intervalo) {
    }

    private record Consulta(List<Vela> velas, Instant obtidasEm) {
    }

    /**
     * As últimas {@code limite} velas do ticker, da mais antiga para a mais nova.
     *
     * @throws IllegalArgumentException (400) para o USDT ou um limite fora de 1 a
     *         {@value #VELAS_POR_CONSULTA}
     * @throws TickerInvalidoException (400) se a Binance não tiver o par
     * @throws ServicoCotacaoIndisponivelException (503) se a Binance falhar sem consulta anterior
     */
    public VelasDoAtivo buscar(String tickerInformado, IntervaloDeVela intervalo, int limite) {
        String ticker = TickerNormalizer.normalizar(tickerInformado);

        if ("USDT".equals(ticker)) {
            throw new IllegalArgumentException(
                "O USDT é a moeda de referência dos preços: vale sempre 1 e não tem velas."
            );
        }

        if (limite < 1 || limite > VELAS_POR_CONSULTA) {
            throw new IllegalArgumentException(
                "O limite de velas deve estar entre 1 e " + VELAS_POR_CONSULTA + "."
            );
        }

        Instant agora = clock.instant();
        Instant invalidoDesde = tickersInvalidos.getIfPresent(ticker);
        if (invalidoDesde != null && agora.isBefore(invalidoDesde.plus(VALIDADE_DO_TICKER_INVALIDO))) {
            throw new TickerInvalidoException(ticker);
        }

        Chave chave = new Chave(ticker, intervalo);
        Consulta anterior = cache.getIfPresent(chave);

        if (anterior != null && agora.isBefore(anterior.obtidasEm().plus(intervalo.tempoNoCache()))) {
            return resultado(ticker, intervalo, anterior, limite, false);
        }

        try {
            List<Vela> velas = consulta.consultar(
                new ConsultaDeVelas.Pedido(ticker, intervalo, null, VELAS_POR_CONSULTA)
            );
            Consulta nova = new Consulta(velas, agora);
            cache.put(chave, nova);
            tickersInvalidos.invalidate(ticker);
            return resultado(ticker, intervalo, nova, limite, false);
        } catch (TickerInvalidoException ex) {
            tickersInvalidos.put(ticker, agora);
            throw ex;
        } catch (ServicoCotacaoIndisponivelException ex) {
            if (anterior == null || !agora.isBefore(anterior.obtidasEm().plus(VALIDADE_DO_FALLBACK))) {
                throw ex;
            }

            LOGGER.warn(
                "Velas anteriores de {} ({}) usadas porque a Binance está indisponível.",
                ticker,
                intervalo.codigo()
            );
            return resultado(ticker, intervalo, anterior, limite, true);
        }
    }

    private static VelasDoAtivo resultado(
        String ticker,
        IntervaloDeVela intervalo,
        Consulta consulta,
        int limite,
        boolean desatualizadas
    ) {
        List<Vela> velas = consulta.velas();
        List<Vela> ultimas = velas.subList(Math.max(0, velas.size() - limite), velas.size());
        return new VelasDoAtivo(ticker, intervalo, ultimas, consulta.obtidasEm(), desatualizadas);
    }
}
