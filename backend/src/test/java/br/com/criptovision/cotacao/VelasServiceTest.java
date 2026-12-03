package br.com.criptovision.cotacao;

import br.com.criptovision.config.CotacaoConfiguration;
import br.com.criptovision.cotacao.client.VelasClient;
import br.com.criptovision.cotacao.model.IntervaloDeVela;
import br.com.criptovision.cotacao.model.Vela;
import br.com.criptovision.cotacao.model.VelasDoAtivo;
import br.com.criptovision.cotacao.service.ConsultaDeVelas;
import br.com.criptovision.cotacao.service.VelasService;
import br.com.criptovision.exception.ServicoCotacaoIndisponivelException;
import br.com.criptovision.exception.TickerInvalidoException;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Cache, fallback e coalescência das velas, com o relógio sob controle. */
class VelasServiceTest {

    private static final Instant INICIO = Instant.parse("2026-12-03T12:00:00Z");

    private ProvedorFalso provedor;
    private RelogioAjustavel relogio;
    private VelasService service;

    @BeforeEach
    void preparar() {
        provedor = new ProvedorFalso();
        relogio = new RelogioAjustavel(INICIO);
        ConsultaDeVelas consulta = new ConsultaDeVelas(
            provedor,
            CotacaoConfiguration.criarCircuitBreakerDaBinance(
                Duration.ofSeconds(30),
                Duration.ofSeconds(3),
                relogio,
                new SimpleMeterRegistry()
            )
        );
        service = new VelasService(consulta, relogio);
    }

    @Test
    void limiteMenorDeveSairDoMesmoCacheComAsVelasMaisRecentes() {
        VelasDoAtivo duzentas = service.buscar("BTC", IntervaloDeVela.UM_DIA, 200);
        VelasDoAtivo tres = service.buscar("bitcoin", IntervaloDeVela.UM_DIA, 3);

        assertThat(provedor.chamadas.get()).isEqualTo(1);
        assertThat(provedor.ultimoLimite).isEqualTo(VelasService.VELAS_POR_CONSULTA);
        assertThat(duzentas.velas()).hasSize(200);
        assertThat(tres.ticker()).isEqualTo("BTC");
        // as três mais recentes, da mais antiga para a mais nova
        assertThat(tres.velas()).extracting(vela -> vela.fechamento().intValue()).containsExactly(498, 499, 500);
        assertThat(tres.desatualizadas()).isFalse();
    }

    @Test
    void tempoNoCacheDeveDependerDoIntervalo() {
        service.buscar("BTC", IntervaloDeVela.QUINZE_MINUTOS, 10);
        service.buscar("BTC", IntervaloDeVela.UM_DIA, 10);
        assertThat(provedor.chamadas.get()).isEqualTo(2);

        relogio.avancar(Duration.ofSeconds(31));
        service.buscar("BTC", IntervaloDeVela.QUINZE_MINUTOS, 10); // 30 s: expirou
        service.buscar("BTC", IntervaloDeVela.UM_DIA, 10);         // 5 min: ainda vale
        assertThat(provedor.chamadas.get()).isEqualTo(3);

        relogio.avancar(Duration.ofMinutes(5));
        service.buscar("BTC", IntervaloDeVela.UM_DIA, 10);
        assertThat(provedor.chamadas.get()).isEqualTo(4);
    }

    @Test
    void comABinanceForaDoArDeveUsarAConsultaAnteriorMarcada() {
        VelasDoAtivo primeira = service.buscar("ETH", IntervaloDeVela.UMA_HORA, 5);

        relogio.avancar(Duration.ofMinutes(2));
        provedor.indisponivel = true;
        VelasDoAtivo fallback = service.buscar("ETH", IntervaloDeVela.UMA_HORA, 5);

        assertThat(fallback.desatualizadas()).isTrue();
        assertThat(fallback.obtidasEm()).isEqualTo(primeira.obtidasEm());
        assertThat(fallback.velas()).isEqualTo(primeira.velas());

        // depois de um dia, a consulta anterior não serve mais
        relogio.avancar(Duration.ofDays(1));
        assertThatThrownBy(() -> service.buscar("ETH", IntervaloDeVela.UMA_HORA, 5))
            .isInstanceOf(ServicoCotacaoIndisponivelException.class);
    }

    @Test
    void semConsultaAnteriorAFalhaDeveVirar503() {
        provedor.indisponivel = true;

        assertThatThrownBy(() -> service.buscar("SOL", IntervaloDeVela.UM_DIA, 5))
            .isInstanceOf(ServicoCotacaoIndisponivelException.class);
    }

