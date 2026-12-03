import { describe, expect, it, vi } from 'vitest'

import { clienteHttp, ErroDaApi, usarAutenticacao } from '../api/cliente-http'
import { respostaJson } from '../testes/renderizar'
import {
  criarGerenciadorDaSessao,
  travaDaAba,
  type CanalEntreAbas,
  type DependenciasDaSessao,
  type GerenciadorDaSessao,
  type MensagemEntreAbas,
} from './gerenciador'

const RENOVACAO = '/api/v1/sessao/renovacao'
const LOGIN = '/api/v1/sessao'
const ENCERRAMENTO = '/api/v1/sessao/encerramento'
const TOTAIS = '/api/v1/carteira/totais'

// a hora do servidor (cabeçalho Date) e a validade de 10 minutos do token
const HORA_DO_SERVIDOR = Date.parse('2026-12-03T12:00:00Z')
const DEZ_MINUTOS = 10 * 60_000

function sessaoAberta(token: string, { login = 'ana.souza', validade = DEZ_MINUTOS } = {}): Response {
  return respostaJson(
    { login, tokenAcesso: token, expiraEm: new Date(HORA_DO_SERVIDOR + validade).toISOString() },
    200,
    { Date: new Date(HORA_DO_SERVIDOR).toUTCString() },
  )
}

const semSessao = () =>
  respostaJson({ status: 401, title: 'Sessão inválida', detail: 'A sessão expirou ou foi encerrada. Entre de novo.' }, 401)

const tokenRecusado = () => respostaJson({ status: 401, detail: 'Token inválido.' }, 401)

type Responder = (opcoes?: RequestInit) => Response | Promise<Response>

interface Chamada {
  readonly caminho: string
  readonly metodo: string
  readonly cabecalhos: Headers
  readonly corpo: unknown
  readonly credenciais: RequestCredentials | undefined
  readonly sinal: AbortSignal | null | undefined
}

// Um servidor falso: cada caminho responde na ordem da fila; uma chamada sem
// resposta na fila falha o teste
function servidorFalso() {
  const filas = new Map<string, Responder[]>()
  const chamadas: Chamada[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (entrada: RequestInfo | URL, opcoes?: RequestInit) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
      const caminho = new URL(url, 'http://localhost').pathname
      chamadas.push({
        caminho,
        metodo: opcoes?.method ?? 'GET',
        cabecalhos: new Headers(opcoes?.headers),
        corpo: opcoes?.body,
        credenciais: opcoes?.credentials,
        sinal: opcoes?.signal,
      })
      const proxima = filas.get(caminho)?.shift()
      if (!proxima) throw new Error(`Chamada inesperada à API: ${caminho}`)
      return proxima(opcoes)
    }),
  )
  return {
    responder(caminho: string, ...respostas: Responder[]) {
      filas.set(caminho, [...(filas.get(caminho) ?? []), ...respostas])
    },
    chamadasPara: (caminho: string) => chamadas.filter((chamada) => chamada.caminho === caminho),
  }
}

// Duas "abas" ligadas, como dois BroadcastChannel com o mesmo nome: a mensagem
// chega à outra aba depois, nunca à própria
function canaisLigados(): [CanalEntreAbas, CanalEntreAbas] {
  const ouvintes: [((mensagem: unknown) => void)[], ((mensagem: unknown) => void)[]] = [[], []]
  const canal = (aba: 0 | 1): CanalEntreAbas => ({
    enviar: (mensagem: MensagemEntreAbas) => {
      const outra = ouvintes[aba === 0 ? 1 : 0]
      setTimeout(() => {
        for (const ouvinte of outra) ouvinte(structuredClone(mensagem))
      }, 0)
    },
    aoReceber: (ouvinte) => {
      ouvintes[aba].push(ouvinte)
    },
  })
  return [canal(0), canal(1)]
}

function criar(dependencias: DependenciasDaSessao = {}) {
  const aoTrocarDeConta = vi.fn()
  const gerenciador = criarGerenciadorDaSessao({ canal: null, aoTrocarDeConta, ...dependencias })
  return { gerenciador, aoTrocarDeConta }
}

