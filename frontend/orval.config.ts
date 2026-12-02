import { defineConfig } from 'orval'

// Gera o cliente do /api/v1 a partir do contrato versionado (decisões L e AL).
// O contrato vem do backend (ContratoOpenApiV1Test); depois de atualizá-lo, rode
// `npm run gerar:api` e versione o resultado. O CI falha se o gerado estiver velho.
const contrato = '../contratos/openapi-v1.json'

export default defineConfig({
  criptovision: {
    input: { target: contrato },
    output: {
      mode: 'split',
      target: 'src/api/gerado/criptovision.ts',
      schemas: 'src/api/gerado/modelos',
      client: 'react-query',
      httpClient: 'fetch',
      clean: true,
      override: {
        // as funções devolvem só o corpo; um status de erro vira exceção no mutator
        fetch: { includeHttpResponseReturnType: false },
        mutator: {
          path: 'src/api/cliente-http.ts',
          name: 'clienteHttp',
        },
      },
    },
  },
  criptovisionZod: {
    input: { target: contrato },
    output: {
      mode: 'single',
      target: 'src/api/gerado/zod/criptovision.zod.ts',
      client: 'zod',
      clean: true,
    },
  },
})
