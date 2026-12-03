package br.com.criptovision.precos.model;

import java.time.LocalDateTime;

/** Um ticker como está gravado nas transações, com a data (UTC) da primeira transação. */
public record TickerEmUso(String ticker, LocalDateTime primeiraTransacaoEm) {
}
