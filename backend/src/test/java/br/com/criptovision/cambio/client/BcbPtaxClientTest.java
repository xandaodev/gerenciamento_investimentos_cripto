package br.com.criptovision.cambio.client;

import br.com.criptovision.cambio.model.BoletimPtax;
import br.com.criptovision.exception.CambioIndisponivelException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

/** O formato da API Olinda foi conferido contra o Banco Central em 2026-12-03. */
class BcbPtaxClientTest {

    private static final String BASE = "https://olinda.bcb.test/olinda/servico/PTAX/versao/v1/odata";

    private MockRestServiceServer server;
    private BcbPtaxClient client;

    @BeforeEach
    void preparar() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new BcbPtaxClient(builder.build(), BASE);
    }

    @Test
    void deveMontarAConsultaDoPeriodoComAsDatasNoFormatoDaOlinda() {
        server.expect(requestTo(BASE
                + "/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)"
                + "?@dataInicial='11-28-2026'&@dataFinalCotacao='12-02-2026'"
                + "&$top=1000&$format=json&$select=cotacaoCompra,cotacaoVenda,dataHoraCotacao"))
            .andExpect(method(HttpMethod.GET))
            .andRespond(withSuccess("""
                {"@odata.context":"https://was-p.bcnet.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata$metadata#_CotacaoDolarPeriodo(cotacaoCompra,cotacaoVenda,dataHoraCotacao)",
                 "value":[
                   {"cotacaoCompra":5.59060,"cotacaoVenda":5.59120,"dataHoraCotacao":"2026-12-02 13:03:17.77758"},
                   {"cotacaoCompra":5.54950,"cotacaoVenda":5.55010,"dataHoraCotacao":"2026-11-30 13:07:36.316876"},
                   {"cotacaoCompra":5.56800,"cotacaoVenda":5.56860,"dataHoraCotacao":"2026-12-01 13:08:23.32688"}
                 ]}
                """, MediaType.APPLICATION_JSON));

        List<BoletimPtax> boletins = client.buscarPeriodo(
            LocalDate.of(2026, 11, 28),
            LocalDate.of(2026, 12, 2)
        );

        server.verify();
        // em ordem de data, mesmo que a resposta venha fora de ordem
        assertThat(boletins).extracting(BoletimPtax::data).containsExactly(
            LocalDate.of(2026, 11, 30),
            LocalDate.of(2026, 12, 1),
            LocalDate.of(2026, 12, 2)
        );

        BoletimPtax ultimo = boletins.get(2);
        // o valor exato do JSON, sem passar por double; o zero à direita sai
        assertThat(ultimo.venda()).isEqualTo(new BigDecimal("5.5912"));
        assertThat(ultimo.compra()).isEqualTo(new BigDecimal("5.5906"));
        // 13:03 em Brasília (UTC-3) são 16:03 em UTC
        assertThat(ultimo.publicadaEm()).isEqualTo(Instant.parse("2026-12-02T16:03:17.777580Z"));
    }

    @Test
    void deveAceitarBoletinsAntigosComUmaCasaNaFracaoDeSegundo() {
        server.expect(requestTo(org.hamcrest.Matchers.containsString("@dataInicial='01-01-2009'")))
            .andRespond(withSuccess("""
                {"value":[{"cotacaoCompra":2.32900,"cotacaoVenda":2.32980,"dataHoraCotacao":"2009-01-02 17:48:00.0"}]}
                """, MediaType.APPLICATION_JSON));

        List<BoletimPtax> boletins = client.buscarPeriodo(
            LocalDate.of(2009, 1, 1),
            LocalDate.of(2009, 12, 31)
        );

        // em janeiro de 2009 havia horário de verão em Brasília (UTC-2)
        assertThat(boletins).singleElement().satisfies(boletim -> {
            assertThat(boletim.data()).isEqualTo(LocalDate.of(2009, 1, 2));
            assertThat(boletim.venda()).isEqualTo(new BigDecimal("2.3298"));
            assertThat(boletim.publicadaEm()).isEqualTo(Instant.parse("2009-01-02T19:48:00Z"));
        });
    }

    @Test
    void periodoSemBoletimDeveVoltarVazio() {
        // fim de semana, feriado ou o dia de hoje antes das 13h
        server.expect(requestTo(org.hamcrest.Matchers.containsString("CotacaoDolarPeriodo")))
            .andRespond(withSuccess("""
                {"@odata.context":"x","value":[]}
                """, MediaType.APPLICATION_JSON));

        assertThat(client.buscarPeriodo(LocalDate.of(2026, 12, 5), LocalDate.of(2026, 12, 6)))
            .isEmpty();
    }

    @Test
    void erroDoBancoCentralDeveVirarCambioIndisponivel() {
        server.expect(requestTo(org.hamcrest.Matchers.containsString("CotacaoDolarPeriodo")))
            .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR));

        assertThatThrownBy(() -> client.buscarPeriodo(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 2)))
            .isInstanceOf(CambioIndisponivelException.class)
            .hasMessageContaining("500");
    }

    @Test
    void respostaSemListaDeveVirarCambioIndisponivel() {
        server.expect(requestTo(org.hamcrest.Matchers.containsString("CotacaoDolarPeriodo")))
            .andRespond(withSuccess("{\"erro\":\"manutenção\"}", MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> client.buscarPeriodo(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 2)))
            .isInstanceOf(CambioIndisponivelException.class);
    }

    @Test
    void taxaZeradaOuForaDaEscalaDeveRecusarAResposta() {
        server.expect(requestTo(org.hamcrest.Matchers.containsString("CotacaoDolarPeriodo")))
            .andRespond(withSuccess("""
                {"value":[{"cotacaoCompra":0,"cotacaoVenda":5.5,"dataHoraCotacao":"2026-12-02 13:03:17.7"}]}
                """, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> client.buscarPeriodo(LocalDate.of(2026, 12, 2), LocalDate.of(2026, 12, 2)))
            .isInstanceOf(CambioIndisponivelException.class)
            .hasMessageContaining("compra");

        server.reset();
        server.expect(requestTo(org.hamcrest.Matchers.containsString("CotacaoDolarPeriodo")))
            .andRespond(withSuccess("""
                {"value":[{"cotacaoCompra":5.1234567,"cotacaoVenda":5.5,"dataHoraCotacao":"2026-12-02 13:03:17.7"}]}
                """, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> client.buscarPeriodo(LocalDate.of(2026, 12, 2), LocalDate.of(2026, 12, 2)))
            .isInstanceOf(CambioIndisponivelException.class)
            .hasMessageContaining("fora do esperado");
    }

    @Test
    void dataForaDoFormatoDeveRecusarAResposta() {
        server.expect(requestTo(org.hamcrest.Matchers.containsString("CotacaoDolarPeriodo")))
            .andRespond(withSuccess("""
                {"value":[{"cotacaoCompra":5.5,"cotacaoVenda":5.5,"dataHoraCotacao":"02/12/2026 13:03"}]}
                """, MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> client.buscarPeriodo(LocalDate.of(2026, 12, 2), LocalDate.of(2026, 12, 2)))
            .isInstanceOf(CambioIndisponivelException.class)
            .hasMessageContaining("formato");
    }
}