    @Test
    void tickerInvalidoDeveFicarGuardadoPorDezMinutos() {
        assertThatThrownBy(() -> service.buscar("NAOEXISTE", IntervaloDeVela.UM_DIA, 5))
            .isInstanceOf(TickerInvalidoException.class);
        assertThatThrownBy(() -> service.buscar("NAOEXISTE", IntervaloDeVela.UMA_HORA, 5))
            .isInstanceOf(TickerInvalidoException.class);
        assertThat(provedor.chamadas.get()).isEqualTo(1);

        relogio.avancar(Duration.ofMinutes(10));
        assertThatThrownBy(() -> service.buscar("NAOEXISTE", IntervaloDeVela.UM_DIA, 5))
            .isInstanceOf(TickerInvalidoException.class);
        assertThat(provedor.chamadas.get()).isEqualTo(2);
    }

    @Test
    void usdtELimiteForaDaFaixaDevemSerRecusadosSemChamarABinance() {
        assertThatThrownBy(() -> service.buscar("usdt", IntervaloDeVela.UM_DIA, 5))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("vale sempre 1");
        assertThatThrownBy(() -> service.buscar("BTC", IntervaloDeVela.UM_DIA, 501))
            .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.buscar("BTC", IntervaloDeVela.UM_DIA, 0))
            .isInstanceOf(IllegalArgumentException.class);
        assertThat(provedor.chamadas.get()).isZero();
    }

    @Test
    void consultasSimultaneasDoMesmoParDevemEsperarAMesmaChamada() throws Exception {
        provedor.segurar = new CountDownLatch(1);
        CountDownLatch dentroDaChamada = new CountDownLatch(1);
        provedor.entrou = dentroDaChamada;

        try (ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor()) {
            Future<VelasDoAtivo> primeira = executor.submit(() -> service.buscar("BTC", IntervaloDeVela.UMA_HORA, 10));
            assertThat(dentroDaChamada.await(5, TimeUnit.SECONDS)).isTrue();

            List<Future<VelasDoAtivo>> outras = new ArrayList<>();
            for (int i = 0; i < 5; i++) {
                outras.add(executor.submit(() -> service.buscar("BTC", IntervaloDeVela.UMA_HORA, 10)));
            }
            // dá tempo das outras chegarem à consulta em andamento
            Thread.sleep(200);
            provedor.segurar.countDown();

            assertThat(primeira.get(5, TimeUnit.SECONDS).velas()).hasSize(10);
            for (Future<VelasDoAtivo> outra : outras) {
                assertThat(outra.get(5, TimeUnit.SECONDS).velas()).hasSize(10);
            }
        }

        assertThat(provedor.chamadas.get()).isEqualTo(1);
    }

    // --- apoio -------------------------------------------------------------------

    private static final class ProvedorFalso implements VelasClient {

        final AtomicInteger chamadas = new AtomicInteger();
        volatile boolean indisponivel;
        volatile int ultimoLimite;
        volatile CountDownLatch segurar;
        volatile CountDownLatch entrou;

        @Override
        public List<Vela> buscarVelas(String ticker, IntervaloDeVela intervalo, Instant inicio, int limite) {
            chamadas.incrementAndGet();
            ultimoLimite = limite;

            if (entrou != null) {
                entrou.countDown();
            }
            if (segurar != null) {
                try {
                    segurar.await(5, TimeUnit.SECONDS);
                } catch (InterruptedException ex) {
                    Thread.currentThread().interrupt();
                }
            }
            if (indisponivel) {
                throw new ServicoCotacaoIndisponivelException();
            }
            if (ticker.equals("NAOEXISTE")) {
                throw new TickerInvalidoException(ticker);
            }

            List<Vela> velas = new ArrayList<>();
            Instant abertura = Instant.parse("2025-01-01T00:00:00Z");
            for (int i = 1; i <= limite; i++) {
                BigDecimal preco = BigDecimal.valueOf(i);
                velas.add(new Vela(abertura, preco, preco, preco, preco, BigDecimal.ONE, abertura.plusSeconds(59)));
                abertura = abertura.plus(Duration.ofHours(1));
            }
            return velas;
        }
    }

    private static final class RelogioAjustavel extends Clock {

        private volatile Instant agora;

        private RelogioAjustavel(Instant agora) {
            this.agora = agora;
        }

        void avancar(Duration duracao) {
            agora = agora.plus(duracao);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return agora;
        }
    }
}
