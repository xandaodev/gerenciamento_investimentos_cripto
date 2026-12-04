import { Link } from 'react-router'

import type { TransacaoDoUsuario } from '../../api/gerado/modelos'
import { classes } from '../../componentes/classes'
import { formatarMoeda, formatarPreco, formatarQuantidade } from '../../formatacao/formatacao'
import { formatarDataEHora } from '../../formatacao/tempo'
import { rotuloDaOrigem, rotuloDoTipo } from '../ativos/ativos'
import { descricaoDaTransacao } from './transacoes'
import estilos from './Transacoes.module.css'

// Valores sempre em dólar (USDT), como foram registrados (decisão AS)
function emDolar(valor: string | undefined): string {
  return formatarMoeda(valor ?? '0', 'USD')
}

function precoEmDolar(valor: string | undefined): string {
  return formatarPreco(valor ?? '0', 'USD')
}

function classeDoTipo(transacao: TransacaoDoUsuario): string | undefined {
  return transacao.tipo === 'VENDA' ? estilos.venda : estilos.compra
}

function caminhoDoAtivo(ticker: string): string {
  return `/ativos/${encodeURIComponent(ticker)}`
}

interface PropriedadesDasAcoes {
  readonly transacao: TransacaoDoUsuario
  // a busca da lista (filtros e página), que a edição mantém atrás do diálogo
  readonly busca: string
  readonly aoExcluir: (transacao: TransacaoDoUsuario) => void
}

// Editar abre o diálogo numa rota (/transacoes/42/editar, com os filtros), e
// Excluir pede confirmação. Os nomes acessíveis dizem qual transação
function Acoes({ transacao, busca, aoExcluir }: PropriedadesDasAcoes) {
  const descricao = descricaoDaTransacao(transacao)
  return (
    <span className={estilos.acoes}>
      <Link
        to={`/transacoes/${String(transacao.id)}/editar${busca}`}
        className={estilos.acao}
        aria-label={`Editar: ${descricao}`}
      >
        Editar
      </Link>
      <button
        type="button"
        className={classes(estilos.acao, estilos.acaoDeExcluir)}
        aria-label={`Excluir: ${descricao}`}
        onClick={() => {
          aoExcluir(transacao)
        }}
      >
        Excluir
      </button>
    </span>
  )
}

interface Propriedades {
  // da mais nova para a mais antiga, como a API manda
  readonly transacoes: readonly TransacaoDoUsuario[]
  readonly busca: string
  readonly aoExcluir: (transacao: TransacaoDoUsuario) => void
}

// A página da lista: no desktop, uma tabela com data, ativo, tipo,
// quantidade, preço, taxa, total, origem, corretora e as ações; no celular,
// uma lista em linhas, com as ações embaixo de cada uma
export function TabelaDeTransacoes({ transacoes, busca, aoExcluir }: Propriedades) {
  return (
    <>
      <div className={estilos.rolagemDaTabela}>
        <table className={estilos.tabela}>
          <thead>
            <tr>
              <th scope="col">Data</th>
              <th scope="col">Ativo</th>
              <th scope="col">Tipo</th>
              <th scope="col">Quantidade</th>
              <th scope="col">Preço</th>
              <th scope="col">Taxa</th>
              <th scope="col">Total</th>
              <th scope="col">Origem</th>
              <th scope="col">Corretora</th>
              <th scope="col">
                <span className="somente-leitor">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {transacoes.map((transacao) => (
              <tr key={transacao.id}>
                <th scope="row">{transacao.data ? formatarDataEHora(transacao.data) : '—'}</th>
                <td className={estilos.ativo}>
                  {transacao.ticker ? <Link to={caminhoDoAtivo(transacao.ticker)}>{transacao.ticker}</Link> : '—'}
                </td>
                <td className={classes(estilos.texto, classeDoTipo(transacao))}>{rotuloDoTipo(transacao.tipo)}</td>
                <td>{formatarQuantidade(transacao.quantidade ?? '0')}</td>
                <td>{precoEmDolar(transacao.precoUnitario)}</td>
                <td>{emDolar(transacao.taxa)}</td>
                <td>{emDolar(transacao.valorTotal)}</td>
                <td className={estilos.texto}>{rotuloDaOrigem(transacao.origem)}</td>
                <td className={estilos.texto}>{transacao.corretora ?? '—'}</td>
                <td className={estilos.colunaDasAcoes}>
                  <Acoes transacao={transacao} busca={busca} aoExcluir={aoExcluir} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className={estilos.listaDoCelular} aria-label="Transações">
        {transacoes.map((transacao) => (
          <li key={transacao.id} className={estilos.linhaDoCelular}>
            <span className={estilos.ladoEsquerdo}>
              <span>
                <span className={classeDoTipo(transacao)}>{rotuloDoTipo(transacao.tipo)}</span>{' '}
                <span className="numero">{formatarQuantidade(transacao.quantidade ?? '0')}</span>{' '}
                {transacao.ticker ? <Link to={caminhoDoAtivo(transacao.ticker)}>{transacao.ticker}</Link> : null}
              </span>
              <span className={estilos.apoio}>{transacao.data ? formatarDataEHora(transacao.data) : '—'}</span>
            </span>
            <span className={estilos.ladoDireito}>
              <span>{emDolar(transacao.valorTotal)}</span>
              <span className={estilos.apoio}>a {precoEmDolar(transacao.precoUnitario)}</span>
            </span>
            <Acoes transacao={transacao} busca={busca} aoExcluir={aoExcluir} />
          </li>
        ))}
      </ul>
    </>
  )
}
