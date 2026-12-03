package br.com.criptovision.patrimonio.service;

import br.com.criptovision.cambio.client.BcbPtaxClient;
import br.com.criptovision.cambio.service.CambioService;
import br.com.criptovision.cotacao.model.CotacaoMercado;
import br.com.criptovision.cotacao.model.IntervaloDeVela;
import br.com.criptovision.cotacao.model.ResultadoCotacoes;
import br.com.criptovision.cotacao.model.Vela;
import br.com.criptovision.cotacao.service.CotacaoService;
import br.com.criptovision.cotacao.service.VelasService;
import br.com.criptovision.cotacao.util.TickerNormalizer;
import br.com.criptovision.exception.CambioIndisponivelException;
import br.com.criptovision.exception.ServicoCotacaoIndisponivelException;
import br.com.criptovision.exception.TickerInvalidoException;
import br.com.criptovision.model.Carteira;
import br.com.criptovision.model.Moeda;
import br.com.criptovision.model.TipoTransacao;
import br.com.criptovision.model.Transacao;
import br.com.criptovision.model.Usuario;
import br.com.criptovision.patrimonio.model.EvolucaoDoPatrimonio;
import br.com.criptovision.patrimonio.model.MoedaDaEvolucao;
import br.com.criptovision.patrimonio.model.PeriodoDaEvolucao;
import br.com.criptovision.patrimonio.model.PontoDoPatrimonio;
import br.com.criptovision.patrimonio.model.SnapshotPatrimonio;
import br.com.criptovision.patrimonio.repository.SnapshotPatrimonioRepository;
import br.com.criptovision.precos.service.PrecosDiariosService;
import br.com.criptovision.service.CarteiraService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.NavigableMap;
import java.util.Objects;
import java.util.Set;
import java.util.SortedSet;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.function.Function;
import java.util.regex.Pattern;

/**
 * A série do gráfico de evolução do patrimônio ({@code GET /api/v1/carteira/evolucao}).
 *
 * <ul>
 *   <li><b>30D, 1A e Tudo:</b> um ponto por dia UTC (decisão AK), o fechamento do dia,
 *       vindo de {@code snapshots_patrimonio}. Os dias que faltam são calculados numa
 *       passada só pelo histórico, com os preços diários, sob o bloqueio do usuário
 *       ({@link CarteiraService#executarComHistoricoBloqueado}), o mesmo das escritas que
 *       invalidam o cache (decisão E). Só os dias com preço real de todos os ativos são
 *       gravados: um dia estimado é recalculado a cada leitura, porque o preço dele
 *       ainda pode chegar na carga dos preços diários;</li>
 *   <li><b>24H e 7D:</b> um ponto por hora, calculado na hora com as velas de 1h e o
 *       saldo de cada hora, sem gravar (decisão AJ);</li>
 *   <li><b>o último ponto</b> é o de agora, pelas cotações ao vivo, como o resumo. O dia
 *       de hoje nunca vira snapshot;</li>
 *   <li><b>sem preço não é zero:</b> um ativo sem preço num ponto entra pelo preço da
 *       última transação do usuário nele até ali, e o ponto sai marcado como estimado
 *       (decisão AF);</li>
 *   <li><b>BRL:</b> cada ponto é convertido pela PTAX de venda da data dele em Brasília
 *       (a regra da 2.3). Sem boletim gravado para a data, 503.</li>
 * </ul>
 *
 * <p>Nenhuma chamada HTTP acontece com o usuário bloqueado: as velas e as cotações são
 * buscadas fora do bloqueio, e o cálculo dos dias só lê o banco.
 */
@Service
public class EvolucaoDoPatrimonioService {

    private static final Logger LOGGER = LoggerFactory.getLogger(EvolucaoDoPatrimonioService.class);

    /** Escala dos valores da série: a do banco, {@code DECIMAL(38, 18)}. */
    public static final int ESCALA = 18;