// Cria o gerenciador já autenticado com o token t1, ligado ao clienteHttp
async function autenticado(servidor: ReturnType<typeof servidorFalso>, dependencias: DependenciasDaSessao = {}) {
  servidor.responder(RENOVACAO, () => sessaoAberta('t1'))
  const criado = criar(dependencias)
  usarAutenticacao(criado.gerenciador)
  await criado.gerenciador.iniciar()
  expect(criado.gerenciador.sessao()).toEqual({ situacao: 'autenticada', login: 'ana.souza' })
  return criado
}

function situacao(gerenciador: GerenciadorDaSessao) {
  return gerenciador.sessao()
}

describe('sessão ao abrir o app', () => {
  it('é recuperada pelo cookie, com a renovação protegida contra CSRF', async () => {
    const servidor = servidorFalso()
    servidor.responder(RENOVACAO, () => sessaoAberta('t1'))
    const { gerenciador } = criar()

    expect(situacao(gerenciador)).toEqual({ situacao: 'verificando' })
    await gerenciador.iniciar()

    expect(situacao(gerenciador)).toEqual({ situacao: 'autenticada', login: 'ana.souza' })
    const [renovacao] = servidor.chamadasPara(RENOVACAO)
    expect(renovacao?.metodo).toBe('POST')
    expect(renovacao?.cabecalhos.get('X-CriptoVision-Sessao')).toBe('1')
    expect(renovacao?.credenciais).toBe('same-origin')
    // a renovação usa só o cookie: nenhum token no cabeçalho
    expect(renovacao?.cabecalhos.has('Authorization')).toBe(false)
  })

  it('sem cookie válido, fica sem sessão', async () => {
    const servidor = servidorFalso()
    servidor.responder(RENOVACAO, semSessao)
    const { gerenciador } = criar()

    await gerenciador.iniciar()

    expect(situacao(gerenciador)).toEqual({ situacao: 'anonima', motivo: 'sem-sessao' })
  })

  it('sem resposta do servidor, fica indisponível, e tentar de novo verifica outra vez', async () => {
    const servidor = servidorFalso()
    servidor.responder(
      RENOVACAO,
      () => Promise.reject(new TypeError('Failed to fetch')),
      () => sessaoAberta('t1'),
    )
    const { gerenciador } = criar()

    await gerenciador.iniciar()
    const indisponivel = situacao(gerenciador)
    expect(indisponivel.situacao).toBe('indisponivel')
    expect(indisponivel.situacao === 'indisponivel' && indisponivel.erro).toBeInstanceOf(TypeError)

    await gerenciador.tentarDeNovo()
    expect(situacao(gerenciador)).toEqual({ situacao: 'autenticada', login: 'ana.souza' })
  })

  it('uma renovação sem resposta é cortada pelo prazo e solta a trava entre abas', async () => {
    const servidor = servidorFalso()
    // o servidor não responde: a chamada só termina quando o prazo a cancela
    const semResposta: Responder = (opcoes) =>
      new Promise((_, rejeitar) => {
        const sinal = opcoes?.signal
        sinal?.addEventListener('abort', () => {
          rejeitar(sinal.reason as DOMException)
        })
      })
    servidor.responder(RENOVACAO, semResposta, () => sessaoAberta('t1'))
    const { gerenciador } = criar({ trava: travaDaAba(), prazoDasChamadasMs: 20 })

    await gerenciador.iniciar()

    const indisponivel = situacao(gerenciador)
    expect(indisponivel.situacao === 'indisponivel' && indisponivel.erro).toMatchObject({ name: 'TimeoutError' })
    // a trava foi solta: a próxima tentativa renova
    await gerenciador.tentarDeNovo()
    expect(situacao(gerenciador)).toEqual({ situacao: 'autenticada', login: 'ana.souza' })
  })

  it('iniciar de novo não repete a renovação (o StrictMode monta duas vezes)', async () => {
    const servidor = servidorFalso()
    servidor.responder(RENOVACAO, () => sessaoAberta('t1'))
    const { gerenciador } = criar()

    await Promise.all([gerenciador.iniciar(), gerenciador.iniciar()])
    await gerenciador.iniciar()

    expect(servidor.chamadasPara(RENOVACAO)).toHaveLength(1)
  })

  it('uma resposta sem token não abre sessão', async () => {
    const servidor = servidorFalso()
    servidor.responder(RENOVACAO, () => respostaJson({ login: 'ana.souza', expiraEm: '2026-12-03T12:10:00Z' }))
    const { gerenciador } = criar()

    await gerenciador.iniciar()

    expect(situacao(gerenciador).situacao).toBe('indisponivel')
  })

  it('as chamadas feitas durante a verificação esperam por ela e levam o token', async () => {
    const servidor = servidorFalso()
    servidor.responder(RENOVACAO, () => sessaoAberta('t1'))
    servidor.responder(TOTAIS, () => respostaJson({ moeda: 'USDT' }))
    const { gerenciador } = criar()
    usarAutenticacao(gerenciador)

    await clienteHttp(TOTAIS)

    expect(servidor.chamadasPara(TOTAIS)[0]?.cabecalhos.get('Authorization')).toBe('Bearer t1')
  })
})

