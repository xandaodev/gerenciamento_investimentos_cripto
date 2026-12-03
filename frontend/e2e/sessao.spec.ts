// Teste ponta a ponta (decisão AH): o fluxo da sessão num Chromium de verdade,
// contra a stack inteira (imagens de produção, CSP do Caddy, MySQL real). Toda
// violação da CSP falha o teste.
import { expect, test, type BrowserContext, type Page } from '@playwright/test'

interface JanelaVigiada {
  registrarViolacaoDaCsp: (descricao: string) => Promise<void>
}

// O ouvinte do securitypolicyviolation entra pelo Playwright (fora do alcance da
// CSP) e manda cada violação para o teste na hora, antes de um recarregamento
// apagar a página. O console é a segunda rede: o Chromium também registra lá
async function vigiarCsp(contexto: BrowserContext, violacoes: string[]): Promise<void> {
  await contexto.exposeFunction('registrarViolacaoDaCsp', (descricao: string) => {
    violacoes.push(descricao)
  })
  await contexto.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (evento) => {
      const descricao = `${evento.effectiveDirective}: ${evento.blockedURI || 'inline'} em ${evento.sourceFile}:${String(evento.lineNumber)}`
      void (window as unknown as JanelaVigiada).registrarViolacaoDaCsp(descricao)
    })
  })
  contexto.on('console', (mensagem) => {
    if (/content.security.policy/i.test(mensagem.text())) violacoes.push(`console: ${mensagem.text()}`)
  })
}

const titulo = (pagina: Page, nome: string) => pagina.getByRole('heading', { level: 1, name: nome })

test('criar conta, entrar, recarregar, duas abas e sair, sem violar a CSP', async ({ browser }) => {
  const contexto = await browser.newContext()
  const violacoes: string[] = []
  const errosDaPagina: string[] = []
  await vigiarCsp(contexto, violacoes)
  contexto.on('weberror', (erro) => {
    errosDaPagina.push(erro.error().message)
  })
  const pagina = await contexto.newPage()
  const login = `e2e.${Date.now().toString(36)}`
  const senha = 'Senha-do-E2E-2026'

  await test.step('a vigilância da CSP funciona (um <style> injetado é recusado)', async () => {
    await pagina.goto('/entrar')
    await expect(titulo(pagina, 'Entrar')).toBeVisible()
    await pagina.evaluate(() => {
      const estilo = document.createElement('style')
      estilo.textContent = 'body { outline: 1px solid red }'
      document.head.append(estilo)
    })
    await expect.poll(() => violacoes.length).toBeGreaterThan(0)
    violacoes.length = 0
  })

  await test.step('sem sessão, o app leva ao /entrar', async () => {
    await pagina.goto('/')
    await expect(titulo(pagina, 'Entrar')).toBeVisible()
    await expect(pagina).toHaveURL(/\/entrar$/)
  })

  await test.step('criar conta abre a sessão e mostra a visão geral', async () => {
    await pagina.getByRole('link', { name: 'Criar conta' }).click()
    await expect(titulo(pagina, 'Criar conta')).toBeVisible()
    await pagina.getByLabel('Login').fill(login)
    await pagina.getByLabel('Senha', { exact: true }).fill(senha)
    await pagina.getByRole('button', { name: 'Criar conta' }).click()
    await expect(titulo(pagina, 'Visão geral')).toBeVisible()
  })

  await test.step('o token fica fora do alcance do JavaScript da página', async () => {
    const armazenado = await pagina.evaluate(() =>
      [localStorage, sessionStorage]
        .flatMap((armazenamento) => Object.keys(armazenamento).map((chave) => armazenamento.getItem(chave) ?? ''))
        .join('\n'),
    )
    // um JWT começa com "eyJ" ({"alg"... em base64url)
    expect(armazenado).not.toContain('eyJ')
    expect(await pagina.evaluate(() => document.cookie)).not.toContain('cv_refresh')
    const cookie = (await contexto.cookies()).find((atual) => atual.name === '__Secure-cv_refresh')
    expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Strict', path: '/api/v1/sessao' })
  })

  await test.step('recarregar recupera a sessão pelo cookie', async () => {
    await pagina.reload()
    await expect(titulo(pagina, 'Visão geral')).toBeVisible()
  })

  await test.step('duas abas abertas juntas mantêm a sessão (decisão AB)', async () => {
    // sem a trava entre abas, as duas renovariam o mesmo cookie, o servidor
    // veria um reuso e derrubaria a sessão inteira
    const outra = await contexto.newPage()
    await Promise.all([pagina.reload(), outra.goto('/ativos')])
    await expect(titulo(pagina, 'Visão geral')).toBeVisible()
    await expect(titulo(outra, 'Ativos')).toBeVisible()
    await outra.reload()
    await expect(titulo(outra, 'Ativos')).toBeVisible()
    await outra.close()
  })

  await test.step('sair encerra a sessão, e recarregar não a traz de volta', async () => {
    await pagina.getByRole('button', { name: 'Conta' }).click()
    await expect(pagina.getByText(`Conectado como ${login}`)).toBeVisible()
    await pagina.getByRole('button', { name: 'Sair' }).click()
    await expect(titulo(pagina, 'Entrar')).toBeVisible()
    await pagina.reload()
    await expect(titulo(pagina, 'Entrar')).toBeVisible()
  })

  await test.step('a senha errada mostra a mensagem do servidor', async () => {
    await pagina.getByLabel('Login').fill(login)
    await pagina.getByLabel('Senha', { exact: true }).fill('senha-errada-123')
    await pagina.getByRole('button', { name: 'Entrar' }).click()
    await expect(pagina.getByRole('alert')).toHaveText('Login ou senha inválidos.')
  })

  await test.step('entrar de novo (com o login em maiúsculas) leva à visão geral', async () => {
    await pagina.getByLabel('Login').fill(login.toUpperCase())
    await pagina.getByLabel('Senha', { exact: true }).fill(senha)
    await pagina.getByRole('button', { name: 'Entrar' }).click()
    await expect(titulo(pagina, 'Visão geral')).toBeVisible()
  })

  expect(violacoes, 'violações da CSP').toEqual([])
  expect(errosDaPagina, 'erros de JavaScript na página').toEqual([])
  await contexto.close()
})
