package br.com.criptovision.integracao;

import br.com.criptovision.cotacao.model.CotacaoMercado;
import br.com.criptovision.cotacao.model.ResultadoCotacoes;
import br.com.criptovision.cotacao.service.CotacaoService;
import br.com.criptovision.model.TipoTransacao;
import br.com.criptovision.model.Transacao;
import br.com.criptovision.model.Usuario;
import br.com.criptovision.patrimonio.model.EvolucaoDoPatrimonio;
import br.com.criptovision.patrimonio.model.MoedaDaEvolucao;
import br.com.criptovision.patrimonio.model.PeriodoDaEvolucao;
import br.com.criptovision.patrimonio.model.PontoDoPatrimonio;
import br.com.criptovision.patrimonio.model.SnapshotPatrimonio;
import br.com.criptovision.patrimonio.repository.SnapshotPatrimonioRepository;
import br.com.criptovision.patrimonio.service.EvolucaoDoPatrimonioService;
import br.com.criptovision.precos.model.PrecoDiario;
import br.com.criptovision.precos.repository.PrecoDiarioRepository;
import br.com.criptovision.repository.TransacaoRepository;
import br.com.criptovision.repository.UsuarioRepository;
import br.com.criptovision.service.CarteiraService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.TreeMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

/**
 * Snapshots do patrimônio no MySQL real, com a V11 do Flyway: tipos, chave, FK com
 * CASCADE e CHECK da tabela, e a leitura da série concorrendo com escritas retroativas.
 *
 * <p>Sob o REPEATABLE READ do InnoDB, o snapshot de leitura nasce na primeira leitura
 * comum da transação. A leitura da série calcula e grava os dias que faltam com o
 * usuário bloqueado: se ela lesse o histórico antes do bloqueio (ou fora dele), gravaria
 * um dia calculado sem a transação que uma escrita concorrente acabou de incluir, e o
 * cache ficaria errado até a próxima escrita. Só o MySQL reproduz isso; o H2, não.
 */
@SpringBootTest
@ActiveProfiles("integracao")
@Import(MysqlContainerConfiguration.class)
class SnapshotsMysqlIT {

    private static final BigDecimal PRECO = new BigDecimal("100");

    @Autowired
    private EvolucaoDoPatrimonioService servico;

    @Autowired
    private CarteiraService carteiraService;

    @Autowired
    private SnapshotPatrimonioRepository snapshotRepository;

    @Autowired
    private PrecoDiarioRepository precoDiarioRepository;

    @Autowired
    private TransacaoRepository transacaoRepository;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockitoBean
    private CotacaoService cotacaoService;

    private final ExecutorService executor = Executors.newFixedThreadPool(4);

    private Usuario usuario;
    private LocalDate hoje;

    @BeforeEach
    void preparar() {
        snapshotRepository.deleteAll();
        precoDiarioRepository.deleteAll();
        transacaoRepository.deleteAll();
        usuarioRepository.deleteAll();

        usuario = usuarioRepository.saveAndFlush(new Usuario("usuario.snapshots.it", "hash"));
        hoje = LocalDate.now(ZoneOffset.UTC);

        // o preço é sempre 100: o valor de cada dia é o saldo × 100
        for (int diasAtras = 60; diasAtras >= 1; diasAtras--) {
            precoDiarioRepository.save(new PrecoDiario("BTC", hoje.minusDays(diasAtras), PRECO));
        }
        precoDiarioRepository.flush();

        when(cotacaoService.normalizarTicker(anyString()))
            .thenAnswer(invocacao -> invocacao.<String>getArgument(0).trim().toUpperCase());
        when(cotacaoService.buscarCotacoes(any())).thenReturn(new ResultadoCotacoes(
            Map.of("BTC", new CotacaoMercado("BTC", PRECO, BigDecimal.ZERO, Instant.now(), false)),
            Set.of()
        ));
    }

    @AfterEach
    void encerrar() {
        executor.shutdownNow();
    }

    // ---------------------------------------------------------------- schema da V11

    @Test
    void tabelaDeveTerOsTiposEAChaveDaV11() {
        List<Map<String, Object>> colunas = jdbcTemplate.queryForList("""
            SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_KEY
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'snapshots_patrimonio'
            ORDER BY ORDINAL_POSITION
            """);

        assertThat(colunas).extracting(coluna -> coluna.get("COLUMN_NAME") + " " + coluna.get("COLUMN_TYPE")
                + " " + coluna.get("IS_NULLABLE") + " " + coluna.get("COLUMN_KEY"))
            .containsExactly(
                "usuario_id bigint NO PRI",
                "data date NO PRI",
                "valor decimal(38,18) NO ",
                "custo decimal(38,18) NO ",
                "compras decimal(38,18) NO ",
                "vendas decimal(38,18) NO "
            );

        String regra = jdbcTemplate.queryForObject("""
            SELECT DELETE_RULE FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_NAME = 'fk_snapshots_patrimonio_usuario'
            """, String.class);
        assertThat(regra).isEqualTo("CASCADE");
    }