describe('entrar e sair', () => {
  it('entrar abre a sessão, limpa o cache e avisa as outras abas', async () => {
    const servidor = servidorFalso()
    servidor.responder(RENOVACAO, semSessao)
    servidor.responder(LOGIN, () => sessaoAberta('t1'))
    const enviar = vi.fn()
    const { gerenciador, aoTrocarDeConta } = criar({ canal: { enviar, aoReceber: vi.fn() } })
    await gerenciador.iniciar()
    aoTrocarDeConta.mockClear()

    await gerenciador.entrar({ login: 'ana.souza', senha: 'senha-forte-1' })

    expect(situacao(gerenciador)).toEqual({ situacao: 'autenticada', login: 'ana.souza' })
    const [login] = servidor.chamadasPara(LOGIN)
    expect(login?.metodo).toBe('POST')
    expect(JSON.parse(String(login?.corpo))).toEqual({ login: 'ana.souza', senha: 'senha-forte-1' })
    expect(login?.cabecalhos.get('Content-Type')).toBe('application/json')
    // com prazo: uma API travada não segura a trava entre abas
    expect(login?.sinal).toBeInstanceOf(AbortSignal)
    expect(aoTrocarDeConta).toHaveBeenCalledOnce()
    expect(enviar).toHaveBeenCalledWith({ tipo: 'entrou' })
  })

  it('senha errada vai para quem chamou, sem mudar a sessão', async () => {
    const servidor = servidorFalso()
    servidor.responder(RENOVACAO, semSessao)
    servidor.responder(LOGIN, () => respostaJson({ status: 401, detail: 'Login ou senha inválidos.' }, 401))
    const { gerenciador } = criar()
    await gerenciador.iniciar()

    await expect(gerenciador.entrar({ login: 'ana.souza', senha: 'errada' })).rejects.toMatchObject({
      status: 401,
      message: 'Login ou senha inválidos.',
    })
    expect(situacao(gerenciador)).toEqual({ situacao: 'anonima', motivo: 'sem-sessao' })
  })

  it('sair encerra no servidor, esquece o token, limpa o cache e avisa as outras abas', async () => {
    const servidor = servidorFalso()
    const enviar = vi.fn()
    const { gerenciador, aoTrocarDeConta } = await autenticado(servidor, { canal: { enviar, aoReceber: vi.fn() } })
    servidor.responder(ENCERRAMENTO, () => new Response(null, { status: 204 }))
    servidor.responder(TOTAIS, tokenRecusado)

    await gerenciador.sair()

    expect(situacao(gerenciador)).toEqual({ situacao: 'anonima', motivo: 'saiu' })
    const [encerramento] = servidor.chamadasPara(ENCERRAMENTO)
    expect(encerramento?.metodo).toBe('POST')
    expect(encerramento?.cabecalhos.get('X-CriptoVision-Sessao')).toBe('1')
    expect(encerramento?.sinal).toBeInstanceOf(AbortSignal)
    expect(aoTrocarDeConta).toHaveBeenCalledOnce()
    expect(enviar).toHaveBeenCalledWith({ tipo: 'saiu' })

    // depois de sair, nenhuma chamada leva o token antigo nem tenta renovar
    await expect(clienteHttp(TOTAIS)).rejects.toMatchObject({ status: 401 })
    expect(servidor.chamadasPara(TOTAIS)[0]?.cabecalhos.has('Authorization')).toBe(false)
    expect(servidor.chamadasPara(RENOVACAO)).toHaveLength(1)
  })

  it('sem a confirmação do servidor, sair falha e a sessão continua', async () => {
    const servidor = servidorFalso()
    const { gerenciador, aoTrocarDeConta } = await autenticado(servidor)
    servidor.responder(ENCERRAMENTO, () => Promise.reject(new TypeError('Failed to fetch')))

    await expect(gerenciador.sair()).rejects.toBeInstanceOf(TypeError)

    expect(situacao(gerenciador)).toEqual({ situacao: 'autenticada', login: 'ana.souza' })
    expect(aoTrocarDeConta).not.toHaveBeenCalled()
  })
})