    private static final String MOEDA_FIXA = "USDT";
    private static final Pattern FORMATO_DO_TICKER = Pattern.compile("^[A-Z0-9]{1,20}$");
    private static final Duration UMA_HORA = Duration.ofHours(1);

    private final CarteiraService carteiraService;
    private final SnapshotPatrimonioRepository snapshotRepository;
    private final PrecosDiariosService precosDiariosService;
    private final VelasService velasService;
    private final CotacaoService cotacaoService;
    private final CambioService cambioService;
    private final Clock clock;

    public EvolucaoDoPatrimonioService(
        CarteiraService carteiraService,
        SnapshotPatrimonioRepository snapshotRepository,
        PrecosDiariosService precosDiariosService,
        VelasService velasService,
        CotacaoService cotacaoService,
        CambioService cambioService,
        Clock clock
    ) {
        this.carteiraService = carteiraService;
        this.snapshotRepository = snapshotRepository;
        this.precosDiariosService = precosDiariosService;
        this.velasService = velasService;
        this.cotacaoService = cotacaoService;
        this.cambioService = cambioService;
        this.clock = clock;
    }

    /**
     * A série do período, do ponto mais antigo ao de agora. Sem transações, não há
     * pontos. A série começa depois da primeira transação: nunca há pontos de antes de
     * o usuário ter qualquer ativo.
     *
     * @throws CambioIndisponivelException (503) em BRL, se faltar a PTAX de algum ponto
     * @throws br.com.criptovision.exception.HistoricoInconsistenteException (500) se o
     *         histórico gravado não fechar
     */
    public EvolucaoDoPatrimonio calcular(Usuario usuario, PeriodoDaEvolucao periodo, MoedaDaEvolucao moeda) {
        Instant agora = clock.instant();
        List<Transacao> historico = CarteiraService.ordenarCronologicamente(
            carteiraService.carregarHistoricoDeTransacoes(usuario)
        );

        if (historico.isEmpty()) {
            return new EvolucaoDoPatrimonio(periodo, moeda, List.of());
        }

        Serie serie = periodo.porHora()
            ? new Serie(pontosPorHora(historico, periodo, agora), historico)
            : pontosPorDia(usuario, historico, periodo, agora);

        // o ponto ao vivo fecha a série, com o mesmo histórico dos dias (o lido sob o
        // bloqueio, se houve cálculo); um ponto encerrado no mesmo instante sai
        List<PontoDoPatrimonio> pontos = new ArrayList<>(serie.pontos());
        pontos.removeIf(ponto -> !ponto.instante().isBefore(agora));
        pontos.add(pontoAoVivo(serie.historico(), agora));

        return new EvolucaoDoPatrimonio(
            periodo,
            moeda,
            moeda == MoedaDaEvolucao.BRL ? emReais(pontos) : pontos
        );
    }

    // ---------------------------------------------------------------- dias (snapshots)

    private Serie pontosPorDia(
        Usuario usuario,
        List<Transacao> historico,
        PeriodoDaEvolucao periodo,
        Instant agora
    ) {
        Instant primeiraTransacao = instanteDa(historico.getFirst());
        if (primeiraTransacao.equals(Instant.MAX)) {
            // só transações antigas sem data: não há como pôr nenhuma num dia
            return new Serie(List.of(), historico);
        }

        LocalDate hoje = LocalDate.ofInstant(agora, ZoneOffset.UTC);
        LocalDate ate = hoje.minusDays(1);
        LocalDate primeiroDia = LocalDate.ofInstant(primeiraTransacao, ZoneOffset.UTC);
        LocalDate de = periodo == PeriodoDaEvolucao.TUDO
            ? primeiroDia
            : maior(hoje.minusDays(periodo.pontosAntesDoAtual()), primeiroDia);

        if (de.isAfter(ate)) {
            return new Serie(List.of(), historico);
        }

        Map<LocalDate, DiaDoPatrimonio> dias = diasGravados(usuario, de, ate);
        List<Transacao> historicoDosDias = historico;

        if (dias.size() < ChronoUnit.DAYS.between(de, ate) + 1) {
            DiasCompletos completos = carteiraService.executarComHistoricoBloqueado(
                usuario,
                () -> completarEGravar(usuario, de, ate)
            );
            dias = completos.dias();
            historicoDosDias = completos.historico();
        }

        List<PontoDoPatrimonio> pontos = new ArrayList<>();
        for (LocalDate dia = de; !dia.isAfter(ate); dia = dia.plusDays(1)) {
            DiaDoPatrimonio fechamento = Objects.requireNonNull(dias.get(dia));
            pontos.add(new PontoDoPatrimonio(
                fechamentoDoDia(dia),
                fechamento.valor(),
                fechamento.custo(),
                fechamento.estimado()
            ));
        }
        return new Serie(pontos, historicoDosDias);
    }

