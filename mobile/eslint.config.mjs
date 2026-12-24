import expoConfig from 'eslint-config-expo/flat.js';

const sanitizedConfig = expoConfig.map((entry) => {
  const resolver = entry.settings?.['import/resolver'];
  if (!resolver || typeof resolver !== 'object') return entry;
  const { typescript: _ignored, ...restResolvers } = resolver;
  return {
    ...entry,
    settings: {
      ...entry.settings,
      'import/resolver': {
        node: { extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'] },
        ...restResolvers,
      },
    },
  };
});

export default [
  ...sanitizedConfig,
  {
    rules: {
      'import/no-unresolved': 'off',
    },
  },
  {
    ignores: ['dist/*', '.expo/*', 'android/*', 'ios/*', 'web-build/*'],
  },
];
