import { createKnipConfig } from '@ankhorage/devtools/knip';

export default createKnipConfig({
  entry: [
    'src/index.ts',
    'src/capabilities/index.ts',
    'src/expo/index.ts',
    'src/server/index.ts',
    'src/web/index.ts',
    'eslint.config.mjs',
    '.prettierrc.js',
    'paradox.config.json',
  ],
});
