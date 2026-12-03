package br.com.criptovision.precos.model;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.PostLoad;
import jakarta.persistence.PostPersist;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import org.springframework.data.domain.Persistable;

import java.io.Serializable;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Objects;

/**
 * O fechamento de um ativo num dia UTC, em USDT. A chave é atribuída (ticker e data), e
 * {@link Persistable} evita o SELECT que o {@code save} faria antes de cada INSERT.
 */
@Entity
@Table(name = "precos_diarios")
public class PrecoDiario implements Persistable<PrecoDiario.Chave> {

    @EmbeddedId
    private Chave id;

    @Column(nullable = false, precision = 38, scale = 18)
    private BigDecimal fechamento;

    @Transient
    private boolean novo = true;

    protected PrecoDiario() {
    }

    public PrecoDiario(String ticker, LocalDate data, BigDecimal fechamento) {
        this.id = new Chave(ticker, data);
        this.fechamento = fechamento;
    }

    @Override
    public Chave getId() {
        return id;
    }

    public String getTicker() {
        return id.getTicker();
    }

    public LocalDate getData() {
        return id.getData();
    }

    public BigDecimal getFechamento() {
        return fechamento;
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

        @Column(nullable = false, length = 20)
        private String ticker;

        @Column(nullable = false)
        private LocalDate data;

        protected Chave() {
        }

        public Chave(String ticker, LocalDate data) {
            this.ticker = ticker;
            this.data = data;
        }

        public String getTicker() {
            return ticker;
        }

        public LocalDate getData() {
            return data;
        }

        @Override
        public boolean equals(Object outro) {
            return outro instanceof Chave chave
                && Objects.equals(ticker, chave.ticker)
                && Objects.equals(data, chave.data);
        }

        @Override
        public int hashCode() {
            return Objects.hash(ticker, data);
        }
    }
}
