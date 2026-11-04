import { bundle } from '@remotion/bundler';
import path from 'node:path';
const output = await bundle({ entryPoint: path.resolve('src/remotion/index.tsx'), publicDir: path.resolve('public'), outDir: path.resolve('.remotion-bundle') });
console.log(`Remotion bundle: ${output}`);