    private Map<LocalDate, DiaDoPatrimonio> diasGravados(Usuario usuario, LocalDate de, LocalDate ate) {
        Map<LocalDate, DiaDoPatrimonio> dias = new HashMap<>();
        snapshotRepository.doUsuarioEntre(usuario.getId(), de, ate)
            .forEach(snapshot -> dias.put(snapshot.getData(), DiaDoPatrimonio.de(snapshot)));
        return dias;
    }

    // roda com o usuário bloqueado: o histórico e os snapshots lidos aqui são os de depois
    // de qualquer escrita em andamento, e nenhuma escrita muda o histórico até o commit
    private DiasCompletos completarEGravar(Usuario usuario, LocalDate de, LocalDate ate) {
        List<Transacao> historico = CarteiraService.ordenarCronologicamente(
            carteiraService.carregarHistoricoDeTransacoes(usuario)
        );
        Map<LocalDate, DiaDoPatrimonio> dias = diasGravados(usuario, de, ate);

        SortedSet<LocalDate> faltando = new TreeSet<>();
        for (LocalDate dia = de; !dia.isAfter(ate); dia = dia.plusDays(1)) {
            if (!dias.containsKey(dia)) {
                faltando.add(dia);
            }
        }

        Map<LocalDate, DiaDoPatrimonio> calculados = calcularDias(historico, faltando);
        dias.putAll(calculados);

        List<SnapshotPatrimonio> novos = calculados.entrySet().stream()
            .filter(dia -> !dia.getValue().estimado())
            .map(dia -> dia.getValue().paraSnapshot(usuario.getId(), dia.getKey()))
            .toList();
        snapshotRepository.saveAll(novos);

        return new DiasCompletos(dias, historico);
    }

    /**
     * O fechamento de cada dia pedido, numa passada só pelo histórico: aplica as
     * transações dia a dia e avalia a carteira no fim de cada dia que falta.
     */
    private Map<LocalDate, DiaDoPatrimonio> calcularDias(List<Transacao> historico, SortedSet<LocalDate> faltando) {
        Map<LocalDate, DiaDoPatrimonio> calculados = new HashMap<>();
        if (faltando.isEmpty()) {
            return calculados;
        }

        LocalDate primeiro = faltando.first();
        LocalDate ultimo = faltando.last();
        Replay replay = new Replay(historico);

        replay.aplicarAntesDe(fechamentoDoDia(primeiro.minusDays(1)));

        Map<String, NavigableMap<LocalDate, BigDecimal>> fechamentos = new HashMap<>();
        for (String ticker : replay.tickersComPrecoAte(fechamentoDoDia(ultimo))) {
            fechamentos.put(ticker, precosDiariosService.fechamentosEntre(ticker, primeiro, ultimo));
        }

        for (LocalDate dia = primeiro; !dia.isAfter(ultimo); dia = dia.plusDays(1)) {
            Fluxos fluxos = replay.aplicarAntesDe(fechamentoDoDia(dia));

            if (faltando.contains(dia)) {
                LocalDate diaAvaliado = dia;
                Avaliacao avaliacao = replay.avaliar(ticker -> {
                    NavigableMap<LocalDate, BigDecimal> doTicker = fechamentos.get(ticker);
                    return doTicker == null ? null : doTicker.get(diaAvaliado);
                });
                calculados.put(dia, new DiaDoPatrimonio(
                    avaliacao.valor(),
                    avaliacao.custo(),
                    escalar(fluxos.compras()),
                    escalar(fluxos.vendas()),
                    avaliacao.estimado()
                ));
            }
        }

        return calculados;
    }

