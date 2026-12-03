package br.com.criptovision.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Liga as tarefas agendadas ({@code @Scheduled}). A primeira é a limpeza diária das
 * sessões expiradas ({@code LimpezaDeSessoes}). A API roda numa instância só: com mais
 * de uma, as tarefas precisam de uma trava distribuída, que entra junto com o cache
 * distribuído das cotações (ROADMAP #28).
 */
@Configuration
@EnableScheduling
public class AgendamentoConfiguration {
}
