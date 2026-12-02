package br.com.criptovision.security;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Arrays;
import java.util.Optional;

/**
 * O cookie que guarda o token de renovação da sessão do frontend.
 *
 * <ul>
 *   <li>{@code HttpOnly}: o JavaScript da página não lê o token, então um XSS não o rouba;</li>
 *   <li>{@code Secure} e o prefixo {@code __Secure-}: só trafega em HTTPS (os navegadores
 *       tratam {@code http://localhost} como seguro), e o navegador recusa um cookie com
 *       esse nome que não tenha o {@code Secure};</li>
 *   <li>{@code SameSite=Strict}: o navegador não o manda em requisições vindas de outro
 *       site, a primeira barreira contra CSRF ({@link ProtecaoCsrfDaSessao} é a segunda);</li>
 *   <li>{@code Path=/api/v1/sessao}: o navegador só o manda para a renovação e o
 *       encerramento, nunca para as outras rotas da API nem para os arquivos do app.</li>
 * </ul>
 *
 * <p>{@code sessao.cookie-seguro=false} tira o {@code Secure} e o prefixo, para um
 * navegador que não aceite cookie seguro em {@code http://localhost}. A API recusa subir
 * assim atrás de um proxy reverso ({@code server.forward-headers-strategy} diferente de
 * {@code none}), que é como ela roda em produção, atrás do Caddy.
 */
@Component
public class CookieDeSessao {

    /** O cookie só vai para as rotas da sessão. */
    public static final String CAMINHO = "/api/v1/sessao";

    static final String NOME_SEGURO = "__Secure-cv_refresh";
    static final String NOME_SEM_HTTPS = "cv_refresh";

    private final boolean seguro;
    private final String nome;

    public CookieDeSessao(
        SessaoProperties propriedades,
        @Value("${server.forward-headers-strategy:none}") String estrategiaDeCabecalhos
    ) {
        if (!propriedades.cookieSeguro() && !"none".equalsIgnoreCase(estrategiaDeCabecalhos.trim())) {
            throw new IllegalStateException(
                "SESSAO_COOKIE_SEGURO=false só vale no ambiente local, sem proxy reverso. "
                    + "Com SERVER_FORWARD_HEADERS_STRATEGY=" + estrategiaDeCabecalhos.trim()
                    + " (a API atrás do Caddy, como em produção), o cookie da sessão precisa "
                    + "do atributo Secure. Remova SESSAO_COOKIE_SEGURO ou use true."
            );
        }

        this.seguro = propriedades.cookieSeguro();
        this.nome = seguro ? NOME_SEGURO : NOME_SEM_HTTPS;
    }

    public String nome() {
        return nome;
    }

    public boolean seguro() {
        return seguro;
    }

    /** O cookie com o token, válido pelo tempo que falta para o token expirar. */
    public ResponseCookie criar(String token, Duration validade) {
        // nunca 0, que o navegador entenderia como "apague o cookie"
        long segundos = Math.max(1, validade.toSeconds());
        return montar(token).maxAge(Duration.ofSeconds(segundos)).build();
    }

    /** O mesmo cookie, vazio e expirado: o navegador o apaga. */
    public ResponseCookie apagar() {
        return montar("").maxAge(Duration.ZERO).build();
    }

    /**
     * O token que o navegador mandou, se houver. Com dois cookies de mesmo nome, vale o
     * primeiro, que o navegador ordena pelo caminho mais específico.
     */
    public Optional<String> ler(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();

        if (cookies == null) {
            return Optional.empty();
        }

        return Arrays.stream(cookies)
            .filter(cookie -> nome.equals(cookie.getName()))
            .map(Cookie::getValue)
            .findFirst();
    }

    private ResponseCookie.ResponseCookieBuilder montar(String valor) {
        return ResponseCookie.from(nome, valor)
            .httpOnly(true)
            .secure(seguro)
            .sameSite("Strict")
            .path(CAMINHO);
    }
}