    // ---------------------------------------------------------------- horas (velas de 1h)

    private List<PontoDoPatrimonio> pontosPorHora(
        List<Transacao> historico,
        PeriodoDaEvolucao periodo,
        Instant agora
    ) {
        Instant primeiraTransacao = instanteDa(historico.getFirst());
        Instant ultimaHora = agora.truncatedTo(ChronoUnit.HOURS);

        List<Instant> grade = new ArrayList<>();
        for (int horasAtras = periodo.pontosAntesDoAtual() - 1; horasAtras >= 0; horasAtras--) {
            Instant fechamento = ultimaHora.minus(UMA_HORA.multipliedBy(horasAtras));
            // nenhum ponto antes de o usuário ter qualquer ativo
            if (fechamento.isAfter(primeiraTransacao)) {
                grade.add(fechamento);
            }
        }

        if (grade.isEmpty()) {
            return List.of();
        }

        Replay replay = new Replay(historico);
        replay.aplicarAntesDe(grade.getFirst());

        // cada vela de 1h vale no fechamento dela: a aberta às 14h fecha às 15h
        Map<String, Map<Instant, BigDecimal>> fechamentos = new HashMap<>();
        for (String ticker : replay.tickersComPrecoAte(grade.getLast())) {
            fechamentos.put(ticker, fechamentosPorHora(ticker));
        }

        List<PontoDoPatrimonio> pontos = new ArrayList<>();
        for (Instant fechamento : grade) {
            replay.aplicarAntesDe(fechamento);
            Avaliacao avaliacao = replay.avaliar(ticker -> {
                Map<Instant, BigDecimal> doTicker = fechamentos.get(ticker);
                return doTicker == null ? null : doTicker.get(fechamento);
            });
            pontos.add(new PontoDoPatrimonio(fechamento, avaliacao.valor(), avaliacao.custo(), avaliacao.estimado()));
        }
        return pontos;
    }

    // fechamento de cada vela de 1h, pelo instante em que ela fecha. Sem velas (Binance
    // fora do ar sem consulta anterior, ou par que ela não tem), um mapa vazio: os
    // pontos ficam estimados, nunca zerados
    private Map<Instant, BigDecimal> fechamentosPorHora(String ticker) {
        Map<Instant, BigDecimal> fechamentos = new HashMap<>();

        if (!FORMATO_DO_TICKER.matcher(ticker).matches()) {
            return fechamentos;
        }

        try {
            for (Vela vela : velasService.buscar(ticker, IntervaloDeVela.UMA_HORA, VelasService.VELAS_POR_CONSULTA).velas()) {
                if (vela.fechamento().signum() > 0) {
                    fechamentos.put(vela.abertaEm().plus(UMA_HORA), vela.fechamento());
                }
            }
        } catch (TickerInvalidoException | ServicoCotacaoIndisponivelException ex) {
            LOGGER.warn(
                "Sem velas de 1h de {} para a evolução do patrimônio: os pontos dele ficam estimados.",
                ticker
            );
        }

        return fechamentos;
    }

    // ---------------------------------------------------------------- ponto ao vivo

