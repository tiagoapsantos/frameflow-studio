import { build } from 'esbuild';
import { bundle } from '@remotion/bundler';
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
const out = path.resolve('dist-desktop');
await mkdir(out, {recursive:true});
await build({entryPoints:['src/projects/schema.ts'], bundle:true, platform:'node', format:'cjs', outfile:path.join(out,'schema.cjs')});
await bundle({entryPoint:path.resolve('src/remotion/index.tsx'), publicDir:path.resolve('public'), outDir:path.join(out,'remotion')});
console.log('Bundle Remotion desktop preparado.');
