package br.com.criptovision.cotacao.client;

import br.com.criptovision.cotacao.model.IntervaloDeVela;
import br.com.criptovision.cotacao.model.Vela;
import br.com.criptovision.exception.ServicoCotacaoIndisponivelException;
import br.com.criptovision.exception.TickerInvalidoException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatusCode;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;

/**
 * As velas do {@code /api/v3/klines} da Binance, com o mesmo cliente HTTP das cotações
 * ({@link BinanceCotacaoClient#criarRestClient}). Cada vela vem como um array:
 * {@code [abertura em ms, "abertura", "máxima", "mínima", "fechamento", "volume",
 * fechamento em ms, ...]}, com os preços em texto.
 */
@Component
public class BinanceVelasClient implements VelasClient {

    /** O máximo de velas que a Binance devolve numa chamada. */
    public static final int LIMITE_DA_BINANCE = 1000;

    private final RestClient restClient;

    @Autowired
    public BinanceVelasClient(
        RestClient.Builder restClientBuilder,
        @Value("${binance.api.base-url}") String baseUrl,
        @Value("${cotacoes.http.connect-timeout:3s}") Duration connectTimeout,
        @Value("${cotacoes.http.read-timeout:5s}") Duration readTimeout
    ) {
        this(BinanceCotacaoClient.criarRestClient(restClientBuilder, baseUrl, connectTimeout, readTimeout));
    }

    BinanceVelasClient(RestClient restClient) {
        this.restClient = restClient;
    }

    @Override
    public List<Vela> buscarVelas(String ticker, IntervaloDeVela intervalo, Instant inicio, int limite) {
        if (limite < 1 || limite > LIMITE_DA_BINANCE) {
            throw new IllegalArgumentException("O limite de velas deve estar entre 1 e " + LIMITE_DA_BINANCE + ".");
        }

        String symbol = BinanceCotacaoClient.paraPar(ticker);

        try {
            Object[][] resposta = restClient
                .get()
                .uri(uriBuilder -> {
                    uriBuilder
                        .path("/klines")
                        .queryParam("symbol", symbol)
                        .queryParam("interval", intervalo.codigo())
                        .queryParam("limit", limite);
                    if (inicio != null) {
                        uriBuilder.queryParam("startTime", inicio.toEpochMilli());
                    }
                    return uriBuilder.build();
                })
                .retrieve()
                .onStatus(
                    status -> status.value() == 400,
                    (request, response) -> {
                        throw new TickerInvalidoException(ticker);
                    }
                )
                .onStatus(
                    HttpStatusCode::isError,
                    (request, response) -> {
                        throw BinanceCotacaoClient.indisponivel(response.getStatusCode());
                    }
                )
                .body(Object[][].class);

            if (resposta == null) {
                throw new ServicoCotacaoIndisponivelException();
            }

            return Arrays.stream(resposta).map(BinanceVelasClient::converter).toList();
        } catch (TickerInvalidoException | ServicoCotacaoIndisponivelException ex) {
            throw ex;
        } catch (RestClientException ex) {
            throw new ServicoCotacaoIndisponivelException(ex);
        }
    }

    // uma resposta fora do formato é falha do provedor (503), nunca um preço zerado
    private static Vela converter(Object[] linha) {
        try {
            if (linha == null || linha.length < 7) {
                throw new IllegalArgumentException("Vela fora do formato.");
            }

            return new Vela(
                instante(linha[0]),
                decimal(linha[1]),
                decimal(linha[2]),
                decimal(linha[3]),
                decimal(linha[4]),
                decimal(linha[5]),
                instante(linha[6])
            );
        } catch (RuntimeException ex) {
            throw new ServicoCotacaoIndisponivelException(ex);
        }
    }

    private static Instant instante(Object valor) {
        return Instant.ofEpochMilli(((Number) valor).longValue());
    }

    private static BigDecimal decimal(Object valor) {
        if (!(valor instanceof String texto)) {
            throw new IllegalArgumentException("Valor da vela fora do formato.");
        }

        BigDecimal decimal = new BigDecimal(texto);
        if (decimal.signum() < 0) {
            throw new IllegalArgumentException("Valor negativo na vela.");
        }

        return decimal.stripTrailingZeros();
    }
}
