package br.com.criptovision.cambio.client;

import br.com.criptovision.cambio.model.BoletimPtax;

import java.time.LocalDate;
import java.util.List;

/** Fonte dos boletins de fechamento da PTAX. Os testes nunca chamam o Banco Central. */
public interface PtaxClient {

    /**
     * Os boletins de fechamento entre as duas datas, inclusive, em ordem de data. Um
     * período sem dia útil (ou ainda sem boletim publicado) devolve uma lista vazia.
     *
     * @throws br.com.criptovision.exception.CambioIndisponivelException se a fonte falhar
     *     ou responder algo fora do formato esperado
     */
    List<BoletimPtax> buscarPeriodo(LocalDate inicio, LocalDate fim);
}
