package br.com.criptovision.dto.v1;

import tools.jackson.core.JsonGenerator;
import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.SerializationContext;
import tools.jackson.databind.ValueDeserializer;
import tools.jackson.databind.ValueSerializer;

import java.math.BigDecimal;
import java.util.regex.Pattern;

/** Serialização dos campos {@link DecimalTexto}. */
public final class DecimalTextoJson {

    /** Formato aceito na entrada: sinal opcional, dígitos e ponto decimal, sem expoente. */
    public static final String FORMATO = "^-?\\d{1,40}(\\.\\d{1,40})?$";

    private static final Pattern PADRAO = Pattern.compile(FORMATO);

    static final String MENSAGEM_NUMERO_JSON =
        "Os valores decimais devem ser enviados como texto, por exemplo \"0.015\", "
            + "e não como número JSON.";

    static final String MENSAGEM_FORMATO_INVALIDO =
        "Valor decimal inválido: use dígitos e ponto, sem separador de milhar nem expoente, "
            + "por exemplo \"64000.50\".";

    private DecimalTextoJson() {
    }

    /** Escreve o valor em notação comum, sem zeros à direita. */
    public static String formatar(BigDecimal valor) {
        return valor.stripTrailingZeros().toPlainString();
    }

    public static final class Serializador extends ValueSerializer<BigDecimal> {

        @Override
        public void serialize(
            BigDecimal valor,
            JsonGenerator gerador,
            SerializationContext contexto
        ) {
            gerador.writeString(formatar(valor));
        }
    }

    public static final class Desserializador extends ValueDeserializer<BigDecimal> {

        @Override
        public BigDecimal deserialize(
            JsonParser parser,
            DeserializationContext contexto
        ) {
            // a mensagem vai para o ProblemDetail pelo GlobalExceptionHandler, que
            // procura uma IllegalArgumentException entre as causas do erro de leitura
            if (parser.currentToken() != JsonToken.VALUE_STRING) {
                throw new IllegalArgumentException(MENSAGEM_NUMERO_JSON);
            }

            String texto = parser.getString().trim();

            if (!PADRAO.matcher(texto).matches()) {
                throw new IllegalArgumentException(MENSAGEM_FORMATO_INVALIDO);
            }

            return new BigDecimal(texto);
        }
    }
}