    private PontoDoPatrimonio pontoAoVivo(List<Transacao> historico, Instant agora) {
        Replay replay = new Replay(historico);
        replay.aplicarTudo();

        Set<String> abertos = replay.tickersAbertos();
        ResultadoCotacoes cotacoes = abertos.isEmpty()
            ? new ResultadoCotacoes(Map.of(), Set.of())
            : cotacaoService.buscarCotacoes(abertos);

        Avaliacao avaliacao = replay.avaliar(ticker -> cotacoes.obter(ticker)
            .map(CotacaoMercado::preco)
            .orElse(null));

        return new PontoDoPatrimonio(agora, avaliacao.valor(), avaliacao.custo(), avaliacao.estimado());
    }

    // ---------------------------------------------------------------- BRL

    private List<PontoDoPatrimonio> emReais(List<PontoDoPatrimonio> pontos) {
        LocalDate de = dataEmBrasilia(pontos.getFirst().instante());
        LocalDate ate = dataEmBrasilia(pontos.getLast().instante());
        NavigableMap<LocalDate, BigDecimal> vendas = cambioService.vendasValidasEntre(de, ate);

        return pontos.stream()
            .map(ponto -> {
                Map.Entry<LocalDate, BigDecimal> ptax = vendas.floorEntry(dataEmBrasilia(ponto.instante()));
                if (ptax == null) {
                    throw vendas.isEmpty()
                        ? CambioIndisponivelException.semBoletimGravado()
                        : new CambioIndisponivelException(
                            "O câmbio USD/BRL ainda não está disponível para todo o período. "
                                + "Tente de novo em alguns minutos."
                        );
                }
                return new PontoDoPatrimonio(
                    ponto.instante(),
                    escalar(ponto.valor().multiply(ptax.getValue())),
                    escalar(ponto.custo().multiply(ptax.getValue())),
                    ponto.estimado()
                );
            })
            .toList();
    }

    private static LocalDate dataEmBrasilia(Instant instante) {
        return LocalDate.ofInstant(instante, BcbPtaxClient.FUSO_DO_BOLETIM);
    }

    // ---------------------------------------------------------------- apoio

    /** O fim do dia UTC: o início do dia seguinte. É o instante do ponto do dia. */
    private static Instant fechamentoDoDia(LocalDate dia) {
        return dia.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant();
    }

    // a transação antiga sem data fica depois de todos os pontos, como no replay (nulls
    // last): só entra no ponto ao vivo
    private static Instant instanteDa(Transacao transacao) {
        return transacao.getData() == null
            ? Instant.MAX
            : transacao.getData().toInstant(ZoneOffset.UTC);
    }

    private static LocalDate maior(LocalDate uma, LocalDate outra) {
        return uma.isAfter(outra) ? uma : outra;
    }

    private static BigDecimal escalar(BigDecimal valor) {
        return valor.setScale(ESCALA, RoundingMode.HALF_UP);
    }

    private record Serie(List<PontoDoPatrimonio> pontos, List<Transacao> historico) {
    }

    private record DiasCompletos(Map<LocalDate, DiaDoPatrimonio> dias, List<Transacao> historico) {
    }

    private record Fluxos(BigDecimal compras, BigDecimal vendas) {
    }

    private record Avaliacao(BigDecimal valor, BigDecimal custo, boolean estimado) {
    }

    private record DiaDoPatrimonio(
        BigDecimal valor,
        BigDecimal custo,
        BigDecimal compras,
        BigDecimal vendas,
        boolean estimado
    ) {

        static DiaDoPatrimonio de(SnapshotPatrimonio snapshot) {
            return new DiaDoPatrimonio(
                snapshot.getValor(),
                snapshot.getCusto(),
                snapshot.getCompras(),
                snapshot.getVendas(),
                false
            );
        }

        SnapshotPatrimonio paraSnapshot(Long usuarioId, LocalDate dia) {
            return new SnapshotPatrimonio(usuarioId, dia, valor, custo, compras, vendas);
        }
    }

