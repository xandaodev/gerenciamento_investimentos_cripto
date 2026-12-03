package br.com.criptovision.security;

import br.com.criptovision.exception.ContaInexistenteException;
import br.com.criptovision.exception.SessaoInvalidaException;
import br.com.criptovision.model.SessaoRefresh;
import br.com.criptovision.model.Usuario;
import br.com.criptovision.observabilidade.MetricasCriptoVision;
import br.com.criptovision.repository.SessaoRefreshRepository;
import br.com.criptovision.repository.UsuarioRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Optional;

/**
 * Sessão do frontend: um token de acesso curto (JWT, no corpo da resposta) e um token de
 * renovação rotativo (no cookie, veja {@link CookieDeSessao}).
 *
 * <p>Toda escrita trava primeiro a linha do usuário ({@code bloquearPorId}, um
 * {@code SELECT ... FOR UPDATE}), como o logout, a troca de senha, a exclusão da conta e
 * as transações. A ordem das travas é sempre usuário e depois sessão, então uma renovação
 * e uma exclusão de conta simultâneas não se travam uma à outra (deadlock). A renovação
 * trava também a linha do token ({@code bloquearPorHash}): a leitura com trava sempre vê
 * o último commit, e de duas renovações simultâneas do mesmo token só a primeira passa.
 * A segunda encontra o token já usado, e isso é reuso.
 */
@Service
public class SessaoService {

    private static final Logger LOGGER =
        LoggerFactory.getLogger(SessaoService.class);

    private final SessaoRefreshRepository sessoes;
    private final UsuarioRepository usuarios;
    private final TokenService tokenService;
    private final SessaoProperties propriedades;
    private final MetricasCriptoVision metricas;
    private final TransactionTemplate transacao;
    private final Clock clock;

    public SessaoService(
        SessaoRefreshRepository sessoes,
        UsuarioRepository usuarios,
        TokenService tokenService,
        SessaoProperties propriedades,
        MetricasCriptoVision metricas,
        PlatformTransactionManager transactionManager,
        Clock clock
    ) {
        this.sessoes = sessoes;
        this.usuarios = usuarios;
        this.tokenService = tokenService;
        this.propriedades = propriedades;
        this.metricas = metricas;
        this.transacao = new TransactionTemplate(transactionManager);
        this.clock = clock;
    }

    /** Login: abre uma família nova, com o primeiro token de renovação. */
    public SessaoAberta abrir(Usuario usuario) {
        String token = TokenDeRenovacao.gerar();

        return transacao.execute(status -> {
            // a versão gravada na família e posta no token de acesso é a do banco agora,
            // sob a trava: um logout simultâneo não deixa passar uma sessão velha
            Usuario atual = usuarios.bloquearPorId(usuario.getId())
                .orElseThrow(ContaInexistenteException::new);

            LocalDateTime agora = agora();
            SessaoRefresh sessao = sessoes.save(SessaoRefresh.abrir(
                atual,
                TokenDeRenovacao.hash(token),
                agora,
                propriedades.validadeRenovacao(),
                propriedades.validadeMaxima()
            ));

            return emitir(atual, sessao, token, agora);
        });
    }

    /**
     * Gira o token: marca o atual como usado e devolve o próximo da mesma família, com um
     * token de acesso novo. Qualquer recusa lança {@link SessaoInvalidaException} (401),
     * com a mesma mensagem: token desconhecido, expirado, de uma família revogada por
     * logout ou troca de senha, ou reuso. No reuso, a família inteira é revogada antes,
     * e a revogação é gravada mesmo com a recusa.
     */
    public SessaoAberta renovar(String token) {
        if (!TokenDeRenovacao.formatoValido(token)) {
            throw new SessaoInvalidaException();
        }

        String hash = TokenDeRenovacao.hash(token);

        // fora da transação: a trava do usuário precisa ser a primeira consulta dela
        long usuarioId = sessoes.buscarIdDoUsuarioPorHash(hash)
            .orElseThrow(SessaoInvalidaException::new);

        String proximoToken = TokenDeRenovacao.gerar();
        Resultado resultado = transacao.execute(status -> girar(usuarioId, hash, proximoToken));

        // o log e a recusa vêm depois do commit: a revogação do reuso não pode ser desfeita
        return switch (resultado) {
            case Renovada renovada -> renovada.sessao();
            case Reuso reuso -> {
                LOGGER.warn(
                    "Reuso de token de renovação: a sessão {} da conta {} foi revogada inteira. "
                        + "O cookie pode ter sido copiado.",
                    reuso.familia(),
                    usuarioId
                );
                metricas.reusoDeSessao();
                throw new SessaoInvalidaException();
            }
            case Recusada recusada -> throw new SessaoInvalidaException();
            case null -> throw new IllegalStateException("A renovação não devolveu resultado.");
        };
    }

