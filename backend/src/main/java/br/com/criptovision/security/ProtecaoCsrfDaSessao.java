package br.com.criptovision.security;

import br.com.criptovision.exception.RequisicaoDeSessaoRecusadaException;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Proteção contra CSRF nas rotas que usam o cookie da sessão (decisão M), somada ao
 * {@code SameSite=Strict} do cookie:
 *
 * <ul>
 *   <li>a renovação e o encerramento exigem o cabeçalho {@code Origin} igual a uma
 *       origem do app ({@code sessao.origens}) e o cabeçalho
 *       {@value #CABECALHO}{@code : 1}. Um formulário de outro site não consegue mandar
 *       um cabeçalho próprio, e um {@code fetch} de outro site com ele exige um preflight
 *       de CORS, que a API não libera com credenciais;</li>
 *   <li>o login confere o {@code Origin} quando ele vem, contra login CSRF (outro site
 *       abrir no navegador da vítima uma sessão na conta do atacante). Sem o cabeçalho,
 *       o login segue, porque clientes fora do navegador não o mandam.</li>
 * </ul>
 *
 * <p>Uma origem fora também do CORS ({@code cors.allowed-origins}) nem chega aqui: o
 * filtro de CORS do Spring já a recusa com 403.
 */
@Component
public class ProtecaoCsrfDaSessao {

    /** Cabeçalho que o frontend manda na renovação e no encerramento. */
    public static final String CABECALHO = "X-CriptoVision-Sessao";

    static final String VALOR = "1";

    private static final Logger LOGGER =
        LoggerFactory.getLogger(ProtecaoCsrfDaSessao.class);

    private final List<String> origens;

    public ProtecaoCsrfDaSessao(SessaoProperties propriedades) {
        this.origens = propriedades.origens();
    }

    /** Renovação e encerramento: {@code Origin} do app e o cabeçalho próprio. */
    public void exigirOrigemECabecalho(HttpServletRequest request) {
        String origem = request.getHeader(HttpHeaders.ORIGIN);

        if (origem == null) {
            recusar("sem o cabeçalho Origin");
        }

        conferirOrigem(origem);

        if (!VALOR.equals(request.getHeader(CABECALHO))) {
            recusar("sem o cabeçalho " + CABECALHO);
        }
    }

    /** Login: se o {@code Origin} vier, precisa ser o do app. */
    public void conferirOrigemSePresente(HttpServletRequest request) {
        String origem = request.getHeader(HttpHeaders.ORIGIN);

        if (origem != null) {
            conferirOrigem(origem);
        }
    }

    private void conferirOrigem(String origem) {
        if (!origens.contains(origem)) {
            // ajuda a achar um SESSAO_ORIGENS errado: a origem recusada aparece no log
            recusar("com o Origin " + paraLog(origem) + ", fora de sessao.origens");
        }
    }

    private static void recusar(String motivo) {
        LOGGER.info("Requisição de sessão recusada {}.", motivo);
        throw new RequisicaoDeSessaoRecusadaException();
    }

    // o Origin vem do cliente: só caracteres seguros e no máximo 100 vão para o log
    private static String paraLog(String origem) {
        String seguro = origem.replaceAll("[^A-Za-z0-9.:/_-]", "?");
        return seguro.length() > 100 ? seguro.substring(0, 100) + "..." : seguro;
    }
}
