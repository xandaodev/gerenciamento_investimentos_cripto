package br.com.criptovision.precos.service;

import br.com.criptovision.cotacao.model.IntervaloDeVela;
import br.com.criptovision.cotacao.model.Vela;
import br.com.criptovision.cotacao.service.ConsultaDeVelas;
import br.com.criptovision.cotacao.util.TickerNormalizer;
import br.com.criptovision.exception.TickerInvalidoException;
import br.com.criptovision.precos.model.PrecoDiario;
import br.com.criptovision.precos.model.TickerEmUso;
import br.com.criptovision.precos.repository.PrecoDiarioRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NavigableMap;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.regex.Pattern;

/**
 * O fechamento diário de cada ativo em uso, no dia UTC (decisão AK), a partir das velas
 * diárias da Binance. É a base da série do gráfico de patrimônio (2.4e).
 *
 * <ul>
 *   <li>cada ticker é carregado desde o dia da primeira transação que o usa, de qualquer
 *       usuário, em blocos de {@value #DIAS_POR_BLOCO} dias (uma chamada cada);</li>
 *   <li>só dias já encerrados (até ontem, em UTC) são gravados: a vela de hoje ainda muda;</li>
 *   <li>idempotente: um dia já gravado não é gravado de novo. Numa nova execução, só os
 *       dias depois do último gravado e, se uma transação retroativa trouxe o início para
 *       trás, os dias antes do primeiro são buscados. Um buraco no meio não é buscado de novo;</li>
 *   <li>um dia sem vela (antes da listagem do par na Binance, decisão AF, ou uma falha
 *       dela) fica sem linha, nunca com zero. Por isso, um ativo usado antes de ser listado
 *       custa uma chamada por execução, que confirma que não há dias antes do primeiro;</li>
 *   <li>um ticker que a Binance não tem é pulado, com um WARN, e os outros seguem. A Binance
 *       fora do ar interrompe a execução: o que já foi gravado fica, e a próxima continua.</li>
 * </ul>
 */
@Service
public class PrecosDiariosService {

    private static final Logger LOGGER = LoggerFactory.getLogger(PrecosDiariosService.class);

    /** Quantos dias cada chamada à Binance traz (o máximo do {@code /klines}). */
    public static final int DIAS_POR_BLOCO = 1000;

    private static final Pattern FORMATO_DO_TICKER = Pattern.compile("^[A-Z0-9]{1,20}$");

    private final PrecoDiarioRepository repository;
    private final ConsultaDeVelas consultaDeVelas;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    public PrecosDiariosService(
        PrecoDiarioRepository repository,
        ConsultaDeVelas consultaDeVelas,
        PlatformTransactionManager transactionManager,
        Clock clock
    ) {
        this.repository = repository;
        this.consultaDeVelas = consultaDeVelas;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
        this.clock = clock;
    }

    /** O que uma execução fez. */
    public record Resultado(int tickers, int diasGravados, List<String> tickersSemPar) {

        public Resultado {
            tickersSemPar = List.copyOf(tickersSemPar);
        }
    }

    /**
     * Carrega o que falta de todos os tickers em uso, até ontem (UTC). Sincronizado: a
     * execução da subida e a agendada nunca rodam juntas nesta instância.
     *
     * @throws br.com.criptovision.exception.ServicoCotacaoIndisponivelException se a Binance
     *         falhar; os dias gravados até ali ficam
     */
    public synchronized Resultado atualizar() {
        LocalDate ontem = hojeEmUtc().minusDays(1);
        Map<String, LocalDate> tickers = tickersEmUso();
        int gravados = 0;
        List<String> semPar = new ArrayList<>();

        for (Map.Entry<String, LocalDate> ticker : tickers.entrySet()) {
            try {
                gravados += atualizarTicker(ticker.getKey(), ticker.getValue(), ontem);
            } catch (TickerInvalidoException ex) {
                LOGGER.warn(
                    "A Binance não tem o par {}USDT: o ativo fica sem preço diário.",
                    ticker.getKey()
                );
                semPar.add(ticker.getKey());
            }
        }

        return new Resultado(tickers.size(), gravados, semPar);
    }

