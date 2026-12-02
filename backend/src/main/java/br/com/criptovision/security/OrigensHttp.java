package br.com.criptovision.security;

import java.util.List;
import java.util.regex.Pattern;

/**
 * Validação das listas de origens do navegador ({@code esquema://host[:porta]}), usada
 * pelo CORS ({@link CorsProperties}) e pela sessão ({@link SessaoProperties}). Uma origem
 * mal escrita nunca casaria com o cabeçalho {@code Origin}, e o frontend falharia sem
 * explicação; por isso uma lista inválida impede a aplicação de subir.
 */
final class OrigensHttp {

    // esquema http ou https, host e porta opcional: o formato do cabeçalho Origin.
    // não aceita caminho, query, fragmento nem curinga
    private static final Pattern ORIGEM =
        Pattern.compile("^https?://[^/\\s*?#]+$");

    static final String EXEMPLO = "https://app.exemplo.com";

    private OrigensHttp() {
    }

    /**
     * Tira espaços, barras finais, entradas vazias e repetições, e recusa a lista vazia
     * ou com uma origem fora do formato.
     *
     * @param tipo       como a mensagem chama a origem, por exemplo "de CORS"
     * @param propriedade a propriedade de onde a lista veio
     * @param variavel   a variável de ambiente que alimenta a propriedade
     */
    static List<String> normalizar(
        List<String> origens,
        String tipo,
        String propriedade,
        String variavel
    ) {
        if (origens == null) {
            throw new IllegalArgumentException(mensagemListaVazia(propriedade, variavel));
        }

        List<String> normalizadas = origens.stream()
            .map(String::trim)
            .filter(origem -> !origem.isEmpty())
            .map(origem -> normalizar(origem, tipo, propriedade, variavel))
            .distinct()
            .toList();

        if (normalizadas.isEmpty()) {
            throw new IllegalArgumentException(mensagemListaVazia(propriedade, variavel));
        }

        return normalizadas;
    }

    private static String normalizar(
        String origem,
        String tipo,
        String propriedade,
        String variavel
    ) {
        // o navegador nunca envia a barra final no Origin, então ela é só removida
        String semBarraFinal = origem.endsWith("/")
            ? origem.substring(0, origem.length() - 1)
            : origem;

        // a mensagem mostra o valor como foi digitado, para ser achado na configuração
        if (!ORIGEM.matcher(semBarraFinal).matches()) {
            throw new IllegalArgumentException(
                "Origem " + tipo + " inválida em " + propriedade
                    + " (variável " + variavel + "): \"" + origem + "\". "
                    + "Informe esquema, host e porta opcional, sem caminho nem curinga, "
                    + "por exemplo " + EXEMPLO + "."
            );
        }

        return semBarraFinal;
    }

    private static String mensagemListaVazia(String propriedade, String variavel) {
        return "Defina ao menos uma origem em " + propriedade
            + " (variável " + variavel + "), por exemplo " + EXEMPLO + ".";
    }
}
