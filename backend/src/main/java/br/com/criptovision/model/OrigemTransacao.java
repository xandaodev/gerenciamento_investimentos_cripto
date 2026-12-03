package br.com.criptovision.model;

/**
 * De onde veio a transação. Definida pelo servidor, nunca enviada pelo cliente.
 */
public enum OrigemTransacao {

    /** Lançada pelo usuário, nos endpoints atuais ou no {@code /api/v1}. */
    MANUAL,

    /** Importada de um arquivo CSV de corretora (planejado). */
    IMPORTACAO_CSV,

    /** Importada pela API de uma corretora (planejado). */
    API
}
