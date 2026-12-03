package br.com.criptovision.controller.v1;

import br.com.criptovision.config.OpenApiConfiguration;
import br.com.criptovision.dto.ProblemaApiDTO;
import br.com.criptovision.dto.v1.PaginaTransacoesV1DTO;
import br.com.criptovision.dto.v1.TransacaoV1DTO;
import br.com.criptovision.dto.v1.TransacaoV1RequestDTO;
import br.com.criptovision.model.TipoTransacao;
import br.com.criptovision.model.Transacao;
import br.com.criptovision.model.Usuario;
import br.com.criptovision.service.CarteiraService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;
import java.time.OffsetDateTime;

/**
 * Transações no contrato do frontend. As regras são as de /transacoes (o mesmo
 * CarteiraService): transação de outro usuário responde 404, e uma mudança que deixaria
 * uma venda sem saldo responde 409. Muda a forma: valores em texto, datas com "Z",
 * listagem paginada e nunca a entidade na resposta.
 */
@RestController
@RequestMapping("/api/v1/transacoes")
@Tag(name = "Transações", description = "Histórico de compras e vendas do usuário autenticado.")
@SecurityRequirement(name = OpenApiConfiguration.BEARER_AUTH)
@ApiResponse(
    responseCode = "401",
    description = "Token ausente, inválido ou expirado.",
    content = @Content(
        mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
        schema = @Schema(implementation = ProblemaApiDTO.class)
    )
)
public class TransacaoV1Controller {

    static final int TAMANHO_PADRAO = 20;
    static final int TAMANHO_MAXIMO = 100;

    private final CarteiraService carteiraService;

    public TransacaoV1Controller(CarteiraService carteiraService) {
        this.carteiraService = carteiraService;
    }

    @GetMapping
    @Operation(
        summary = "Listar transações",
        description = "Uma página do histórico, da mais nova para a mais antiga, com filtros "
            + "opcionais por ticker, tipo e período.",
        operationId = "listarTransacoes"
    )
    @ApiResponse(responseCode = "200", description = "Página do histórico.")
    @ApiResponse(
        responseCode = "400",
        description = "Parâmetro inválido.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    public PaginaTransacoesV1DTO listarTransacoes(
        @AuthenticationPrincipal Usuario usuario,

        @Parameter(description = "Só as transações deste ticker.", example = "BTC")
        @RequestParam(required = false)
        @Size(max = 20, message = "O ticker deve possuir no máximo 20 caracteres.")
        String ticker,

        @Parameter(description = "Só compras ou só vendas.")
        @RequestParam(required = false)
        TipoTransacao tipo,

        @Parameter(
            description = "Início do período (inclusivo), em ISO 8601 com fuso.",
            example = "2026-01-01T00:00:00-03:00"
        )
        @RequestParam(required = false)
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
        OffsetDateTime de,

        @Parameter(
            description = "Fim do período (exclusivo), em ISO 8601 com fuso.",
            example = "2027-01-01T00:00:00-03:00"
        )
        @RequestParam(required = false)
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
        OffsetDateTime ate,

        @Parameter(description = "Número da página, a partir de 0.")
        @RequestParam(defaultValue = "0")
        @Min(value = 0, message = "A página deve ser 0 ou maior.")
        int pagina,

        @Parameter(description = "Itens por página, de 1 a " + TAMANHO_MAXIMO + ".")
        @RequestParam(defaultValue = "" + TAMANHO_PADRAO)
        @Min(value = 1, message = "O tamanho da página deve ser pelo menos 1.")
        @Max(value = TAMANHO_MAXIMO, message = "O tamanho da página deve ser no máximo 100.")
        int tamanho
    ) {
        return PaginaTransacoesV1DTO.de(
            carteiraService.listarTransacoesPaginadas(
                usuario,
                ticker,
                tipo,
                de == null ? null : de.toInstant(),
                ate == null ? null : ate.toInstant(),
                pagina,
                tamanho
            )
        );
    }

    @PostMapping
    @Operation(
        summary = "Cadastrar transação",
        description = "Registra uma compra ou venda. A data é opcional e pode estar no passado: "
            + "a venda precisa de saldo na própria data, e as transações posteriores precisam "
            + "continuar válidas.",
        operationId = "cadastrarTransacao"
    )
    @ApiResponse(responseCode = "201", description = "Transação registrada.")
    @ApiResponse(
        responseCode = "400",
        description = "Dados inválidos, ticker inexistente ou saldo insuficiente na data.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    @ApiResponse(
        responseCode = "409",
        description = "A transação deixaria uma venda posterior sem saldo.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    @ApiResponse(
        responseCode = "503",
        description = "Não foi possível validar o ticker na Binance.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    public ResponseEntity<TransacaoV1DTO> cadastrarTransacao(
        @AuthenticationPrincipal Usuario usuario,
        @RequestBody @Valid TransacaoV1RequestDTO dados
    ) {
        Transacao salva = carteiraService.registrarNovaTransacao(
            dados.paraEntidade(),
            usuario
        );

        return ResponseEntity
            .created(URI.create("/api/v1/transacoes/" + salva.getId()))
            .body(TransacaoV1DTO.de(salva));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Buscar transação", operationId = "buscarTransacao")
    @ApiResponse(responseCode = "200", description = "Transação encontrada.")
    @ApiResponse(
        responseCode = "404",
        description = "Transação inexistente ou de outro usuário.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    public TransacaoV1DTO buscarTransacao(
        @AuthenticationPrincipal Usuario usuario,
        @PathVariable Long id
    ) {
        return TransacaoV1DTO.de(
            carteiraService.buscarTransacaoPorId(id, usuario)
        );
    }

    @PutMapping("/{id}")
    @Operation(
        summary = "Alterar transação",
        description = "Substitui os dados da transação, inclusive a taxa e a corretora (sem "
            + "elas, a transação fica sem taxa e sem corretora). Sem data, ela mantém a que já "
            + "tinha. A origem não muda.",
        operationId = "alterarTransacao"
    )
    @ApiResponse(responseCode = "200", description = "Transação alterada.")
    @ApiResponse(
        responseCode = "400",
        description = "Dados inválidos ou ticker inexistente.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    @ApiResponse(
        responseCode = "404",
        description = "Transação inexistente ou de outro usuário.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    @ApiResponse(
        responseCode = "409",
        description = "A alteração deixaria o histórico inconsistente.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    public TransacaoV1DTO alterarTransacao(
        @AuthenticationPrincipal Usuario usuario,
        @PathVariable Long id,
        @RequestBody @Valid TransacaoV1RequestDTO dados
    ) {
        return TransacaoV1DTO.de(
            carteiraService.substituirTransacao(id, dados.paraEntidade(), usuario)
        );
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    @Operation(summary = "Excluir transação", operationId = "excluirTransacao")
    @ApiResponse(responseCode = "204", description = "Transação excluída.")
    @ApiResponse(
        responseCode = "404",
        description = "Transação inexistente ou de outro usuário.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    @ApiResponse(
        responseCode = "409",
        description = "A exclusão deixaria uma venda posterior sem saldo.",
        content = @Content(
            mediaType = MediaType.APPLICATION_PROBLEM_JSON_VALUE,
            schema = @Schema(implementation = ProblemaApiDTO.class)
        )
    )
    public void excluirTransacao(
        @AuthenticationPrincipal Usuario usuario,
        @PathVariable Long id
    ) {
        carteiraService.excluirTransacao(id, usuario);
    }
}
