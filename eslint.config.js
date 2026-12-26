import js from '@eslint/js';
import globals from 'globals';

export default [
  js.configs.recommended,
  {
    files: ['js/**/*.js', 'tests/browser/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['**/*.mjs', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
  },
  {
    rules: {
      'no-useless-assignment': 'off',
      // Builders and callbacks share signatures, so unused parameters are expected.
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      // Storage, audio and optional host features may be unavailable; those failures are ignored on purpose.
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
];
