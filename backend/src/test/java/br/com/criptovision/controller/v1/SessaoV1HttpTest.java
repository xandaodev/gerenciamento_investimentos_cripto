package br.com.criptovision.controller.v1;

import br.com.criptovision.model.SessaoRefresh;
import br.com.criptovision.model.Usuario;
import br.com.criptovision.observabilidade.MetricasCriptoVision;
import br.com.criptovision.repository.SessaoRefreshRepository;
import br.com.criptovision.repository.TransacaoRepository;
import br.com.criptovision.repository.UsuarioRepository;
import br.com.criptovision.security.SessaoService;
import com.jayway.jsonpath.JsonPath;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.matchesPattern;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * A sessão do frontend ({@code /api/v1/sessao} e {@code /api/v1/contas}) por HTTP, com
 * um relógio ajustável para as validades: o cookie e os atributos dele, a rotação, o
 * reuso, a validade de 7 dias renovada a cada uso, o prazo de 30 dias por família, as
 * revogações (logout geral, troca de senha, exclusão da conta), a proteção contra CSRF,
 * os limites de tentativas e a exportação.
 *
 * <p>Os contadores de tentativas vivem enquanto o contexto existir: cada teste usa um IP
 * e logins próprios.
 */
@SpringBootTest(
    properties = {
        "seguranca.tentativas.renovacao-por-ip.maximo=5",
        "seguranca.tentativas.renovacao-por-ip.janela=1m",
        "seguranca.tentativas.falhas-por-login.maximo=3",
        "seguranca.tentativas.falhas-por-login.janela=15m",
        "seguranca.tentativas.cadastro-por-ip.maximo=3",
        "seguranca.tentativas.cadastro-por-ip.janela=1h"
    }
)
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SessaoV1HttpTest {

    private static final Instant INICIO = Instant.parse("2026-12-02T12:00:00Z");
    private static final String SENHA = "SenhaSegura@2026";
    private static final String COOKIE = "__Secure-cv_refresh";
    private static final String ORIGEM_DO_APP = "http://localhost:5173";
    private static final AtomicInteger PROXIMO_IP = new AtomicInteger();

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private RelogioAjustavel relogio;

    @Autowired
    private SessaoService sessaoService;

    @Autowired
    private SessaoRefreshRepository sessaoRefreshRepository;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private TransacaoRepository transacaoRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private MeterRegistry meterRegistry;

    private String ip;

    @TestConfiguration
    static class ConfiguracaoDoRelogio {

        @Bean
        @Primary
        RelogioAjustavel relogioAjustavel() {
            return new RelogioAjustavel(INICIO);
        }
    }

    @BeforeEach
    void prepararCadaTeste() {
        sessaoRefreshRepository.deleteAll();
        transacaoRepository.deleteAll();
        usuarioRepository.deleteAll();
        relogio.definir(INICIO);
        ip = "10.20.0." + PROXIMO_IP.incrementAndGet();
    }

    // --- cadastro ---------------------------------------------------------------

    @Test
    void cadastroDeveCriarAContaSemAbrirSessao() throws Exception {
        cadastrar(" Conta.Nova ", SENHA)
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.login").value("conta.nova"))
            // o ID interno não sai: revelaria quantas contas existem
            .andExpect(jsonPath("$.id").doesNotExist())
            .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE));

        assertThat(sessaoRefreshRepository.count()).isZero();
        abrirSessao("conta.nova").andExpect(status().isOk());
    }

    @Test
    void cadastroDeveRecusarLoginRepetidoEDadosInvalidos() throws Exception {
        cadastrar("conta.repetida", SENHA).andExpect(status().isCreated());

        cadastrar("CONTA.REPETIDA", SENHA)
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.title").value("Login já cadastrado"));

        cadastrar("conta.curta", "curta")
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.erros[0].campo").value("senha"));
    }

    @Test
    void cadastroDeveDividirOLimitePorIpComOAuthRegister() throws Exception {
        // limite de 3 por IP neste contexto: 2 pelo caminho antigo e 1 pelo novo
        for (String login : List.of("limite.um", "limite.dois")) {
            mockMvc.perform(comIp(post("/auth/register"))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(credenciais(login, SENHA)))
                .andExpect(status().isCreated());
        }
        cadastrar("limite.tres", SENHA).andExpect(status().isCreated());

        cadastrar("limite.quatro", SENHA)
            .andExpect(status().isTooManyRequests())
            .andExpect(header().string(HttpHeaders.RETRY_AFTER, matchesPattern("[1-9][0-9]*")));
    }

    // --- login ------------------------------------------------------------------

    @Test
    void loginDeveDevolverOTokenDeAcessoNoCorpoEARenovacaoNoCookie() throws Exception {
        criarUsuario("sessao.login");

        MvcResult resposta = abrirSessao("sessao.login")
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.login").value("sessao.login"))
            .andExpect(jsonPath("$.tokenAcesso").isString())
            .andExpect(jsonPath("$.expiraEm").value("2026-12-02T12:10:00Z"))
            .andReturn();

        String setCookie = resposta.getResponse().getHeader(HttpHeaders.SET_COOKIE);
        assertThat(setCookie)
            .startsWith(COOKIE + "=")
            .contains("Path=/api/v1/sessao")
            .contains("Max-Age=604800")
            .contains("HttpOnly")
            .contains("Secure")
            .contains("SameSite=Strict");

        // o banco guarda só o SHA-256 do cookie, nunca o valor
        String cookie = cookieDe(resposta);
        SessaoRefresh gravada = sessaoRefreshRepository.findAll().getFirst();
        assertThat(gravada.getHashToken()).hasSize(64).isNotEqualTo(cookie);
        assertThat(resposta.getResponse().getContentAsString()).doesNotContain(cookie);

        // o token de acesso vale nas rotas do v1 e nas antigas
        String acesso = tokenAcesso(resposta);
        acessar("/api/v1/carteira/totais", acesso).andExpect(status().isOk());
        acessar("/transacoes", acesso).andExpect(status().isOk());
    }

    @Test
    void loginDeveRecusarSenhaErradaEOrigemDeFora() throws Exception {
        criarUsuario("sessao.recusa");

        abrirSessao("sessao.recusa", "senha-errada", ORIGEM_DO_APP)
            .andExpect(status().isUnauthorized())
            .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE));

        // aceita pelo CORS, mas fora de sessao.origens: login CSRF
        abrirSessao("sessao.recusa", SENHA, "http://localhost:5174")
            .andExpect(status().isForbidden())
            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
            .andExpect(jsonPath("$.title").value("Requisição recusada"))
            .andExpect(jsonPath("$.requestId").isString())
            .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE));

        // fora do navegador não há Origin, e o login segue
        abrirSessao("sessao.recusa", SENHA, null).andExpect(status().isOk());
        assertThat(sessaoRefreshRepository.count()).isEqualTo(1);
    }

    @Test
    void loginDeveDividirOsContadoresDeFalhasComOAuthLogin() throws Exception {
        criarUsuario("sessao.ataque");

        for (int i = 0; i < 3; i++) {
            mockMvc.perform(comIp(post("/auth/login"))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(credenciais("sessao.ataque", "chute-" + i)))
                .andExpect(status().isUnauthorized());
        }

        // a senha certa pelo caminho novo continua bloqueada
        abrirSessao("sessao.ataque")
            .andExpect(status().isTooManyRequests())
            .andExpect(header().exists(HttpHeaders.RETRY_AFTER));
    }

    // --- renovação --------------------------------------------------------------

    @Test
    void renovacaoDeveGirarOTokenEDevolverUmAcessoNovo() throws Exception {
        criarUsuario("sessao.gira");
        String primeiro = cookieDe(abrirSessao("sessao.gira").andReturn());

        relogio.avancar(Duration.ofMinutes(9));
        // o login volta também na renovação: é como o frontend sabe quem está
        // conectado ao recuperar a sessão pelo cookie
        MvcResult renovada = renovar(primeiro)
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.login").value("sessao.gira"))
            .andExpect(jsonPath("$.expiraEm").value("2026-12-02T12:19:00Z"))
            .andReturn();

        String segundo = cookieDe(renovada);
        assertThat(segundo).isNotEqualTo(primeiro);
        acessar("/api/v1/transacoes", tokenAcesso(renovada)).andExpect(status().isOk());

        List<SessaoRefresh> familia = sessaoRefreshRepository.findAll();
        assertThat(familia).hasSize(2);
        assertThat(familia).extracting(SessaoRefresh::getFamilia).containsOnly(familia.getFirst().getFamilia());

        // o seguinte também gira
        relogio.avancar(Duration.ofMinutes(9));
        renovar(segundo).andExpect(status().isOk());
    }

    @Test
    void reusoDeveRevogarAFamiliaInteira() throws Exception {
        criarUsuario("sessao.reuso");
        String roubado = cookieDe(abrirSessao("sessao.reuso").andReturn());
        String legitimo = cookieDe(renovar(roubado).andExpect(status().isOk()).andReturn());
        double antes = reusos();

        // quem copiou o cookie antigo tenta usá-lo
        renovar(roubado)
            .andExpect(status().isUnauthorized())
            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
            .andExpect(jsonPath("$.title").value("Sessão inválida"))
            .andExpect(header().string(HttpHeaders.SET_COOKIE, matchesPattern(COOKIE + "=; .*Max-Age=0.*")));

        assertThat(reusos()).isEqualTo(antes + 1);
        assertThat(sessaoRefreshRepository.findAll())
            .allSatisfy(sessao -> assertThat(sessao.getRevogadaEm()).isNotNull());

        // o token mais novo, que estava com o dono, também caiu: a família não volta
        renovar(legitimo).andExpect(status().isUnauthorized());
    }

    @Test
    void tokenDeAcessoDeveExpirarEmDezMinutos() throws Exception {
        criarUsuario("sessao.acesso");
        String acesso = tokenAcesso(abrirSessao("sessao.acesso").andReturn());

        relogio.avancar(Duration.ofMinutes(10).minusSeconds(1));
        acessar("/api/v1/transacoes", acesso).andExpect(status().isOk());

        relogio.avancar(Duration.ofSeconds(2));
        acessar("/api/v1/transacoes", acesso).andExpect(status().isUnauthorized());
    }

    @Test
    void renovacaoDeveValerSeteDiasContadosDoUltimoUso() throws Exception {
        criarUsuario("sessao.validade");
        String primeiro = cookieDe(abrirSessao("sessao.validade").andReturn());

        relogio.avancar(Duration.ofDays(6));
        String segundo = cookieDe(renovar(primeiro).andExpect(status().isOk()).andReturn());

        // 12 dias depois do login, mas 6 depois da última renovação
        relogio.avancar(Duration.ofDays(6));
        String terceiro = cookieDe(renovar(segundo).andExpect(status().isOk()).andReturn());

        // 7 dias sem usar: expirou
        relogio.avancar(Duration.ofDays(7).plusSeconds(1));
        renovar(terceiro)
            .andExpect(status().isUnauthorized())
            .andExpect(header().string(HttpHeaders.SET_COOKIE, matchesPattern(COOKIE + "=; .*Max-Age=0.*")));
    }

    @Test
    void familiaDeveDurarNoMaximoTrintaDias() throws Exception {
        criarUsuario("sessao.maxima");
        String cookie = cookieDe(abrirSessao("sessao.maxima").andReturn());
        MvcResult ultima = null;

        for (int dia = 6; dia <= 24; dia += 6) {
            relogio.definir(INICIO.plus(Duration.ofDays(dia)));
            ultima = renovar(cookie).andExpect(status().isOk()).andReturn();
            cookie = cookieDe(ultima);
        }

        // o token do dia 24 vale só até o dia 30, o fim da família
        assertThat(ultima.getResponse().getHeader(HttpHeaders.SET_COOKIE))
            .contains("Max-Age=" + Duration.ofDays(6).toSeconds());

        relogio.definir(INICIO.plus(Duration.ofDays(30)).plusSeconds(1));
        renovar(cookie).andExpect(status().isUnauthorized());
    }

    @Test
    void logoutGeralDeveDerrubarARenovacao() throws Exception {
        criarUsuario("sessao.logout");
        MvcResult login = abrirSessao("sessao.logout").andReturn();

        mockMvc.perform(post("/auth/logout")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenAcesso(login)))
            .andExpect(status().isNoContent());

        renovar(cookieDe(login)).andExpect(status().isUnauthorized());
        // não é reuso: a família só foi revogada agora, pela versão
        assertThat(sessaoRefreshRepository.findAll())
            .allSatisfy(sessao -> assertThat(sessao.getRevogadaEm()).isNotNull());
    }

    @Test
    void trocaDeSenhaDeveDerrubarARenovacao() throws Exception {
        criarUsuario("sessao.senha");
        MvcResult login = abrirSessao("sessao.senha").andReturn();

        mockMvc.perform(put("/auth/senha")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenAcesso(login))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"senhaAtual": "%s", "novaSenha": "OutraSenhaSegura@2027"}
                    """.formatted(SENHA)))
            .andExpect(status().isOk());

        renovar(cookieDe(login)).andExpect(status().isUnauthorized());
    }

    @Test
    void exclusaoDaContaDeveApagarAsSessoes() throws Exception {
        criarUsuario("sessao.excluida");
        MvcResult login = abrirSessao("sessao.excluida").andReturn();

        mockMvc.perform(post("/conta/exclusao")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenAcesso(login))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"senhaAtual": "%s"}
                    """.formatted(SENHA)))
            .andExpect(status().isNoContent());

        assertThat(sessaoRefreshRepository.count()).isZero();
        renovar(cookieDe(login)).andExpect(status().isUnauthorized());

        // o login liberado e cadastrado de novo não herda a sessão antiga
        criarUsuario("sessao.excluida");
        renovar(cookieDe(login)).andExpect(status().isUnauthorized());
    }

    @Test
    void renovacaoSemCookieValidoDeveResponder401EApagarOCookie() throws Exception {
        mockMvc.perform(comIp(post("/api/v1/sessao/renovacao"))
                .header(HttpHeaders.ORIGIN, ORIGEM_DO_APP)
                .header("X-CriptoVision-Sessao", "1"))
            .andExpect(status().isUnauthorized())
            .andExpect(header().string(HttpHeaders.SET_COOKIE, matchesPattern(COOKIE + "=; .*Max-Age=0.*")));

        renovar("fora-do-formato").andExpect(status().isUnauthorized());
        // no formato, mas nunca emitido
        renovar("A".repeat(43)).andExpect(status().isUnauthorized());
    }

    // --- CSRF -------------------------------------------------------------------

    @Test
    void renovacaoDeveExigirAOrigemDoAppEOCabecalhoProprio() throws Exception {
        criarUsuario("sessao.csrf");
        String cookie = cookieDe(abrirSessao("sessao.csrf").andReturn());

        // sem Origin
        mockMvc.perform(comIp(post("/api/v1/sessao/renovacao"))
                .cookie(new Cookie(COOKIE, cookie))
                .header("X-CriptoVision-Sessao", "1"))
            .andExpect(status().isForbidden())
            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
            .andExpect(jsonPath("$.title").value("Requisição recusada"));

        // Origin aceito pelo CORS, mas fora de sessao.origens
        renovar(cookie, "http://localhost:5174", "1").andExpect(status().isForbidden());
        // Origin de outro site: o CORS já recusa
        renovar(cookie, "https://site-malicioso.example", "1").andExpect(status().isForbidden());
        // sem o cabeçalho próprio, ou com outro valor
        renovar(cookie, ORIGEM_DO_APP, null).andExpect(status().isForbidden());
        renovar(cookie, ORIGEM_DO_APP, "0").andExpect(status().isForbidden());

        // nenhuma recusa girou o token nem apagou o cookie: ele ainda renova
        renovar(cookie).andExpect(status().isOk());
    }

    @Test
    void encerramentoDeveExigirAOrigemDoAppEOCabecalhoProprio() throws Exception {
        criarUsuario("sessao.csrf.saida");
        String cookie = cookieDe(abrirSessao("sessao.csrf.saida").andReturn());

        mockMvc.perform(comIp(post("/api/v1/sessao/encerramento"))
                .cookie(new Cookie(COOKIE, cookie))
                .header(HttpHeaders.ORIGIN, ORIGEM_DO_APP))
            .andExpect(status().isForbidden())
            .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE));

        renovar(cookie).andExpect(status().isOk());
    }

    // --- limites ----------------------------------------------------------------

    @Test
    void deveLimitarRenovacoesPorIp() throws Exception {
        criarUsuario("sessao.limite");
        String cookie = cookieDe(abrirSessao("sessao.limite").andReturn());

        // limite de 5 por minuto neste contexto
        for (int i = 0; i < 5; i++) {
            cookie = cookieDe(renovar(cookie).andExpect(status().isOk()).andReturn());
        }

        double antes = bloqueios("renovacao-por-ip");
        renovar(cookie)
            .andExpect(status().isTooManyRequests())
            .andExpect(header().string(HttpHeaders.RETRY_AFTER, matchesPattern("[1-9][0-9]*")))
            .andExpect(jsonPath("$.title").value("Muitas tentativas"));
        assertThat(bloqueios("renovacao-por-ip")).isEqualTo(antes + 1);

        // a recusa não gastou o token: passada a janela, ele renova
        relogio.avancar(Duration.ofMinutes(1));
        renovar(cookie).andExpect(status().isOk());
    }

    // --- encerramento -----------------------------------------------------------

    @Test
    void encerramentoDeveRevogarSoASessaoDesteDispositivo() throws Exception {
        criarUsuario("sessao.saida");
        MvcResult celular = abrirSessao("sessao.saida").andReturn();
        MvcResult computador = abrirSessao("sessao.saida").andReturn();

        encerrar(cookieDe(celular))
            .andExpect(status().isNoContent())
            .andExpect(header().string(HttpHeaders.SET_COOKIE, matchesPattern(COOKIE + "=; .*Max-Age=0.*")));

        renovar(cookieDe(celular)).andExpect(status().isUnauthorized());
        renovar(cookieDe(computador)).andExpect(status().isOk());
    }

    @Test
    void encerramentoSemSessaoDeveResponder204() throws Exception {
        mockMvc.perform(comIp(post("/api/v1/sessao/encerramento"))
                .header(HttpHeaders.ORIGIN, ORIGEM_DO_APP)
                .header("X-CriptoVision-Sessao", "1"))
            .andExpect(status().isNoContent())
            .andExpect(header().string(HttpHeaders.SET_COOKIE, matchesPattern(COOKIE + "=; .*Max-Age=0.*")));

        encerrar("A".repeat(43)).andExpect(status().isNoContent());
    }

    // --- limpeza e exportação ---------------------------------------------------

    @Test
    void limpezaDeveApagarSoFamiliasExpiradasHaMaisDeSeteDias() throws Exception {
        criarUsuario("sessao.limpeza");
        abrirSessao("sessao.limpeza").andExpect(status().isOk());

        relogio.definir(INICIO.plus(Duration.ofDays(30 + 7)).minusSeconds(1));
        assertThat(sessaoService.excluirFamiliasExpiradas()).isZero();
        assertThat(sessaoRefreshRepository.count()).isEqualTo(1);

        relogio.definir(INICIO.plus(Duration.ofDays(30 + 7)).plusSeconds(1));
        assertThat(sessaoService.excluirFamiliasExpiradas()).isEqualTo(1);
        assertThat(sessaoRefreshRepository.count()).isZero();
    }

    @Test
    void exportacaoDeveTrazerAsSessoesSemOHash() throws Exception {
        criarUsuario("sessao.exporta");
        String primeiro = cookieDe(abrirSessao("sessao.exporta").andReturn());
        relogio.avancar(Duration.ofMinutes(9));
        MvcResult renovada = renovar(primeiro).andReturn();

        String json = acessar("/conta/exportacao", tokenAcesso(renovada))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.sessoes.length()").value(2))
            .andExpect(jsonPath("$.sessoes[0].criadaEm").value("2026-12-02T12:00:00Z"))
            .andExpect(jsonPath("$.sessoes[0].expiraEm").value("2026-12-09T12:00:00Z"))
            .andExpect(jsonPath("$.sessoes[0].familiaExpiraEm").value("2027-01-01T12:00:00Z"))
            .andExpect(jsonPath("$.sessoes[0].usadaEm").value("2026-12-02T12:09:00Z"))
            .andExpect(jsonPath("$.sessoes[0].revogadaEm").isEmpty())
            .andExpect(jsonPath("$.sessoes[1].criadaEm").value("2026-12-02T12:09:00Z"))
            .andExpect(jsonPath("$.sessoes[1].usadaEm").isEmpty())
            .andReturn().getResponse().getContentAsString();

        String familia = JsonPath.read(json, "$.sessoes[0].familia");
        assertThat(familia).isEqualTo(JsonPath.read(json, "$.sessoes[1].familia"));

        // nem o hash nem o valor dos tokens saem no arquivo
        for (SessaoRefresh sessao : sessaoRefreshRepository.findAll()) {
            assertThat(json).doesNotContain(sessao.getHashToken());
        }
        assertThat(json).doesNotContain(primeiro, cookieDe(renovada), "hash", "versao");
    }

    // --- auxiliares -------------------------------------------------------------

    private void criarUsuario(String login) {
        usuarioRepository.saveAndFlush(new Usuario(login, passwordEncoder.encode(SENHA)));
    }

    private MockHttpServletRequestBuilder comIp(MockHttpServletRequestBuilder requisicao) {
        return requisicao.with(r -> {
            r.setRemoteAddr(ip);
            return r;
        });
    }

    private ResultActions cadastrar(String login, String senha) throws Exception {
        return mockMvc.perform(comIp(post("/api/v1/contas"))
            .header(HttpHeaders.ORIGIN, ORIGEM_DO_APP)
            .contentType(MediaType.APPLICATION_JSON)
            .content(credenciais(login, senha)));
    }

    private ResultActions abrirSessao(String login) throws Exception {
        return abrirSessao(login, SENHA, ORIGEM_DO_APP);
    }

    private ResultActions abrirSessao(String login, String senha, String origem) throws Exception {
        MockHttpServletRequestBuilder requisicao = comIp(post("/api/v1/sessao"))
            .contentType(MediaType.APPLICATION_JSON)
            .content(credenciais(login, senha));

        if (origem != null) {
            requisicao.header(HttpHeaders.ORIGIN, origem);
        }

        return mockMvc.perform(requisicao);
    }

    private ResultActions renovar(String cookie) throws Exception {
        return renovar(cookie, ORIGEM_DO_APP, "1");
    }

    private ResultActions renovar(String cookie, String origem, String cabecalho) throws Exception {
        MockHttpServletRequestBuilder requisicao = comIp(post("/api/v1/sessao/renovacao"))
            .cookie(new Cookie(COOKIE, cookie))
            .header(HttpHeaders.ORIGIN, origem);

        if (cabecalho != null) {
            requisicao.header("X-CriptoVision-Sessao", cabecalho);
        }

        return mockMvc.perform(requisicao);
    }

    private ResultActions encerrar(String cookie) throws Exception {
        return mockMvc.perform(comIp(post("/api/v1/sessao/encerramento"))
            .cookie(new Cookie(COOKIE, cookie))
            .header(HttpHeaders.ORIGIN, ORIGEM_DO_APP)
            .header("X-CriptoVision-Sessao", "1"));
    }

    private ResultActions acessar(String rota, String tokenAcesso) throws Exception {
        return mockMvc.perform(get(rota)
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenAcesso));
    }

    private static String credenciais(String login, String senha) {
        return """
            {"login": "%s", "senha": "%s"}
            """.formatted(login, senha);
    }

    private static String tokenAcesso(MvcResult resposta) throws Exception {
        return JsonPath.read(resposta.getResponse().getContentAsString(), "$.tokenAcesso");
    }

    /** O valor do cookie da sessão no Set-Cookie da resposta. */
    private static String cookieDe(MvcResult resposta) {
        String setCookie = resposta.getResponse().getHeader(HttpHeaders.SET_COOKIE);
        assertThat(setCookie).as("Set-Cookie").startsWith(COOKIE + "=");
        return setCookie.substring(COOKIE.length() + 1, setCookie.indexOf(';'));
    }

    private double reusos() {
        Counter contador = meterRegistry.find(MetricasCriptoVision.REUSO_DE_SESSAO).counter();
        return contador == null ? 0 : contador.count();
    }

    private double bloqueios(String limite) {
        Counter contador = meterRegistry
            .find(MetricasCriptoVision.TENTATIVAS_BLOQUEADAS)
            .tag("limite", limite)
            .counter();

        return contador == null ? 0 : contador.count();
    }

    /** Relógio de todo o contexto: tokens, sessões e limites de tentativas. */
    static final class RelogioAjustavel extends Clock {

        private volatile Instant agora;

        RelogioAjustavel(Instant agora) {
            this.agora = agora;
        }

        void definir(Instant instante) {
            this.agora = instante;
        }

        void avancar(Duration duracao) {
            this.agora = agora.plus(duracao);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return agora;
        }
    }
}