describe('token nas chamadas', () => {
  it('vai só nas rotas privadas; o cadastro e a sessão vão sem ele', async () => {
    const servidor = servidorFalso()
    await autenticado(servidor)
    servidor.responder(TOTAIS, () => respostaJson({ moeda: 'USDT' }))
    servidor.responder('/api/v1/contas', () => respostaJson({ login: 'bruno' }, 201))

    await clienteHttp(TOTAIS)
    await clienteHttp('/api/v1/contas', { method: 'POST', body: '{}' })

    expect(servidor.chamadasPara(TOTAIS)[0]?.cabecalhos.get('Authorization')).toBe('Bearer t1')
    expect(servidor.chamadasPara('/api/v1/contas')[0]?.cabecalhos.has('Authorization')).toBe(false)
  })

  it('só o cadastro é público: uma rota de conta abaixo dele leva o token', async () => {
    // a 3.2 traz a conta e a senha no v1; uma rota como esta não pode sair sem token
    const servidor = servidorFalso()
    await autenticado(servidor)
    servidor.responder('/api/v1/contas/senha', () => new Response(null, { status: 204 }))

    await clienteHttp('/api/v1/contas/senha', { method: 'PUT', body: '{}' })

    expect(servidor.chamadasPara('/api/v1/contas/senha')[0]?.cabecalhos.get('Authorization')).toBe('Bearer t1')
  })

  it('nunca vai para outra origem', async () => {
    const servidor = servidorFalso()
    await autenticado(servidor)
    servidor.responder('/coleta', () => respostaJson({}))

    await clienteHttp('https://outro-site.example/coleta')

    expect(servidor.chamadasPara('/coleta')[0]?.cabecalhos.has('Authorization')).toBe(false)
  })

  it('um 401 renova uma vez e repete a chamada com o token novo', async () => {
    const servidor = servidorFalso()
    await autenticado(servidor)
    servidor.responder(TOTAIS, tokenRecusado, () => respostaJson({ moeda: 'USDT' }))
    servidor.responder(RENOVACAO, () => sessaoAberta('t2'))

    await expect(clienteHttp(TOTAIS)).resolves.toEqual({ moeda: 'USDT' })

    const [primeira, repetida] = servidor.chamadasPara(TOTAIS)
    expect(primeira?.cabecalhos.get('Authorization')).toBe('Bearer t1')
    expect(repetida?.cabecalhos.get('Authorization')).toBe('Bearer t2')
    expect(servidor.chamadasPara(RENOVACAO)).toHaveLength(2)
  })

  it('um segundo 401 depois da renovação vai para quem chamou, sem laço', async () => {
    const servidor = servidorFalso()
    await autenticado(servidor)
    servidor.responder(TOTAIS, tokenRecusado, tokenRecusado)
    servidor.responder(RENOVACAO, () => sessaoAberta('t2'))

    await expect(clienteHttp(TOTAIS)).rejects.toMatchObject({ status: 401 })

    expect(servidor.chamadasPara(TOTAIS)).toHaveLength(2)
    expect(servidor.chamadasPara(RENOVACAO)).toHaveLength(2)
  })

  it('várias chamadas recusadas juntas fazem uma renovação só', async () => {
    const servidor = servidorFalso()
    await autenticado(servidor)
    servidor.responder(TOTAIS, tokenRecusado, tokenRecusado, tokenRecusado)
    servidor.responder(
      TOTAIS,
      () => respostaJson({ n: 1 }),
      () => respostaJson({ n: 2 }),
      () => respostaJson({ n: 3 }),
    )
    servidor.responder(RENOVACAO, () => sessaoAberta('t2'))

    await Promise.all([clienteHttp(TOTAIS), clienteHttp(TOTAIS), clienteHttp(TOTAIS)])

    expect(servidor.chamadasPara(RENOVACAO)).toHaveLength(2)
    expect(servidor.chamadasPara(TOTAIS).slice(3).map((chamada) => chamada.cabecalhos.get('Authorization'))).toEqual([
      'Bearer t2',
      'Bearer t2',
      'Bearer t2',
    ])
  })

  it('a recusa de um token que já foi trocado não renova de novo', async () => {
    const servidor = servidorFalso()
    const { gerenciador } = await autenticado(servidor)
    servidor.responder(RENOVACAO, () => sessaoAberta('t2'))

    await expect(gerenciador.tokenRecusado('t1')).resolves.toBe('t2')
    // uma resposta atrasada, ainda com o t1: o t2 já existe
    await expect(gerenciador.tokenRecusado('t1')).resolves.toBe('t2')

    expect(servidor.chamadasPara(RENOVACAO)).toHaveLength(2)
  })

  it('se a renovação é recusada, a sessão expira, o cache é limpo e o 401 vai para quem chamou', async () => {
    const servidor = servidorFalso()
    const { gerenciador, aoTrocarDeConta } = await autenticado(servidor)
    servidor.responder(TOTAIS, tokenRecusado)
    servidor.responder(RENOVACAO, semSessao)

    const erro: unknown = await clienteHttp(TOTAIS).catch((falha: unknown) => falha)

    expect(erro).toBeInstanceOf(ErroDaApi)
    expect(erro).toMatchObject({ status: 401 })
    expect(situacao(gerenciador)).toEqual({ situacao: 'anonima', motivo: 'expirou' })
    expect(aoTrocarDeConta).toHaveBeenCalledOnce()
  })

  it('se a renovação fica sem resposta, o erro dela vai para quem chamou e a sessão continua', async () => {
    const servidor = servidorFalso()
    const { gerenciador } = await autenticado(servidor)
    servidor.responder(TOTAIS, tokenRecusado)
    servidor.responder(RENOVACAO, () => respostaJson({ status: 429, detail: 'Muitas tentativas.' }, 429, { 'Retry-After': '30' }))

    await expect(clienteHttp(TOTAIS)).rejects.toMatchObject({ status: 429, segundosParaTentarDeNovo: 30 })
    expect(situacao(gerenciador).situacao).toBe('autenticada')
  })
})

