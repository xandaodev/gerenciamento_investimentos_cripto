package br.com.criptovision.exception;

/**
 * O câmbio USD/BRL não pôde ser obtido. Na atualização, a fonte (Banco Central) falhou
 * ou respondeu algo inesperado: a API segue com a última PTAX gravada. Na consulta, não
 * há nenhuma PTAX gravada ainda (a primeira carga não terminou): responde 503.
 */
public class CambioIndisponivelException extends RuntimeException {

    public CambioIndisponivelException(String mensagem) {
        super(mensagem);
    }

    public CambioIndisponivelException(String mensagem, Throwable causa) {
        super(mensagem, causa);
    }

    public static CambioIndisponivelException semBoletimGravado() {
        return new CambioIndisponivelException(
            "O câmbio USD/BRL ainda não está disponível. Tente de novo em alguns minutos."
        );
    }
}
