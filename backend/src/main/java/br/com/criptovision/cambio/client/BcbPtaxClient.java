package br.com.criptovision.cambio.client;

import br.com.criptovision.cambio.model.BoletimPtax;
import br.com.criptovision.exception.CambioIndisponivelException;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoField;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * PTAX de fechamento pela API Olinda do Banco Central ({@code CotacaoDolarPeriodo}), que
 * traz compra, venda e o horário de cada boletim. A SGS 1 só tem a venda.
 *
 * <p>Fora do circuit breaker da Binance, com timeouts próprios ({@code cambio.http.*}):
 * a consulta roda só no agendamento, nunca numa requisição de usuário.
 */
@Component
public class BcbPtaxClient implements PtaxClient {

    private static final Logger LOGGER = LoggerFactory.getLogger(BcbPtaxClient.class);

    /** Os horários dos boletins são de Brasília. */
    public static final ZoneId FUSO_DO_BOLETIM = ZoneId.of("America/Sao_Paulo");

    // a Olinda recebe as datas como 'MM-dd-aaaa', entre aspas simples
    private static final DateTimeFormatter DATA_DA_CONSULTA =
        DateTimeFormatter.ofPattern("MM-dd-uuuu");

    // "2026-12-02 13:03:17.77758": as frações de segundo variam de 1 a 6 dígitos
    private static final DateTimeFormatter DATA_HORA_DO_BOLETIM = new DateTimeFormatterBuilder()
        .appendPattern("uuuu-MM-dd HH:mm:ss")
        .optionalStart()
        .appendFraction(ChronoField.NANO_OF_SECOND, 0, 9, true)
        .optionalEnd()
        .toFormatter();

    // o mesmo DECIMAL(12, 6) da coluna: um valor fora disso não é uma PTAX
    private static final int ESCALA_MAXIMA = 6;
    private static final int DIGITOS_INTEIROS_MAXIMOS = 6;

    // um ano tem uns 250 boletins; o limite padrão da Olinda poderia cortar a lista
    private static final int LIMITE_DE_BOLETINS = 1000;

    private final RestClient restClient;
    private final String baseUrl;

    @Autowired
    public BcbPtaxClient(
        RestClient.Builder restClientBuilder,
        @Value("${cambio.bcb.base-url}") String baseUrl,
        @Value("${cambio.http.connect-timeout:5s}") Duration connectTimeout,
        @Value("${cambio.http.read-timeout:30s}") Duration readTimeout
    ) {
        HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(connectTimeout)
            .build();

        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(readTimeout);

        this.restClient = restClientBuilder
            .requestFactory(requestFactory)
            .build();
        this.baseUrl = baseUrl;
    }

    BcbPtaxClient(RestClient restClient, String baseUrl) {
        this.restClient = restClient;
        this.baseUrl = baseUrl;
    }

    @Override
    public List<BoletimPtax> buscarPeriodo(LocalDate inicio, LocalDate fim) {
        if (fim.isBefore(inicio)) {
            throw new IllegalArgumentException("O fim do período vem antes do início.");
        }

        RespostaOlinda resposta;

        try {
            resposta = restClient
                .get()
                .uri(montarUri(inicio, fim))
                .retrieve()
                .onStatus(
                    HttpStatusCode::isError,
                    (request, response) -> {
                        LOGGER.warn("O Banco Central respondeu HTTP {} à consulta da PTAX.",
                            response.getStatusCode().value());
                        throw new CambioIndisponivelException(
                            "O Banco Central respondeu HTTP " + response.getStatusCode().value() + "."
                        );
                    }
                )
                .body(RespostaOlinda.class);
        } catch (CambioIndisponivelException ex) {
            throw ex;
        } catch (RestClientException ex) {
            throw new CambioIndisponivelException("Falha ao consultar a PTAX no Banco Central.", ex);
        }

        if (resposta == null || resposta.value() == null) {
            throw new CambioIndisponivelException("O Banco Central respondeu sem a lista de boletins.");
        }

        List<BoletimPtax> boletins = new ArrayList<>();
        for (BoletimOlinda boletim : resposta.value()) {
            boletins.add(converter(boletim));
        }
        boletins.sort(Comparator.comparing(BoletimPtax::data));

        return boletins;
    }

    // a URI vai montada, sem passar pelo codificador de templates: a Olinda espera as
    // aspas, a arroba e o cifrão literais
    private URI montarUri(LocalDate inicio, LocalDate fim) {
        return URI.create(baseUrl
            + "/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)"
            + "?@dataInicial='" + DATA_DA_CONSULTA.format(inicio) + "'"
            + "&@dataFinalCotacao='" + DATA_DA_CONSULTA.format(fim) + "'"
            + "&$top=" + LIMITE_DE_BOLETINS
            + "&$format=json"
            + "&$select=cotacaoCompra,cotacaoVenda,dataHoraCotacao");
    }

    private static BoletimPtax converter(BoletimOlinda boletim) {
        if (boletim == null || boletim.dataHoraCotacao() == null) {
            throw new CambioIndisponivelException("Boletim da PTAX sem data.");
        }

        LocalDateTime dataHora;
        try {
            dataHora = LocalDateTime.parse(boletim.dataHoraCotacao().trim(), DATA_HORA_DO_BOLETIM);
        } catch (DateTimeParseException ex) {
            throw new CambioIndisponivelException(
                "Boletim da PTAX com data fora do formato: " + boletim.dataHoraCotacao(), ex
            );
        }

        return new BoletimPtax(
            dataHora.toLocalDate(),
            validarTaxa(boletim.cotacaoCompra(), "compra", dataHora),
            validarTaxa(boletim.cotacaoVenda(), "venda", dataHora),
            dataHora.atZone(FUSO_DO_BOLETIM).toInstant()
        );
    }

    private static BigDecimal validarTaxa(BigDecimal taxa, String nome, LocalDateTime dataHora) {
        if (taxa == null || taxa.signum() <= 0) {
            throw new CambioIndisponivelException(
                "Boletim da PTAX de " + dataHora + " sem a taxa de " + nome + " positiva."
            );
        }

        BigDecimal semZeros = taxa.stripTrailingZeros();
        int escala = Math.max(semZeros.scale(), 0);

        if (escala > ESCALA_MAXIMA || semZeros.precision() - semZeros.scale() > DIGITOS_INTEIROS_MAXIMOS) {
            throw new CambioIndisponivelException(
                "Boletim da PTAX de " + dataHora + " com a taxa de " + nome + " fora do esperado: " + taxa
            );
        }

        return semZeros.setScale(escala);
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record RespostaOlinda(List<BoletimOlinda> value) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record BoletimOlinda(
        BigDecimal cotacaoCompra,
        BigDecimal cotacaoVenda,
        String dataHoraCotacao
    ) {
    }
}
