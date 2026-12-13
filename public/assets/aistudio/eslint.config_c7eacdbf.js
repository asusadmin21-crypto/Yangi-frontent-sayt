import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'standalone-html-css-js/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
