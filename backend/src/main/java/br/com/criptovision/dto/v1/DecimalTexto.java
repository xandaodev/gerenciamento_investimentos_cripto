package br.com.criptovision.dto.v1;

import com.fasterxml.jackson.annotation.JacksonAnnotationsInside;
import tools.jackson.databind.annotation.JsonDeserialize;
import tools.jackson.databind.annotation.JsonSerialize;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Valor financeiro do {@code /api/v1}: trafega como string decimal, nunca como
 * número JSON.
 *
 * <p>Um número JSON vira {@code double} no JavaScript e perde casas decimais, então o
 * frontend recebe e envia texto e faz as contas com {@code decimal.js}. Na saída, o
 * valor sai em notação comum e sem zeros à direita ({@code "64000.5"}, nunca
 * {@code "6.40005E+4"}). Na entrada, só texto no formato {@value DecimalTextoJson#FORMATO}
 * é aceito: um número JSON é recusado com 400, para o contrato ter uma forma só.
 *
 * <p>Todo campo {@link java.math.BigDecimal} dos DTOs deste pacote leva esta anotação e
 * um {@code @Schema(type = "string", format = "decimal")}, e o
 * {@code DecimaisComoTextoV1Test} falha se faltar algum dos dois.
 */
@Target({
    ElementType.FIELD,
    ElementType.METHOD,
    ElementType.PARAMETER,
    ElementType.RECORD_COMPONENT
})
@Retention(RetentionPolicy.RUNTIME)
@JacksonAnnotationsInside
@JsonSerialize(using = DecimalTextoJson.Serializador.class)
@JsonDeserialize(using = DecimalTextoJson.Desserializador.class)
public @interface DecimalTexto {
}
