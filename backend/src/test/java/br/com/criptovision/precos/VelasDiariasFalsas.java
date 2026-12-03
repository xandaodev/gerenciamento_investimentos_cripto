package br.com.criptovision.precos;

import br.com.criptovision.cotacao.client.VelasClient;
import br.com.criptovision.cotacao.model.IntervaloDeVela;
import br.com.criptovision.cotacao.model.Vela;
import br.com.criptovision.exception.ServicoCotacaoIndisponivelException;
import br.com.criptovision.exception.TickerInvalidoException;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Uma Binance falsa de velas diárias, como o {@code /klines}: a partir do dia pedido (ou
 * da listagem do par, se for depois), até {@code limite} velas, terminando na vela de hoje,
 * ainda em formação. O fechamento de cada dia é {@link #fechamento(LocalDate)}.
 */
public class VelasDiariasFalsas implements VelasClient {

    private final Map<String, LocalDate> listagens = new HashMap<>();
    private final Set<LocalDate> diasSemVela = new HashSet<>();
    private final List<Chamada> chamadas = new ArrayList<>();
    private LocalDate hoje;
    private boolean indisponivel;

    public record Chamada(String ticker, LocalDate inicio, int limite) {
    }

    public VelasDiariasFalsas(LocalDate hoje) {
        this.hoje = hoje;
    }

    public void listar(String ticker, LocalDate desde) {
        listagens.put(ticker, desde);
    }

    public void semVelaEm(LocalDate dia) {
        diasSemVela.add(dia);
    }

    public void hoje(LocalDate hoje) {
        this.hoje = hoje;
    }

    public void indisponivel(boolean indisponivel) {
        this.indisponivel = indisponivel;
    }

    public synchronized List<Chamada> chamadas() {
        return List.copyOf(chamadas);
    }

    public synchronized void esquecerChamadas() {
        chamadas.clear();
    }

    /** O fechamento falso de um dia: o número do dia mais meio, nunca zero. */
    public static BigDecimal fechamento(LocalDate dia) {
        return BigDecimal.valueOf(dia.toEpochDay()).add(new BigDecimal("0.5"));
    }

    @Override
    public synchronized List<Vela> buscarVelas(String ticker, IntervaloDeVela intervalo, Instant inicio, int limite) {
        if (intervalo != IntervaloDeVela.UM_DIA) {
            throw new IllegalArgumentException("Só velas diárias aqui.");
        }

        LocalDate primeiroDia = LocalDate.ofInstant(inicio, ZoneOffset.UTC);
        chamadas.add(new Chamada(ticker, primeiroDia, limite));

        if (indisponivel) {
            throw new ServicoCotacaoIndisponivelException();
        }

        LocalDate listagem = listagens.get(ticker);
        if (listagem == null) {
            throw new TickerInvalidoException(ticker);
        }

        LocalDate dia = primeiroDia.isBefore(listagem) ? listagem : primeiroDia;
        List<Vela> velas = new ArrayList<>();

        while (!dia.isAfter(hoje) && velas.size() < limite) {
            if (!diasSemVela.contains(dia)) {
                Instant abertura = dia.atStartOfDay(ZoneOffset.UTC).toInstant();
                BigDecimal preco = fechamento(dia);
                velas.add(new Vela(abertura, preco, preco, preco, preco, BigDecimal.ONE,
                    abertura.plusSeconds(86_399).plusMillis(999)));
            }
            dia = dia.plusDays(1);
        }

        return velas;
    }
}
