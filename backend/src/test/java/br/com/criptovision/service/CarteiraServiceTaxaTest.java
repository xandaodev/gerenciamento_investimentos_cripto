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
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Taxa da etapa 2.4a: soma ao custo da compra e sai do valor recebido na venda. */
class CarteiraServiceTaxaTest {

    private final CarteiraService service =
        new CarteiraService(null, null, null, null, null, null);

    @Test
    void taxaDaCompraDeveEntrarNoCustoENoPrecoMedio() {
        Moeda btc = new Moeda("BTC", "BTC");

        processar(btc, TipoTransacao.COMPRA, "0.5", "60000", "15");

        // 0,5 × 60.000 + 15 = 30.015; preço médio 30.015 ÷ 0,5
        assertThat(btc.getCustoTotal()).isEqualByComparingTo("30015");
        assertThat(btc.getPrecoMedio()).isEqualByComparingTo("60030");
    }

    @Test
    void taxaDaVendaNaoDeveMudarOCustoDoQueFica() {
        Moeda sol = new Moeda("SOL", "SOL");

        processar(sol, TipoTransacao.COMPRA, "3", "100", "0.3");
        processar(sol, TipoTransacao.VENDA, "1", "150", "0.15");

        // custo 300,3; ficam 2 de 3: 200,2. A taxa da venda só reduz o valor recebido
        assertThat(sol.getSaldo()).isEqualByComparingTo("2");
        assertThat(sol.getCustoTotal()).isEqualByComparingTo("200.2");
        assertThat(sol.getPrecoMedio()).isEqualByComparingTo("100.1");
    }

    @Test
    void vendaTotalComTaxaDeveZerarOCusto() {
        Moeda eth = new Moeda("ETH", "ETH");

        processar(eth, TipoTransacao.COMPRA, "2", "1500", "3");
        processar(eth, TipoTransacao.VENDA, "2", "1600", "3.2");

        assertThat(eth.getSaldo()).isEqualByComparingTo("0");
        assertThat(eth.getCustoTotal()).isEqualByComparingTo("0");
    }

    @Test
    void taxaIgualAoValorDaVendaDeveSerAceita() {
        Moeda pepe = new Moeda("PEPE", "PEPE");
        processar(pepe, TipoTransacao.COMPRA, "1000", "0.001", "0");

        // venda de 1 USDT com 1 USDT de taxa: recebe zero, mas é possível
        processar(pepe, TipoTransacao.VENDA, "1000", "0.001", "1");

        assertThat(pepe.getSaldo()).isEqualByComparingTo("0");
    }

    @Test
    void taxaMaiorQueOValorDaVendaDeveSerRecusada() {
        Moeda pepe = new Moeda("PEPE", "PEPE");
        processar(pepe, TipoTransacao.COMPRA, "1000", "0.001", "0");

        assertThatThrownBy(() -> processar(pepe, TipoTransacao.VENDA, "1000", "0.001", "1.000000000000000001"))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("maior que o valor da venda");
        assertThat(pepe.getSaldo()).isEqualByComparingTo("1000");
    }

    @Test
    void taxaNegativaDeveSerRecusada() {
        Moeda btc = new Moeda("BTC", "BTC");

        assertThatThrownBy(() -> processar(btc, TipoTransacao.COMPRA, "1", "100", "-0.01"))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("negativa");
    }

    @Test
    void taxaNulaDeveValerZero() {
        Moeda btc = new Moeda("BTC", "BTC");
        Transacao compra = new Transacao("BTC", BigDecimal.ONE, new BigDecimal("100"), TipoTransacao.COMPRA);
        compra.setTaxa(null);

        service.processarTransacao(btc, compra, false);

        assertThat(compra.getTaxa()).isEqualByComparingTo("0");
        assertThat(btc.getCustoTotal()).isEqualByComparingTo("100");
    }

    @Test
    void pnlDoResumoDeveDescontarATaxaDaCompra() {
        Carteira carteira = new Carteira();
        processar(carteira.obterMoeda("BTC", "BTC"), TipoTransacao.COMPRA, "1", "50000", "50");

        ResumoCalculado resumo = service.calcularResumo(carteira, new ResultadoCotacoes(
            Map.of("BTC", new CotacaoMercado("BTC", new BigDecimal("51000"), BigDecimal.ZERO,
                Instant.parse("2026-12-03T12:00:00Z"), false)),
            Set.of()
        ));

        // 51.000 − (50.000 + 50)
        assertThat(resumo.pnlNaoRealizado()).isEqualByComparingTo("950");
        assertThat(resumo.posicoes().getFirst().custoTotal()).isEqualByComparingTo("50050");
    }

    private void processar(Moeda moeda, TipoTransacao tipo, String quantidade, String preco, String taxa) {
        Transacao transacao = new Transacao(moeda.getTicker(), new BigDecimal(quantidade), new BigDecimal(preco), tipo);
        transacao.setTaxa(new BigDecimal(taxa));
        service.processarTransacao(moeda, transacao, false);
    }
}
