package br.com.criptovision.security;

import br.com.criptovision.observabilidade.MetricasCriptoVision;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Apaga uma vez por dia ({@code sessao.limpeza-cron}, em UTC) as famílias de sessão
 * expiradas há mais de {@code sessao.retencao-apos-expirar}.
 *
 * <p>A API roda numa instância só. Com mais de uma, cada instância rodaria a limpeza; o
 * {@code DELETE} é idempotente, mas uma trava distribuída (ShedLock ou similar) entra
 * junto com o cache distribuído das cotações (ROADMAP #28), quando houver mais de uma.
 */
@Component
public class LimpezaDeSessoes {

    private static final Logger LOGGER =
        LoggerFactory.getLogger(LimpezaDeSessoes.class);

    private final SessaoService sessaoService;
    private final MetricasCriptoVision metricas;

    public LimpezaDeSessoes(SessaoService sessaoService, MetricasCriptoVision metricas) {
        this.sessaoService = sessaoService;
        this.metricas = metricas;
    }

    @Scheduled(cron = "${sessao.limpeza-cron}", zone = "UTC")
    public void limpar() {
        try {
            int excluidos = sessaoService.excluirFamiliasExpiradas();
            LOGGER.info("Limpeza das sessões: {} tokens de famílias expiradas excluídos.", excluidos);
        } catch (RuntimeException ex) {
            // como um 500: vai para o log e para a métrica, e a próxima execução tenta de novo
            LOGGER.error("Falha na limpeza diária das sessões expiradas.", ex);
            metricas.erroInterno(ex);
        }
    }
}
