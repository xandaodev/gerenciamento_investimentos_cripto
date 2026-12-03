package br.com.criptovision.integracao;

import br.com.criptovision.exception.SessaoInvalidaException;
import br.com.criptovision.model.SessaoRefresh;
import br.com.criptovision.model.Usuario;
import br.com.criptovision.repository.SessaoRefreshRepository;
import br.com.criptovision.repository.TransacaoRepository;
import br.com.criptovision.repository.UsuarioRepository;
import br.com.criptovision.security.SessaoService;
import br.com.criptovision.security.SessaoService.SessaoAberta;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Duas renovações do mesmo cookie ao mesmo tempo, contra o MySQL real (REPEATABLE READ).
 * Só uma pode girar o token: a outra precisa ver o token já usado e tratar como reuso,
 * revogando a família inteira, inclusive o token que a primeira acabou de criar. Sem as
 * travas, ou com uma leitura comum antes delas, as duas leriam o token ainda válido do
 * snapshot e as duas sessões seguiriam vivas a partir de um único cookie.
 */
@SpringBootTest
@ActiveProfiles("integracao")
@Import(MysqlContainerConfiguration.class)
class RenovacaoConcorrenteMysqlIT {

    @Autowired
    private SessaoService sessaoService;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private TransacaoRepository transacaoRepository;

    @Autowired
    private SessaoRefreshRepository sessaoRefreshRepository;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private final ExecutorService executor = Executors.newFixedThreadPool(2);

    private Usuario usuario;

    @BeforeEach
    void criarUsuario() {
        sessaoRefreshRepository.deleteAll();
        transacaoRepository.deleteAll();
        usuarioRepository.deleteAll();
        usuario = usuarioRepository.saveAndFlush(new Usuario("conta.concorrente", "hash"));
    }

    @AfterEach
    void encerrarThreads() {
        executor.shutdownNow();
    }

    @Test
    void renovacaoQueEsperaATravaDeveEnxergarOTokenJaUsado() throws Exception {
        String cookie = sessaoService.abrir(usuario).tokenDeRenovacao();
        String tokenDaOutraRenovacao = "renovacao-concorrente-que-ganhou-a-corrida";
        CountDownLatch travasPegas = new CountDownLatch(1);
        CountDownLatch liberar = new CountDownLatch(1);

        // a outra renovação, parada no meio: travou usuário e token e girou o token
        Future<?> primeira = executor.submit(() ->
            new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
                usuarioRepository.bloquearPorId(usuario.getId()).orElseThrow();
                SessaoRefresh sessao = sessaoRefreshRepository
                    .bloquearPorHash(sha256(cookie))
                    .orElseThrow();
                sessaoRefreshRepository.save(sessao.girar(
                    sha256(tokenDaOutraRenovacao),
                    agora(),
                    Duration.ofDays(7)
                ));
                sessaoRefreshRepository.flush();

                travasPegas.countDown();
                aguardar(liberar);
            })
        );
        assertThat(travasPegas.await(10, TimeUnit.SECONDS)).isTrue();

        Future<SessaoAberta> segunda = executor.submit(() -> sessaoService.renovar(cookie));

        // a segunda está parada no SELECT ... FOR UPDATE, esperando a primeira
        aguardarConsultaTravada();
        assertThat(segunda).isNotDone();

        liberar.countDown();
        primeira.get(10, TimeUnit.SECONDS);

        assertThatThrownBy(() -> segunda.get(10, TimeUnit.SECONDS))
            .isInstanceOf(ExecutionException.class)
            .hasCauseInstanceOf(SessaoInvalidaException.class);

        // reuso: a família inteira caiu, inclusive o token da renovação que ganhou
        assertThat(sessaoRefreshRepository.findAll())
            .hasSize(2)
            .allSatisfy(sessao -> assertThat(sessao.getRevogadaEm()).isNotNull());
    }

    @Test
    void deDuasRenovacoesSimultaneasSoUmaDeveGirarOToken() throws Exception {
        for (int rodada = 0; rodada < 10; rodada++) {
            String cookie = sessaoService.abrir(usuario).tokenDeRenovacao();
            CyclicBarrier largada = new CyclicBarrier(2);
            List<Future<SessaoAberta>> renovacoes = new ArrayList<>();

            for (int i = 0; i < 2; i++) {
                renovacoes.add(executor.submit(() -> {
                    largada.await(10, TimeUnit.SECONDS);
                    return sessaoService.renovar(cookie);
                }));
            }

            List<SessaoAberta> aceitas = new ArrayList<>();
            int recusadas = 0;

            for (Future<SessaoAberta> renovacao : renovacoes) {
                try {
                    aceitas.add(renovacao.get(20, TimeUnit.SECONDS));
                } catch (ExecutionException ex) {
                    assertThat(ex).hasCauseInstanceOf(SessaoInvalidaException.class);
                    recusadas++;
                }
            }

            assertThat(aceitas).as("renovações aceitas na rodada %d", rodada).hasSize(1);
            assertThat(recusadas).isEqualTo(1);

            // a recusa foi reuso: o token da renovação aceita também não vale mais
            String tokenDaAceita = aceitas.getFirst().tokenDeRenovacao();
            assertThatThrownBy(() -> sessaoService.renovar(tokenDaAceita))
                .isInstanceOf(SessaoInvalidaException.class);
        }

        assertThat(sessaoRefreshRepository.findAll())
            .allSatisfy(sessao -> assertThat(sessao.getRevogadaEm()).isNotNull());
    }

    /**
     * Espera até uma consulta com trava de outra conexão estar em andamento. A primeira
     * transação já terminou as consultas dela e está parada, então essa consulta só pode
     * ser a da segunda, esperando a trava. A conexão vê as próprias threads no
     * PROCESSLIST sem o privilégio PROCESS.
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

        throw new AssertionError("A segunda renovação não chegou a esperar a trava.");
    }

    private static void aguardar(CountDownLatch sinal) {
        try {
            if (!sinal.await(30, TimeUnit.SECONDS)) {
                throw new IllegalStateException("O teste não liberou a primeira renovação.");
            }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(ex);
        }
    }

    private static LocalDateTime agora() {
        return LocalDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
    }

    // o mesmo hash que a API grava (SHA-256 em hexadecimal minúsculo)
    private static String sha256(String token) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256")
                .digest(token.getBytes(StandardCharsets.US_ASCII));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
