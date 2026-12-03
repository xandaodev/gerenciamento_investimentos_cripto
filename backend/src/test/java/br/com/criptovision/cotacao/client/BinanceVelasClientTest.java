package br.com.criptovision.cotacao.client;

import br.com.criptovision.cotacao.model.IntervaloDeVela;
import br.com.criptovision.cotacao.model.Vela;
import br.com.criptovision.exception.ServicoCotacaoIndisponivelException;
import br.com.criptovision.exception.TickerInvalidoException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

@ExtendWith(OutputCaptureExtension.class)
class BinanceVelasClientTest {

    // formato real do /api/v3/klines: arrays com instantes em ms e preços em texto
    private static final String DUAS_VELAS = """
        [
          [1764720000000, "91000.00000000", "93500.50000000", "90100.01000000", "92950.10000000",
           "15234.12345000", 1764806399999, "1400000000.1", 2100000, "7000.1", "650000000.2", "0"],
          [1764806400000, "92950.10000000", "94000.00000000", "92000.00000000", "93812.00000000",
           "820.50000000", 1764892799999, "77000000.3", 150000, "400.2", "37000000.4", "0"]
        ]
        """;

    private MockRestServiceServer server;
    private BinanceVelasClient client;

    @BeforeEach
    void preparar() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new BinanceVelasClient(builder.baseUrl("https://api.binance.test/api/v3").build());
    }

    @Test
    void deveConverterAsVelasDoKlines() {
        server.expect(requestTo(containsString("/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=500")))
            .andExpect(requestTo(not(containsString("startTime"))))
            .andExpect(method(HttpMethod.GET))
            .andRespond(withSuccess(DUAS_VELAS, MediaType.APPLICATION_JSON));

        List<Vela> velas = client.buscarVelas("BTC", IntervaloDeVela.UM_DIA, null, 500);

        assertThat(velas).hasSize(2);
        Vela primeira = velas.getFirst();
        assertThat(primeira.abertaEm()).isEqualTo(Instant.parse("2025-12-03T00:00:00Z"));
        assertThat(primeira.fechadaEm()).isEqualTo(Instant.parse("2025-12-03T23:59:59.999Z"));
        // texto exato, sem os zeros à direita
        assertThat(primeira.abertura().toPlainString()).isEqualTo("91000");
        assertThat(primeira.maxima().toPlainString()).isEqualTo("93500.5");
        assertThat(primeira.minima().toPlainString()).isEqualTo("90100.01");
        assertThat(primeira.fechamento().toPlainString()).isEqualTo("92950.1");
        assertThat(primeira.volume().toPlainString()).isEqualTo("15234.12345");
        server.verify();
    }

    @Test
    void inicioDeveIrComoStartTimeEmMilissegundos() {
        server.expect(requestTo(containsString("interval=1M&limit=1000&startTime=1735689600000")))
            .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));

        assertThat(client.buscarVelas("ETH", IntervaloDeVela.UM_MES, Instant.parse("2025-01-01T00:00:00Z"), 1000))
            .isEmpty();
        server.verify();
    }

    @Test
    void parInexistenteDeveVirarTickerInvalido() {
        server.expect(requestTo(containsString("symbol=NAOEXISTEUSDT")))
            .andRespond(withStatus(HttpStatus.BAD_REQUEST)
                .contentType(MediaType.APPLICATION_JSON)
                .body("{\"code\":-1121,\"msg\":\"Invalid symbol.\"}"));

        assertThatThrownBy(() -> client.buscarVelas("NAOEXISTE", IntervaloDeVela.UMA_HORA, null, 10))
            .isInstanceOf(TickerInvalidoException.class);
    }

    @Test
    void limiteDaBinanceDeveVirarIndisponibilidadeComLog(CapturedOutput saida) {
        server.expect(requestTo(containsString("/klines")))
            .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));

        assertThatThrownBy(() -> client.buscarVelas("BTC", IntervaloDeVela.UM_DIA, null, 10))
            .isInstanceOf(ServicoCotacaoIndisponivelException.class);
        assertThat(saida.getOut()).contains("limitou as consultas").contains("HTTP 429");
    }

    @Test
    void banimentoTemporarioDaBinanceDeveVirarIndisponibilidade(CapturedOutput saida) {
        server.expect(requestTo(containsString("/klines")))
            .andRespond(withStatus(HttpStatus.I_AM_A_TEAPOT));

        assertThatThrownBy(() -> client.buscarVelas("BTC", IntervaloDeVela.UM_DIA, null, 10))
            .isInstanceOf(ServicoCotacaoIndisponivelException.class);
        assertThat(saida.getOut()).contains("HTTP 418");
    }

    @Test
    void erroDoServidorDeveVirarIndisponibilidade() {
        server.expect(requestTo(containsString("/klines")))
            .andRespond(withStatus(HttpStatus.BAD_GATEWAY));

        assertThatThrownBy(() -> client.buscarVelas("BTC", IntervaloDeVela.UM_DIA, null, 10))
            .isInstanceOf(ServicoCotacaoIndisponivelException.class);
    }

    @Test
    void respostaForaDoFormatoDeveVirarIndisponibilidadeENuncaZero() {
        server.expect(requestTo(containsString("/klines")))
            .andRespond(withSuccess("[[1764720000000, 91000.0, \"1\", \"1\", \"1\", \"1\", 1764806399999]]",
                MediaType.APPLICATION_JSON));
        assertThatThrownBy(() -> client.buscarVelas("BTC", IntervaloDeVela.UM_DIA, null, 10))
            .isInstanceOf(ServicoCotacaoIndisponivelException.class);

        server.reset();
        server.expect(requestTo(containsString("/klines")))
            .andRespond(withSuccess("[[1764720000000, \"1\", \"1\"]]", MediaType.APPLICATION_JSON));
        assertThatThrownBy(() -> client.buscarVelas("BTC", IntervaloDeVela.UM_DIA, null, 10))
            .isInstanceOf(ServicoCotacaoIndisponivelException.class);

        server.reset();
        server.expect(requestTo(containsString("/klines")))
            .andRespond(withSuccess("[[1764720000000, \"-1\", \"1\", \"1\", \"1\", \"1\", 1764806399999]]",
                MediaType.APPLICATION_JSON));
        assertThatThrownBy(() -> client.buscarVelas("BTC", IntervaloDeVela.UM_DIA, null, 10))
            .isInstanceOf(ServicoCotacaoIndisponivelException.class);
    }

    @Test
    void limiteForaDoQueABinanceAceitaDeveSerRecusadoAntesDaChamada() {
        assertThatThrownBy(() -> client.buscarVelas("BTC", IntervaloDeVela.UM_DIA, null, 1001))
            .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> client.buscarVelas("BTC", IntervaloDeVela.UM_DIA, null, 0))
            .isInstanceOf(IllegalArgumentException.class);
        server.verify();
    }
}
