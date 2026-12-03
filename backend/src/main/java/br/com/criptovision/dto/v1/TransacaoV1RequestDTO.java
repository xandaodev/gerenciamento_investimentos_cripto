package br.com.criptovision.dto.v1;

import br.com.criptovision.dto.TransacaoRequestDTO;
import br.com.criptovision.model.TipoTransacao;
import br.com.criptovision.model.Transacao;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Locale;

/**
 * Entrada do cadastro e da alteração de transação no {@code /api/v1}. As regras são as
 * mesmas do {@link TransacaoRequestDTO}, para o qual ela é convertida; só a forma dos
 * valores muda (texto decimal).
 */
@Schema(
    name = "DadosDaTransacao",
    description = "Dados para cadastrar ou alterar uma transação. Valores em USDT, como texto decimal."
)
public record TransacaoV1RequestDTO(

    @Schema(
        description = "Símbolo do ativo. É normalizado para letras maiúsculas.",
        example = "BTC",
        maxLength = 20,
        pattern = "^[A-Za-z0-9]+$"
    )
    // validado depois do construtor compacto, que tira os espaços e passa para maiúsculas
    @NotBlank(message = "O ticker é obrigatório.")
    @Size(max = 20, message = "O ticker deve possuir no máximo 20 caracteres.")
    @Pattern(regexp = "^[A-Z0-9]+$", message = "O ticker deve conter apenas letras e números.")
    String ticker,

    @NotNull(message = "O tipo da transação é obrigatório.")
    @Schema(description = "Natureza da operação.", example = "COMPRA")
    TipoTransacao tipo,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Quantidade negociada, maior que zero, com até 18 casas decimais.",
        example = "0.015",
        pattern = DecimalTextoJson.FORMATO
    )
    @NotNull(message = "A quantidade é obrigatória.")
    @Positive(message = "A quantidade deve ser maior que zero.")
    @Digits(
        integer = 20,
        fraction = 18,
        message = "A quantidade deve possuir no máximo 20 dígitos inteiros e 18 casas decimais."
    )
    BigDecimal quantidade,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Preço unitário, maior que zero, com até 18 casas decimais.",
        example = "64000",
        pattern = DecimalTextoJson.FORMATO
    )
    @NotNull(message = "O preço unitário é obrigatório.")
    @Positive(message = "O preço unitário deve ser maior que zero.")
    @Digits(
        integer = 20,
        fraction = 18,
        message = "O preço unitário deve possuir no máximo 20 dígitos inteiros e 18 casas decimais."
    )
    BigDecimal precoUnitario,

    @Schema(
        description = "Data e hora da operação, em ISO 8601 com fuso, como "
            + "\"2025-03-10T14:00:00-03:00\". Opcional: sem ela, vale o momento do cadastro e, "
            + "na alteração, a data atual da transação. Não pode estar no futuro nem ser "
            + "anterior a 2009-01-03.",
        example = "2025-03-10T14:00:00-03:00",
        nullable = true
    )
    OffsetDateTime data,

    @DecimalTexto
    @Schema(
        type = "string",
        format = "decimal",
        description = "Taxa da operação, em USDT, maior ou igual a zero, com até 18 casas "
            + "decimais. Na compra, soma ao custo; na venda, sai do valor recebido e não pode "
            + "passar do valor da venda (quantidade × preço). Opcional: sem ela, a taxa é zero, "
            + "inclusive na alteração.",
        example = "0.96",
        pattern = DecimalTextoJson.FORMATO,
        nullable = true
    )
    @PositiveOrZero(message = "A taxa não pode ser negativa.")
    @Digits(
        integer = 20,
        fraction = 18,
        message = "A taxa deve possuir no máximo 20 dígitos inteiros e 18 casas decimais."
    )
    BigDecimal taxa,

    @Schema(
        description = "Corretora onde a operação foi feita, até 60 caracteres. Opcional: sem "
            + "ela (ou em branco), a transação fica sem corretora, inclusive na alteração.",
        example = "Binance",
        maxLength = 60,
        nullable = true
    )
    // validada depois do construtor compacto, que tira os espaços das pontas.
    // O pattern vai para o contrato e para o Zod gerado do front, então usa a
    // sintaxe comum ao Java e ao JavaScript: [\x00-\x1F\x7F] é exatamente o
    // \p{Cntrl} do Java, que o JavaScript não entende
    @Size(max = 60, message = "A corretora deve possuir no máximo 60 caracteres.")
    @Pattern(regexp = "^[^\\x00-\\x1F\\x7F]*$", message = "A corretora não pode conter caracteres de controle.")
    String corretora
) {

    public TransacaoV1RequestDTO {
        if (ticker != null) {
            ticker = ticker.trim().toUpperCase(Locale.ROOT);
        }
        if (corretora != null) {
            corretora = corretora.strip();
            if (corretora.isEmpty()) {
                corretora = null;
            }
        }
    }

    /** Sem taxa nem corretora. */
    public TransacaoV1RequestDTO(
        String ticker,
        TipoTransacao tipo,
        BigDecimal quantidade,
        BigDecimal precoUnitario,
        OffsetDateTime data
    ) {
        this(ticker, tipo, quantidade, precoUnitario, data, null, null);
    }

    /**
     * A transação com todos os dados, inclusive a taxa e a corretora. A data vai para UTC
     * (ou fica nula, para o CarteiraService completar). A origem é definida pelo servidor.
     */
    public Transacao paraEntidade() {
        Transacao transacao =
            new TransacaoRequestDTO(ticker, quantidade, precoUnitario, tipo, data).toEntity();
        transacao.setTaxa(taxa);
        transacao.setCorretora(corretora);
        return transacao;
    }
}
