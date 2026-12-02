package br.com.criptovision.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Um token de renovação (refresh) da sessão do frontend. O valor do token fica só no
 * cookie do navegador; aqui fica o SHA-256 dele.
 *
 * <p>Os tokens de um mesmo login formam uma família. Cada renovação marca o token
 * usado e cria o próximo na mesma família, com a mesma versão e o mesmo prazo máximo
 * ({@link #girar}). Um token já usado ou revogado que volte a aparecer é reuso: quem
 * o apresenta pode ter roubado o cookie, e a família inteira é revogada.
 *
 * <p>Os instantes ficam em UTC, sem fuso, como a data das transações.
 */
@Entity
@Table(
    name = "sessoes_refresh",
    // os mesmos da migration V7, para o schema do H2 nos testes também ter os índices
    indexes = {
        @Index(name = "idx_sessoes_refresh_familia", columnList = "familia"),
        @Index(name = "idx_sessoes_refresh_familia_expira_em", columnList = "familia_expira_em")
    }
)
public class SessaoRefresh {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "usuario_id", nullable = false)
    // igual à migration V7, para que o schema do H2 nos testes também tenha o CASCADE
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Usuario usuario;

    @Column(nullable = false, length = 36)
    private String familia;

    @Column(name = "hash_token", nullable = false, unique = true, length = 64)
    private String hashToken;

    // a versão dos tokens do usuário quando a família nasceu
    @Column(name = "versao_token", nullable = false)
    private long versaoToken;

    @Column(name = "criada_em", nullable = false)
    private LocalDateTime criadaEm;

    @Column(name = "expira_em", nullable = false)
    private LocalDateTime expiraEm;

    @Column(name = "familia_expira_em", nullable = false)
    private LocalDateTime familiaExpiraEm;

    @Column(name = "usada_em")
    private LocalDateTime usadaEm;

    @Column(name = "revogada_em")
    private LocalDateTime revogadaEm;

    protected SessaoRefresh() {
    }

    private SessaoRefresh(
        Usuario usuario,
        String familia,
        String hashToken,
        long versaoToken,
        LocalDateTime criadaEm,
        LocalDateTime expiraEm,
        LocalDateTime familiaExpiraEm
    ) {
        this.usuario = usuario;
        this.familia = familia;
        this.hashToken = hashToken;
        this.versaoToken = versaoToken;
        this.criadaEm = criadaEm;
        this.expiraEm = expiraEm;
        this.familiaExpiraEm = familiaExpiraEm;
    }

    /**
     * O primeiro token de uma família nova (um login). Vale por {@code validade}, e a
     * família inteira, por no máximo {@code validadeMaxima}.
     */
    public static SessaoRefresh abrir(
        Usuario usuario,
        String hashToken,
        LocalDateTime agora,
        Duration validade,
        Duration validadeMaxima
    ) {
        LocalDateTime familiaExpiraEm = agora.plus(validadeMaxima);

        return new SessaoRefresh(
            usuario,
            UUID.randomUUID().toString(),
            hashToken,
            usuario.getVersaoToken(),
            agora,
            limitar(agora.plus(validade), familiaExpiraEm),
            familiaExpiraEm
        );
    }

    /**
     * Situação deste token para uma renovação, com a versão atual dos tokens do usuário.
     * O reuso vem antes de tudo: um token usado ou revogado é sempre suspeito, mesmo
     * expirado, porque um cliente legítimo só guarda o token mais recente.
     */
    public SituacaoDaSessao situacao(LocalDateTime agora, long versaoAtualDoUsuario) {
        if (usadaEm != null || revogadaEm != null) {
            return SituacaoDaSessao.REUSO;
        }

        if (versaoToken != versaoAtualDoUsuario) {
            return SituacaoDaSessao.VERSAO_REVOGADA;
        }

        if (!agora.isBefore(expiraEm) || !agora.isBefore(familiaExpiraEm)) {
            return SituacaoDaSessao.EXPIRADA;
        }

        return SituacaoDaSessao.VALIDA;
    }

    /**
     * Marca este token como usado e devolve o próximo da família, que vale por
     * {@code validade} a partir de agora, sem passar do prazo máximo da família.
     */
    public SessaoRefresh girar(String novoHashToken, LocalDateTime agora, Duration validade) {
        if (situacao(agora, versaoToken) != SituacaoDaSessao.VALIDA) {
            throw new IllegalStateException("Só um token válido pode ser renovado.");
        }

        this.usadaEm = agora;

        return new SessaoRefresh(
            usuario,
            familia,
            novoHashToken,
            versaoToken,
            agora,
            limitar(agora.plus(validade), familiaExpiraEm),
            familiaExpiraEm
        );
    }

    private static LocalDateTime limitar(LocalDateTime expiraEm, LocalDateTime familiaExpiraEm) {
        return expiraEm.isAfter(familiaExpiraEm) ? familiaExpiraEm : expiraEm;
    }

    public Long getId() {
        return id;
    }

    public Usuario getUsuario() {
        return usuario;
    }

    public String getFamilia() {
        return familia;
    }

    public String getHashToken() {
        return hashToken;
    }

    public long getVersaoToken() {
        return versaoToken;
    }

    public LocalDateTime getCriadaEm() {
        return criadaEm;
    }

    public LocalDateTime getExpiraEm() {
        return expiraEm;
    }

    public LocalDateTime getFamiliaExpiraEm() {
        return familiaExpiraEm;
    }

    public LocalDateTime getUsadaEm() {
        return usadaEm;
    }

    public LocalDateTime getRevogadaEm() {
        return revogadaEm;
    }

    /** O que uma renovação faz com este token. */
    public enum SituacaoDaSessao {
        /** Pode ser renovado. */
        VALIDA,
        /** Já foi usado ou revogado: a família inteira é revogada. */
        REUSO,
        /** Logout geral ou troca de senha depois do login: a família é revogada. */
        VERSAO_REVOGADA,
        /** Passou da validade do token ou da família. */
        EXPIRADA
    }
}
