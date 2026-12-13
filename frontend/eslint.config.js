import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';

const jsxVariableUsage = {
  rules: {
    'mark-jsx-components-used': {
      create(context) {
        return {
          JSXOpeningElement(node) {
            if (node.name.type === 'JSXIdentifier' && /^[A-Z]/.test(node.name.name)) {
              context.sourceCode.markVariableAsUsed(node.name.name, node);
            }
          },
        };
      },
    },
  },
};

export default [
  { ignores: ['dist/**'] },
  js.configs.recommended,
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
      local: jsxVariableUsage,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'local/mark-jsx-components-used': 'error',
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
    },
  },
];