describe('renovação antes de vencer', () => {
  it('renova antes da chamada quando falta menos que a folga, mesmo com o relógio daqui errado', async () => {
    // esta máquina está 1 hora adiantada: a validade conta pela hora do servidor
    let agora = HORA_DO_SERVIDOR + 3_600_000
    const servidor = servidorFalso()
    await autenticado(servidor, { agora: () => agora })
    servidor.responder(TOTAIS, () => respostaJson({ n: 1 }), () => respostaJson({ n: 2 }))
    servidor.responder(RENOVACAO, () => sessaoAberta('t2'))

    agora += DEZ_MINUTOS - 31_000
    await clienteHttp(TOTAIS)
    agora += 2_000
    await clienteHttp(TOTAIS)

    expect(servidor.chamadasPara(TOTAIS).map((chamada) => chamada.cabecalhos.get('Authorization'))).toEqual([
      'Bearer t1',
      'Bearer t2',
    ])
  })

  it('uma validade estranha deixa a renovação para o 401, sem renovar a cada chamada', async () => {
    const servidor = servidorFalso()
    // o token "vence" antes da hora do servidor: algo está errado na resposta
    servidor.responder(RENOVACAO, () => sessaoAberta('t1', { validade: -60_000 }))
    const { gerenciador } = criar()
    usarAutenticacao(gerenciador)
    await gerenciador.iniciar()
    servidor.responder(TOTAIS, () => respostaJson({ n: 1 }), () => respostaJson({ n: 2 }))

    await clienteHttp(TOTAIS)
    await clienteHttp(TOTAIS)

    expect(servidor.chamadasPara(RENOVACAO)).toHaveLength(1)
  })

  it('sem resposta da renovação antecipada, a chamada segue com o token atual', async () => {
    let agora = HORA_DO_SERVIDOR
    const servidor = servidorFalso()
    await autenticado(servidor, { agora: () => agora })
    servidor.responder(RENOVACAO, () => Promise.reject(new TypeError('Failed to fetch')))
    servidor.responder(TOTAIS, () => respostaJson({ n: 1 }))

    agora += DEZ_MINUTOS - 10_000
    await clienteHttp(TOTAIS)

    expect(servidor.chamadasPara(TOTAIS)[0]?.cabecalhos.get('Authorization')).toBe('Bearer t1')
  })
})

