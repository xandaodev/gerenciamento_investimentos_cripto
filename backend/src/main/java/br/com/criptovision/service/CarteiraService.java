package br.com.criptovision.service;

import br.com.criptovision.cotacao.model.CotacaoMercado;
import br.com.criptovision.cotacao.model.ResultadoCotacoes;
import br.com.criptovision.cotacao.service.CotacaoService;
import br.com.criptovision.cotacao.util.TickerNormalizer;
import br.com.criptovision.dto.*;
import br.com.criptovision.exception.ContaInexistenteException;
import br.com.criptovision.exception.AlteracaoHistoricoInvalidaException;
import br.com.criptovision.exception.AtivoNaoEncontradoException;
import br.com.criptovision.exception.DataTransacaoInvalidaException;
import br.com.criptovision.exception.HistoricoInconsistenteException;
import br.com.criptovision.exception.SaldoInsuficienteException;
import br.com.criptovision.exception.SemSaldoParaSimularException;
import br.com.criptovision.exception.TransacaoNaoEncontradaException;
import br.com.criptovision.model.*;
import br.com.criptovision.patrimonio.repository.SnapshotPatrimonioRepository;
import br.com.criptovision.repository.TransacaoRepository;
import br.com.criptovision.repository.UsuarioRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Supplier;

// uma das classes mais importantes, aqui são feitos todos os calculos usando os dados que as outras classes fornecem

@Service
public class CarteiraService {


    private static final Comparator<Transacao> ORDEM_CRONOLOGICA =
        Comparator.comparing(
            Transacao::getData,
            Comparator.nullsLast(Comparator.naturalOrder())
        ).thenComparing(
            Transacao::getId,
            Comparator.nullsLast(Comparator.naturalOrder())
        );



    private static final BigDecimal CEM =
        BigDecimal.valueOf(100);

    // precisão da divisão do custo na venda parcial (a mesma do IEEE 754 decimal128)
    private static final MathContext PRECISAO_CUSTO =
        new MathContext(34, RoundingMode.HALF_UP);

    // percentuais com 8 casas, como os do resumo da carteira
    private static final int ESCALA_PERCENTUAL = 8;

    // quantidades com 18 casas, a mesma escala do banco
    private static final int ESCALA_QUANTIDADE = 18;

    // os preços das operações e as cotações estão em USDT; não há conversão para reais
    public static final String MOEDA_DE_REFERENCIA = "USDT";

    // bloco gênese do Bitcoin: nenhuma operação com criptomoedas é anterior a ele.
    // Pega erros de digitação como o ano 0202
    private static final LocalDateTime CRIACAO_DO_BITCOIN = LocalDateTime.of(2009, 1, 3, 0, 0);

    // margem para a diferença entre o relógio do cliente e o do servidor
    private static final Duration TOLERANCIA_DO_RELOGIO = Duration.ofMinutes(1);

    private final TransacaoRepository transacaoRepo;
    private final UsuarioRepository usuarioRepo;
    private final CotacaoService cotacaoService;
    private final SnapshotPatrimonioRepository snapshotRepo;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    public CarteiraService(
        TransacaoRepository transacaoRepo,
        UsuarioRepository usuarioRepo,
        CotacaoService cotacaoService,
        SnapshotPatrimonioRepository snapshotRepo,
        PlatformTransactionManager transactionManager,
        Clock clock
    ) {
        this.transacaoRepo = transacaoRepo;
        this.usuarioRepo = usuarioRepo;
        this.cotacaoService = cotacaoService;
        this.snapshotRepo = snapshotRepo;
        this.transactionTemplate =
            new TransactionTemplate(transactionManager);
        this.clock = clock;
    }

    // completa a data que não foi informada e recusa datas impossíveis.
    // Todas as datas ficam em UTC, para que as informadas e as automáticas se ordenem juntas
    private LocalDateTime resolverData(LocalDateTime informada, LocalDateTime padrao) {
        if (informada == null) {
            return padrao;
        }

        LocalDateTime limite = LocalDateTime.now(clock).plus(TOLERANCIA_DO_RELOGIO);

        if (informada.isAfter(limite)) {
            throw new DataTransacaoInvalidaException(
                "A data da transação não pode estar no futuro."
            );
        }

        if (informada.isBefore(CRIACAO_DO_BITCOIN)) {
            throw new DataTransacaoInvalidaException(
                "A data da transação não pode ser anterior a 2009-01-03, quando o Bitcoin foi criado."
            );
        }

        // a coluna guarda microssegundos: o valor em memória fica igual ao do banco
        return informada.truncatedTo(ChronoUnit.MICROS);
    }

