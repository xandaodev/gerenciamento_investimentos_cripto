package br.com.criptovision.security;

import br.com.criptovision.model.Usuario;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

/**
 * Login e senha com a proteção contra força bruta, igual no {@code POST /auth/login} e no
 * {@code POST /api/v1/sessao}: os dois caminhos usam os mesmos contadores, então trocar
 * de rota não dá ao atacante um limite novo.
 */
@Component
public class AutenticacaoPorSenha {

    private final AuthenticationManager manager;
    private final ProtecaoForcaBruta protecaoForcaBruta;

    public AutenticacaoPorSenha(
        AuthenticationManager manager,
        ProtecaoForcaBruta protecaoForcaBruta
    ) {
        this.manager = manager;
        this.protecaoForcaBruta = protecaoForcaBruta;
    }

    /**
     * Confere os limites, autentica e registra o resultado. Uma senha errada (ou um login
     * inexistente, que o Spring não diferencia) lança {@link BadCredentialsException},
     * respondida com 401.
     */
    public Usuario autenticar(String login, String senha, String ip) {
        protecaoForcaBruta.verificarLogin(ip, login);

        Authentication authentication;

        try {
            authentication = manager.authenticate(
                new UsernamePasswordAuthenticationToken(login, senha)
            );
        } catch (BadCredentialsException ex) {
            // login inexistente também chega aqui (o Spring esconde a diferença)
            protecaoForcaBruta.registrarFalhaDeLogin(login);
            throw ex;
        }

        protecaoForcaBruta.registrarLoginComSucesso(login);

        return (Usuario) authentication.getPrincipal();
    }
}
