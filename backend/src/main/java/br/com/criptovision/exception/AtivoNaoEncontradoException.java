package br.com.criptovision.exception;

/**
 * O usuário não tem nenhuma transação do ativo pedido. Responde 404, como uma transação de
 * outro usuário: a resposta não diz nada sobre o histórico de outras contas.
 */
public class AtivoNaoEncontradoException extends RuntimeException {

    public AtivoNaoEncontradoException(String ticker) {
        super("Nenhuma transação de " + ticker + " na sua carteira.");
    }
}
