package br.com.criptovision.service;

import br.com.criptovision.cotacao.model.CotacaoMercado;
import br.com.criptovision.cotacao.model.ResultadoCotacoes;
import br.com.criptovision.model.Carteira;
import br.com.criptovision.model.Moeda;
import br.com.criptovision.model.ResumoCalculado;
import br.com.criptovision.model.TipoTransacao;
import br.com.criptovision.model.Transacao;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/** PNL realizado da etapa 2.4b: acumulado na moeda, em vez de calculado e descartado. */
class CarteiraServicePnlRealizadoTest {

    private static final Instant COTADA_EM = Instant.parse("2026-12-03T12:00:00Z");

    private final CarteiraService service =
        new CarteiraService(null, null, null, null, null, null);

    @Test
    void lucroDeVendasParciaisDeveSeAcumular() {
        Moeda sol = new Moeda("SOL", "SOL");

        processar(sol, TipoTransacao.COMPRA, "4", "100", "0", "2026-01-01T10:00:00");
        // custo da parte vendida 100; recebe 150: +50
        processar(sol, TipoTransacao.VENDA, "1", "150", "0", "2026-01-02T10:00:00");
        // custo da parte vendida 100; recebe 80: −20
        processar(sol, TipoTransacao.VENDA, "1", "80", "0", "2026-01-03T10:00:00");

        assertThat(sol.getLucroRealizado()).isEqualByComparingTo("30");
        assertThat(sol.getSaldo()).isEqualByComparingTo("2");
        assertThat(sol.getQuantidadeDeTransacoes()).isEqualTo(3);
    }

    @Test
    void lucroRealizadoDeveDescontarAsTaxasDaCompraEDaVenda() {
        Moeda btc = new Moeda("BTC", "BTC");

        // custo 50.000 + 50
        processar(btc, TipoTransacao.COMPRA, "1", "50000", "50", "2026-01-01T10:00:00");
        // recebe 30.000 − 30 = 29.970; custo da metade 25.025: +4.945
        processar(btc, TipoTransacao.VENDA, "0.5", "60000", "30", "2026-01-02T10:00:00");

        assertThat(btc.getLucroRealizado()).isEqualByComparingTo("4945");
        assertThat(btc.getTotalComprado()).isEqualByComparingTo("50050");
    }

    @Test
    void lucroDeveContinuarDepoisDeVenderTudoEComprarDeNovo() {
        Moeda eth = new Moeda("ETH", "ETH");

        processar(eth, TipoTransacao.COMPRA, "2", "1000", "0", "2026-01-01T10:00:00");
        processar(eth, TipoTransacao.VENDA, "2", "1500", "0", "2026-01-02T10:00:00"); // +1.000
        processar(eth, TipoTransacao.COMPRA, "1", "2000", "0", "2026-01-03T10:00:00");
        processar(eth, TipoTransacao.VENDA, "1", "1800", "0", "2026-01-04T10:00:00"); // −200

        assertThat(eth.getLucroRealizado()).isEqualByComparingTo("800");
        assertThat(eth.getTotalComprado()).isEqualByComparingTo("4000");
        assertThat(eth.getQuantidadeDeTransacoes()).isEqualTo(4);
        // a primeira compra é a do início, não a da recompra
        assertThat(eth.getPrimeiraCompraEm()).isEqualTo(LocalDateTime.parse("2026-01-01T10:00:00"));
    }

    @Test
    void lucroDeVendaComDivisaoNaoExataDeveSerExato() {
        Moeda pepe = new Moeda("PEPE", "PEPE");

        processar(pepe, TipoTransacao.COMPRA, "3", "1", "0", "2026-01-01T10:00:00"); // custo 3
        processar(pepe, TipoTransacao.VENDA, "1", "1", "0", "2026-01-02T10:00:00");
        processar(pepe, TipoTransacao.VENDA, "2", "1", "0", "2026-01-03T10:00:00");

        // vendeu tudo pelo preço de custo: o realizado é zero exato, sem resíduo da divisão
        assertThat(pepe.getLucroRealizado()).isEqualByComparingTo("0");
        assertThat(pepe.getCustoTotal()).isEqualByComparingTo("0");
    }

    @Test
    void resumoDeveSomarORealizadoDeAbertasEEncerradas() {
        Carteira carteira = new Carteira();
        Moeda btc = carteira.obterMoeda("BTC", "BTC");
        Moeda sol = carteira.obterMoeda("SOL", "SOL");

        processar(btc, TipoTransacao.COMPRA, "2", "100", "0", "2026-01-01T10:00:00");
        processar(btc, TipoTransacao.VENDA, "1", "130", "0", "2026-01-02T10:00:00");  // +30
        processar(sol, TipoTransacao.COMPRA, "1", "50", "0", "2026-01-01T10:00:00");
        processar(sol, TipoTransacao.VENDA, "1", "40", "0", "2026-01-02T10:00:00");   // −10, encerrada

        ResumoCalculado resumo = service.calcularResumo(carteira, new ResultadoCotacoes(
            Map.of("BTC", new CotacaoMercado("BTC", new BigDecimal("150"), BigDecimal.ZERO, COTADA_EM, false)),
            Set.of()
        ));

        assertThat(resumo.pnlRealizado()).isEqualByComparingTo("20");
        // não realizado: 1 × 150 − 100 = 50
        assertThat(resumo.pnlNaoRealizado()).isEqualByComparingTo("50");
        assertThat(resumo.pnlTotal()).isEqualByComparingTo("70");

        assertThat(resumo.posicoes()).singleElement().satisfies(posicao -> {
            assertThat(posicao.ticker()).isEqualTo("BTC");
            assertThat(posicao.pnlRealizado()).isEqualByComparingTo("30");
            assertThat(posicao.pnlTotal()).isEqualByComparingTo("80");
        });
        assertThat(resumo.encerrados()).singleElement().satisfies(encerrada -> {
            assertThat(encerrada.ticker()).isEqualTo("SOL");
            assertThat(encerrada.pnlRealizado()).isEqualByComparingTo("-10");
        });
    }

    @Test
    void posicaoSemCotacaoDeveTerRealizadoMasNaoTerPnlTotal() {
        Carteira carteira = new Carteira();
        Moeda btc = carteira.obterMoeda("BTC", "BTC");
        processar(btc, TipoTransacao.COMPRA, "2", "100", "0", "2026-01-01T10:00:00");
        processar(btc, TipoTransacao.VENDA, "1", "130", "0", "2026-01-02T10:00:00");

        ResumoCalculado resumo = service.calcularResumo(carteira, new ResultadoCotacoes(Map.of(), Set.of("BTC")));

        assertThat(resumo.pnlRealizado()).isEqualByComparingTo("30");
        assertThat(resumo.posicoes()).singleElement().satisfies(posicao -> {
            assertThat(posicao.pnlRealizado()).isEqualByComparingTo("30");
            assertThat(posicao.pnlTotal()).isNull();
        });
    }

    private void processar(
        Moeda moeda,
        TipoTransacao tipo,
        String quantidade,
        String preco,
        String taxa,
        String data
    ) {
        Transacao transacao = new Transacao(moeda.getTicker(), new BigDecimal(quantidade), new BigDecimal(preco), tipo);
        transacao.setTaxa(new BigDecimal(taxa));
        transacao.setData(LocalDateTime.parse(data));
        service.processarTransacao(moeda, transacao, false);
    }
}
