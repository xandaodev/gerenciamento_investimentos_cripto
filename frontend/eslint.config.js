// ESLint do frontend (npm run lint, também no CI).
//
// typescript-eslint com regras que usam os tipos (strictTypeChecked), as regras
// dos hooks do React e as de acessibilidade do jsx-a11y (strict). O código gerado
// pelo Orval fica de fora: quem o confere é o próprio contrato.
import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig([
  globalIgnores(['dist', 'src/api/gerado', 'eslint.config.js']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      reactHooks.configs.flat['recommended-latest'],
      jsxA11y.flatConfigs.strict,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // números em template strings são comuns na formatação e não escondem bug
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      // nada de console.log esquecido; avisos e erros podem ficar
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
])
