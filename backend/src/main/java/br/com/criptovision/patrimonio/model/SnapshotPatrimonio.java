package br.com.criptovision.patrimonio.model;

import br.com.criptovision.model.Usuario;
import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PostLoad;
import jakarta.persistence.PostPersist;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;
import org.springframework.data.domain.Persistable;

import java.io.Serializable;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Objects;

/**
 * O fechamento de um dia UTC da carteira de um usuário, em USDT: um cache da série do
 * gráfico de patrimônio, recalculável a partir das transações e dos preços diários.
 * Só é gravado o dia com preço real de todos os ativos (veja a V11).
 *
 * <p>A chave é atribuída (usuário e dia), e {@link Persistable} evita o SELECT que o
 * {@code save} faria antes de cada INSERT.
 */
@Entity
@Table(name = "snapshots_patrimonio")
public class SnapshotPatrimonio implements Persistable<SnapshotPatrimonio.Chave> {

    @EmbeddedId
    private Chave id;

    // só para o schema do H2 nos testes ter a FK com CASCADE, como a V11. A coluna é a
    // da chave: esta associação nunca grava nada
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "usuario_id", insertable = false, updatable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Usuario usuario;

    @Column(nullable = false, precision = 38, scale = 18)
    private BigDecimal valor;

    @Column(nullable = false, precision = 38, scale = 18)
    private BigDecimal custo;

    @Column(nullable = false, precision = 38, scale = 18)
    private BigDecimal compras;

    @Column(nullable = false, precision = 38, scale = 18)
    private BigDecimal vendas;

    @Transient
    private boolean novo = true;

    protected SnapshotPatrimonio() {
    }

    public SnapshotPatrimonio(
        Long usuarioId,
        LocalDate data,
        BigDecimal valor,
        BigDecimal custo,
        BigDecimal compras,
        BigDecimal vendas
    ) {
        this.id = new Chave(usuarioId, data);
        this.valor = valor;
        this.custo = custo;
        this.compras = compras;
        this.vendas = vendas;
    }

    @Override
    public Chave getId() {
        return id;
    }

    public Long getUsuarioId() {
        return id.getUsuarioId();
    }

    public LocalDate getData() {
        return id.getData();
    }

    public BigDecimal getValor() {
        return valor;
    }

    public BigDecimal getCusto() {
        return custo;
    }

    public BigDecimal getCompras() {
        return compras;
    }

    public BigDecimal getVendas() {
        return vendas;
    }

    @Override
    public boolean isNew() {
        return novo;
    }

    @PostLoad
    @PostPersist
    void marcarComoGravado() {
        novo = false;
    }

    @Embeddable
    public static class Chave implements Serializable {

        @Column(name = "usuario_id", nullable = false)
        private Long usuarioId;

        @Column(nullable = false)
        private LocalDate data;

        protected Chave() {
        }

        public Chave(Long usuarioId, LocalDate data) {
            this.usuarioId = usuarioId;
            this.data = data;
        }

        public Long getUsuarioId() {
            return usuarioId;
        }

        public LocalDate getData() {
            return data;
        }

        @Override
        public boolean equals(Object outro) {
            return outro instanceof Chave chave
                && Objects.equals(usuarioId, chave.usuarioId)
                && Objects.equals(data, chave.data);
        }

        @Override
        public int hashCode() {
            return Objects.hash(usuarioId, data);
        }
    }
}
