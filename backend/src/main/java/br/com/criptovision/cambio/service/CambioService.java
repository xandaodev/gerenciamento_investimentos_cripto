package br.com.criptovision.cambio.service;

import br.com.criptovision.cambio.client.BcbPtaxClient;
import br.com.criptovision.cambio.client.PtaxClient;
import br.com.criptovision.cambio.model.BoletimPtax;
import br.com.criptovision.cambio.model.CambioPtax;
import br.com.criptovision.cambio.model.CambioUsdBrl;
import br.com.criptovision.cambio.repository.CambioPtaxRepository;
import br.com.criptovision.exception.CambioIndisponivelException;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NavigableMap;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;

/**
 * Câmbio USD/BRL pela PTAX de fechamento do Banco Central.
 *
 * <p>Os boletins ficam gravados em {@code cambio_ptax}, um por dia útil. A atualização
 * busca do dia seguinte ao último gravado até hoje (em Brasília); na primeira vez, desde
 * {@link #INICIO_DO_HISTORICO}, em blocos de um ano. A gravação é idempotente pela data.
 * Uma falha da fonte não apaga nada: a consulta segue com o último boletim gravado.
 */
@Service
public class CambioService {

    /** Cobre qualquer data de transação aceita (a partir de 2009-01-03). */
    public static final LocalDate INICIO_DO_HISTORICO = LocalDate.of(2009, 1, 1);

    private static final BigDecimal CEM = BigDecimal.valueOf(100);
    private static final int ESCALA_PERCENTUAL = 8;

    private final PtaxClient ptaxClient;
    private final CambioPtaxRepository repository;
    private final Clock clock;

    public CambioService(PtaxClient ptaxClient, CambioPtaxRepository repository, Clock clock) {
        this.ptaxClient = ptaxClient;
        this.repository = repository;
        this.clock = clock;
    }

    /**
     * Busca os boletins que faltam, do dia seguinte ao último gravado até hoje, e grava
     * os novos. Cada bloco de um ano é gravado assim que chega, então uma falha no meio
     * da primeira carga não perde os anteriores, e a próxima execução continua dali.
     *
     * <p>{@code synchronized}: a execução da subida e a do agendamento nunca se cruzam.
     *
     * @return quantos boletins novos foram gravados
     * @throws CambioIndisponivelException se a fonte falhar
     */
    public synchronized int atualizar() {
        LocalDate hoje = hojeEmBrasilia();
        Optional<LocalDate> ultimaGravada = repository.findFirstByOrderByDataDesc()
            .map(CambioPtax::getData);

        LocalDate inicio = ultimaGravada
            .map(data -> data.plusDays(1))
            .orElse(INICIO_DO_HISTORICO);

        int gravados = 0;

        while (!inicio.isAfter(hoje)) {
            LocalDate fimDoBloco = inicio.plusYears(1).minusDays(1);
            if (fimDoBloco.isAfter(hoje)) {
                fimDoBloco = hoje;
            }

            gravados += gravar(ptaxClient.buscarPeriodo(inicio, fimDoBloco));
            inicio = fimDoBloco.plusDays(1);
        }

        return gravados;
    }

    /**
     * Grava os boletins cujas datas ainda não estão na tabela. Os já gravados ficam como
     * estão: o boletim de fechamento de um dia não muda depois de publicado.
     *
     * @return quantos boletins novos foram gravados
     */
    public int gravar(List<BoletimPtax> boletins) {
        if (boletins.isEmpty()) {
            return 0;
        }

        Map<LocalDate, BoletimPtax> porData = new LinkedHashMap<>();
        boletins.forEach(boletim -> porData.putIfAbsent(boletim.data(), boletim));

        Set<LocalDate> jaGravadas = new HashSet<>(repository.datasJaGravadas(porData.keySet()));

        List<CambioPtax> novos = porData.values().stream()
            .filter(boletim -> !jaGravadas.contains(boletim.data()))
            .map(boletim -> new CambioPtax(
                boletim.data(),
                boletim.compra(),
                boletim.venda(),
                boletim.publicadaEm().atOffset(ZoneOffset.UTC).toLocalDateTime()
            ))
            .toList();

        repository.saveAll(novos);
        return novos.size();
    }

    /**
     * O boletim mais recente, com a variação da venda sobre o boletim anterior.
     *
     * @throws CambioIndisponivelException se nenhum boletim foi gravado ainda
     */
    public CambioUsdBrl obterAtual() {
        CambioPtax atual = repository.findFirstByOrderByDataDesc()
            .orElseThrow(CambioIndisponivelException::semBoletimGravado);

        Optional<CambioPtax> anterior = repository.findFirstByDataLessThanOrderByDataDesc(atual.getData());

        BigDecimal variacao = anterior
            .map(base -> atual.getVenda()
                .subtract(base.getVenda())
                .multiply(CEM)
                .divide(base.getVenda(), ESCALA_PERCENTUAL, RoundingMode.HALF_UP))
            .orElse(null);

        return new CambioUsdBrl(
            atual.getData(),
            atual.getVenda(),
            atual.getCompra(),
            variacao,
            anterior.map(CambioPtax::getData).orElse(null),
            atual.getPublicadaEm().toInstant(ZoneOffset.UTC)
        );
    }

    /**
     * A PTAX válida numa data: a do boletim daquele dia ou, se não houver (fim de semana,
     * feriado, ou o dia de hoje antes da publicação), a do último dia anterior com
     * boletim. Vazio para uma data antes do primeiro boletim gravado.
     */
    public Optional<CambioPtax> ptaxEm(LocalDate data) {
        return repository.findFirstByDataLessThanEqualOrderByDataDesc(data);
    }

    /**
     * As taxas de venda válidas de {@code de} a {@code ate}: as dos boletins do período e
     * a do último boletim antes dele. O {@code floorEntry} de qualquer data do período dá
     * a PTAX dela, com a mesma regra do {@link #ptaxEm}, numa consulta só, em vez de uma
     * por data. Vazio se nenhum boletim até {@code ate} foi gravado.
     */
    public NavigableMap<LocalDate, BigDecimal> vendasValidasEntre(LocalDate de, LocalDate ate) {
        NavigableMap<LocalDate, BigDecimal> vendas = new TreeMap<>();
        repository.findFirstByDataLessThanEqualOrderByDataDesc(de)
            .ifPresent(anterior -> vendas.put(anterior.getData(), anterior.getVenda()));
        repository.findByDataBetweenOrderByData(de, ate)
            .forEach(boletim -> vendas.put(boletim.getData(), boletim.getVenda()));
        return vendas;
    }

    /** O dia de hoje no calendário dos boletins (Brasília). */
    public LocalDate hojeEmBrasilia() {
        return LocalDate.now(clock.withZone(BcbPtaxClient.FUSO_DO_BOLETIM));
    }
}
