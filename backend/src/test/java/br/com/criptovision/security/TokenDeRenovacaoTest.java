package br.com.criptovision.security;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.Base64;
import java.util.HashSet;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class TokenDeRenovacaoTest {

    @Test
    void deveGerarTokensDe256BitsEmBase64url() {
        String token = TokenDeRenovacao.gerar();

        assertThat(token).hasSize(43).matches("[A-Za-z0-9_-]+");
        assertThat(Base64.getUrlDecoder().decode(token)).hasSize(TokenDeRenovacao.BYTES);
        assertThat(TokenDeRenovacao.formatoValido(token)).isTrue();
    }

    @Test
    void naoDeveRepetirTokens() {
        Set<String> tokens = new HashSet<>();

        for (int i = 0; i < 1_000; i++) {
            tokens.add(TokenDeRenovacao.gerar());
        }

        assertThat(tokens).hasSize(1_000);
    }

    @Test
    void hashDeveSerOSha256EmHexadecimal() {
        // vetor conhecido: SHA-256("abc")
        assertThat(TokenDeRenovacao.hash("abc"))
            .isEqualTo("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");

        String token = TokenDeRenovacao.gerar();
        assertThat(TokenDeRenovacao.hash(token))
            .hasSize(64)
            .isEqualTo(TokenDeRenovacao.hash(token))
            .isNotEqualTo(token);
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {
        "",
        "curto",
        // 44 caracteres: um a mais
        "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
        // base64 comum, com + e /
        "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+/",
        // com o preenchimento
        "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
        "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA A"
    })
    void deveRecusarCookieForaDoFormato(String valor) {
        assertThat(TokenDeRenovacao.formatoValido(valor)).isFalse();
    }
}
