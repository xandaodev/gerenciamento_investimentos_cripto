import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { useForm, useWatch, type FieldErrors, type Resolver } from 'react-hook-form'

import { ErroDaApi } from '../../api/cliente-http'
import { mensagemDoErro } from '../../api/erros'
import {
  useAlterarTransacao,
  useCadastrarTransacao,
  useObterAtivo,
  useObterCotacao,
} from '../../api/gerado/criptovision'
import type { CotacaoDoAtivo, DetalheDoAtivo, TransacaoDoUsuario } from '../../api/gerado/modelos'
import { posicaoDe, SEM_POSICAO } from '../../calculos/posicao'
import { useResumo } from '../../carteira/atualizacao'
import botoes from '../../componentes/botoes.module.css'
import { classes } from '../../componentes/classes'
import { ControleSegmentado } from '../../componentes/ControleSegmentado'
import { Decimal } from '../../formatacao/decimal'
import { formatarPorcentagem, formatarPreco, formatarQuantidade } from '../../formatacao/formatacao'
import { CampoDeTexto } from '../../formularios/CampoDeTexto'
import { aplicarErrosDaApi } from '../../formularios/erros-da-api'
import { paraOCampo } from '../../formularios/numero-digitado'
import { useValorAtrasado } from '../../formularios/useValorAtrasado'
import {
  calcularPrevia,
  avisoDoPreco,
  campoDaQuantidade,
  camposDaTransacao,
  CASAS_MAXIMAS,
  equivalenteNoOutroModo,
  normalizarTicker,
  paraOCampoDeData,
  saldoDisponivel,
  tickerValido,
  validarTransacao,
  type CampoDaTransacao,
  type CamposDaTransacao,
  type InformarPor,
  type PosicaoAtual,
  type TipoDaTransacao,
  type TransacaoRegistrada,
} from './nova-transacao'
import estilos from './NovaTransacao.module.css'
import { PreviaDaTransacao } from './PreviaDaTransacao'

// espera depois da última tecla no ativo antes de buscar a cotação
const ATRASO_DO_TICKER_MS = 400

const TIPOS = [
  { valor: 'COMPRA', rotulo: 'Compra' },
  { valor: 'VENDA', rotulo: 'Venda' },
] as const satisfies readonly { valor: TipoDaTransacao; rotulo: string }[]

const MODOS = [
  { valor: 'quantidade', rotulo: 'Quantidade' },
  { valor: 'total', rotulo: 'Valor total' },
] as const satisfies readonly { valor: InformarPor; rotulo: string }[]

// Nova transação (2.9a), com o ativo de /transacoes/nova?ativo=BTC (vazio sem
// o parâmetro), ou a edição de uma registrada (2.9b)
export type ModoDoFormulario =
  | { readonly tipo: 'nova'; readonly tickerInicial: string }
  | { readonly tipo: 'edicao'; readonly transacao: TransacaoDoUsuario }

interface Propriedades {
  readonly modo: ModoDoFormulario
  // chamado depois de gravar, com o tipo e o ticker gravados
  readonly aoRegistrar: (registrada: TransacaoRegistrada) => void
}

function camposIniciais(modo: ModoDoFormulario): CamposDaTransacao {
  if (modo.tipo === 'edicao') return camposDaTransacao(modo.transacao)
  return {
    tipo: 'COMPRA',
    ticker: normalizarTicker(modo.tickerInicial),
    informarPor: 'quantidade',
    quantidade: '',
    valorTotal: '',
    precoUnitario: '',
    taxa: '',
    data: paraOCampoDeData(new Date()),
    corretora: '',
  }
}

function naoEncontrado(erro: unknown): boolean {
  return erro instanceof ErroDaApi && erro.status === 404
}

// A posição de hoje no ativo, para a prévia e para conferir o saldo da venda.
// Sem nenhuma transação do ativo (404), a posição é vazia; nula enquanto não se
// sabe
function posicaoAtual(detalhe: DetalheDoAtivo | undefined, erro: unknown): PosicaoAtual | null {
  if (detalhe !== undefined) {
    return {
      posicao: posicaoDe(detalhe.saldo ?? '0', detalhe.custoTotal ?? '0'),
      ultimaTransacaoEm: detalhe.transacoes?.[0]?.data ?? null,
    }
  }
  if (naoEncontrado(erro)) return { posicao: SEM_POSICAO, ultimaTransacaoEm: null }
  return null
}

