package br.com.criptovision.precos.service;

import br.com.criptovision.exception.ServicoCotacaoIndisponivelException;
import br.com.criptovision.observabilidade.MetricasCriptoVision;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Clock;

/**
 * Grava os fechamentos diários às 00h10 UTC ({@code precos.atualizacao-cron}), quando a
 * vela de ontem já fechou, e na subida da API, em segundo plano: a primeira carga (o
 * histórico de cada ativo desde a primeira transação) não atrasa a API. Uma falha da
 * Binance vai para o log e para a métrica, e a próxima execução continua de onde parou.
 */
@Component
public class AtualizacaoDosPrecosDiarios {

    private static final Logger LOGGER = LoggerFactory.getLogger(AtualizacaoDosPrecosDiarios.class);

    private final PrecosDiariosService precosDiariosService;
    private final MetricasCriptoVision metricas;
    private final TaskScheduler taskScheduler;
    private final Clock clock;
    private final boolean atualizarNaSubida;

    public AtualizacaoDosPrecosDiarios(
        PrecosDiariosService precosDiariosService,
        MetricasCriptoVision metricas,
        TaskScheduler taskScheduler,
        Clock clock,
        @Value("${precos.atualizar-na-subida:true}") boolean atualizarNaSubida
    ) {
        this.precosDiariosService = precosDiariosService;
        this.metricas = metricas;
        this.taskScheduler = taskScheduler;
        this.clock = clock;
        this.atualizarNaSubida = atualizarNaSubida;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void agendarNaSubida() {
        if (atualizarNaSubida) {
            taskScheduler.schedule(this::atualizar, clock.instant());
        }
    }

    @Scheduled(cron = "${precos.atualizacao-cron}", zone = "UTC")
    public void atualizar() {
        try {
            PrecosDiariosService.Resultado resultado = precosDiariosService.atualizar();
            metricas.atualizacaoDosPrecosDiarios(MetricasCriptoVision.RESULTADO_SUCESSO);

            if (resultado.diasGravados() > 0) {
                LOGGER.info(
                    "Preços diários atualizados: {} dias novos de {} ativos.",
                    resultado.diasGravados(),
                    resultado.tickers()
                );
            }
        } catch (ServicoCotacaoIndisponivelException ex) {
            metricas.atualizacaoDosPrecosDiarios(MetricasCriptoVision.RESULTADO_FALHA);
            LOGGER.warn("A Binance não respondeu na atualização dos preços diários: a próxima execução continua de onde parou.");
        } catch (RuntimeException ex) {
            metricas.atualizacaoDosPrecosDiarios(MetricasCriptoVision.RESULTADO_FALHA);
            metricas.erroInterno(ex);
            LOGGER.error("Falha inesperada na atualização dos preços diários.", ex);
        }
    }
}
