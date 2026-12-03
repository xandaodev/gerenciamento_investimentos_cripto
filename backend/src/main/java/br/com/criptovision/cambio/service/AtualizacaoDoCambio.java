package br.com.criptovision.cambio.service;

import br.com.criptovision.exception.CambioIndisponivelException;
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
 * Atualiza a PTAX na subida da API e, nos dias úteis, a cada 30 minutos das 13h às 19h
 * de Brasília ({@code cambio.atualizacao-cron}): o boletim de fechamento sai por volta
 * das 13h. Em feriado, as consultas só voltam vazias.
 *
 * <p>A execução da subida vai para o agendador, em segundo plano: a primeira carga
 * (o histórico desde 2009) não atrasa a API. Uma falha do Banco Central não derruba
 * nada: vai para o log e para a métrica, e a próxima execução tenta de novo.
 */
@Component
public class AtualizacaoDoCambio {

    private static final Logger LOGGER = LoggerFactory.getLogger(AtualizacaoDoCambio.class);

    private final CambioService cambioService;
    private final MetricasCriptoVision metricas;
    private final TaskScheduler taskScheduler;
    private final Clock clock;
    private final boolean atualizarNaSubida;

    public AtualizacaoDoCambio(
        CambioService cambioService,
        MetricasCriptoVision metricas,
        TaskScheduler taskScheduler,
        Clock clock,
        @Value("${cambio.atualizar-na-subida:true}") boolean atualizarNaSubida
    ) {
        this.cambioService = cambioService;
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

    @Scheduled(cron = "${cambio.atualizacao-cron}", zone = "America/Sao_Paulo")
    public void atualizar() {
        try {
            int gravados = cambioService.atualizar();
            metricas.atualizacaoDoCambio(MetricasCriptoVision.RESULTADO_SUCESSO);

            if (gravados > 0) {
                LOGGER.info("PTAX atualizada: {} boletins novos.", gravados);
            }
        } catch (CambioIndisponivelException ex) {
            metricas.atualizacaoDoCambio(MetricasCriptoVision.RESULTADO_FALHA);
            LOGGER.warn(
                "Não foi possível atualizar a PTAX ({}). O câmbio segue com o último boletim gravado.",
                ex.getMessage()
            );
        } catch (RuntimeException ex) {
            // como um 500: vai para o log e para a métrica, e a próxima execução tenta de novo
            metricas.atualizacaoDoCambio(MetricasCriptoVision.RESULTADO_FALHA);
            metricas.erroInterno(ex);
            LOGGER.error("Falha inesperada na atualização da PTAX.", ex);
        }
    }
}
