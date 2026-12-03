// A sessão do usuário no navegador (etapa 2.6; o backend é o da 2.2, em
// ARCHITECTURE §6 "Sessão do frontend").
//
// - O token de acesso (10 minutos) fica só aqui, na memória da aba: nunca no
//   localStorage nem no sessionStorage, onde um script injetado o leria.
// - O token de renovação fica no cookie HttpOnly, que o JavaScript não lê. Ao
//   abrir o app, uma renovação recupera a sessão por ele.
// - Toda troca do cookie (entrar, renovar, sair) passa por uma trava entre abas
//   (Web Locks, decisão AB): o servidor trata duas renovações do mesmo cookie
//   como roubo e derruba a sessão, então duas abas nunca renovam juntas. Dentro
//   da aba, chamadas que precisam renovar ao mesmo tempo esperam uma renovação só.
// - Entrar e sair avisam as outras abas (BroadcastChannel), sem mandar token:
//   quem sai numa aba sai em todas, e quem entra numa aba entra nas outras.

import { enviarParaApi, ErroDaApi, type AutenticacaoDasChamadas, type RespostaDaApi } from '../api/cliente-http'
import { getAbrirSessaoUrl, getEncerrarSessaoUrl, getRenovarSessaoUrl } from '../api/gerado/criptovision'
import type { Credenciais, SessaoAberta } from '../api/gerado/modelos'

// Por que não há sessão: 'sem-sessao' ao abrir o app sem cookie válido,
// 'expirou' quando ela acabou durante o uso, 'saiu' depois do "Sair"
export type MotivoSemSessao = 'sem-sessao' | 'expirou' | 'saiu'

export type Sessao =
  // ao abrir o app, enquanto a renovação pelo cookie não responde
  | { readonly situacao: 'verificando' }
  | { readonly situacao: 'anonima'; readonly motivo: MotivoSemSessao }
  | { readonly situacao: 'autenticada'; readonly login: string }
  // a verificação falhou sem resposta da sessão (rede, servidor fora): não dá
  // para saber se há sessão, e o usuário pode tentar de novo
  | { readonly situacao: 'indisponivel'; readonly erro: unknown }

export interface GerenciadorDaSessao extends AutenticacaoDasChamadas {
  readonly sessao: () => Sessao
  readonly inscrever: (ouvinte: () => void) => () => void
  // recupera a sessão pelo cookie; chamar de novo não repete a renovação
  readonly iniciar: () => Promise<void>
  // depois de 'indisponivel': verifica de novo
  readonly tentarDeNovo: () => Promise<void>
  // login; os erros da API (401, 429, 400) vão para quem chamou
  readonly entrar: (credenciais: Credenciais) => Promise<void>
  // encerra a sessão no servidor e aqui; se o servidor não responder, a sessão
  // continua e o erro vai para quem chamou (senão o cookie seguiria valendo)
  readonly sair: () => Promise<void>
}

// Executa uma tarefa por vez, em todas as abas do app
export interface TravaDaSessao {
  executar<T>(tarefa: () => Promise<T>): Promise<T>
}

export type MensagemEntreAbas = { readonly tipo: 'entrou' } | { readonly tipo: 'saiu' }

export interface CanalEntreAbas {
  enviar(mensagem: MensagemEntreAbas): void
  aoReceber(ouvinte: (mensagem: unknown) => void): void
}

export interface DependenciasDaSessao {
  readonly trava?: TravaDaSessao
  readonly canal?: CanalEntreAbas | null
  // relógio em milissegundos (Date.now), trocado nos testes
  readonly agora?: () => number
  // prazo das chamadas da sessão, encurtado nos testes
  readonly prazoDasChamadasMs?: number
  // a sessão acabou ou mudou de conta: o cache das consultas é limpo, para nada
  // de uma conta aparecer para outra
  readonly aoTrocarDeConta?: () => void
}

const NOME_DA_TRAVA = 'criptovision.sessao'
const NOME_DO_CANAL = 'criptovision.sessao'

// Renova o token de acesso esta folga antes de ele vencer
export const FOLGA_DA_RENOVACAO_MS = 30_000

// Prazo das chamadas da sessão. Elas seguram a trava entre abas: sem prazo, uma
// API travada deixaria todas as abas esperando
export const PRAZO_DAS_CHAMADAS_DA_SESSAO_MS = 20_000