    /**
     * O replay incremental do histórico, com as mesmas regras do resumo
     * ({@link CarteiraService#aplicarNaCarteira}). Guarda o preço da última transação de
     * cada ativo, a estimativa de quando falta o preço (decisão AF).
     */
    private final class Replay {

        private final List<Transacao> historico;
        private final Carteira carteira = new Carteira();
        private final Map<String, BigDecimal> precoDaUltimaTransacao = new HashMap<>();
        private int proxima;

        Replay(List<Transacao> historico) {
            this.historico = historico;
        }

        /** Aplica as transações anteriores ao instante e devolve o que elas movimentaram. */
        Fluxos aplicarAntesDe(Instant limite) {
            BigDecimal compras = BigDecimal.ZERO;
            BigDecimal vendas = BigDecimal.ZERO;

            while (proxima < historico.size() && instanteDa(historico.get(proxima)).isBefore(limite)) {
                Transacao transacao = historico.get(proxima++);
                aplicar(transacao);

                if (transacao.getTipo() == TipoTransacao.COMPRA) {
                    compras = compras.add(transacao.getValorBruto().add(transacao.getTaxa()));
                } else if (transacao.getTipo() == TipoTransacao.VENDA) {
                    vendas = vendas.add(transacao.getValorBruto().subtract(transacao.getTaxa()));
                }
            }

            return new Fluxos(compras, vendas);
        }

        void aplicarTudo() {
            while (proxima < historico.size()) {
                aplicar(historico.get(proxima++));
            }
        }

        private void aplicar(Transacao transacao) {
            carteiraService.aplicarNaCarteira(carteira, transacao);
            precoDaUltimaTransacao.put(tickerDe(transacao), transacao.getPrecoUnitario());
        }

        /**
         * Os ativos que precisam de preço até o instante: os com saldo agora e os das
         * transações que ainda faltam aplicar até lá. O USDT vale sempre 1.
         */
        Set<String> tickersComPrecoAte(Instant limite) {
            Set<String> tickers = new LinkedHashSet<>(tickersAbertos());

            for (int indice = proxima; indice < historico.size(); indice++) {
                Transacao transacao = historico.get(indice);
                if (!instanteDa(transacao).isBefore(limite)) {
                    break;
                }
                tickers.add(tickerDe(transacao));
            }

            tickers.remove(MOEDA_FIXA);
            return tickers;
        }

        Set<String> tickersAbertos() {
            Set<String> abertos = new LinkedHashSet<>();
            for (Moeda moeda : carteira.getMoedas().values()) {
                if (moeda.getSaldo().signum() > 0) {
                    abertos.add(moeda.getTicker());
                }
            }
            return abertos;
        }

        /**
         * Valor (saldo × preço) e custo das posições agora. Um ativo sem preço entra pelo
         * da última transação dele, e a avaliação fica estimada.
         */
        Avaliacao avaliar(Function<String, BigDecimal> precoDe) {
            BigDecimal valor = BigDecimal.ZERO;
            BigDecimal custo = BigDecimal.ZERO;
            boolean estimado = false;

            for (Moeda moeda : carteira.getMoedas().values()) {
                custo = custo.add(moeda.getCustoTotal());

                if (moeda.getSaldo().signum() <= 0) {
                    continue;
                }

                BigDecimal preco = MOEDA_FIXA.equals(moeda.getTicker())
                    ? BigDecimal.ONE
                    : precoDe.apply(moeda.getTicker());

                if (preco == null) {
                    preco = Objects.requireNonNull(precoDaUltimaTransacao.get(moeda.getTicker()));
                    estimado = true;
                }

                valor = valor.add(moeda.getSaldo().multiply(preco));
            }

            return new Avaliacao(escalar(valor), escalar(custo), estimado);
        }

        // a mesma chave da Carteira: o ticker normalizado (já em maiúsculas)
        private static String tickerDe(Transacao transacao) {
            return TickerNormalizer.normalizar(transacao.getTicker());
        }
    }
}
