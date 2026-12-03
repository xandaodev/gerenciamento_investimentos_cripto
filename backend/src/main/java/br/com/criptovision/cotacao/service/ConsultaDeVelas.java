package br.com.criptovision.cotacao.service;

import br.com.criptovision.cotacao.client.VelasClient;
import br.com.criptovision.cotacao.model.IntervaloDeVela;
import br.com.criptovision.cotacao.model.Vela;
import br.com.criptovision.exception.ServicoCotacaoIndisponivelException;
import io.github.resilience4j.circuitbreaker.CallNotPermittedException;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * Consulta as velas na Binance com as mesmas proteções das cotações
 * ({@link ConsultaDeCotacoes}): consultas iguais e simultâneas esperam a mesma chamada,
 * e toda chamada passa pelo circuit breaker da Binance, que é o mesmo das cotações.
 * Não guarda nada: o cache é do {@link VelasService}.
 */
@Component
public class ConsultaDeVelas {

    private static final Logger LOGGER = LoggerFactory.getLogger(ConsultaDeVelas.class);

    private static final Duration ESPERA_MAXIMA_POR_OUTRA_CONSULTA = Duration.ofSeconds(30);

    private final VelasClient velasClient;
    private final CircuitBreaker circuitBreaker;

    private final ConcurrentMap<Pedido, CompletableFuture<List<Vela>>> emAndamento =
        new ConcurrentHashMap<>();

    public ConsultaDeVelas(VelasClient velasClient, CircuitBreaker circuitBreaker) {
        this.velasClient = velasClient;
        this.circuitBreaker = circuitBreaker;
    }

    /** Uma consulta: o ticker já normalizado, o intervalo, o início (ou null) e o limite. */
    public record Pedido(String ticker, IntervaloDeVela intervalo, Instant inicio, int limite) {
    }

    public List<Vela> consultar(Pedido pedido) {
        CompletableFuture<List<Vela>> nova = new CompletableFuture<>();
        CompletableFuture<List<Vela>> existente = emAndamento.putIfAbsent(pedido, nova);

        if (existente != null) {
            return esperar(pedido, existente);
        }

        try {
            List<Vela> velas = chamar(pedido);
            nova.complete(velas);
            return velas;
        } catch (RuntimeException ex) {
            nova.completeExceptionally(ex);
            throw ex;
        } finally {
            // quem espera nunca fica preso; numa futura já concluída isto não faz nada
            nova.completeExceptionally(new ServicoCotacaoIndisponivelException());
            emAndamento.remove(pedido, nova);
        }
    }

    private List<Vela> chamar(Pedido pedido) {
        try {
            return circuitBreaker.executeSupplier(() -> velasClient.buscarVelas(
                pedido.ticker(),
                pedido.intervalo(),
                pedido.inicio(),
                pedido.limite()
            ));
        } catch (CallNotPermittedException ex) {
            throw new ServicoCotacaoIndisponivelException(ex);
        }
    }

    private static List<Vela> esperar(Pedido pedido, CompletableFuture<List<Vela>> futura) {
        try {
            return futura.get(ESPERA_MAXIMA_POR_OUTRA_CONSULTA.toMillis(), TimeUnit.MILLISECONDS);
        } catch (ExecutionException ex) {
            if (ex.getCause() instanceof RuntimeException causa) {
                throw causa;
            }
            throw new IllegalStateException(ex.getCause());
        } catch (TimeoutException ex) {
            LOGGER.warn("A consulta de velas de {} feita por outra requisição não terminou a tempo.", pedido.ticker());
            throw new ServicoCotacaoIndisponivelException(ex);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new ServicoCotacaoIndisponivelException(ex);
        }
    }
}
