package br.com.criptovision.precos;

import br.com.criptovision.config.CotacaoConfiguration;
import br.com.criptovision.cotacao.service.ConsultaDeVelas;
import br.com.criptovision.exception.ServicoCotacaoIndisponivelException;
import br.com.criptovision.model.TipoTransacao;
import br.com.criptovision.model.Transacao;
import br.com.criptovision.model.Usuario;
import br.com.criptovision.precos.repository.PrecoDiarioRepository;
import br.com.criptovision.precos.service.PrecosDiariosService;
import br.com.criptovision.repository.TransacaoRepository;
import br.com.criptovision.repository.UsuarioRepository;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.NavigableMap;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Carga dos preços diários (etapa 2.4d) com uma Binance falsa e o banco H2 do contexto.
 * O serviço é montado à mão, com o relógio parado às 00h10 UTC de 2026-12-03.
 */
@SpringBootTest
@ActiveProfiles("test")
class PrecosDiariosServiceTest {

    private static final LocalDate HOJE = LocalDate.of(2026, 12, 3);
    private static final LocalDate ONTEM = HOJE.minusDays(1);

    @Autowired
    private PrecoDiarioRepository precoDiarioRepository;

    @Autowired
    private TransacaoRepository transacaoRepository;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private PlatformTransactionManager transactionManager;

    private VelasDiariasFalsas binance;
    private Usuario usuario;
    private Usuario outroUsuario;

    @BeforeEach
    void preparar() {
        precoDiarioRepository.deleteAll();
        transacaoRepository.deleteAll();
        usuarioRepository.deleteAll();
        usuario = usuarioRepository.saveAndFlush(new Usuario("usuario.precos", "hash"));
        outroUsuario = usuarioRepository.saveAndFlush(new Usuario("outro.precos", "hash"));
        binance = new VelasDiariasFalsas(HOJE);
    }

    @Test
    void historicoLongoDeveSerCarregadoEmBlocosDeMilDias() {
        binance.listar("BTC", LocalDate.of(2017, 8, 17));
        comprar(usuario, "BTC", "2023-01-01T15:00:00");

        PrecosDiariosService.Resultado resultado = servico(HOJE).atualizar();

        long dias = ChronoUnit.DAYS.between(LocalDate.of(2023, 1, 1), HOJE); // até ontem, inclusive
        assertThat(resultado.diasGravados()).isEqualTo(dias);
        assertThat(precoDiarioRepository.count()).isEqualTo(dias);
        assertThat(binance.chamadas()).extracting(VelasDiariasFalsas.Chamada::inicio)
            .containsExactly(LocalDate.of(2023, 1, 1), LocalDate.of(2023, 1, 1).plusDays(1000));
        assertThat(binance.chamadas()).allSatisfy(chamada -> assertThat(chamada.limite()).isEqualTo(1000));

        NavigableMap<LocalDate, BigDecimal> fechamentos =
            servico(HOJE).fechamentosEntre("bitcoin", LocalDate.of(2023, 1, 1), HOJE);
        assertThat(fechamentos.firstKey()).isEqualTo(LocalDate.of(2023, 1, 1));
        // a vela de hoje, ainda em formação, não é gravada
        assertThat(fechamentos.lastKey()).isEqualTo(ONTEM);
        assertThat(fechamentos.get(ONTEM)).isEqualByComparingTo(VelasDiariasFalsas.fechamento(ONTEM));
    }

    @Test
    void segundaExecucaoNoMesmoDiaNaoDeveChamarABinanceNemGravarNada() {
        binance.listar("ETH", LocalDate.of(2017, 8, 17));
        comprar(usuario, "ETH", "2026-11-01T10:00:00");
        servico(HOJE).atualizar();
        binance.esquecerChamadas();

        PrecosDiariosService.Resultado segunda = servico(HOJE).atualizar();

        assertThat(segunda.diasGravados()).isZero();
        assertThat(binance.chamadas()).isEmpty();
    }

    @Test
    void novoDiaDeveBuscarSoODiaQueFaltou() {
        binance.listar("ETH", LocalDate.of(2017, 8, 17));
        comprar(usuario, "ETH", "2026-11-01T10:00:00");
        servico(HOJE).atualizar();
        binance.esquecerChamadas();

        LocalDate amanha = HOJE.plusDays(1);
        binance.hoje(amanha);
        PrecosDiariosService.Resultado resultado = servico(amanha).atualizar();

        assertThat(resultado.diasGravados()).isEqualTo(1);
        assertThat(binance.chamadas()).singleElement()
            .satisfies(chamada -> assertThat(chamada.inicio()).isEqualTo(HOJE));
        assertThat(precoDiarioRepository.ultimaData("ETH")).contains(HOJE);
    }

    @Test
    void diasAntesDaListagemDevemFicarSemLinhaENuncaComZero() {
        binance.listar("SOL", LocalDate.of(2020, 8, 11));
        comprar(usuario, "SOL", "2020-08-01T10:00:00");

        servico(HOJE).atualizar();

        assertThat(precoDiarioRepository.primeiraData("SOL")).contains(LocalDate.of(2020, 8, 11));
        assertThat(servico(HOJE).fechamentosEntre("SOL", LocalDate.of(2020, 8, 1), LocalDate.of(2020, 8, 10)))
            .isEmpty();

        // a execução seguinte confere os dias antes do primeiro e não grava nada
        binance.esquecerChamadas();
        assertThat(servico(HOJE).atualizar().diasGravados()).isZero();
        assertThat(binance.chamadas()).singleElement()
            .satisfies(chamada -> assertThat(chamada.inicio()).isEqualTo(LocalDate.of(2020, 8, 1)));
    }

