import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist'] },
  js.configs.recommended,
  { languageOptions: { globals: { ...globals.browser } } },
  { files: ['test/**', 'e2e/**', '*.config.js'], languageOptions: { globals: { ...globals.node } } },
  // Pure code: no page, no network, so it runs anywhere.
  { files: ['src/core/**'], languageOptions: { globals: Object.fromEntries(Object.keys(globals.browser).map((k) => [k, 'off'])) } },
];
