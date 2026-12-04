import { useId, useState } from 'react'
import { Link } from 'react-router'

import type { TransacaoDoUsuario } from '../../api/gerado/modelos'
import botoes from '../../componentes/botoes.module.css'
import { classes } from '../../componentes/classes'
import { formatarMoeda, formatarPreco, formatarQuantidade } from '../../formatacao/formatacao'
import { formatarDataEHora } from '../../formatacao/tempo'
import estilos from './Ativos.module.css'
import { comAtivo, rotuloDaOrigem, rotuloDoTipo } from './ativos'

// as mais recentes aparecem primeiro; o resto, a pedido
export const TRANSACOES_VISIVEIS = 10

// Valores das transações sempre em dólar (USDT), como foram registrados: a
// PTAX de hoje daria um valor em reais que ninguém pagou
function emDolar(valor: string | undefined): string {
  return formatarMoeda(valor ?? '0', 'USD')
}

function precoEmDolar(valor: string | undefined): string {
  return formatarPreco(valor ?? '0', 'USD')
}

function classeDoTipo(transacao: TransacaoDoUsuario): string | undefined {
  return transacao.tipo === 'VENDA' ? estilos.venda : estilos.compra
}

interface Propriedades {
  readonly ticker: string
  // da mais nova para a mais antiga, como a API manda
  readonly transacoes: readonly TransacaoDoUsuario[]
}

// As transações do ativo (DESIGN.md, Ativos): data, tipo, quantidade, preço,
// taxa, total, origem e corretora. A coluna Diário espera a 3.4. No celular,
// uma lista em linhas.
export function TransacoesDoAtivo({ ticker, transacoes }: Propriedades) {
  const idDoTitulo = useId()
  const [todas, setTodas] = useState(false)
  const visiveis = todas ? transacoes : transacoes.slice(0, TRANSACOES_VISIVEIS)
  const escondidas = transacoes.length - visiveis.length

  return (
    <section className={estilos.card} aria-labelledby={idDoTitulo}>
      <div className={estilos.cabecalhoDoCard}>
        <h2 id={idDoTitulo} className={estilos.tituloDoCard}>
          Transações de {ticker}
        </h2>
        <Link to={comAtivo('/transacoes', ticker)} className={estilos.linkDoCard}>
          Ver em Transações <span aria-hidden="true">→</span>
        </Link>
      </div>
      <p className={classes(estilos.apoio, estilos.notaDoCard)}>
        Valores em dólar (USDT), como foram registrados. O total não inclui a taxa.
      </p>
      <div className={estilos.rolagemDaTabela}>
        <table className={estilos.tabela}>
          <thead>
            <tr>
              <th scope="col">Data</th>
              <th scope="col">Tipo</th>
              <th scope="col">Quantidade</th>
              <th scope="col">Preço</th>
              <th scope="col">Taxa</th>
              <th scope="col">Total</th>
              <th scope="col">Origem</th>
              <th scope="col">Corretora</th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((transacao) => (
              <tr key={transacao.id}>
                <th scope="row">{transacao.data ? formatarDataEHora(transacao.data) : '—'}</th>
                <td className={classes(estilos.texto, classeDoTipo(transacao))}>{rotuloDoTipo(transacao.tipo)}</td>
                <td>{formatarQuantidade(transacao.quantidade ?? '0')}</td>
                <td>{precoEmDolar(transacao.precoUnitario)}</td>
                <td>{emDolar(transacao.taxa)}</td>
                <td>{emDolar(transacao.valorTotal)}</td>
                <td className={estilos.texto}>{rotuloDaOrigem(transacao.origem)}</td>
                <td className={estilos.texto}>{transacao.corretora ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className={estilos.listaDoCelular} aria-label={`Transações de ${ticker}`}>
        {visiveis.map((transacao) => (
          <li key={transacao.id} className={estilos.linhaDoCelular}>
            <span className={estilos.ladoEsquerdo}>
              <span>
                <span className={classeDoTipo(transacao)}>{rotuloDoTipo(transacao.tipo)}</span>{' '}
                <span className="numero">{formatarQuantidade(transacao.quantidade ?? '0')}</span>
              </span>
              <span className={estilos.apoio}>{transacao.data ? formatarDataEHora(transacao.data) : '—'}</span>
            </span>
            <span className={estilos.ladoDireito}>
              <span>{emDolar(transacao.valorTotal)}</span>
              <span className={estilos.apoio}>a {precoEmDolar(transacao.precoUnitario)}</span>
            </span>
          </li>
        ))}
      </ul>
      {escondidas > 0 ? (
        <div className={estilos.rodapeDoCard}>
          <button
            type="button"
            className={botoes.secundario}
            onClick={() => {
              setTodas(true)
            }}
          >
            Mostrar todas as {transacoes.length} transações
          </button>
        </div>
      ) : null}
    </section>
  )
}
