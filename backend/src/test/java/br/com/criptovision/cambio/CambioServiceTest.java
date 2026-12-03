package br.com.criptovision.cambio;

import br.com.criptovision.cambio.client.PtaxClient;
import br.com.criptovision.cambio.model.BoletimPtax;
import br.com.criptovision.cambio.model.CambioPtax;
import br.com.criptovision.cambio.model.CambioUsdBrl;
import br.com.criptovision.cambio.repository.CambioPtaxRepository;
import br.com.criptovision.cambio.service.CambioService;
import br.com.criptovision.exception.CambioIndisponivelException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CambioServiceTest {

    @Mock
    private PtaxClient ptaxClient;

    @Mock
    private CambioPtaxRepository repository;

    // segunda-feira, 07/12/2026
    private static final LocalDate SEGUNDA = LocalDate.of(2026, 12, 7);
    private static final LocalDate SEXTA = LocalDate.of(2026, 12, 4);

    private CambioService servicoEm(String instanteUtc) {
        return new CambioService(ptaxClient, repository, Clock.fixed(Instant.parse(instanteUtc), ZoneOffset.UTC));
    }

    private static CambioPtax gravada(LocalDate data, String venda) {
        BigDecimal taxa = new BigDecimal(venda);
        return new CambioPtax(data, taxa.subtract(new BigDecimal("0.0006")), taxa, data.atTime(16, 5));
    }

    private static BoletimPtax boletim(LocalDate data, String venda) {
        BigDecimal taxa = new BigDecimal(venda);
        return new BoletimPtax(data, taxa.subtract(new BigDecimal("0.0006")), taxa,
            data.atTime(16, 5).toInstant(ZoneOffset.UTC));
    }

    @Test
    void hojeDeveSerODiaDeBrasiliaENaoODeUtc() {
        // 01:00 UTC de terça ainda é segunda às 22h em Brasília
        assertThat(servicoEm("2026-12-08T01:00:00Z").hojeEmBrasilia()).isEqualTo(SEGUNDA);
    }

    @Test
    void segundaAntesDas13hDeveBuscarDoSabadoAteHojeENaoGravarNada() {
        CambioService servico = servicoEm("2026-12-07T14:00:00Z"); // 11h em Brasília
        when(repository.findFirstByOrderByDataDesc()).thenReturn(Optional.of(gravada(SEXTA, "5.6")));
        when(ptaxClient.buscarPeriodo(SEXTA.plusDays(1), SEGUNDA)).thenReturn(List.of());

        assertThat(servico.atualizar()).isZero();

        verify(ptaxClient).buscarPeriodo(LocalDate.of(2026, 12, 5), SEGUNDA);
        verify(repository, never()).saveAll(any());
    }

    @Test
    void segundaDepoisDas13hDeveGravarOBoletimDoDia() {
        CambioService servico = servicoEm("2026-12-07T16:30:00Z"); // 13h30 em Brasília
        when(repository.findFirstByOrderByDataDesc()).thenReturn(Optional.of(gravada(SEXTA, "5.6")));
        when(ptaxClient.buscarPeriodo(LocalDate.of(2026, 12, 5), SEGUNDA))
            .thenReturn(List.of(boletim(SEGUNDA, "5.61")));
        when(repository.datasJaGravadas(anyCollection())).thenReturn(List.of());

        assertThat(servico.atualizar()).isEqualTo(1);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<CambioPtax>> gravados = ArgumentCaptor.forClass(List.class);
        verify(repository).saveAll(gravados.capture());
        assertThat(gravados.getValue()).singleElement().satisfies(ptax -> {
            assertThat(ptax.getData()).isEqualTo(SEGUNDA);
            assertThat(ptax.getVenda()).isEqualByComparingTo("5.61");
            assertThat(ptax.getPublicadaEm()).isEqualTo(LocalDateTime.of(2026, 12, 7, 16, 5));
        });
    }

    @Test
    void comOBoletimDeHojeJaGravadoNaoDeveConsultarOBancoCentral() {
        CambioService servico = servicoEm("2026-12-07T20:00:00Z");
        when(repository.findFirstByOrderByDataDesc()).thenReturn(Optional.of(gravada(SEGUNDA, "5.61")));

        assertThat(servico.atualizar()).isZero();

        verifyNoInteractions(ptaxClient);
    }

    @Test
    void primeiraCargaDeveBuscarDesde2009EmBlocosDeUmAno() {
        CambioService servico = servicoEm("2026-12-07T16:30:00Z");
        when(repository.findFirstByOrderByDataDesc()).thenReturn(Optional.empty());
        when(ptaxClient.buscarPeriodo(any(), any())).thenReturn(List.of());

        servico.atualizar();

        ArgumentCaptor<LocalDate> inicios = ArgumentCaptor.forClass(LocalDate.class);
        ArgumentCaptor<LocalDate> fins = ArgumentCaptor.forClass(LocalDate.class);
        verify(ptaxClient, org.mockito.Mockito.times(18)).buscarPeriodo(inicios.capture(), fins.capture());

        assertThat(inicios.getAllValues().getFirst()).isEqualTo(LocalDate.of(2009, 1, 1));
        assertThat(fins.getAllValues().getFirst()).isEqualTo(LocalDate.of(2009, 12, 31));
        assertThat(inicios.getAllValues().get(1)).isEqualTo(LocalDate.of(2010, 1, 1));
        // o último bloco para em hoje
        assertThat(inicios.getAllValues().getLast()).isEqualTo(LocalDate.of(2026, 1, 1));
        assertThat(fins.getAllValues().getLast()).isEqualTo(SEGUNDA);
    }

    @Test
    void falhaNoMeioDaCargaDeveManterOsBlocosJaGravados() {
        CambioService servico = servicoEm("2026-12-07T16:30:00Z");
        when(repository.findFirstByOrderByDataDesc()).thenReturn(Optional.empty());
        when(ptaxClient.buscarPeriodo(LocalDate.of(2009, 1, 1), LocalDate.of(2009, 12, 31)))
            .thenReturn(List.of(boletim(LocalDate.of(2009, 1, 2), "2.3298")));
        when(ptaxClient.buscarPeriodo(LocalDate.of(2010, 1, 1), LocalDate.of(2010, 12, 31)))
            .thenThrow(new CambioIndisponivelException("O Banco Central respondeu HTTP 500."));
        when(repository.datasJaGravadas(anyCollection())).thenReturn(List.of());

        assertThatThrownBy(servico::atualizar).isInstanceOf(CambioIndisponivelException.class);

        // o bloco de 2009 já tinha sido gravado: a próxima execução continua de 2009-01-03
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<CambioPtax>> gravados = ArgumentCaptor.forClass(List.class);
        verify(repository).saveAll(gravados.capture());
        assertThat(gravados.getValue()).extracting(CambioPtax::getData)
            .containsExactly(LocalDate.of(2009, 1, 2));
    }

    @Test
    void gravarDeveIgnorarDatasJaGravadasERepetidas() {
        CambioService servico = servicoEm("2026-12-07T16:30:00Z");
        when(repository.datasJaGravadas(anyCollection())).thenReturn(List.of(SEXTA));

        int gravados = servico.gravar(List.of(
            boletim(SEXTA, "5.6"),
            boletim(SEGUNDA, "5.61"),
            boletim(SEGUNDA, "9.99")
        ));

        assertThat(gravados).isEqualTo(1);
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<CambioPtax>> gravadosCaptor = ArgumentCaptor.forClass(List.class);
        verify(repository).saveAll(gravadosCaptor.capture());
        assertThat(gravadosCaptor.getValue()).singleElement().satisfies(ptax -> {
            assertThat(ptax.getData()).isEqualTo(SEGUNDA);
            assertThat(ptax.getVenda()).isEqualByComparingTo("5.61");
        });
    }

    @Test
    void obterAtualDeveCompararAVendaComOBoletimAnterior() {
        CambioService servico = servicoEm("2026-12-07T20:00:00Z");
        when(repository.findFirstByOrderByDataDesc()).thenReturn(Optional.of(gravada(SEGUNDA, "5.6065")));
        when(repository.findFirstByDataLessThanOrderByDataDesc(SEGUNDA))
            .thenReturn(Optional.of(gravada(SEXTA, "5.5912")));

        CambioUsdBrl cambio = servico.obterAtual();

        assertThat(cambio.data()).isEqualTo(SEGUNDA);
        assertThat(cambio.dataAnterior()).isEqualTo(SEXTA);
        assertThat(cambio.venda()).isEqualByComparingTo("5.6065");
        // (5.6065 − 5.5912) × 100 ÷ 5.5912, com 8 casas
        assertThat(cambio.variacao()).isEqualTo(new BigDecimal("0.27364430"));
        assertThat(cambio.publicadaEm()).isEqualTo(Instant.parse("2026-12-07T16:05:00Z"));
    }

    @Test
    void semBoletimAnteriorAVariacaoDeveSerNula() {
        CambioService servico = servicoEm("2026-12-07T20:00:00Z");
        when(repository.findFirstByOrderByDataDesc()).thenReturn(Optional.of(gravada(SEGUNDA, "5.6")));
        when(repository.findFirstByDataLessThanOrderByDataDesc(SEGUNDA)).thenReturn(Optional.empty());

        CambioUsdBrl cambio = servico.obterAtual();

        assertThat(cambio.variacao()).isNull();
        assertThat(cambio.dataAnterior()).isNull();
    }

    @Test
    void semNenhumBoletimGravadoDeveFicarIndisponivel() {
        CambioService servico = servicoEm("2026-12-07T20:00:00Z");
        when(repository.findFirstByOrderByDataDesc()).thenReturn(Optional.empty());

        assertThatThrownBy(servico::obterAtual).isInstanceOf(CambioIndisponivelException.class);
    }

    @Test
    void ptaxDeUmFeriadoDeveSerADoUltimoDiaComBoletim() {
        CambioService servico = servicoEm("2026-12-07T20:00:00Z");
        // Natal: sem boletim, vale o da véspera
        LocalDate natal = LocalDate.of(2026, 12, 25);
        CambioPtax vespera = gravada(LocalDate.of(2026, 12, 24), "5.7");
        when(repository.findFirstByDataLessThanEqualOrderByDataDesc(natal)).thenReturn(Optional.of(vespera));

        assertThat(servico.ptaxEm(natal)).contains(vespera);
    }
}
