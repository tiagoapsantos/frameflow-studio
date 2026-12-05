// Valida um projeto FrameFlow (JSON v1) com o schema da app e confirma que as imagens existem.
//
// Uso (na raiz do repositório):
//   node scripts/validar-projeto.mjs <pasta> [projeto.json]
//
// Mostra um resumo para colar numa conversa, ou os erros encontrados.

import fs from 'node:fs';
import path from 'node:path';
import { parseProject } from '../src/projects/schema.ts';

const [dirArg, jsonArg] = process.argv.slice(2);
if (!dirArg) {
  console.error('Uso: node scripts/validar-projeto.mjs <pasta> [projeto.json]');
  process.exit(1);
}

const dir = path.resolve(dirArg);
let jsonPath = jsonArg ? path.resolve(dir, jsonArg) : null;
if (!jsonPath) {
  const found = fs.readdirSync(dir).filter((n) => n.toLowerCase().endsWith('.json'));
  if (found.length !== 1) {
    console.error(`Indica o JSON do projeto: a pasta tem ${found.length} ficheiros .json.`);
    process.exit(1);
  }
  jsonPath = path.join(dir, found[0]);
}

let project;
try {
  project = parseProject(JSON.parse(fs.readFileSync(jsonPath, 'utf8')));
} catch (e) {
  console.error(`ERRO em ${path.basename(jsonPath)}:\n${e.message}`);
  process.exit(1);
}

const assetsDir = path.join(dir, 'public', 'projects', project.id, 'assets');
const missing = Object.values(project.assets).filter((f) => !fs.existsSync(path.join(assetsDir, f)));
const c = project.composition;
console.log(`OK: ${project.name}`);
console.log(`${c.width} x ${c.height}, ${c.fps} FPS, ${c.durationInFrames} frames (${(c.durationInFrames / c.fps).toFixed(2)} s)`);
console.log(`${project.layers.length} camadas, ${Object.keys(project.assets).length} assets`);
if (missing.length) {
  console.error(`ERRO: faltam em ${assetsDir}:\n- ${missing.join('\n- ')}`);
  process.exit(1);
}
