package br.com.criptovision.cambio.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PostLoad;
import jakarta.persistence.PostPersist;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import org.springframework.data.domain.Persistable;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Boletim de fechamento da PTAX (dólar americano) de um dia útil, como o Banco Central
 * publica. A data é a do boletim em Brasília e é a chave: cada dia tem no máximo um.
 * Dado de mercado, não pessoal.
 */
@Entity
@Table(name = "cambio_ptax")
public class CambioPtax implements Persistable<LocalDate> {

    @Id
    private LocalDate data;

    // a chave é a data, nunca gerada: sem isto, o Spring Data trataria todo boletim novo
    // como existente e faria um SELECT antes de cada INSERT
    @Transient
    private boolean novo = true;

    @Column(nullable = false, precision = 12, scale = 6)
    private BigDecimal compra;

    @Column(nullable = false, precision = 12, scale = 6)
    private BigDecimal venda;

    // instante do boletim, em UTC
    @Column(name = "publicada_em", nullable = false)
    private LocalDateTime publicadaEm;

    protected CambioPtax() {
    }

    public CambioPtax(
        LocalDate data,
        BigDecimal compra,
        BigDecimal venda,
        LocalDateTime publicadaEm
    ) {
        this.data = data;
        this.compra = compra;
        this.venda = venda;
        this.publicadaEm = publicadaEm;
    }

    @PostLoad
    @PostPersist
    void marcarComoGravado() {
        this.novo = false;
    }

    @Override
    public LocalDate getId() {
        return data;
    }

    @Override
    public boolean isNew() {
        return novo;
    }

    public LocalDate getData() {
        return data;
    }

    public BigDecimal getCompra() {
        return compra;
    }

    public BigDecimal getVenda() {
        return venda;
    }

    public LocalDateTime getPublicadaEm() {
        return publicadaEm;
    }
}
