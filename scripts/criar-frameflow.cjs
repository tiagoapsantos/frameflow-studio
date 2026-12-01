// Cria um backup .frameflow v1 a partir de um projeto JSON e das suas imagens PNG,
// no mesmo formato que a interface exporta e importa (src/projects/backup.ts).
//
// Uso (na raiz do repositório):
//   node scripts/criar-frameflow.cjs <pasta> [projeto.json] [saida.frameflow] [--force]
//
// <pasta> tem a mesma organização que em render-projeto.cjs. Os assets que não estejam
// já no formato image-<uuid>.png recebem um id novo dentro do backup; os ficheiros da
// pasta não são alterados.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const force = args.includes('--force');
const [dirArg, jsonArg, outArg] = args.filter((a) => a !== '--force');

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!dirArg) fail('Uso: node scripts/criar-frameflow.cjs <pasta> [projeto.json] [saida.frameflow] [--force]');

const dir = path.resolve(dirArg);
let jsonPath;
if (jsonArg) {
  jsonPath = path.resolve(dir, jsonArg);
} else {
  const found = fs.readdirSync(dir).filter((n) => n.toLowerCase().endsWith('.json'));
  if (found.length !== 1) fail(`Indica o JSON do projeto: a pasta tem ${found.length} ficheiros .json.`);
  jsonPath = path.join(dir, found[0]);
}

const project = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
const output = path.resolve(outArg ? outArg : path.join(dir, `${project.id}.frameflow`));
if (fs.existsSync(output) && !force) fail(`Já existe ${output}. Usa outro nome ou --force.`);

const assetsDir = path.join(dir, 'public', 'projects', project.id, 'assets');
const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const assets = {};
const mapping = new Map();
const images = [];
for (const [assetId, relative] of Object.entries(project.assets || {})) {
  const file = path.join(assetsDir, relative);
  if (!fs.existsSync(file)) fail(`Asset em falta: ${file}`);
  const bytes = fs.readFileSync(file);
  if (bytes.readUInt32BE(0) !== 0x89504e47) fail(`Só PNG é suportado por este script: ${relative}`);
  const current = assetId.startsWith('image-') ? assetId.slice(6) : '';
  const id = uuidPattern.test(current) && relative === `${assetId}.png` ? current : crypto.randomUUID();
  const newId = `image-${id}`;
  mapping.set(assetId, newId);
  assets[newId] = `${newId}.png`;
  images.push({
    id,
    name: path.basename(relative),
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    file: { mime: 'image/png', data: bytes.toString('base64'), sha256: sha256(bytes) },
  });
}

const mapLayers = (layers) =>
  layers.map((layer) =>
    layer.type === 'group'
      ? { ...layer, children: mapLayers(layer.children) }
      : layer.type === 'image' && mapping.has(layer.asset)
        ? { ...layer, asset: mapping.get(layer.asset) }
        : layer,
  );

const packed = { ...project, assets, layers: mapLayers(project.layers) };
const backup = {
  format: 'frameflow-backup',
  version: 1,
  project: packed,
  projectSha256: sha256(JSON.stringify(packed)),
  images,
  references: { start: null, end: null },
};
backup.manifestSha256 = sha256(JSON.stringify(backup));
fs.writeFileSync(output, JSON.stringify(backup));
console.log(`Concluído: ${output} (${images.length} imagens)`);