    @Test
    void valorNegativoDeveSerRecusadoPeloBanco() {
        assertThatThrownBy(() -> jdbcTemplate.update(
            "INSERT INTO snapshots_patrimonio (usuario_id, data, valor, custo, compras, vendas) "
                + "VALUES (?, '2026-01-01', -1, 0, 0, 0)",
            usuario.getId()
        ))
            .isInstanceOf(DataAccessException.class)
            .hasMessageContaining("ck_snapshots_patrimonio_nao_negativos");
    }

    @Test
    void snapshotsDevemSairComOUsuarioEGuardarAs18Casas() {
        snapshotRepository.saveAndFlush(new SnapshotPatrimonio(
            usuario.getId(), LocalDate.of(2026, 1, 1),
            new BigDecimal("0.000000000000000001"), BigDecimal.ONE, BigDecimal.ZERO, BigDecimal.ZERO
        ));

        assertThat(jdbcTemplate.queryForObject(
            "SELECT valor FROM snapshots_patrimonio WHERE usuario_id = ?", BigDecimal.class, usuario.getId()
        ).toPlainString()).isEqualTo("0.000000000000000001");

        // o DELETE direto no banco, sem a aplicação: só a FK apaga os snapshots
        jdbcTemplate.update("DELETE FROM usuarios WHERE id = ?", usuario.getId());

        assertThat(jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM snapshots_patrimonio WHERE usuario_id = ?", Long.class, usuario.getId()
        )).isZero();
    }

    // ---------------------------------------------------------------- concorrência

    @Test
    void leituraQueCalculaDiasDeveEsperarAEscritaEUsarOHistoricoDepoisDela() throws Exception {
        comprar(LocalDateTime.of(hoje.minusDays(10), java.time.LocalTime.NOON), "1");
        LocalDate diaDaVenda = hoje.minusDays(5);

        CountDownLatch escritaComBloqueio = new CountDownLatch(1);
        CountDownLatch liberar = new CountDownLatch(1);
        TransactionTemplate transacao = new TransactionTemplate(transactionManager);

        // uma escrita retroativa parada no meio, com o usuário bloqueado, como a do
        // CarteiraService: venda de metade do saldo há 5 dias e a invalidação dali em diante
        Future<?> escrita = executor.submit(() -> transacao.executeWithoutResult(status -> {
            usuarioRepository.bloquearPorId(usuario.getId()).orElseThrow();
            Transacao venda = new Transacao("BTC", new BigDecimal("0.5"), PRECO, TipoTransacao.VENDA);
            venda.setData(LocalDateTime.of(diaDaVenda, java.time.LocalTime.NOON));
            venda.setUsuario(usuario);
            transacaoRepository.save(venda);
            snapshotRepository.excluirAPartirDe(usuario.getId(), diaDaVenda);
            escritaComBloqueio.countDown();
            aguardar(liberar);
        }));
        assertThat(escritaComBloqueio.await(10, TimeUnit.SECONDS)).isTrue();

        // nenhum dia gravado: a leitura precisa calcular, e espera o bloqueio
        Future<EvolucaoDoPatrimonio> leitura = executor.submit(
            () -> servico.calcular(usuario, PeriodoDaEvolucao.TRINTA_DIAS, MoedaDaEvolucao.USD)
        );
        aguardarConsultaTravada();
        assertThat(leitura).isNotDone();

        liberar.countDown();
        escrita.get(10, TimeUnit.SECONDS);
        EvolucaoDoPatrimonio evolucao = leitura.get(10, TimeUnit.SECONDS);

        // a resposta e o cache já têm a venda: 1 BTC antes, 0,5 BTC do dia dela em diante
        Map<LocalDate, BigDecimal> gravados = valoresGravados();
        assertThat(gravados).hasSize(10);
        gravados.forEach((dia, valor) -> assertThat(valor)
            .as("valor gravado em %s", dia)
            .isEqualByComparingTo(dia.isBefore(diaDaVenda) ? "100" : "50"));

        assertThat(evolucao.pontos()).hasSize(11);
        assertThat(evolucao.pontos().get(4).valor()).isEqualByComparingTo("100");
        assertThat(evolucao.pontos().get(5).valor()).isEqualByComparingTo("50");
        // o ponto ao vivo também usa o histórico lido com o bloqueio
        assertThat(evolucao.pontos().getLast().valor()).isEqualByComparingTo("50");
    }

    @Test
    void cacheDeveTerminarIgualAoRecalculoDepoisDeLeiturasEEscritasSimultaneas() throws Exception {
        comprar(LocalDateTime.of(hoje.minusDays(50), java.time.LocalTime.NOON), "100");
        Random sorteio = new Random(2026);

        for (int rodada = 0; rodada < 10; rodada++) {
            int diasAtras = 1 + sorteio.nextInt(45);
            CyclicBarrier largada = new CyclicBarrier(3);

            List<Future<?>> tarefas = new ArrayList<>();
            tarefas.add(executor.submit(() -> {
                largada.await(10, TimeUnit.SECONDS);
                return servico.calcular(usuario, PeriodoDaEvolucao.TUDO, MoedaDaEvolucao.USD);
            }));
            tarefas.add(executor.submit(() -> {
                largada.await(10, TimeUnit.SECONDS);
                return servico.calcular(usuario, PeriodoDaEvolucao.UM_ANO, MoedaDaEvolucao.USD);
            }));
            tarefas.add(executor.submit(() -> {
                largada.await(10, TimeUnit.SECONDS);
                Transacao venda = new Transacao("BTC", BigDecimal.ONE, PRECO, TipoTransacao.VENDA);
                venda.setData(LocalDateTime.of(hoje.minusDays(diasAtras), java.time.LocalTime.of(9, 0)));
                return carteiraService.registrarNovaTransacao(venda, usuario);
            }));

            for (Future<?> tarefa : tarefas) {
                tarefa.get(30, TimeUnit.SECONDS);
            }
        }

        // completa o que as leituras concorrentes não gravaram e compara com um recálculo do zero
        servico.calcular(usuario, PeriodoDaEvolucao.TUDO, MoedaDaEvolucao.USD);
        Map<LocalDate, String> doCache = linhasGravadas();

        snapshotRepository.deleteAll();
        List<PontoDoPatrimonio> recalculados =
            servico.calcular(usuario, PeriodoDaEvolucao.TUDO, MoedaDaEvolucao.USD).pontos();

        assertThat(doCache).hasSize(50).isEqualTo(linhasGravadas());
        assertThat(recalculados.getLast().valor()).isEqualByComparingTo("9000");
    }

    // ---------------------------------------------------------------- apoio

    private void comprar(LocalDateTime dataUtc, String quantidade) {
        Transacao compra = new Transacao("BTC", new BigDecimal(quantidade), PRECO, TipoTransacao.COMPRA);
        compra.setData(dataUtc);
        compra.setUsuario(usuario);
        transacaoRepository.saveAndFlush(compra);
    }

    private Map<LocalDate, BigDecimal> valoresGravados() {
        Map<LocalDate, BigDecimal> valores = new TreeMap<>();
        snapshotRepository.doUsuarioEntre(usuario.getId(), LocalDate.of(2000, 1, 1), LocalDate.of(2100, 1, 1))
            .forEach(snapshot -> valores.put(snapshot.getData(), snapshot.getValor()));
        return valores;
    }

    private Map<LocalDate, String> linhasGravadas() {
        Map<LocalDate, String> linhas = new TreeMap<>();
        snapshotRepository.doUsuarioEntre(usuario.getId(), LocalDate.of(2000, 1, 1), LocalDate.of(2100, 1, 1))
            .forEach(snapshot -> linhas.put(snapshot.getData(), String.join(
                " ",
                snapshot.getValor().toPlainString(),
                snapshot.getCusto().toPlainString(),
                snapshot.getCompras().toPlainString(),
                snapshot.getVendas().toPlainString()
            )));
        return linhas;
    }

    /**
     * Espera a leitura chegar ao {@code SELECT ... FOR UPDATE} do usuário, parada pelo
     * bloqueio da escrita. O usuário dos testes vê a própria conexão no PROCESSLIST sem
     * o privilégio PROCESS.
     */
    private void aguardarConsultaTravada() throws InterruptedException {
        long limite = System.nanoTime() + TimeUnit.SECONDS.toNanos(10);

        while (System.nanoTime() < limite) {
            Long esperando = jdbcTemplate.queryForObject("""
                SELECT COUNT(*)
                FROM information_schema.PROCESSLIST
                WHERE ID <> CONNECTION_ID()
                  AND COMMAND = 'Query'
                  AND LOWER(INFO) LIKE '%for update%'
                """, Long.class);

            if (esperando != null && esperando > 0) {
                return;
            }

            Thread.sleep(50);
        }

        throw new AssertionError("A leitura da série não chegou ao bloqueio do usuário.");
    }

    private static void aguardar(CountDownLatch sinal) {
        try {
            if (!sinal.await(30, TimeUnit.SECONDS)) {
                throw new IllegalStateException("O teste não liberou a escrita.");
            }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(ex);
        }
    }
}