    private LocalDateTime agora() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.MICROS);
    }

    // nesse metodo é atualizado o estado de uma moeda baseado numa transacao
    // ele é chamado e rechamado varias vezes quando o programa é iniciado para reconstruir seu saldo

    // metodo 1 que é usado na main
    public void processarTransacao(Moeda moeda, Transacao transacao) throws SaldoInsuficienteException {
        processarTransacao(moeda, transacao, true); // redireciona para o método de baixo
    }

    // metodo 2, o motor
    public void processarTransacao(Moeda moeda, Transacao transacao, boolean salvarNoBanco) throws SaldoInsuficienteException {

        // a taxa entra no custo da compra e sai do valor recebido na venda
        BigDecimal taxa = validarTaxa(transacao);

        if (transacao.getTipo() == TipoTransacao.COMPRA) {
            // custoNovaCompra = quantidade × precoUnitario + taxa (exato, sem arredondar)
            BigDecimal custoNovaCompra = transacao.getValorBruto().add(taxa);

            // o custo acumulado também é exato; o preço médio é derivado dele em Moeda.getPrecoMedio
            moeda.setSaldo(moeda.getSaldo().add(transacao.getQuantidade()));
            moeda.setCustoTotal(moeda.getCustoTotal().add(custoNovaCompra));
            moeda.registrarCompra(custoNovaCompra, transacao.getData());

        } else if (transacao.getTipo() == TipoTransacao.VENDA) {
            if (transacao.getQuantidade().compareTo(BigDecimal.ZERO) <= 0){
                throw new IllegalArgumentException("A quantidade de venda deve ser maior que zero.");
            }

            if (transacao.getQuantidade().compareTo(moeda.getSaldo()) > 0){
                throw new SaldoInsuficienteException(
                        "Saldo insuficiente para a venda! Você tentou vender " + transacao.getQuantidade() +
                                ", mas possui apenas " + moeda.getSaldo() + " de " + moeda.getTicker()
                );
            }

            BigDecimal novoSaldo = moeda.getSaldo().subtract(transacao.getQuantidade());

            // a venda não muda o preço médio: o custo que fica é proporcional ao saldo que fica.
            // é a única divisão do motor, feita com 34 dígitos significativos.
            // a venda total zera o custo, sem deixar resíduo para a próxima compra
            BigDecimal custoRestante = novoSaldo.signum() == 0
                ? BigDecimal.ZERO
                : moeda.getCustoTotal()
                    .multiply(novoSaldo)
                    .divide(moeda.getSaldo(), PRECISAO_CUSTO);

            // o lucro realizado sai do valor líquido: o bruto menos a taxa
            BigDecimal custoParteVendida = moeda.getCustoTotal().subtract(custoRestante);
            BigDecimal valorRecebidoNaVenda = transacao.getValorBruto().subtract(taxa);
            BigDecimal lucroOperacao = valorRecebidoNaVenda.subtract(custoParteVendida);

            moeda.setSaldo(novoSaldo);
            moeda.setCustoTotal(custoRestante);
            // o lucro realizado se acumula na moeda (2.4b): antes era calculado e descartado
            moeda.registrarVenda(lucroOperacao);
        }

        if (salvarNoBanco){
            this.transacaoRepo.save(transacao);
        }
    }

    /**
     * A taxa nunca é negativa e, na venda, não passa do valor bruto (quantidade × preço):
     * o valor recebido nunca fica negativo. Na compra, não há limite além do formato.
     */
    static BigDecimal validarTaxa(Transacao transacao) {
        BigDecimal taxa = transacao.getTaxa() == null ? BigDecimal.ZERO : transacao.getTaxa();

        if (taxa.signum() < 0) {
            throw new IllegalArgumentException("A taxa não pode ser negativa.");
        }

        if (transacao.getTipo() == TipoTransacao.VENDA
            && taxa.compareTo(transacao.getValorBruto()) > 0) {
            throw new IllegalArgumentException(
                "A taxa da venda não pode ser maior que o valor da venda (quantidade × preço unitário)."
            );
        }

        return taxa;
    }

    public List<Transacao> carregarHistoricoDeTransacoes(Usuario usuario){
        return transacaoRepo
            .findAllByUsuarioOrderByDataAscIdAsc(usuario);
    }

    // lucro não realizado: quanto o usuário ganharia vendendo todo o saldo a precoAtual
    public BigDecimal calcularLucroPotencial(Moeda moeda, BigDecimal precoAtual) {
        if (moeda.getSaldo().signum() <= 0) {
            return BigDecimal.ZERO;
        }

        return moeda.getSaldo()
            .multiply(precoAtual)
            .subtract(moeda.getCustoTotal());
    }

    // efeito de um novo aporte no preço médio. Sem posição anterior, simula a
    // primeira compra: não há preço médio atual nem diferença percentual (null)
    public SimulacaoDCADTO simularDCA(Moeda moeda, BigDecimal aporte, BigDecimal precoMercado) {
        exigirPositivo(aporte, "O aporte");
        exigirPositivo(precoMercado, "O preço de mercado");

        boolean temPosicao = moeda.getSaldo().signum() > 0;

        BigDecimal qtdComprada = aporte.divide(precoMercado, PRECISAO_CUSTO);
        BigDecimal novoSaldo = moeda.getSaldo().add(qtdComprada);
        BigDecimal novoCusto = moeda.getCustoTotal().add(aporte);
        BigDecimal novoPM = novoCusto.divide(novoSaldo, PRECISAO_CUSTO);

        // a diferença usa o preço médio exato, e não o arredondado para exibição
        BigDecimal diferencaPM = temPosicao
            ? percentual(
                novoPM.subtract(precoMedioExato(moeda)),
                precoMedioExato(moeda)
            )
            : null;

        // quanto o preço de mercado precisa subir para chegar ao novo preço médio (break-even)
        BigDecimal valorizacaoNecessaria =
            percentual(novoPM.subtract(precoMercado), precoMercado);

        return new SimulacaoDCADTO(
            qtdComprada.setScale(ESCALA_QUANTIDADE, RoundingMode.HALF_UP),
            moeda.getSaldo(),
            novoSaldo.setScale(ESCALA_QUANTIDADE, RoundingMode.HALF_UP),
            temPosicao ? moeda.getPrecoMedio() : null,
            novoPM.setScale(Moeda.ESCALA_PRECO_MEDIO, RoundingMode.HALF_UP),
            diferencaPM,
            valorizacaoNecessaria
        );
    }

    private static BigDecimal precoMedioExato(Moeda moeda) {
        return moeda.getCustoTotal().divide(moeda.getSaldo(), PRECISAO_CUSTO);
    }

    // (parte ÷ base) × 100, com 8 casas como os percentuais do resumo
    private static BigDecimal percentual(BigDecimal parte, BigDecimal base) {
        return parte.multiply(CEM).divide(base, ESCALA_PERCENTUAL, RoundingMode.HALF_UP);
    }

    // o controller já valida; aqui é a defesa para qualquer outro chamador
    private static void exigirPositivo(BigDecimal valor, String nome) {
        if (valor == null || valor.signum() <= 0) {
            throw new IllegalArgumentException(nome + " deve ser maior que zero.");
        }
    }

    // agora a reconstrução da carteira nao fica mais na main, fica aqui no service
    public void reconstruirCarteira(
        Carteira carteira,
        List<Transacao> historico
    ) {
        for (Transacao transacao : ordenarCronologicamente(historico)) {
            aplicarNaCarteira(carteira, transacao);
        }
    }

    /**
     * Uma cópia do histórico na ordem do replay: por data e, na mesma data, por id. A
     * lista recebida não é alterada.
     */
    public static List<Transacao> ordenarCronologicamente(List<Transacao> historico) {
        List<Transacao> historicoOrdenado = new ArrayList<>(historico);
        historicoOrdenado.sort(ORDEM_CRONOLOGICA);
        return historicoOrdenado;
    }

    /**
     * Um passo do replay: aplica a transação à moeda dela na carteira, com o ticker
     * normalizado. Quem chama aplica as transações na ordem de
     * {@link #ordenarCronologicamente}; a série do patrimônio usa isto para avaliar a
     * carteira dia a dia, numa passada só.
     *
     * @throws HistoricoInconsistenteException se a transação não couber no histórico
     */
    public void aplicarNaCarteira(Carteira carteira, Transacao transacao) {
        try {
            String ticker = TickerNormalizer.normalizar(
                transacao.getTicker()
            );
            Moeda moeda = carteira.obterMoeda(ticker, ticker);

            processarTransacao(moeda, transacao, false);
        } catch (RuntimeException e) {
            String tipo = transacao.getTipo() == null
                ? null
                : transacao.getTipo().name();

            throw new HistoricoInconsistenteException(
                transacao.getId(),
                transacao.getTicker(),
                tipo,
                e
            );
        }
    }


    // METODOS DTO

    // resultado de vender todo o saldo no preço-alvo. Sem saldo, não há o que vender.
    // É a mesma conta do preço-alvo da tela de Simulações, que traz também a
    // distância para o preço de hoje
    public SimulacaoVendaDTO simularVendaFutura(
        Moeda moeda,
        BigDecimal precoAlvo,
        BigDecimal precoAtualMercado
    ) {
        SimulacaoPrecoAlvo simulacao = simularPrecoAlvo(moeda, precoAlvo, precoAtualMercado);

        return new SimulacaoVendaDTO(
            simulacao.lucro(),
            simulacao.percentual(),
            simulacao.valorNoAlvo(),
            simulacao.valorAtual()
        );
    }

    /**
     * Preço-alvo (2.10, BUSINESS_RULES §24.1): o resultado de vender todo o saldo no
     * preço-alvo, sobre o custo exato da posição (e não sobre o preço médio arredondado),
     * e a distância para o preço de hoje. Função pura: o frontend repete a conta com
     * decimal.js, e os casos de {@code contratos/simulacoes/preco-alvo.json} conferem os
     * dois. Sem preço atual (ativo sem cotação), os campos de hoje vêm nulos.
     *
     * @throws SemSaldoParaSimularException sem saldo: não há o que vender
     * @throws IllegalArgumentException     com preço-alvo nulo, zero ou negativo
     */
    public SimulacaoPrecoAlvo simularPrecoAlvo(
        Moeda moeda,
        BigDecimal precoAlvo,
        BigDecimal precoAtual
    ) {
        exigirSaldo(moeda);
        exigirPositivo(precoAlvo, "O preço-alvo");

        BigDecimal valorNoAlvo = moeda.getSaldo().multiply(precoAlvo);
        BigDecimal lucro = valorNoAlvo.subtract(moeda.getCustoTotal());

        BigDecimal valorAtual = precoAtual == null
            ? null
            : moeda.getSaldo().multiply(precoAtual);

        // a distância é sobre o preço de hoje: sem ele (ou com um preço que não seja
        // positivo, que a cotação nunca dá), não há base para o percentual
        BigDecimal distanciaPercentual = precoAtual == null || precoAtual.signum() <= 0
            ? null
            : percentual(precoAlvo.subtract(precoAtual), precoAtual);

        return new SimulacaoPrecoAlvo(
            lucro,
            percentual(lucro, moeda.getCustoTotal()),
            valorNoAlvo,
            valorAtual,
            distanciaPercentual,
            valorAtual == null ? null : valorNoAlvo.subtract(valorAtual)
        );
    }

    private static void exigirSaldo(Moeda moeda) {
        if (moeda.getSaldo().signum() <= 0) {
            throw new SemSaldoParaSimularException(moeda.getTicker());
        }
    }

    // gera o resumo completo da carteira no formato dos endpoints atuais
    public ResumoCarteiraDTO gerarResumoCompleto(
        Carteira carteira,
        ResultadoCotacoes resultadoCotacoes
    ) {
        return paraResumoAtual(
            calcularResumo(carteira, resultadoCotacoes)
        );
    }

    // calcula o resumo com os valores exatos. Os endpoints atuais e o /api/v1
    // montam as próprias respostas a partir dele, então o cálculo é um só
    public ResumoCalculado calcularResumo(
        Carteira carteira,
        ResultadoCotacoes resultadoCotacoes
    ) {
        BigDecimal totalCalculado = BigDecimal.ZERO;
        BigDecimal pnlTotalGeral = BigDecimal.ZERO;
        BigDecimal totalPatrimonioOntem = BigDecimal.ZERO;
        BigDecimal pnlRealizado = BigDecimal.ZERO;
        List<ResumoCalculado.Posicao> posicoes = new ArrayList<>();
        List<ResumoCalculado.PosicaoEncerrada> encerrados = new ArrayList<>();
        Instant cotacoesAtualizadasEm = null;

        for (Moeda moeda : carteira.getMoedas().values()) {
            // o realizado não depende de cotação: entra sempre, aberta ou encerrada
            pnlRealizado = pnlRealizado.add(moeda.getLucroRealizado());

            if (moeda.getSaldo().compareTo(BigDecimal.ZERO) <= 0) {
                if (moeda.getQuantidadeDeTransacoes() > 0) {
                    encerrados.add(new ResumoCalculado.PosicaoEncerrada(
                        moeda.getTicker(),
                        moeda.getLucroRealizado()
                    ));
                }
                continue;
            }

            Optional<CotacaoMercado> cotacaoOptional =
                resultadoCotacoes.obter(moeda.getTicker());

            if (cotacaoOptional.isEmpty()) {
                posicoes.add(new ResumoCalculado.Posicao(
                    moeda.getTicker(),
                    moeda.getSaldo(),
                    moeda.getCustoTotal(),
                    moeda.getPrecoMedio(),
                    null,
                    null,
                    null,
                    null,
                    null,
                    false,
                    null,
                    moeda.getLucroRealizado()
                ));
                continue;
            }

            CotacaoMercado cotacao = cotacaoOptional.get();
            BigDecimal preco = cotacao.preco();
            BigDecimal variacao24h = cotacao.variacao24h();

            BigDecimal valorNoAtivo = moeda.getSaldo()
                .multiply(preco);

            BigDecimal custoBase = moeda.getCustoTotal();

            BigDecimal lucroDestaMoeda =
                valorNoAtivo.subtract(custoBase);

            BigDecimal porcentagemLucro =
                custoBase.compareTo(BigDecimal.ZERO) == 0
                    ? BigDecimal.ZERO
                    : lucroDestaMoeda
                        .multiply(CEM)
                        .divide(
                            custoBase,
                            8,
                            RoundingMode.HALF_UP
                        );

            totalCalculado = totalCalculado.add(valorNoAtivo);
            pnlTotalGeral = pnlTotalGeral.add(
                lucroDestaMoeda
            );

            BigDecimal fatorVariacao = BigDecimal.ONE.add(
                variacao24h.divide(
                    CEM,
                    12,
                    RoundingMode.HALF_UP
                )
            );

            if (fatorVariacao.compareTo(BigDecimal.ZERO) > 0) {
                totalPatrimonioOntem =
                    totalPatrimonioOntem.add(
                        valorNoAtivo.divide(
                            fatorVariacao,
                            12,
                            RoundingMode.HALF_UP
                        )
                    );
            }

            if (cotacoesAtualizadasEm == null
                || cotacao.atualizadaEm()
                    .isBefore(cotacoesAtualizadasEm)) {
                cotacoesAtualizadasEm =
                    cotacao.atualizadaEm();
            }

            posicoes.add(new ResumoCalculado.Posicao(
                moeda.getTicker(),
                moeda.getSaldo(),
                custoBase,
                moeda.getPrecoMedio(),
                preco,
                valorNoAtivo,
                lucroDestaMoeda,
                porcentagemLucro,
                variacao24h,
                cotacao.desatualizada(),
                cotacao.atualizadaEm(),
                moeda.getLucroRealizado()
            ));
        }

        boolean temPatrimonioOntem =
            totalPatrimonioOntem.compareTo(BigDecimal.ZERO) > 0;

        BigDecimal variacaoCarteira =
            temPatrimonioOntem
                ? totalCalculado
                    .subtract(totalPatrimonioOntem)
                    .multiply(CEM)
                    .divide(
                        totalPatrimonioOntem,
                        8,
                        RoundingMode.HALF_UP
                    )
                : BigDecimal.ZERO;

        BigDecimal variacaoCarteiraEmValor =
            temPatrimonioOntem
                ? totalCalculado.subtract(totalPatrimonioOntem)
                : BigDecimal.ZERO;

        return new ResumoCalculado(
            totalCalculado,
            pnlTotalGeral,
            variacaoCarteira,
            variacaoCarteiraEmValor,
            posicoes,
            cotacoesAtualizadasEm,
            resultadoCotacoes.possuiDadosParciais(),
            new ArrayList<>(
                resultadoCotacoes.indisponiveis()
            ),
            pnlRealizado,
            encerrados.stream()
                .sorted(Comparator.comparing(ResumoCalculado.PosicaoEncerrada::ticker))
                .toList()
        );
    }

    // o formato dos endpoints atuais, que o Carteira Geral consome: não muda
    private static ResumoCarteiraDTO paraResumoAtual(ResumoCalculado resumo) {
        List<ResumoAtivoDTO> ativos = resumo.posicoes()
            .stream()
            .map(posicao -> posicao.cotacaoDisponivel()
                ? new ResumoAtivoDTO(
                    posicao.ticker(),
                    posicao.saldo(),
                    posicao.precoAtual(),
                    posicao.precoMedio(),
                    posicao.valorAtual(),
                    posicao.pnlPercentual(),
                    posicao.variacao24h(),
                    true,
                    posicao.cotacaoDesatualizada(),
                    posicao.cotacaoAtualizadaEm()
                )
                : ResumoAtivoDTO.semCotacao(
                    posicao.ticker(),
                    posicao.saldo(),
                    posicao.precoMedio()
                ))
            .collect(java.util.stream.Collectors.toCollection(ArrayList::new));

        return new ResumoCarteiraDTO(
            resumo.valorTotal(),
            resumo.pnlNaoRealizado(),
            resumo.variacao24hPercentual(),
            ativos,
            resumo.cotacoesAtualizadasEm(),
            resumo.cotacoesParciais(),
            new ArrayList<>(resumo.tickersSemCotacao())
        );
    }

    // totais pelos preços das operações. O custo das posições vem da carteira
    // reconstruída (o mesmo custo exato do PNL do resumo), e a reconstrução também
    // valida o histórico, como nos outros endpoints
    public TotaisCarteiraDTO calcularTotais(Usuario usuario) {
        List<Transacao> historico = carregarHistoricoDeTransacoes(usuario);

        Carteira carteira = new Carteira();
        reconstruirCarteira(carteira, historico);

        BigDecimal custoDasPosicoes = carteira.getMoedas()
            .values()
            .stream()
            .map(Moeda::getCustoTotal)
            .reduce(BigDecimal.ZERO, BigDecimal::add);

        return new TotaisCarteiraDTO(
            custoDasPosicoes,
            somarOperacoes(historico, TipoTransacao.COMPRA),
            somarOperacoes(historico, TipoTransacao.VENDA),
            MOEDA_DE_REFERENCIA
        );
    }

    // o que saiu do bolso nas compras (bruto + taxa) e o que entrou nas vendas (bruto − taxa)
    private static BigDecimal somarOperacoes(List<Transacao> historico, TipoTransacao tipo) {
        return historico.stream()
            .filter(transacao -> transacao.getTipo() == tipo)
            .map(transacao -> tipo == TipoTransacao.COMPRA
                ? transacao.getValorBruto().add(transacao.getTaxa())
                : transacao.getValorBruto().subtract(transacao.getTaxa()))
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public ResumoCarteiraDTO obterResumoGeral(Usuario usuario){
        return paraResumoAtual(calcularResumoGeral(usuario));
    }

    public ResumoCalculado calcularResumoGeral(Usuario usuario){
        Carteira carteira = new Carteira();

        List<Transacao> historico =
            carregarHistoricoDeTransacoes(usuario);

        reconstruirCarteira(carteira, historico);

        Set<String> tickers = carteira.getMoedas()
            .values()
            .stream()
            .filter(moeda ->
                moeda.getSaldo().compareTo(BigDecimal.ZERO) > 0
            )
            .map(Moeda::getTicker)
            .collect(
                java.util.stream.Collectors.toCollection(
                    LinkedHashSet::new
                )
            );

        ResultadoCotacoes resultadoCotacoes =
            cotacaoService.buscarCotacoes(tickers);

        return calcularResumo(
            carteira,
            resultadoCotacoes
        );
    }

    /**
     * Um ativo do usuário: posição, custo, PNL realizado e não realizado, estatísticas e as
     * transações dele, da mais nova para a mais antiga. Um ativo já vendido por inteiro
     * também tem detalhe (saldo zero, com o realizado). A cotação degrada como no resumo:
     * sem ela, os campos de mercado ficam null.
     *
     * @throws AtivoNaoEncontradoException se o usuário não tem transação do ativo
     */
    public DetalheDoAtivo detalharAtivo(Usuario usuario, String tickerInformado) {
        String ticker = TickerNormalizer.normalizar(tickerInformado);

        List<Transacao> doAtivo = carregarHistoricoDeTransacoes(usuario).stream()
            .filter(transacao -> ticker.equals(TickerNormalizer.normalizar(transacao.getTicker())))
            .toList();

        if (doAtivo.isEmpty()) {
            throw new AtivoNaoEncontradoException(ticker);
        }

        // as moedas são independentes: o replay só deste ativo dá o mesmo resultado
        Carteira carteira = new Carteira();
        reconstruirCarteira(carteira, doAtivo);
        Moeda moeda = carteira.obterMoeda(ticker, ticker);

        CotacaoMercado cotacao = cotacaoService
            .buscarCotacoes(new LinkedHashSet<>(List.of(ticker)))
            .obter(ticker)
            .orElse(null);

        BigDecimal valorAtual = null;
        BigDecimal pnlNaoRealizado = null;
        BigDecimal pnlPercentual = null;

        if (cotacao != null) {
            valorAtual = moeda.getSaldo().multiply(cotacao.preco());
            pnlNaoRealizado = valorAtual.subtract(moeda.getCustoTotal());
            pnlPercentual = moeda.getCustoTotal().signum() == 0
                ? BigDecimal.ZERO
                : percentual(pnlNaoRealizado, moeda.getCustoTotal());
        }

        List<Transacao> maisNovasPrimeiro = new ArrayList<>(doAtivo);
        maisNovasPrimeiro.sort(ORDEM_CRONOLOGICA.reversed());

        return new DetalheDoAtivo(
            ticker,
            moeda.getSaldo(),
            moeda.getCustoTotal(),
            moeda.getPrecoMedio(),
            moeda.getTotalComprado(),
            moeda.getLucroRealizado(),
            cotacao == null ? null : cotacao.preco(),
            valorAtual,
            pnlNaoRealizado,
            pnlPercentual,
            cotacao == null ? null : cotacao.variacao24h(),
            cotacao != null && cotacao.desatualizada(),
            cotacao == null ? null : cotacao.atualizadaEm(),
            moeda.getQuantidadeDeTransacoes(),
            moeda.getPrimeiraCompraEm(),
            maisNovasPrimeiro
        );
    }

    public List<Transacao> listarTransacoes(Usuario usuario){
        return carregarHistoricoDeTransacoes(usuario);
    }

    // a mais nova primeiro; o id desempata transações com a mesma data
    private static final Sort ORDEM_DA_LISTAGEM =
        Sort.by(Sort.Order.desc("data"), Sort.Order.desc("id"));

    /**
     * Uma página do histórico do usuário, da transação mais nova para a mais antiga.
     * Os filtros são opcionais (null = sem filtro); {@code de} é inclusivo e {@code ate},
     * exclusivo. O ticker passa pela mesma normalização do cadastro (BITCOIN → BTC).
     */
    public Page<Transacao> listarTransacoesPaginadas(
        Usuario usuario,
        String ticker,
        TipoTransacao tipo,
        Instant de,
        Instant ate,
        int pagina,
        int tamanho
    ) {
        return transacaoRepo.buscarPagina(
            usuario,
            ticker == null || ticker.isBlank() ? null : TickerNormalizer.normalizar(ticker),
            tipo,
            de == null ? null : LocalDateTime.ofInstant(de, ZoneOffset.UTC),
            ate == null ? null : LocalDateTime.ofInstant(ate, ZoneOffset.UTC),
            PageRequest.of(pagina, tamanho, ORDEM_DA_LISTAGEM)
        );
    }

    public Transacao buscarTransacaoPorId(Long id, Usuario usuario){
        return transacaoRepo.findByIdAndUsuario(id, usuario).orElseThrow(() -> new TransacaoNaoEncontradaException(id));
    }

    private String validarTicker(String ticker) {
        String normalizado =
            cotacaoService.normalizarTicker(ticker);

        cotacaoService.validarTicker(normalizado);
        return normalizado;
    }

    private void validarHistoricoAposAlteracao(List<Transacao> historico, String mensagemDeErro){
        try{
            Carteira carteiraTemporaria = new Carteira();

            reconstruirCarteira(carteiraTemporaria, historico);
        }catch(HistoricoInconsistenteException ex){
            throw new AlteracaoHistoricoInvalidaException(mensagemDeErro, ex);
        }
    }


    /**
     * Executa a ação numa transação que começa bloqueando a linha do usuário. Assim,
     * criação, alteração e exclusão do mesmo usuário rodam uma de cada vez, e cada uma
     * valida o histórico já com as mudanças das anteriores. A série do patrimônio
     * calcula e grava os snapshots sob o mesmo bloqueio, para nunca gravar um dia
     * calculado com um histórico que outra requisição está mudando.
     *
     * <p>O bloqueio precisa ser a primeira consulta da transação: no MySQL (REPEATABLE
     * READ), o snapshot de leitura é criado na primeira leitura comum, que então ocorre
     * depois do bloqueio. Nenhuma chamada HTTP pode acontecer dentro da ação.
     */
    public <T> T executarComHistoricoBloqueado(
        Usuario usuario,
        Supplier<T> acao
    ) {
        return transactionTemplate.execute(status -> {
            usuarioRepo.bloquearPorId(usuario.getId())
                .orElseThrow(ContaInexistenteException::new);

            return acao.get();
        });
    }

    /**
     * Alteração pelo {@code PUT /transacoes/{id}} atual, que não conhece a taxa nem a
     * corretora: as duas são preservadas, em vez de zeradas.
     */
    public Transacao atualizarTransacao(Long id, TransacaoRequestDTO dados, Usuario usuario){
        return atualizarTransacao(id, dados.toEntity(), true, usuario);
    }

    /**
     * Alteração pelo {@code /api/v1}: a candidata traz todos os dados, inclusive a taxa e a
     * corretora, que substituem os anteriores.
     */
    public Transacao substituirTransacao(Long id, Transacao candidata, Usuario usuario){
        return atualizarTransacao(id, candidata, false, usuario);
    }

    private Transacao atualizarTransacao(
        Long id,
        Transacao candidata,
        boolean manterTaxaECorretora,
        Usuario usuario
    ) {
        // verificação antecipada para responder 404 sem consultar a Binance.
        // usa exists para não carregar a entidade antes do bloqueio
        if (!transacaoRepo.existsByIdAndUsuario(id, usuario)) {
            throw new TransacaoNaoEncontradaException(id);
        }

        // a taxa da venda já é conferida aqui, com 400; a preservada, abaixo
        if (!manterTaxaECorretora) {
            validarTaxa(candidata);
        }

        // a chamada HTTP acontece fora da transação para não segurar o bloqueio
        String tickerNormalizado =
            validarTicker(candidata.getTicker());

        return executarComHistoricoBloqueado(
            usuario,
            () -> aplicarAtualizacao(id, candidata, manterTaxaECorretora, tickerNormalizado, usuario)
        );
    }

    private Transacao aplicarAtualizacao(
        Long id,
        Transacao transacaoCandidata,
        boolean manterTaxaECorretora,
        String tickerNormalizado,
        Usuario usuario
    ) {
        Transacao transacaoExistente = buscarTransacaoPorId(id, usuario);
        LocalDateTime dataAnterior = transacaoExistente.getData();

        transacaoCandidata.setTicker(tickerNormalizado);

        if (manterTaxaECorretora) {
            transacaoCandidata.setTaxa(transacaoExistente.getTaxa());
            transacaoCandidata.setCorretora(transacaoExistente.getCorretora());
            // a taxa preservada pode não caber numa venda que ficou menor: 400, não 409
            validarTaxa(transacaoCandidata);
        }

        // a origem é de quando a transação entrou e nunca muda
        transacaoCandidata.setOrigem(transacaoExistente.getOrigem());

        transacaoCandidata.setId(
            transacaoExistente.getId()
        );

        // sem data informada, a transação mantém a data que já tinha: uma edição
        // nunca move uma compra antiga para "agora" sem querer
        transacaoCandidata.setData(resolverData(
            transacaoCandidata.getData(),
            transacaoExistente.getData()
        ));

        transacaoCandidata.setUsuario(
            transacaoExistente.getUsuario()
        );

        List<Transacao> historicoSimulado =
            new ArrayList<>(carregarHistoricoDeTransacoes(usuario));

        boolean transacaoSubstituida = false;

        for (int indice = 0; indice < historicoSimulado.size(); indice++) {

            Transacao transacaoDoHistorico = historicoSimulado.get(indice);

            if (Objects.equals(transacaoDoHistorico.getId(), id)) {
                historicoSimulado.set(
                    indice,
                    transacaoCandidata
                );

                transacaoSubstituida = true;
                break;
            }
        }

        if (!transacaoSubstituida) {
            throw new TransacaoNaoEncontradaException(id);
        }

        validarHistoricoAposAlteracao(
            historicoSimulado,
            "A alteração da transação de ID "
                + id
                + " tornaria o histórico inconsistente."
        );

        transacaoExistente.setTicker(
            transacaoCandidata.getTicker()
        );
        transacaoExistente.setQuantidade(
            transacaoCandidata.getQuantidade()
        );
        transacaoExistente.setPrecoUnitario(
            transacaoCandidata.getPrecoUnitario()
        );
        transacaoExistente.setTipo(
            transacaoCandidata.getTipo()
        );
        transacaoExistente.setData(
            transacaoCandidata.getData()
        );
        transacaoExistente.setTaxa(
            transacaoCandidata.getTaxa()
        );
        transacaoExistente.setCorretora(
            transacaoCandidata.getCorretora()
        );

        // a transação sai do dia antigo e entra no novo: vale o mais antigo dos dois
        invalidarSnapshots(usuario, dataAnterior, transacaoCandidata.getData());

        return transacaoRepo.save(transacaoExistente);
    }


    public void excluirTransacao(Long id, Usuario usuario){
        executarComHistoricoBloqueado(usuario, () -> {
            aplicarExclusao(id, usuario);
            return null;
        });
    }

    private void aplicarExclusao(Long id, Usuario usuario){
        Transacao transacaoExistente = buscarTransacaoPorId(id, usuario);

        List<Transacao> historicoSemTransacao =
            carregarHistoricoDeTransacoes(usuario)
                .stream()
                .filter(transacao ->
                    !Objects.equals(
                        transacao.getId(),
                        id
                    )
                )
                .toList();

        validarHistoricoAposAlteracao(
            historicoSemTransacao,
            "A exclusão da transação de ID "
                + id
                + " tornaria o histórico inconsistente."
        );

        invalidarSnapshots(usuario, transacaoExistente.getData());
        transacaoRepo.delete(transacaoExistente);
    }

    /**
     * Apaga os snapshots do patrimônio a partir do dia (UTC) mais antigo entre as datas:
     * o fechamento desse dia e o de todos os seguintes mudam com a transação (decisão E).
     * Roda dentro do {@link #executarComHistoricoBloqueado}, na mesma transação da
     * mudança, então um erro desfaz as duas. Uma data nula (transação antiga sem data)
     * fica depois de todos os dias, como no replay, e não invalida nada.
     */
    private void invalidarSnapshots(Usuario usuario, LocalDateTime... datas) {
        Arrays.stream(datas)
            .filter(Objects::nonNull)
            .map(LocalDateTime::toLocalDate)
            .min(Comparator.naturalOrder())
            .ifPresent(desde -> snapshotRepo.excluirAPartirDe(usuario.getId(), desde));
    }



    public Transacao registrarNovaTransacao(Transacao novaTransacao, Usuario usuario){
        novaTransacao.setUsuario(usuario);

        // a origem é do servidor: o que entra por aqui foi lançado pelo usuário
        novaTransacao.setOrigem(OrigemTransacao.MANUAL);

        // taxa negativa ou maior que a venda: 400 antes de consultar a Binance
        validarTaxa(novaTransacao);

        // a chamada HTTP acontece fora da transação para não segurar o bloqueio
        String tickerNormalizado =
            validarTicker(novaTransacao.getTicker());
        novaTransacao.setTicker(tickerNormalizado);

        // sem data informada, vale o momento do cadastro
        novaTransacao.setData(resolverData(novaTransacao.getData(), agora()));

        return executarComHistoricoBloqueado(usuario, () -> {
            List<Transacao> historico = carregarHistoricoDeTransacoes(usuario);

            // 1. a própria transação precisa caber no saldo da data dela: reproduz o
            //    histórico até essa data e a processa. Uma venda sem saldo naquela
            //    data responde 400 (Saldo insuficiente), como sempre
            Carteira carteiraNaData = new Carteira();
            reconstruirCarteira(
                carteiraNaData,
                historico.stream()
                    .filter(anterior -> ORDEM_CRONOLOGICA.compare(anterior, novaTransacao) < 0)
                    .toList()
            );
            processarTransacao(
                carteiraNaData.obterMoeda(tickerNormalizado, tickerNormalizado),
                novaTransacao,
                false
            );

            // 2. uma transação com data passada entra no meio do histórico: as
            //    posteriores precisam continuar válidas. Uma venda antiga que deixaria
            //    uma venda posterior sem saldo responde 409, como na alteração
            List<Transacao> historicoComANova = new ArrayList<>(historico);
            historicoComANova.add(novaTransacao);
            validarHistoricoAposAlteracao(
                historicoComANova,
                "A inclusão desta transação tornaria o histórico inconsistente: "
                    + "uma transação posterior ficaria sem saldo."
            );

            // para uma entidade nova, o save persiste e preenche o id na própria instância
            transacaoRepo.save(novaTransacao);
            invalidarSnapshots(usuario, novaTransacao.getData());
            return novaTransacao;
        });
    }

    public SimulacaoDCADTO executarSimulacaoDCA(
        String ticker,
        BigDecimal valorAporte,
        BigDecimal precoMercado,
        Usuario usuario
    ) {
        Carteira carteira = new Carteira();
        List<Transacao> historico = carregarHistoricoDeTransacoes(usuario);
        reconstruirCarteira(carteira, historico);

        String tickerNormalizado =
            TickerNormalizer.normalizar(ticker);

        Moeda moeda = carteira.obterMoeda(
            tickerNormalizado,
            tickerNormalizado
        );
        return simularDCA(moeda, valorAporte, precoMercado);
    }

    public SimulacaoVendaDTO executarSimulacaoVenda(
        String ticker,
        BigDecimal precoFicticio,
        Usuario usuario
    ) {
        Carteira carteira = new Carteira();
        List<Transacao> historico = carregarHistoricoDeTransacoes(usuario);
        reconstruirCarteira(carteira, historico);

        String tickerNormalizado =
            cotacaoService.normalizarTicker(ticker);

        Moeda moeda = carteira.obterMoeda(
            tickerNormalizado,
            tickerNormalizado
        );

        // sem saldo, recusa antes de consultar a Binance
        exigirSaldo(moeda);

        BigDecimal precoAtualMercado =
            cotacaoService.buscarCotacao(tickerNormalizado).preco();

        return simularVendaFutura(
            moeda,
            precoFicticio,
            precoAtualMercado
        );
    }

}
