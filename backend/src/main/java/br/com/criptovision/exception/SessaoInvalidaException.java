package br.com.criptovision.exception;

/**
 * A renovação não tem um token de renovação válido: cookie ausente, desconhecido,
 * expirado, já usado ou revogado, sessão encerrada por logout ou troca de senha, ou
 * conta excluída. Responde 401 e apaga o cookie; o frontend volta ao login.
 *
 * <p>A mensagem é a mesma em todos os casos: ela não diz se o token existiu.
 */
public class SessaoInvalidaException extends RuntimeException {

    public SessaoInvalidaException() {
        super("A sessão expirou ou foi encerrada. Entre de novo.");
    }
}