    /**
     * Logout deste dispositivo: revoga a família do token, inclusive se ele já foi usado.
     * Um token desconhecido ou ausente não é erro, porque o objetivo (nenhuma sessão
     * aberta com ele) já está cumprido.
     */
    public void encerrar(String token) {
        if (!TokenDeRenovacao.formatoValido(token)) {
            return;
        }

        String hash = TokenDeRenovacao.hash(token);
        Optional<Long> usuarioId = sessoes.buscarIdDoUsuarioPorHash(hash);

        if (usuarioId.isEmpty()) {
            return;
        }

        transacao.executeWithoutResult(status -> {
            if (usuarios.bloquearPorId(usuarioId.get()).isEmpty()) {
                return; // a conta acabou de ser excluída, com as sessões
            }

            sessoes.bloquearPorHash(hash).ifPresent(sessao ->
                sessoes.revogarFamilia(sessao.getFamilia(), agora())
            );
        });
    }

    /**
     * Apaga as famílias que passaram do prazo máximo há mais de
     * {@code sessao.retencao-apos-expirar}. Até lá, elas ficam no banco para que o
     * reuso de um token antigo ainda seja reconhecido.
     */
    public int excluirFamiliasExpiradas() {
        LocalDateTime limite = agora().minus(propriedades.retencaoAposExpirar());
        Integer excluidas = transacao.execute(status ->
            sessoes.excluirFamiliasExpiradasAntesDe(limite)
        );

        return excluidas == null ? 0 : excluidas;
    }

    private Resultado girar(long usuarioId, String hash, String proximoToken) {
        Optional<Usuario> usuario = usuarios.bloquearPorId(usuarioId);

        if (usuario.isEmpty()) {
            return new Recusada(); // conta excluída depois da busca do token
        }

        Optional<SessaoRefresh> encontrada = sessoes.bloquearPorHash(hash);

        if (encontrada.isEmpty()) {
            return new Recusada(); // apagada pela limpeza ou com a conta
        }

        SessaoRefresh sessao = encontrada.get();
        LocalDateTime agora = agora();

        return switch (sessao.situacao(agora, usuario.get().getVersaoToken())) {
            case VALIDA -> {
                SessaoRefresh proxima = sessoes.save(sessao.girar(
                    TokenDeRenovacao.hash(proximoToken),
                    agora,
                    propriedades.validadeRenovacao()
                ));

                yield new Renovada(emitir(usuario.get(), proxima, proximoToken, agora));
            }
            case REUSO -> {
                sessoes.revogarFamilia(sessao.getFamilia(), agora);
                yield new Reuso(sessao.getFamilia());
            }
            case VERSAO_REVOGADA -> {
                // logout geral ou troca de senha depois do login: a família não volta
                sessoes.revogarFamilia(sessao.getFamilia(), agora);
                yield new Recusada();
            }
            case EXPIRADA -> new Recusada();
        };
    }

    private SessaoAberta emitir(
        Usuario usuario,
        SessaoRefresh sessao,
        String tokenDeRenovacao,
        LocalDateTime agora
    ) {
        TokenService.TokenEmitido acesso =
            tokenService.emitir(usuario, propriedades.validadeAcesso());

        return new SessaoAberta(
            usuario.getLogin(),
            acesso.token(),
            acesso.expiraEm(),
            tokenDeRenovacao,
            Duration.between(agora, sessao.getExpiraEm())
        );
    }

    // UTC e em microssegundos, a precisão das colunas DATETIME(6)
    private LocalDateTime agora() {
        return LocalDateTime.ofInstant(clock.instant(), ZoneOffset.UTC)
            .truncatedTo(ChronoUnit.MICROS);
    }

    private sealed interface Resultado permits Renovada, Reuso, Recusada {
    }

    private record Renovada(SessaoAberta sessao) implements Resultado {
    }

    private record Reuso(String familia) implements Resultado {
    }

    private record Recusada() implements Resultado {
    }

    /**
     * O que vai para o cliente: o login e o token de acesso no corpo e o de renovação no
     * cookie, que vale até o token expirar.
     */
    public record SessaoAberta(
        String login,
        String tokenAcesso,
        Instant acessoExpiraEm,
        String tokenDeRenovacao,
        Duration validadeDaRenovacao
    ) {

        // os tokens nunca vão para um log por engano
        @Override
        public String toString() {
            return "SessaoAberta[acessoExpiraEm=" + acessoExpiraEm
                + ", validadeDaRenovacao=" + validadeDaRenovacao + "]";
        }
    }
}