    /**
     * Os fechamentos gravados do ticker de {@code de} a {@code ate}, inclusive. Um dia sem
     * preço não aparece no mapa.
     */
    public NavigableMap<LocalDate, BigDecimal> fechamentosEntre(String ticker, LocalDate de, LocalDate ate) {
        NavigableMap<LocalDate, BigDecimal> fechamentos = new TreeMap<>();
        repository.fechamentosEntre(TickerNormalizer.normalizar(ticker), de, ate)
            .forEach(preco -> fechamentos.put(preco.getData(), preco.getFechamento()));
        return fechamentos;
    }

    // ticker normalizado → dia (UTC) da primeira transação. O USDT vale sempre 1 e não
    // tem par; um ticker gravado fora do formato atual (dados antigos) é ignorado
    private Map<String, LocalDate> tickersEmUso() {
        Map<String, LocalDate> tickers = new LinkedHashMap<>();

        for (TickerEmUso emUso : repository.tickersEmUso()) {
            String ticker = TickerNormalizer.normalizar(emUso.ticker());

            if ("USDT".equals(ticker) || !FORMATO_DO_TICKER.matcher(ticker).matches()) {
                continue;
            }

            LocalDate dia = emUso.primeiraTransacaoEm().toLocalDate();
            tickers.merge(ticker, dia, (atual, novo) -> novo.isBefore(atual) ? novo : atual);
        }

        return tickers;
    }

    private int atualizarTicker(String ticker, LocalDate desde, LocalDate ate) {
        if (desde.isAfter(ate)) {
            return 0;
        }

        Optional<LocalDate> primeira = repository.primeiraData(ticker);
        Optional<LocalDate> ultima = repository.ultimaData(ticker);

        if (primeira.isEmpty() || ultima.isEmpty()) {
            return carregar(ticker, desde, ate);
        }

        int gravados = 0;

        if (desde.isBefore(primeira.get())) {
            gravados += carregar(ticker, desde, primeira.get().minusDays(1));
        }

        if (ultima.get().isBefore(ate)) {
            gravados += carregar(ticker, ultima.get().plusDays(1), ate);
        }

        return gravados;
    }

    private int carregar(String ticker, LocalDate de, LocalDate ate) {
        int gravados = 0;
        LocalDate inicio = de;

        while (!inicio.isAfter(ate)) {
            List<Vela> velas = consultaDeVelas.consultar(new ConsultaDeVelas.Pedido(
                ticker,
                IntervaloDeVela.UM_DIA,
                inicio.atStartOfDay(ZoneOffset.UTC).toInstant(),
                DIAS_POR_BLOCO
            ));

            List<PrecoDiario> doBloco = new ArrayList<>();
            LocalDate ultimoDiaDoBloco = null;

            for (Vela vela : velas) {
                LocalDate dia = LocalDate.ofInstant(vela.abertaEm(), ZoneOffset.UTC);
                ultimoDiaDoBloco = dia;

                if (!dia.isBefore(inicio) && !dia.isAfter(ate) && vela.fechamento().signum() > 0) {
                    doBloco.add(new PrecoDiario(ticker, dia, vela.fechamento()));
                }
            }

            gravados += gravar(ticker, doBloco);

            // a Binance não tem mais velas, ou o bloco já passou do fim pedido
            if (velas.size() < DIAS_POR_BLOCO
                || ultimoDiaDoBloco == null
                || !ultimoDiaDoBloco.isBefore(ate)
                || ultimoDiaDoBloco.isBefore(inicio)) {
                break;
            }

            inicio = ultimoDiaDoBloco.plusDays(1);
        }

        return gravados;
    }

    private int gravar(String ticker, List<PrecoDiario> precos) {
        if (precos.isEmpty()) {
            return 0;
        }

        Integer gravados = transactionTemplate.execute(status -> {
            Set<LocalDate> jaGravadas = new HashSet<>(repository.datasJaGravadas(
                ticker,
                precos.stream().map(PrecoDiario::getData).toList()
            ));

            List<PrecoDiario> novos = precos.stream()
                .filter(preco -> !jaGravadas.contains(preco.getData()))
                .toList();

            repository.saveAll(novos);
            return novos.size();
        });

        return gravados == null ? 0 : gravados;
    }

    private LocalDate hojeEmUtc() {
        return LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC);
    }
}