// Sem a Web Locks API (navegador antigo, contexto sem HTTPS), a trava vale só
// dentro da aba: uma tarefa começa depois que a anterior termina
export function travaDaAba(): TravaDaSessao {
  let fila: Promise<unknown> = Promise.resolve()
  return {
    executar<T>(tarefa: () => Promise<T>): Promise<T> {
      const vez = fila.then(tarefa)
      fila = vez.then(
        () => undefined,
        () => undefined,
      )
      return vez
    },
  }
}

function travaDoNavegador(): TravaDaSessao {
  const travas = (navigator as Partial<Navigator>).locks
  if (!travas) return travaDaAba()
  return {
    executar: <T>(tarefa: () => Promise<T>): Promise<T> => travas.request(NOME_DA_TRAVA, tarefa),
  }
}

function canalDoNavegador(): CanalEntreAbas | null {
  if (typeof BroadcastChannel === 'undefined') return null
  const canal = new BroadcastChannel(NOME_DO_CANAL)
  return {
    enviar: (mensagem) => {
      canal.postMessage(mensagem)
    },
    aoReceber: (ouvinte) => {
      canal.addEventListener('message', (evento: MessageEvent<unknown>) => {
        ouvinte(evento.data)
      })
    },
  }
}

function ehMensagem(dado: unknown): dado is MensagemEntreAbas {
  if (typeof dado !== 'object' || dado === null) return false
  const { tipo } = dado as { tipo?: unknown }
  return tipo === 'entrou' || tipo === 'saiu'
}

interface SessaoValida {
  readonly login: string
  readonly tokenAcesso: string
  readonly expiraEm: number
}

// A resposta da sessão sem um dos campos não abre sessão nenhuma
function validar(corpo: SessaoAberta | undefined): SessaoValida {
  const expiraEm = Date.parse(corpo?.expiraEm ?? '')
  if (!corpo?.login || !corpo.tokenAcesso || Number.isNaN(expiraEm)) {
    throw new Error('A API respondeu a sessão sem login, token ou validade.')
  }
  return { login: corpo.login, tokenAcesso: corpo.tokenAcesso, expiraEm }
}

interface Acesso {
  readonly token: string
  // quando renovar antes de mandar a próxima chamada (relógio desta máquina), ou
  // null para deixar a renovação só para o 401
  readonly renovarApos: number | null
}

