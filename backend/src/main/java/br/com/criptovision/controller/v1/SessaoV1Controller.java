package br.com.criptovision.controller.v1;

import br.com.criptovision.dto.ProblemaApiDTO;
import br.com.criptovision.dto.v1.CredenciaisV1DTO;
import br.com.criptovision.dto.v1.SessaoV1DTO;
import br.com.criptovision.exception.SessaoInvalidaException;
import br.com.criptovision.model.Usuario;
import br.com.criptovision.security.AutenticacaoPorSenha;
import br.com.criptovision.security.CookieDeSessao;
import br.com.criptovision.security.ProtecaoCsrfDaSessao;
import br.com.criptovision.security.ProtecaoForcaBruta;
import br.com.criptovision.security.SessaoService;
import br.com.criptovision.security.SessaoService.SessaoAberta;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Sessão do frontend (decisões B, M e AC do plano das etapas): login com um token de
 * acesso curto no corpo e um token de renovação rotativo num cookie {@code HttpOnly}.
 * O {@code POST /auth/login}, que o Carteira Geral usa, continua como está.
 *
 * <p>As rotas são públicas para o Spring Security: o login autentica pela senha, e a
 * renovação e o encerramento, pelo cookie, com a proteção contra CSRF de
 * {@link ProtecaoCsrfDaSessao}.
 */
@RestController
@RequestMapping(CookieDeSessao.CAMINHO)
@Tag(
    name = "Sessão",
    description = "Login, renovação e logout do frontend. O token de renovação fica num "
        + "cookie HttpOnly, que só é enviado para estas rotas."
)
public class SessaoV1Controller {

    private final AutenticacaoPorSenha autenticacaoPorSenha;
    private final SessaoService sessaoService;
    private final CookieDeSessao cookieDeSessao;
    private final ProtecaoCsrfDaSessao protecaoCsrf;
    private final ProtecaoForcaBruta protecaoForcaBruta;

    public SessaoV1Controller(
        AutenticacaoPorSenha autenticacaoPorSenha,
        SessaoService sessaoService,
        CookieDeSessao cookieDeSessao,
        ProtecaoCsrfDaSessao protecaoCsrf,
        ProtecaoForcaBruta protecaoForcaBruta
    ) {
        this.autenticacaoPorSenha = autenticacaoPorSenha;
        this.sessaoService = sessaoService;
        this.cookieDeSessao = cookieDeSessao;
        this.protecaoCsrf = protecaoCsrf;
        this.protecaoForcaBruta = protecaoForcaBruta;
    }

    @PostMapping
    @Operation(
        summary = "Abrir a sessão (login)",
        description = "Confere login e senha, com os mesmos limites de tentativas do "
            + "POST /auth/login, e devolve o token de acesso no corpo. O token de renovação "
            + "vai no cookie da sessão (HttpOnly, Secure, SameSite=Strict, "
            + "Path=/api/v1/sessao). Se o cabeçalho Origin vier, ele precisa ser o do app.",
        operationId = "abrirSessao"
    )
    @ApiResponse(responseCode = "200", description = "Sessão aberta; o cookie vem no Set-Cookie.")
    @ApiResponse(
        responseCode = "400",
        description = "Login ou senha ausentes.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    @ApiResponse(
        responseCode = "401",
        description = "Login ou senha inválidos.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    @ApiResponse(
        responseCode = "403",
        description = "Origin de fora do app.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    @ApiResponse(
        responseCode = "429",
        description = "Muitas tentativas a partir deste IP ou para este login. "
            + "O cabeçalho Retry-After informa em quantos segundos tentar de novo.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    public ResponseEntity<SessaoV1DTO> abrirSessao(
        @Valid @RequestBody CredenciaisV1DTO dados,
        HttpServletRequest request
    ) {
        // antes da senha: um login CSRF recusado não conta como tentativa
        protecaoCsrf.conferirOrigemSePresente(request);

        Usuario usuario = autenticacaoPorSenha.autenticar(
            dados.login(),
            dados.senha(),
            request.getRemoteAddr()
        );

        return responder(sessaoService.abrir(usuario));
    }

    @PostMapping("/renovacao")
    @Operation(
        summary = "Renovar a sessão",
        description = "Lê o cookie da sessão, troca o token de renovação por um novo (o "
            + "anterior deixa de valer) e devolve um token de acesso novo. Exige o cabeçalho "
            + "Origin do app e o cabeçalho " + ProtecaoCsrfDaSessao.CABECALHO + ": 1. Um "
            + "token já usado encerra a sessão em todos os tokens dela, porque indica um "
            + "cookie copiado: duas renovações simultâneas do mesmo cookie também contam.",
        operationId = "renovarSessao"
    )
    @ApiResponse(responseCode = "200", description = "Sessão renovada; o cookie novo vem no Set-Cookie.")
    @ApiResponse(
        responseCode = "401",
        description = "Sem sessão válida: cookie ausente, expirado, já usado ou revogado, "
            + "logout ou troca de senha depois do login, ou conta excluída. O cookie é apagado.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    @ApiResponse(
        responseCode = "403",
        description = "Sem o Origin do app ou sem o cabeçalho " + ProtecaoCsrfDaSessao.CABECALHO + ".",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    @ApiResponse(
        responseCode = "429",
        description = "Muitas renovações a partir deste IP. "
            + "O cabeçalho Retry-After informa em quantos segundos tentar de novo.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    public ResponseEntity<SessaoV1DTO> renovarSessao(HttpServletRequest request) {
        protecaoCsrf.exigirOrigemECabecalho(request);
        protecaoForcaBruta.verificarRenovacao(request.getRemoteAddr());

        String token = cookieDeSessao.ler(request)
            .orElseThrow(SessaoInvalidaException::new);

        return responder(sessaoService.renovar(token));
    }

    @PostMapping("/encerramento")
    @Operation(
        summary = "Encerrar a sessão (logout deste dispositivo)",
        description = "Revoga a sessão do cookie e apaga o cookie. As sessões de outros "
            + "dispositivos continuam; para encerrar todas, use POST /auth/logout. Exige o "
            + "cabeçalho Origin do app e o cabeçalho " + ProtecaoCsrfDaSessao.CABECALHO + ": 1.",
        operationId = "encerrarSessao"
    )
    @ApiResponse(
        responseCode = "204",
        description = "Sessão encerrada, ou nenhuma sessão no cookie. O cookie é apagado."
    )
    @ApiResponse(
        responseCode = "403",
        description = "Sem o Origin do app ou sem o cabeçalho " + ProtecaoCsrfDaSessao.CABECALHO + ".",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    public ResponseEntity<Void> encerrarSessao(HttpServletRequest request) {
        protecaoCsrf.exigirOrigemECabecalho(request);

        cookieDeSessao.ler(request).ifPresent(sessaoService::encerrar);

        return ResponseEntity.noContent()
            .header(HttpHeaders.SET_COOKIE, cookieDeSessao.apagar().toString())
            .build();
    }

    private ResponseEntity<SessaoV1DTO> responder(SessaoAberta sessao) {
        return ResponseEntity.ok()
            .header(
                HttpHeaders.SET_COOKIE,
                cookieDeSessao.criar(sessao.tokenDeRenovacao(), sessao.validadeDaRenovacao()).toString()
            )
            .body(SessaoV1DTO.de(sessao));
    }
}
