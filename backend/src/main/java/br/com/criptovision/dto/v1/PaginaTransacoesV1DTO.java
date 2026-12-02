package br.com.criptovision.dto.v1;

import br.com.criptovision.model.Transacao;
import io.swagger.v3.oas.annotations.media.Schema;
import org.springframework.data.domain.Page;

import java.util.List;

@Schema(
    name = "PaginaDeTransacoes",
    description = "Uma página do histórico, da transação mais nova para a mais antiga."
)
public record PaginaTransacoesV1DTO(

    @Schema(description = "Transações desta página.")
    List<TransacaoV1DTO> itens,

    @Schema(description = "Número da página, a partir de 0.", example = "0")
    int pagina,

    @Schema(description = "Tamanho de página pedido.", example = "20")
    int tamanho,

    @Schema(description = "Total de transações que atendem aos filtros.", example = "57")
    long totalItens,

    @Schema(description = "Total de páginas.", example = "3")
    int totalPaginas
) {

    public static PaginaTransacoesV1DTO de(Page<Transacao> pagina) {
        return new PaginaTransacoesV1DTO(
            pagina.getContent().stream().map(TransacaoV1DTO::de).toList(),
            pagina.getNumber(),
            pagina.getSize(),
            pagina.getTotalElements(),
            pagina.getTotalPages()
        );
    }
}
