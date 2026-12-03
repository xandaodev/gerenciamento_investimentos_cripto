package br.com.criptovision.model;

import br.com.criptovision.model.SessaoRefresh.SituacaoDaSessao;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Duration;
import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * As regras de um token de renovação, com os instantes passados explicitamente:
 * validade de 7 dias renovada a cada uso, prazo máximo de 30 dias por família,
 * rotação na mesma família e reuso.
 */
class SessaoRefreshTest {

    private static final LocalDateTime LOGIN = LocalDateTime.parse("2026-12-02T12:00:00");
    private static final Duration SETE_DIAS = Duration.ofDays(7);
    private static final Duration TRINTA_DIAS = Duration.ofDays(30);

    private Usuario usuario;

    @BeforeEach
    void criarUsuario() {
        usuario = new Usuario("alexandre", "hash");
        ReflectionTestUtils.setField(usuario, "id", 7L);
    }

    @Test
    void loginDeveAbrirUmaFamiliaNovaComAVersaoAtual() {
        usuario.revogarTokens(); // versão 1

        SessaoRefresh sessao = abrir("hash-1");

        assertThat(sessao.getFamilia()).hasSize(36);
        assertThat(sessao.getHashToken()).isEqualTo("hash-1");
        assertThat(sessao.getVersaoToken()).isEqualTo(1);
        assertThat(sessao.getCriadaEm()).isEqualTo(LOGIN);
        assertThat(sessao.getExpiraEm()).isEqualTo(LOGIN.plusDays(7));
        assertThat(sessao.getFamiliaExpiraEm()).isEqualTo(LOGIN.plusDays(30));
        assertThat(sessao.getUsadaEm()).isNull();
        assertThat(sessao.getRevogadaEm()).isNull();
        assertThat(sessao.situacao(LOGIN, 1)).isEqualTo(SituacaoDaSessao.VALIDA);
    }

    @Test
    void cadaLoginDeveTerUmaFamiliaPropria() {
        assertThat(abrir("hash-1").getFamilia()).isNotEqualTo(abrir("hash-2").getFamilia());
    }

    @Test
    void deveExpirarSeteDiasDepoisDeCriado() {
        SessaoRefresh sessao = abrir("hash-1");

        assertThat(sessao.situacao(LOGIN.plusDays(7).minusNanos(1000), 0))
            .isEqualTo(SituacaoDaSessao.VALIDA);
        assertThat(sessao.situacao(LOGIN.plusDays(7), 0))
            .isEqualTo(SituacaoDaSessao.EXPIRADA);
    }

    @Test
    void girarDeveMarcarOUsoECriarOProximoNaMesmaFamilia() {
        SessaoRefresh primeira = abrir("hash-1");
        LocalDateTime uso = LOGIN.plusDays(6);

        SessaoRefresh segunda = primeira.girar("hash-2", uso, SETE_DIAS);

        assertThat(primeira.getUsadaEm()).isEqualTo(uso);
        assertThat(segunda.getFamilia()).isEqualTo(primeira.getFamilia());
        assertThat(segunda.getVersaoToken()).isEqualTo(primeira.getVersaoToken());
        assertThat(segunda.getHashToken()).isEqualTo("hash-2");
        assertThat(segunda.getCriadaEm()).isEqualTo(uso);
        // a validade recomeça a cada uso
        assertThat(segunda.getExpiraEm()).isEqualTo(uso.plusDays(7));
        assertThat(segunda.getFamiliaExpiraEm()).isEqualTo(primeira.getFamiliaExpiraEm());
        assertThat(segunda.situacao(LOGIN.plusDays(12), 0)).isEqualTo(SituacaoDaSessao.VALIDA);
    }

    @Test
    void familiaNaoDevePassarDeTrintaDiasMesmoComUsoContinuo() {
        SessaoRefresh atual = abrir("hash-0");

        for (int dia = 6; dia <= 29; dia += 6) {
            atual = atual.girar("hash-" + dia, LOGIN.plusDays(dia), SETE_DIAS);
        }

        // o token criado no dia 24 venceria no dia 31: fica no dia 30, o fim da família
        assertThat(atual.getCriadaEm()).isEqualTo(LOGIN.plusDays(24));
        assertThat(atual.getExpiraEm()).isEqualTo(LOGIN.plusDays(30));
        assertThat(atual.situacao(LOGIN.plusDays(30).minusNanos(1000), 0))
            .isEqualTo(SituacaoDaSessao.VALIDA);
        assertThat(atual.situacao(LOGIN.plusDays(30), 0))
            .isEqualTo(SituacaoDaSessao.EXPIRADA);
    }

    @Test
    void tokenJaUsadoDeveSerReuso() {
        SessaoRefresh primeira = abrir("hash-1");
        primeira.girar("hash-2", LOGIN.plusMinutes(10), SETE_DIAS);

        assertThat(primeira.situacao(LOGIN.plusMinutes(11), 0))
            .isEqualTo(SituacaoDaSessao.REUSO);
        // mesmo depois de expirado: um cliente legítimo nunca reapresenta um token usado
        assertThat(primeira.situacao(LOGIN.plusDays(40), 0))
            .isEqualTo(SituacaoDaSessao.REUSO);
    }

    @Test
    void tokenRevogadoDeveSerReuso() {
        SessaoRefresh sessao = abrir("hash-1");
        ReflectionTestUtils.setField(sessao, "revogadaEm", LOGIN.plusMinutes(5));

        assertThat(sessao.situacao(LOGIN.plusMinutes(6), 0))
            .isEqualTo(SituacaoDaSessao.REUSO);
    }

    @Test
    void versaoMudadaDepoisDoLoginDeveRecusarAFamilia() {
        SessaoRefresh sessao = abrir("hash-1");

        // logout geral ou troca de senha: a versão do usuário passou de 0 para 1
        assertThat(sessao.situacao(LOGIN.plusMinutes(1), 1))
            .isEqualTo(SituacaoDaSessao.VERSAO_REVOGADA);
    }

    @Test
    void naoDeveGirarUmTokenQueNaoEstejaValido() {
        SessaoRefresh primeira = abrir("hash-1");
        primeira.girar("hash-2", LOGIN.plusMinutes(10), SETE_DIAS);

        assertThatThrownBy(() -> primeira.girar("hash-3", LOGIN.plusMinutes(11), SETE_DIAS))
            .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> abrir("hash-4").girar("hash-5", LOGIN.plusDays(8), SETE_DIAS))
            .isInstanceOf(IllegalStateException.class);
    }

    private SessaoRefresh abrir(String hash) {
        return SessaoRefresh.abrir(usuario, hash, LOGIN, SETE_DIAS, TRINTA_DIAS);
    }
}
