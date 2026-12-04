package br.com.criptovision.service;

import br.com.criptovision.dto.SimulacaoDCADTO;
import br.com.criptovision.dto.SimulacaoVendaDTO;
import br.com.criptovision.exception.SaldoInsuficienteException;
import br.com.criptovision.exception.SemSaldoParaSimularException;
import br.com.criptovision.model.Moeda;
import br.com.criptovision.model.TipoTransacao;
import br.com.criptovision.model.Transacao;
import org.junit.jupiter.api.DynamicContainer;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.fail;

/**
 * Casos compartilhados das simulações (decisão F do PLANO_ETAPAS): os arquivos de
 * {@code contratos/simulacoes/*.json} rodam aqui, contra o {@link CarteiraService}, e no
 * Vitest ({@code frontend/src/calculos/casos-compartilhados.test.ts}), contra as contas do
 * frontend. Uma conta mudou no backend? O caso dela quebra aqui; com o JSON corrigido, ele
 * quebra no frontend até a conta de lá mudar também.
 *
 * <p>Entradas e saídas são texto. A saída esperada vem em notação simples, sem zeros à
 * direita (como o {@code /api/v1} manda), e é comparada com o valor calculado nessa forma:
 * as casas a mais do BigDecimal ({@code "3023.6460"}) não contam, o valor conta inteiro.
 * O caso traz todas as saídas da conta, e {@code null} é "não há" (sem posição, sem
 * cotação), nunca zero.
 */
class CasosSimulacaoCompartilhadosTest {

    // o Maven roda os testes em backend/; os casos ficam na raiz do monorepo
    static final Path PASTA_DOS_CASOS = Path.of("..", "contratos", "simulacoes");

    private static final JsonMapper JSON = JsonMapper.builder().build();

    // a conta que cada arquivo confere
    private final Map<String, Conta> contas = Map.of(
        "compra.json", this::comprar,
        "venda.json", this::vender,
        "nova-compra.json", this::simularNovaCompra,
        "preco-alvo.json", this::simularPrecoAlvo
    );

    // os erros esperados, pelo código do JSON (no frontend, a conta devolve nulo)
    private static final Map<String, Class<? extends RuntimeException>> ERROS = Map.of(
        "saldo-insuficiente", SaldoInsuficienteException.class,
        "sem-saldo", SemSaldoParaSimularException.class,
        "valor-invalido", IllegalArgumentException.class
    );

    private final CarteiraService service = new CarteiraService(null, null, null, null, null, null);

    @FunctionalInterface
    private interface Conta {
        Map<String, BigDecimal> calcular(JsonNode entrada);
    }

    @Test
    void todoArquivoDaPastaDeveTerUmaConta() throws IOException {
        // um arquivo novo sem conta seria ignorado em silêncio
        try (Stream<Path> arquivos = Files.list(PASTA_DOS_CASOS)) {
            assertThat(arquivos.map(arquivo -> arquivo.getFileName().toString()))
                .containsExactlyInAnyOrderElementsOf(contas.keySet());
        }
    }

    @TestFactory
    Stream<DynamicContainer> casosCompartilhados() {
        return new TreeSet<>(contas.keySet()).stream()
            .map(arquivo -> DynamicContainer.dynamicContainer(arquivo, casosDe(arquivo)));
    }

    private Stream<DynamicTest> casosDe(String arquivo) {
        JsonNode documento = JSON.readTree(PASTA_DOS_CASOS.resolve(arquivo).toFile());
        assertThat(documento.get("operacao").stringValue() + ".json").isEqualTo(arquivo);

        List<DynamicTest> testes = new ArrayList<>();
        for (JsonNode caso : documento.get("casos")) {
            testes.add(DynamicTest.dynamicTest(
                caso.get("nome").stringValue(),
                () -> conferir(contas.get(arquivo), caso)
            ));
        }
        assertThat(testes).as("casos de %s", arquivo).isNotEmpty();
        return testes.stream();
    }

    private static void conferir(Conta conta, JsonNode caso) {
        JsonNode entrada = caso.get("entrada");

        if (caso.has("erro")) {
            assertThat(caso.has("saida")).as("um caso tem saída ou erro, não os dois").isFalse();
            Class<? extends RuntimeException> erro = ERROS.get(caso.get("erro").stringValue());
            assertThat(erro).as("código de erro conhecido").isNotNull();
            assertThatThrownBy(() -> conta.calcular(entrada)).isInstanceOf(erro);
            return;
        }

        JsonNode esperado = caso.get("saida");
        Map<String, BigDecimal> calculado = conta.calcular(entrada);

        assertThat(new TreeSet<>(esperado.propertyNames()))
            .as("o caso traz todas as saídas da conta, e só elas")
            .isEqualTo(new TreeSet<>(calculado.keySet()));

        for (Map.Entry<String, JsonNode> saida : esperado.properties()) {
            String campo = saida.getKey();
            BigDecimal valor = calculado.get(campo);

            if (saida.getValue().isNull()) {
                assertThat(valor).as(campo).isNull();
                continue;
            }

            String texto = saida.getValue().stringValue();
            assertThat(texto).as("%s em notação simples, sem zeros à direita", campo)
                .isEqualTo(paraTexto(new BigDecimal(texto)));
            assertThat(valor).as(campo).isNotNull();
            assertThat(paraTexto(valor)).as(campo).isEqualTo(texto);
        }
    }

