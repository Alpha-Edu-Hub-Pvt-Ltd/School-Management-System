import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';

const config = [
  ...nextCoreWebVitals,
  {
    rules: {
      // Newly added React Compiler & strict navigation rules from eslint-config-next 16 / react-hooks 7:
      // keep core Hooks & dependency exhaustiveness strict without rewriting unrelated UI components.
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/immutability': 'off',
      'react-hooks/purity': 'off',
      'react-hooks/preserve-manual-memoization': 'off',
      '@next/next/no-location-assign-relative-destination': 'off',
    },
  },
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      'out/**',
      'build/**',
      'test-results/**',
      'playwright-report/**',
    ],
  },
];

export default config;