function textoDaCotacao(cotacao: CotacaoDoAtivo): string {
  const preco = cotacao.preco === undefined ? '' : formatarPreco(cotacao.preco, 'USD')
  const variacao =
    cotacao.variacao24hPercentual === undefined
      ? ''
      : ` · ${formatarPorcentagem(cotacao.variacao24hPercentual, { sinal: true })} em 24h`
  const anterior = cotacao.desatualizada === true ? ' · cotação anterior (Binance fora do ar)' : ''
  return `Cotação: ${preco}${variacao}${anterior}`
}

function textoDoBotao(edicao: boolean, tipo: TipoDaTransacao, enviando: boolean): string {
  if (edicao) return enviando ? 'Salvando…' : 'Salvar alteração'
  if (enviando) return 'Registrando…'
  return tipo === 'VENDA' ? 'Registrar venda' : 'Registrar compra'
}

function errosDoFormulario(erros: Partial<Record<CampoDaTransacao, string>>): FieldErrors<CamposDaTransacao> {
  return Object.fromEntries(
    Object.entries(erros).map(([campo, mensagem]) => [campo, { type: 'validate', message: mensagem }]),
  )
}

// O formulário da Nova transação (DESIGN.md, NovaTransacao.dc.html): tipo,
// ativo com a cotação, quantidade ou valor total, preço (preenchido com a
// cotação e editável), taxa, data e hora, corretora e a prévia. Os valores são
// em dólar (USDT), a moeda em que a transação é registrada. Na edição (2.9b),
// abre com os valores da transação, e o PUT substitui todos eles
export function FormularioDaTransacao({ modo, aoRegistrar }: Propriedades) {
  const clienteDeConsultas = useQueryClient()
  const idDaListaDeAtivos = useId()
  const edicao = modo.tipo === 'edicao' ? modo.transacao : null
  const idEditada = edicao?.id ?? null
  const [valoresIniciais] = useState(() => camposIniciais(modo))
  // sem mudar o campo, a data não vai para a API: na nova, vale a hora do
  // registro; na edição, a transação mantém a que tinha
  const dataInicial = valoresIniciais.data

  // o saldo de hoje no ativo, que a validação usa (o react-hook-form pega o
  // resolver novo a cada render)
  const [saldo, setSaldo] = useState<Decimal | null>(null)
  const resolver: Resolver<CamposDaTransacao> = (valores) => {
    const resultado = validarTransacao(valores, { agora: new Date(), dataInicial, saldo })
    return resultado.valida
      ? { values: valores, errors: {} }
      : { values: {}, errors: errosDoFormulario(resultado.erros) }
  }

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    getValues,
    control,
    formState: { errors, isSubmitting },
  } = useForm<CamposDaTransacao>({ defaultValues: valoresIniciais, resolver })
  const campos: CamposDaTransacao = { ...valoresIniciais, ...useWatch({ control }) }
  const { tipo, informarPor } = campos

  // o ativo, consultado só quando a pessoa para de digitar e ele é válido
  const tickerDigitado = normalizarTicker(campos.ticker)
  const tickerConsultado = useValorAtrasado(tickerDigitado, ATRASO_DO_TICKER_MS)
  const consultar = tickerValido(tickerConsultado) && tickerConsultado === tickerDigitado
  const cotacao = useObterCotacao(tickerConsultado, { query: { enabled: tickerValido(tickerConsultado) } })
  const detalhe = useObterAtivo(tickerConsultado, { query: { enabled: tickerValido(tickerConsultado) } })
  const resumo = useResumo()
  const tickersDaCarteira = [...(resumo.data?.ativos ?? []), ...(resumo.data?.encerrados ?? [])]
    .map((ativo) => ativo.ticker)
    .filter((ticker): ticker is string => ticker !== undefined)

  const atual = consultar ? posicaoAtual(detalhe.data, detalhe.error) : null
  // o saldo que uma venda pode usar: na edição, sem a transação editada
  const disponivel = atual === null ? null : saldoDisponivel(atual.posicao.saldo, detalhe.data?.transacoes, idEditada)
  const saldoAtual = disponivel?.saldo ?? null
  if (saldoAtual === null ? saldo !== null : saldo === null || !saldoAtual.equals(saldo)) {
    // ajuste do estado durante o render, como a documentação do React indica
    // para um valor derivado de outro (sem efeito e sem render a mais na tela)
    setSaldo(saldoAtual)
  }

  // O preço vem da cotação de cada ativo escolhido, até a pessoa mexer nele: o
  // preço digitado para um ativo (ou para o nome que vira o ticker dele, como
  // bitcoin → BTC) não é trocado pela cotação dele, nem apagado volta sozinho.
  // Escolher outro ativo, inclusive o primeiro depois de digitar o preço,
  // traz a cotação do novo
  // para qual ativo a pessoa digitou o preço (só lido no efeito e no evento).
  // Na edição, o preço registrado conta como digitado: a cotação de hoje não o
  // troca
  const precoDigitadoPara = useRef<string | null>(edicao === null ? null : valoresIniciais.ticker)
  const dadosDaCotacao = consultar ? cotacao.data : undefined
  useEffect(() => {
    if (dadosDaCotacao?.preco === undefined || dadosDaCotacao.ticker === undefined) return
    const pedido = getValues('ticker')
    if (dadosDaCotacao.ticker !== pedido) {
      // o nome vira o ticker, e o preço digitado para o nome passa a ser dele
      if (precoDigitadoPara.current === pedido) precoDigitadoPara.current = dadosDaCotacao.ticker
      setValue('ticker', dadosDaCotacao.ticker)
    }
    if (precoDigitadoPara.current !== dadosDaCotacao.ticker) {
      setValue('precoUnitario', paraOCampo(new Decimal(dadosDaCotacao.preco)))
    }
  }, [dadosDaCotacao, getValues, setValue])

  const cadastro = useCadastrarTransacao()
  const alteracao = useAlterarTransacao()
  const aoEnviar = handleSubmit(async (valores) => {
    const resultado = validarTransacao(valores, { agora: new Date(), dataInicial, saldo })
    if (!resultado.valida) return
    try {
      if (idEditada === null) await cadastro.mutateAsync({ data: resultado.dados })
      else await alteracao.mutateAsync({ id: idEditada, data: resultado.dados })
      // o resumo, os ativos, a evolução e as listas mudaram
      await clienteDeConsultas.invalidateQueries()
      aoRegistrar({ tipo: resultado.dados.tipo, ticker: resultado.dados.ticker })
    } catch (erro) {
      aplicarErrosDaApi(erro, setError, [
        'ticker',
        'tipo',
        campoDaQuantidade(valores.informarPor),
        'precoUnitario',
        'taxa',
        'data',
        'corretora',
      ])
    }
  })

  function mudarModo(novo: InformarPor) {
    if (novo === informarPor) return
    // o outro campo recebe o equivalente exato do que já foi digitado: trocar
    // de modo nunca muda a quantidade que será gravada
    const equivalente = equivalenteNoOutroModo(campos)
    if (equivalente?.valorTotal !== undefined) setValue('valorTotal', equivalente.valorTotal)
    if (equivalente?.quantidade !== undefined) setValue('quantidade', equivalente.quantidade)
    setValue('informarPor', novo)
  }

  function venderTudo() {
    if (saldo === null) return
    setValue('informarPor', 'quantidade')
    setValue('quantidade', paraOCampo(saldo), { shouldValidate: true })
  }

  const registroDoPreco = register('precoUnitario')
  const registroDoTicker = register('ticker', { setValueAs: (valor: string) => normalizarTicker(valor) })

  let dicaDoAtivo: string | undefined
  let erroDoAtivo = errors.ticker?.message
  if (consultar && erroDoAtivo === undefined) {
    if (cotacao.data !== undefined) dicaDoAtivo = textoDaCotacao(cotacao.data)
    else if (cotacao.isError) {
      if (cotacao.error instanceof ErroDaApi && cotacao.error.status === 400) erroDoAtivo = mensagemDoErro(cotacao.error)
      else dicaDoAtivo = 'Cotação indisponível agora. Digite o preço.'
    } else dicaDoAtivo = 'Buscando a cotação…'
  }

  const previa = consultar ? calcularPrevia(campos, { atual, dataInicial, edicao: edicao !== null }) : null
  const tickerDaTela = consultar ? tickerConsultado : tickerDigitado
  const campoDeQuantidade = campoDaQuantidade(informarPor)

  return (
    <form
      noValidate
      className={estilos.formulario}
      onSubmit={(evento) => {
        void aoEnviar(evento)
      }}
    >
      <ControleSegmentado
        rotulo="Tipo"
        opcoes={TIPOS}
        valor={tipo}
        aoMudar={(novo) => {
          setValue('tipo', novo)
        }}
        classe={estilos.tipos}
        classeDaOpcao={(valor) => (valor === 'COMPRA' ? estilos.compra : estilos.venda)}
      />

      <div>
        <CampoDeTexto
          rotulo="Ativo"
          list={idDaListaDeAtivos}
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          placeholder="BTC"
          dica={dicaDoAtivo}
          erro={erroDoAtivo}
          {...registroDoTicker}
          onChange={(evento) => {
            // o que aparece no campo é o que vai para a API: em maiúsculas
            const maiusculas = evento.target.value.toUpperCase()
            if (maiusculas !== evento.target.value) evento.target.value = maiusculas
            void registroDoTicker.onChange(evento)
          }}
        />
        <datalist id={idDaListaDeAtivos}>
          {tickersDaCarteira.map((ticker) => (
            <option key={ticker} value={ticker} />
          ))}
        </datalist>
        {disponivel?.saldo.greaterThan(0) ? (
          <p className={estilos.naCarteira}>
            <span>
              {disponivel.semAEditada ? 'Na carteira, sem esta transação: ' : 'Na carteira: '}
              <span className="numero">{formatarQuantidade(disponivel.saldo, CASAS_MAXIMAS)}</span> {tickerDaTela}
            </span>
            {tipo === 'VENDA' ? (
              <button type="button" className={estilos.acaoPequena} onClick={venderTudo}>
                Vender tudo
              </button>
            ) : null}
          </p>
        ) : null}
      </div>

      <div className={estilos.quantidade}>
        <ControleSegmentado
          rotulo="Informar por"
          opcoes={MODOS}
          valor={informarPor}
          aoMudar={mudarModo}
          variante="chips"
          classe={estilos.modos}
        />
        {campoDeQuantidade === 'quantidade' ? (
          <CampoDeTexto
            key="quantidade"
            rotulo={tickerDaTela === '' ? 'Quantidade' : `Quantidade de ${tickerDaTela}`}
            inputMode="decimal"
            autoComplete="off"
            numerico
            erro={errors.quantidade?.message}
            {...register('quantidade')}
          />
        ) : (
          <CampoDeTexto
            key="valorTotal"
            rotulo="Valor total (US$)"
            inputMode="decimal"
            autoComplete="off"
            numerico
            dica="A quantidade sai do valor ÷ preço, com até 18 casas."
            erro={errors.valorTotal?.message}
            {...register('valorTotal')}
          />
        )}
      </div>

      <div className={estilos.dupla}>
        <CampoDeTexto
          rotulo="Preço unitário (US$)"
          dica={avisoDoPreco(campos.precoUnitario, dadosDaCotacao?.preco) ?? undefined}
          inputMode="decimal"
          autoComplete="off"
          numerico
          erro={errors.precoUnitario?.message}
          {...registroDoPreco}
          onChange={(evento) => {
            precoDigitadoPara.current = normalizarTicker(getValues('ticker'))
            void registroDoPreco.onChange(evento)
          }}
        />
        <CampoDeTexto
          rotulo="Taxa (US$)"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          numerico
          erro={errors.taxa?.message}
          {...register('taxa')}
        />
      </div>

      <div className={classes(estilos.dupla, estilos.dataECorretora)}>
        <CampoDeTexto
          rotulo="Data e hora"
          type="datetime-local"
          numerico
          dica={
            campos.data !== dataInicial
              ? undefined
              : edicao === null
                ? 'Sem mudar, vale a hora do registro.'
                : 'Sem mudar, fica a data registrada.'
          }
          erro={errors.data?.message}
          {...register('data')}
        />
        <CampoDeTexto
          rotulo="Corretora"
          autoComplete="off"
          placeholder="Opcional"
          maxLength={60}
          erro={errors.corretora?.message}
          {...register('corretora')}
        />
      </div>

      <PreviaDaTransacao
        previa={previa}
        tipo={tipo}
        ticker={tickerDaTela}
        semPosicao={detalhe.isError ? 'falhou' : 'carregando'}
      />

      {errors.root?.servidor ? (
        <p className={estilos.erroGeral} role="alert">
          {errors.root.servidor.message}
        </p>
      ) : null}

      <button type="submit" className={classes(botoes.primario, estilos.enviar)} disabled={isSubmitting}>
        {textoDoBotao(edicao !== null, tipo, isSubmitting)}
      </button>
    </form>
  )
}