    // a forma do /api/v1: notação simples, sem zeros à direita
    private static String paraTexto(BigDecimal valor) {
        return valor.signum() == 0 ? "0" : valor.stripTrailingZeros().toPlainString();
    }

    // -------------------------------------------------------------------------
    // As contas do backend

    private Map<String, BigDecimal> comprar(JsonNode entrada) {
        Moeda moeda = posicao(entrada);
        service.processarTransacao(moeda, transacao(entrada, TipoTransacao.COMPRA), false);
        return saidaDaPosicao(moeda);
    }

    private Map<String, BigDecimal> vender(JsonNode entrada) {
        Moeda moeda = posicao(entrada);
        service.processarTransacao(moeda, transacao(entrada, TipoTransacao.VENDA), false);

        Map<String, BigDecimal> saida = saidaDaPosicao(moeda);
        // a moeda começa sem lucro realizado: o acumulado é o desta venda
        saida.put("lucroRealizado", moeda.getLucroRealizado());
        return saida;
    }

    private Map<String, BigDecimal> simularNovaCompra(JsonNode entrada) {
        SimulacaoDCADTO simulacao = service.simularDCA(
            posicao(entrada),
            valor(entrada, "aporte"),
            valor(entrada, "preco")
        );

        Map<String, BigDecimal> saida = new LinkedHashMap<>();
        saida.put("qtdComprada", simulacao.getQtdComprada());
        saida.put("saldoAtual", simulacao.getSaldoAtual());
        saida.put("novoSaldoTotal", simulacao.getNovoSaldoTotal());
        saida.put("pmAtual", simulacao.getPmAtual());
        saida.put("novoPM", simulacao.getNovoPM());
        saida.put("diferencaPM", simulacao.getDiferencaPM());
        saida.put("valorizacaoNecessaria", simulacao.getValorizacaoNecessaria());
        return saida;
    }

    private Map<String, BigDecimal> simularPrecoAlvo(JsonNode entrada) {
        Moeda moeda = posicao(entrada);
        BigDecimal precoAlvo = valor(entrada, "precoAlvo");
        BigDecimal precoAtual = valor(entrada, "precoAtual");

        SimulacaoPrecoAlvo simulacao = service.simularPrecoAlvo(moeda, precoAlvo, precoAtual);

        // o simulador de venda atual (GET /carteira/simulador/venda) é a mesma conta,
        // sempre com a cotação: os quatro campos dele saem iguais
        if (precoAtual != null) {
            SimulacaoVendaDTO venda = service.simularVendaFutura(moeda, precoAlvo, precoAtual);
            assertThat(venda.getLucroEstimado()).isEqualTo(simulacao.lucro());
            assertThat(venda.getPorcentagemLucro()).isEqualTo(simulacao.percentual());
            assertThat(venda.getValorTotalFicticio()).isEqualTo(simulacao.valorNoAlvo());
            assertThat(venda.getValorTotalAtual()).isEqualTo(simulacao.valorAtual());
        }

        Map<String, BigDecimal> saida = new LinkedHashMap<>();
        saida.put("lucro", simulacao.lucro());
        saida.put("percentual", simulacao.percentual());
        saida.put("valorNoAlvo", simulacao.valorNoAlvo());
        saida.put("valorAtual", simulacao.valorAtual());
        saida.put("distanciaPercentual", simulacao.distanciaPercentual());
        saida.put("ganhoSobreHoje", simulacao.ganhoSobreHoje());
        return saida;
    }

    // -------------------------------------------------------------------------

    // a posição de partida, como o replay a deixaria: saldo e custo exato
    private static Moeda posicao(JsonNode entrada) {
        Moeda moeda = new Moeda("ATIVO", "ATIVO");
        moeda.setSaldo(valor(entrada, "saldo"));
        moeda.setCustoTotal(valor(entrada, "custoTotal"));
        return moeda;
    }

    private static Transacao transacao(JsonNode entrada, TipoTransacao tipo) {
        Transacao transacao = new Transacao(
            "ATIVO",
            valor(entrada, "quantidade"),
            valor(entrada, "precoUnitario"),
            tipo
        );
        transacao.setTaxa(valor(entrada, "taxa"));
        return transacao;
    }

    // sem saldo não há preço médio: o backend devolve zero, a tela mostra um traço
    private static Map<String, BigDecimal> saidaDaPosicao(Moeda moeda) {
        Map<String, BigDecimal> saida = new LinkedHashMap<>();
        saida.put("saldo", moeda.getSaldo());
        saida.put("custoTotal", moeda.getCustoTotal());
        saida.put("precoMedio", moeda.getSaldo().signum() > 0 ? moeda.getPrecoMedio() : null);
        return saida;
    }

    private static BigDecimal valor(JsonNode entrada, String campo) {
        JsonNode valor = entrada.get(campo);
        if (valor == null) {
            fail("A entrada não tem o campo " + campo + ".");
        }
        return valor.isNull() ? null : new BigDecimal(valor.stringValue());
    }
}
