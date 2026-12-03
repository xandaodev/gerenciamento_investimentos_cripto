package br.com.criptovision.precos;

import br.com.criptovision.exception.ServicoCotacaoIndisponivelException;
import br.com.criptovision.observabilidade.MetricasCriptoVision;
import br.com.criptovision.precos.service.AtualizacaoDosPrecosDiarios;
import br.com.criptovision.precos.service.PrecosDiariosService;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.scheduling.TaskScheduler;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** O agendamento dos preços diários: nunca derruba nada, e cada resultado vai para a métrica. */
class AtualizacaoDosPrecosDiariosTest {

    private PrecosDiariosService servico;
    private TaskScheduler agendador;
    private SimpleMeterRegistry registro;
    private final Clock relogio = Clock.fixed(Instant.parse("2026-12-03T00:10:00Z"), ZoneOffset.UTC);

    @BeforeEach
    void preparar() {
        servico = mock(PrecosDiariosService.class);
        agendador = mock(TaskScheduler.class);
        registro = new SimpleMeterRegistry();
    }

    @Test
    void sucessoDeveIrParaAMetrica() {
        when(servico.atualizar()).thenReturn(new PrecosDiariosService.Resultado(2, 10, List.of()));

        atualizacao(true).atualizar();

        assertThat(contagem(MetricasCriptoVision.RESULTADO_SUCESSO)).isEqualTo(1);
    }

    @Test
    void binanceForaDoArDeveVirarFalhaSemLancar() {
        when(servico.atualizar()).thenThrow(new ServicoCotacaoIndisponivelException());

        atualizacao(true).atualizar();

        assertThat(contagem(MetricasCriptoVision.RESULTADO_FALHA)).isEqualTo(1);
        assertThat(registro.find("criptovision.erros.internos").counter()).isNull();
    }

    @Test
    void erroInesperadoDeveVirarFalhaEErroInterno() {
        when(servico.atualizar()).thenThrow(new IllegalStateException("bug"));

        atualizacao(true).atualizar();

        assertThat(contagem(MetricasCriptoVision.RESULTADO_FALHA)).isEqualTo(1);
        assertThat(registro.find("criptovision.erros.internos").counter()).isNotNull();
    }

    @Test
    void subidaSoDeveAgendarQuandoLigada() {
        atualizacao(false).agendarNaSubida();
        verify(agendador, never()).schedule(any(Runnable.class), any(Instant.class));

        atualizacao(true).agendarNaSubida();
        verify(agendador).schedule(any(Runnable.class), any(Instant.class));
    }

    private AtualizacaoDosPrecosDiarios atualizacao(boolean naSubida) {
        return new AtualizacaoDosPrecosDiarios(servico, new MetricasCriptoVision(registro), agendador, relogio, naSubida);
    }

    private double contagem(String resultado) {
        var contador = registro.find(MetricasCriptoVision.ATUALIZACAO_DOS_PRECOS_DIARIOS)
            .tag("resultado", resultado)
            .counter();
        return contador == null ? 0 : contador.count();
    }
}