describe('várias abas', () => {
  it('duas abas abertas juntas nunca renovam ao mesmo tempo (decisão AB)', async () => {
    const servidor = servidorFalso()
    let emAndamento = 0
    let maximo = 0
    const renovarDevagar = (token: string) => async () => {
      emAndamento += 1
      maximo = Math.max(maximo, emAndamento)
      await new Promise((fim) => setTimeout(fim, 5))
      emAndamento -= 1
      return sessaoAberta(token)
    }
    servidor.responder(RENOVACAO, renovarDevagar('t1'), renovarDevagar('t2'))
    // a mesma trava nas duas abas, como a Web Locks API do navegador
    const trava = travaDaAba()
    const aba1 = criar({ trava }).gerenciador
    const aba2 = criar({ trava }).gerenciador

    await Promise.all([aba1.iniciar(), aba2.iniciar()])

    expect(maximo).toBe(1)
    expect(situacao(aba1).situacao).toBe('autenticada')
    expect(situacao(aba2).situacao).toBe('autenticada')
  })

  it('a trava do navegador é a Web Locks API', async () => {
    const request = vi.fn((_nome: string, tarefa: () => Promise<unknown>) => tarefa())
    vi.stubGlobal('navigator', { locks: { request } })
    const servidor = servidorFalso()
    servidor.responder(RENOVACAO, () => sessaoAberta('t1'))

    await criarGerenciadorDaSessao({ canal: null }).iniciar()

    expect(request).toHaveBeenCalledWith('criptovision.sessao', expect.any(Function))
  })

  it('sair numa aba encerra a sessão nas outras', async () => {
    const servidor = servidorFalso()
    const [canal1, canal2] = canaisLigados()
    servidor.responder(RENOVACAO, () => sessaoAberta('t1'), () => sessaoAberta('t2'))
    const aba1 = criar({ canal: canal1 })
    const aba2 = criar({ canal: canal2 })
    await aba1.gerenciador.iniciar()
    await aba2.gerenciador.iniciar()
    servidor.responder(ENCERRAMENTO, () => new Response(null, { status: 204 }))

    await aba1.gerenciador.sair()

    await vi.waitFor(() => {
      expect(situacao(aba2.gerenciador)).toEqual({ situacao: 'anonima', motivo: 'saiu' })
    })
    expect(aba2.aoTrocarDeConta).toHaveBeenCalledOnce()
  })

  it('entrar numa aba faz as outras pegarem a sessão nova pelo cookie', async () => {
    const servidor = servidorFalso()
    const [canal1, canal2] = canaisLigados()
    servidor.responder(RENOVACAO, semSessao, semSessao)
    const aba1 = criar({ canal: canal1 })
    const aba2 = criar({ canal: canal2 })
    await aba1.gerenciador.iniciar()
    await aba2.gerenciador.iniciar()
    servidor.responder(LOGIN, () => sessaoAberta('t1', { login: 'bruno' }))
    servidor.responder(RENOVACAO, () => sessaoAberta('t2', { login: 'bruno' }))

    await aba1.gerenciador.entrar({ login: 'bruno', senha: 'senha-forte-1' })

    await vi.waitFor(() => {
      expect(situacao(aba2.gerenciador)).toEqual({ situacao: 'autenticada', login: 'bruno' })
    })
  })

  it('uma aba com outra conta larga a sessão antiga e pega a nova', async () => {
    const servidor = servidorFalso()
    const [canal1, canal2] = canaisLigados()
    servidor.responder(RENOVACAO, semSessao, () => sessaoAberta('t-ana'))
    const aba1 = criar({ canal: canal1 })
    const aba2 = criar({ canal: canal2 })
    await aba1.gerenciador.iniciar()
    await aba2.gerenciador.iniciar()
    expect(situacao(aba2.gerenciador)).toEqual({ situacao: 'autenticada', login: 'ana.souza' })
    servidor.responder(LOGIN, () => sessaoAberta('t-bruno', { login: 'bruno' }))
    servidor.responder(RENOVACAO, () => sessaoAberta('t-bruno-2', { login: 'bruno' }))

    await aba1.gerenciador.entrar({ login: 'bruno', senha: 'senha-forte-1' })

    await vi.waitFor(() => {
      expect(situacao(aba2.gerenciador)).toEqual({ situacao: 'autenticada', login: 'bruno' })
    })
    // o cache da Ana foi limpo antes de a sessão do Bruno chegar
    expect(aba2.aoTrocarDeConta).toHaveBeenCalled()
  })

  it('a renovação que volta com outra conta limpa o cache antes, mesmo sem o aviso da outra aba', async () => {
    // outra aba entrou como Bruno, e o aviso dela ainda não chegou: o cookie
    // desta já é o da sessão do Bruno
    const servidor = servidorFalso()
    const situacoesAoLimpar: unknown[] = []
    const { gerenciador, aoTrocarDeConta } = await autenticado(servidor)
    aoTrocarDeConta.mockImplementation(() => {
      situacoesAoLimpar.push(situacao(gerenciador))
    })
    servidor.responder(TOTAIS, tokenRecusado, () => respostaJson({ moeda: 'USDT' }))
    servidor.responder(RENOVACAO, () => sessaoAberta('t-bruno', { login: 'bruno' }))

    await clienteHttp(TOTAIS)

    expect(situacao(gerenciador)).toEqual({ situacao: 'autenticada', login: 'bruno' })
    // limpo uma vez, ainda com a Ana na tela: nada dela aparece para o Bruno
    expect(situacoesAoLimpar).toEqual([{ situacao: 'autenticada', login: 'ana.souza' }])
  })

  it('a renovação da mesma conta não limpa o cache', async () => {
    const servidor = servidorFalso()
    const { aoTrocarDeConta } = await autenticado(servidor)
    servidor.responder(TOTAIS, tokenRecusado, () => respostaJson({ moeda: 'USDT' }))
    servidor.responder(RENOVACAO, () => sessaoAberta('t2'))

    await clienteHttp(TOTAIS)

    expect(aoTrocarDeConta).not.toHaveBeenCalled()
  })

  it('mensagens estranhas no canal são ignoradas', async () => {
    const servidor = servidorFalso()
    let entregar: (mensagem: unknown) => void = () => undefined
    const { gerenciador } = await autenticado(servidor, {
      canal: {
        enviar: vi.fn(),
        aoReceber: (ouvinte) => {
          entregar = ouvinte
        },
      },
    })

    for (const mensagem of [null, 'saiu', { tipo: 'outro' }, { tipo: 1 }]) entregar(mensagem)

    expect(situacao(gerenciador)).toEqual({ situacao: 'autenticada', login: 'ana.souza' })
  })
})
