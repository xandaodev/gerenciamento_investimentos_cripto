package br.com.criptovision.model;

import com.fasterxml.jackson.annotation.JsonIgnore;

import jakarta.persistence.*;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;
import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.ZoneOffset;

// toda vez que voce executa uma operação no sistema, esse objeto é criado, salvo no arquivo csv e processado pela carteira

//se voce comprar bitcoin 10 vezes, serão 10 objetos transaçao criados, pra somente um objeto Moeda que é o bitcoin

@Entity
@Table(
    name = "transacoes",
    // o mesmo da migration V6, para o schema do H2 nos testes também ter o índice
    indexes = @Index(
        name = "idx_transacoes_usuario_data_id",
        columnList = "usuario_id, data, id"
    )
)
@Schema(
    name = "Transacao",
    description = "Operação de compra ou venda registrada pelo usuário autenticado."
)
public class Transacao {

    @Schema(description = "Ticker do ativo.", example = "BTC")
    private String ticker; // moeda (btc, eth, sol ....)
    @Schema(
        description = "Quantidade negociada, com até 18 casas decimais.",
        example = "0.001"
    )
    @Column(
        precision = 38,
        scale = 18
    )
    private BigDecimal quantidade;

    @Schema(
        description = "Preço unitário informado na operação, com até 18 casas decimais.",
        example = "64000.00"
    )
    @Column(
        name = "preco_unitario",
        precision = 38,
        scale = 18
    )
    private BigDecimal precoUnitario;

    // data da operação, sempre em UTC: a informada pelo usuário (convertida) ou o
    // momento do cadastro. A carteira é reconstruída na ordem desta data
    @Schema(
        description = "Data e hora da operação, em UTC. É a data informada no cadastro "
            + "ou, se nenhuma foi informada, o momento do cadastro.",
        example = "2026-08-05T17:30:00",
        accessMode = Schema.AccessMode.READ_ONLY
    )
    private LocalDateTime data;

    @Enumerated(EnumType.STRING)
    @Schema(description = "Tipo da operação.", example = "COMPRA")
    private TipoTransacao tipo;

    @JsonIgnore
    @Schema(hidden = true)
    @ManyToOne(
        fetch = FetchType.LAZY,
        optional = false
    )
    @JoinColumn(
        name = "usuario_id",
        nullable = false
    )
    // igual à migration V5, para que o schema do H2 nos testes também tenha o CASCADE
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Usuario usuario;

    // taxa da operação, em USDT (como o preço). Na compra, soma ao custo; na venda,
    // sai do valor recebido. Zero quando não informada
    @Schema(
        description = "Taxa da operação, em USDT, com até 18 casas decimais. Na compra, soma "
            + "ao custo; na venda, sai do valor recebido.",
        example = "0.5"
    )
    @Column(
        nullable = false,
        precision = 38,
        scale = 18
    )
    private BigDecimal taxa = BigDecimal.ZERO;

    @Schema(
        description = "Corretora onde a operação foi feita, como o usuário a escreveu.",
        example = "Binance",
        nullable = true
    )
    @Column(length = 60)
    private String corretora;

    // definida pelo servidor: os endpoints atuais e o /api/v1 gravam MANUAL.
    // VARCHAR, como na V9, e não o ENUM do MySQL que o Hibernate usaria por padrão. O
    // columnDefinition só muda o tipo esperado pelo validate; um @JdbcTypeCode(VARCHAR)
    // faria o Hibernate gravar o ordinal ("0") em vez do nome
    @Schema(
        description = "De onde veio a transação. Definida pelo servidor.",
        example = "MANUAL",
        accessMode = Schema.AccessMode.READ_ONLY
    )
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20, columnDefinition = "varchar(20)")
    private OrigemTransacao origem = OrigemTransacao.MANUAL;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY) // AUTO_INCREMENT
    @Schema(
        description = "Identificador da transação.",
        example = "42",
        accessMode = Schema.AccessMode.READ_ONLY
    )
    private Long id; // chave primaria

    public Transacao() {
    }

    //construtor
    public Transacao(String ticker, BigDecimal quantidade, BigDecimal precoUnitario, TipoTransacao tipo) {
        this.ticker = ticker.toUpperCase();
        this.quantidade = quantidade;
        this.precoUnitario = precoUnitario;
        this.tipo = tipo;
        this.data = LocalDateTime.now(ZoneOffset.UTC);
    }

    //getters e setters
    public String getTicker(){ return ticker; }
    public BigDecimal getQuantidade(){ return quantidade; }
    public BigDecimal getPrecoUnitario(){ return precoUnitario; }
    public TipoTransacao getTipo() {
        return tipo;
    }
    public LocalDateTime getData(){ return data; }

    public void setData(LocalDateTime data){ this.data = data; }

    public BigDecimal getTaxa() { return taxa; }

    /** Null vira zero: taxa não informada é taxa nenhuma. */
    public void setTaxa(BigDecimal taxa) {
        this.taxa = taxa == null ? BigDecimal.ZERO : taxa;
    }

    public String getCorretora() { return corretora; }
    public void setCorretora(String corretora) { this.corretora = corretora; }

    public OrigemTransacao getOrigem() { return origem; }
    public void setOrigem(OrigemTransacao origem) { this.origem = origem; }

    /** Valor bruto da operação: quantidade × preço unitário, sem a taxa. */
    @JsonIgnore
    public BigDecimal getValorBruto() {
        return quantidade.multiply(precoUnitario);
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public void setTicker(String ticker) {
        this.ticker = ticker;
    }

    public void setQuantidade(BigDecimal quantidade) {
        this.quantidade = quantidade;
    }

    public void setPrecoUnitario(BigDecimal  precoUnitario) {
        this.precoUnitario = precoUnitario;
    }

    public void setTipo(TipoTransacao tipo) {
        this.tipo = tipo;
    }

    public Usuario getUsuario() {
        return usuario;
    }

    public void setUsuario(Usuario usuario) {
        this.usuario = usuario;
    }
}
