package br.com.criptovision.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.regex.Pattern;

/**
 * O token de renovação: um valor opaco de 256 bits, aleatório ({@link SecureRandom}) e
 * em base64url sem preenchimento (43 caracteres). Não carrega dado nenhum: só o banco
 * sabe a quem ele pertence, pelo SHA-256 guardado em {@code sessoes_refresh}.
 *
 * <p>O banco guarda só o hash: quem ler o banco ou um backup não consegue usar os
 * tokens. Um hash simples basta (sem sal nem BCrypt), porque o token tem 256 bits de
 * entropia e não pode ser adivinhado, ao contrário de uma senha.
 */
final class TokenDeRenovacao {

    static final int BYTES = 32;

    // 32 bytes em base64url sem "=" dão sempre 43 caracteres
    private static final Pattern FORMATO = Pattern.compile("^[A-Za-z0-9_-]{43}$");

    private static final SecureRandom ALEATORIO = new SecureRandom();
    private static final Base64.Encoder BASE64URL = Base64.getUrlEncoder().withoutPadding();

    private TokenDeRenovacao() {
    }

    static String gerar() {
        byte[] bytes = new byte[BYTES];
        ALEATORIO.nextBytes(bytes);
        return BASE64URL.encodeToString(bytes);
    }

    /** O SHA-256 do token, em hexadecimal minúsculo (64 caracteres). */
    static String hash(String token) {
        try {
            byte[] resumo = MessageDigest.getInstance("SHA-256")
                .digest(token.getBytes(StandardCharsets.US_ASCII));
            return HexFormat.of().formatHex(resumo);
        } catch (NoSuchAlgorithmException ex) {
            // toda JVM tem SHA-256 (exigido pela especificação do Java)
            throw new IllegalStateException("SHA-256 indisponível.", ex);
        }
    }

    /** Recusa de cara um cookie fora do formato, sem consultar o banco. */
    static boolean formatoValido(String token) {
        return token != null && FORMATO.matcher(token).matches();
    }
}