export function criarGerenciadorDaSessao(dependencias: DependenciasDaSessao = {}): GerenciadorDaSessao {
  const trava = dependencias.trava ?? travaDoNavegador()
  const canal = dependencias.canal === undefined ? canalDoNavegador() : dependencias.canal
  const agora = dependencias.agora ?? Date.now
  const prazoDasChamadas = dependencias.prazoDasChamadasMs ?? PRAZO_DAS_CHAMADAS_DA_SESSAO_MS
  const comPrazo = (opcoes: RequestInit): RequestInit => ({ ...opcoes, signal: AbortSignal.timeout(prazoDasChamadas) })
  const aoTrocarDeConta = dependencias.aoTrocarDeConta ?? (() => undefined)

  let sessaoAtual: Sessao = { situacao: 'verificando' }
  let acesso: Acesso | null = null
  // muda a cada token novo ou sessão perdida: uma renovação que esperou a trava
  // e encontra outra geração não renova (alguém já resolveu)
  let geracao = 0
  let renovacao: Promise<string | null> | null = null
  let verificacao: Promise<void> | null = null
  // a conta cujos dados podem estar no cache das consultas, ou null depois de
  // limpo
  let loginDosDados: string | null = null
  const ouvintes = new Set<() => void>()

  function definir(nova: Sessao): void {
    sessaoAtual = nova
    for (const ouvinte of ouvintes) ouvinte()
  }

  function limparDados(): void {
    loginDosDados = null
    aoTrocarDeConta()
  }

  // O relógio desta máquina pode estar errado. A validade conta a partir da hora
  // do servidor (cabeçalho Date), e o prazo é marcado no relógio daqui. Uma
  // validade estranha deixa a renovação só para o 401, sem renovar em laço
  function guardar({ login, tokenAcesso, expiraEm }: SessaoValida, cabecalhos: Headers): void {
    // o cookie pode voltar de outra conta (outra aba entrou nela e o aviso ainda
    // não chegou): o cache da anterior sai antes de a nova aparecer
    if (loginDosDados !== null && loginDosDados !== login) limparDados()
    const recebidoEm = agora()
    const horaDoServidor = Date.parse(cabecalhos.get('Date') ?? '')
    const validade = expiraEm - (Number.isNaN(horaDoServidor) ? recebidoEm : horaDoServidor)
    const renovarApos = validade > 2 * FOLGA_DA_RENOVACAO_MS ? recebidoEm + validade - FOLGA_DA_RENOVACAO_MS : null
    acesso = { token: tokenAcesso, renovarApos }
    loginDosDados = login
    geracao += 1
    definir({ situacao: 'autenticada', login })
  }

  function perder(motivo: MotivoSemSessao): void {
    acesso = null
    geracao += 1
    definir({ situacao: 'anonima', motivo })
    limparDados()
  }

  async function pedirRenovacao(geracaoDoPedido: number): Promise<string | null> {
    if (geracao !== geracaoDoPedido) return acesso?.token ?? null
    let resposta: RespostaDaApi<SessaoAberta>
    try {
      resposta = await enviarParaApi<SessaoAberta>(getRenovarSessaoUrl(), comPrazo({ method: 'POST' }))
    } catch (erro) {
      if (!(erro instanceof ErroDaApi) || erro.status !== 401) throw erro
      // sem cookie, cookie vencido, revogado ou reusado: a sessão acabou
      perder(sessaoAtual.situacao === 'autenticada' ? 'expirou' : 'sem-sessao')
      return null
    }
    guardar(validar(resposta.corpo), resposta.cabecalhos)
    return acesso?.token ?? null
  }

  function renovar(): Promise<string | null> {
    if (renovacao === null) {
      const geracaoDoPedido = geracao
      renovacao = trava.executar(() => pedirRenovacao(geracaoDoPedido)).finally(() => {
        renovacao = null
      })
    }
    return renovacao
  }

  async function verificar(): Promise<void> {
    try {
      await renovar()
    } catch (erro) {
      definir({ situacao: 'indisponivel', erro })
    }
  }

  function iniciar(): Promise<void> {
    verificacao ??= verificar()
    return verificacao
  }

  function tentarDeNovo(): Promise<void> {
    definir({ situacao: 'verificando' })
    verificacao = verificar()
    return verificacao
  }

  async function entrar({ login, senha }: Credenciais): Promise<void> {
    await trava.executar(async () => {
      const resposta = await enviarParaApi<SessaoAberta>(
        getAbrirSessaoUrl(),
        comPrazo({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ login, senha }),
        }),
      )
      const sessao = validar(resposta.corpo)
      // nada do cache de antes (de outra conta, talvez) aparece para esta
      limparDados()
      guardar(sessao, resposta.cabecalhos)
    })
    canal?.enviar({ tipo: 'entrou' })
  }

  async function sair(): Promise<void> {
    await trava.executar(() => enviarParaApi<undefined>(getEncerrarSessaoUrl(), comPrazo({ method: 'POST' })))
    perder('saiu')
    canal?.enviar({ tipo: 'saiu' })
  }

  async function tokenParaEnviar(): Promise<string | null> {
    // a chamada espera a verificação da sessão ao abrir o app
    if (sessaoAtual.situacao === 'verificando') await iniciar()
    const atual = acesso
    if (atual === null) return null
    if (atual.renovarApos === null || agora() < atual.renovarApos) return atual.token
    try {
      return await renovar()
    } catch {
      // sem resposta da renovação: o token atual ainda vale pela folga
      return acesso?.token ?? null
    }
  }

  function tokenRecusado(tokenEnviado: string | null): Promise<string | null> {
    // outra chamada já renovou: basta repetir com o token novo
    if (acesso !== null && acesso.token !== tokenEnviado) return Promise.resolve(acesso.token)
    if (sessaoAtual.situacao !== 'autenticada') return Promise.resolve(null)
    return renovar()
  }

  canal?.aoReceber((mensagem) => {
    if (!ehMensagem(mensagem)) return
    if (mensagem.tipo === 'saiu') {
      if (sessaoAtual.situacao === 'autenticada') perder('saiu')
      return
    }
    // outra aba entrou, talvez noutra conta: esta larga o que tinha e pega a
    // sessão nova pelo cookie. A geração não muda: uma renovação já na fila
    // precisa acontecer, e não desistir achando que alguém já renovou
    acesso = null
    limparDados()
    void tentarDeNovo()
  })

  return {
    sessao: () => sessaoAtual,
    inscrever: (ouvinte) => {
      ouvintes.add(ouvinte)
      return () => {
        ouvintes.delete(ouvinte)
      }
    },
    iniciar,
    tentarDeNovo,
    entrar,
    sair,
    tokenParaEnviar,
    tokenRecusado,
  }
}
