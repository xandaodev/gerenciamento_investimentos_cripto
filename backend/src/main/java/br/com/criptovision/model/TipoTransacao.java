package br.com.criptovision.model;

import com.fasterxml.jackson.annotation.JsonCreator;
import io.swagger.v3.oas.annotations.media.Schema;

import java.util.Locale;

// os valores do enum vêm das constantes; repeti-los em allowableValues duplicava a
// lista no OpenAPI. Como componente próprio, o cliente gerado do frontend ganha um tipo só
@Schema(
    name = "TipoTransacao",
    description = "Tipo da transação.",
    example = "COMPRA",
    enumAsRef = true
)
public enum TipoTransacao {

    COMPRA,
    VENDA;

    @JsonCreator
    public static TipoTransacao fromValue(String valor) {
        if (valor == null) {
            return null;
        }

        try {
            return TipoTransacao.valueOf(
                valor.trim().toUpperCase(Locale.ROOT)
            );
        } catch (IllegalArgumentException exception) {
            throw new IllegalArgumentException(
                "Tipo de transação inválido. Use COMPRA ou VENDA."
            );
        }
    }
}
