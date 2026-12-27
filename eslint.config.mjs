import parser from '@typescript-eslint/parser';
import hooks from 'eslint-plugin-react-hooks';
import next from '@next/eslint-plugin-next';

export default [{
  files: ['src/**/*.{ts,tsx}', 'eslint.config.mjs'],
  languageOptions: { parser },
  plugins: { 'react-hooks': hooks, '@next/next': next },
  rules: {
    ...next.configs.recommended.rules,
    '@next/next/no-img-element': 'off',
    'react-hooks/rules-of-hooks': 'error',
    'react-hooks/exhaustive-deps': 'warn',
    'no-unreachable': 'error',
    'no-constant-condition': 'error',
  },
}];