    @Test
    void diaSemVelaDeveFicarSemLinhaENaoSerBuscadoDeNovo() {
        LocalDate falha = LocalDate.of(2026, 11, 15);
        binance.listar("ADA", LocalDate.of(2018, 4, 17));
        binance.semVelaEm(falha);
        comprar(usuario, "ADA", "2026-11-10T10:00:00");

        servico(HOJE).atualizar();

        NavigableMap<LocalDate, BigDecimal> fechamentos =
            servico(HOJE).fechamentosEntre("ADA", LocalDate.of(2026, 11, 10), ONTEM);
        assertThat(fechamentos).doesNotContainKey(falha).containsKey(falha.minusDays(1)).containsKey(falha.plusDays(1));

        binance.esquecerChamadas();
        servico(HOJE).atualizar();
        assertThat(binance.chamadas()).isEmpty();
    }

    @Test
    void transacaoRetroativaDeveTrazerOsDiasAnterioresAoPrimeiro() {
        binance.listar("BTC", LocalDate.of(2017, 8, 17));
        comprar(usuario, "BTC", "2026-01-01T10:00:00");
        servico(HOJE).atualizar();
        binance.esquecerChamadas();

        // outro usuário lança uma compra mais antiga: o ticker passa a precisar de 2025
        comprar(outroUsuario, "BTC", "2025-12-01T10:00:00");
        PrecosDiariosService.Resultado resultado = servico(HOJE).atualizar();

        assertThat(resultado.diasGravados()).isEqualTo(31);
        assertThat(precoDiarioRepository.primeiraData("BTC")).contains(LocalDate.of(2025, 12, 1));
        assertThat(binance.chamadas()).singleElement()
            .satisfies(chamada -> assertThat(chamada.inicio()).isEqualTo(LocalDate.of(2025, 12, 1)));
    }

    @Test
    void tickerSemParDeveSerPuladoEOsOutrosSeguir() {
        binance.listar("BTC", LocalDate.of(2017, 8, 17));
        comprar(usuario, "BTC", "2026-11-30T10:00:00");
        comprar(usuario, "NAOLISTADA", "2026-11-30T10:00:00");

        PrecosDiariosService.Resultado resultado = servico(HOJE).atualizar();

        assertThat(resultado.tickersSemPar()).containsExactly("NAOLISTADA");
        assertThat(precoDiarioRepository.ultimaData("BTC")).contains(ONTEM);
        assertThat(precoDiarioRepository.primeiraData("NAOLISTADA")).isEmpty();
    }

    @Test
    void tickersDevemSerNormalizadosEOUsdtIgnorado() {
        binance.listar("BTC", LocalDate.of(2017, 8, 17));
        comprar(usuario, "bitcoin", "2026-11-28T10:00:00");
        comprar(outroUsuario, "BTC", "2026-11-30T10:00:00");
        comprar(usuario, "USDT", "2026-11-01T10:00:00");

        PrecosDiariosService.Resultado resultado = servico(HOJE).atualizar();

        assertThat(resultado.tickers()).isEqualTo(1);
        // desde a transação mais antiga entre "bitcoin" e "BTC"
        assertThat(precoDiarioRepository.primeiraData("BTC")).contains(LocalDate.of(2026, 11, 28));
        assertThat(binance.chamadas()).extracting(VelasDiariasFalsas.Chamada::ticker).containsOnly("BTC");
    }

    @Test
    void binanceForaDoArDeveInterromperMasManterOQueFoiGravado() {
        binance.listar("BTC", LocalDate.of(2017, 8, 17));
        comprar(usuario, "BTC", "2026-11-01T10:00:00");
        servico(HOJE).atualizar();

        binance.indisponivel(true);
        binance.hoje(HOJE.plusDays(1));
        assertThatThrownBy(() -> servico(HOJE.plusDays(1)).atualizar())
            .isInstanceOf(ServicoCotacaoIndisponivelException.class);
        assertThat(precoDiarioRepository.ultimaData("BTC")).contains(ONTEM);

        binance.indisponivel(false);
        assertThat(servico(HOJE.plusDays(1)).atualizar().diasGravados()).isEqualTo(1);
    }

    @Test
    void semTransacoesNaoDeveChamarABinance() {
        PrecosDiariosService.Resultado resultado = servico(HOJE).atualizar();

        assertThat(resultado.tickers()).isZero();
        assertThat(binance.chamadas()).isEmpty();
    }

    // --- apoio -------------------------------------------------------------------

    private PrecosDiariosService servico(LocalDate hoje) {
        Clock relogio = Clock.fixed(
            hoje.atStartOfDay(ZoneOffset.UTC).toInstant().plus(Duration.ofMinutes(10)),
            ZoneOffset.UTC
        );
        ConsultaDeVelas consulta = new ConsultaDeVelas(
            binance,
            CotacaoConfiguration.criarCircuitBreakerDaBinance(
                Duration.ofSeconds(30),
                Duration.ofSeconds(3),
                relogio,
                new SimpleMeterRegistry()
            )
        );
        return new PrecosDiariosService(precoDiarioRepository, consulta, transactionManager, relogio);
    }

    private void comprar(Usuario dono, String ticker, String dataUtc) {
        Transacao compra = new Transacao(ticker, BigDecimal.ONE, BigDecimal.TEN, TipoTransacao.COMPRA);
        compra.setData(LocalDateTime.parse(dataUtc));
        compra.setUsuario(dono);
        transacaoRepository.saveAndFlush(compra);
    }
}
