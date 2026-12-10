// ESLint flat config — lints the ShopPulse code (Mazer's original vendor JS is left as-is)
import js from '@eslint/js'
import globals from 'globals'

export default [
  { ignores: ['dist/**', 'node_modules/**', 'src/assets/static/**', 'src/assets/js/*.js', 'mock/.runtime/**'] },
  js.configs.recommended,
  {
    files: ['src/assets/js/shoppulse/**/*.js', 'scripts/**/*.mjs', 'tests/**/*.mjs', 'eslint.config.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node }
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_|^e$', caughtErrors: 'none' }],
      'prefer-const': 'error',
      'no-var': 'error',
      eqeqeq: ['error', 'always'],
      'no-console': ['warn', { allow: ['warn', 'error'] }]
    }
  },
  {
    files: ['mock/**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } }
  },
  {
    files: ['scripts/**/*.mjs', 'mock/**/*.cjs'],
    rules: { 'no-console': 'off' }
  }
]
