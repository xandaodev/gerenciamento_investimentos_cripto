package br.com.criptovision.exception;

/**
 * Uma requisição de sessão sem o {@code Origin} do app ou sem o cabeçalho
 * {@code X-CriptoVision-Sessao}: pode ser outro site tentando usar o cookie da sessão
 * (CSRF). Responde 403. A mensagem não diz qual dos dois faltou.
 */
public class RequisicaoDeSessaoRecusadaException extends RuntimeException {

    public RequisicaoDeSessaoRecusadaException() {
        super("A sessão só pode ser aberta, renovada ou encerrada pelo aplicativo do CriptoVision.");
    }
}
