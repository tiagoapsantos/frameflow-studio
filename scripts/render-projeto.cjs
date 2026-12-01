// Renderiza um projeto FrameFlow (JSON v1) para MP4 H.264, sem passar pela interface.
//
// Uso (na raiz do repositório):
//   node scripts/render-projeto.cjs <pasta> [projeto.json] [saida.mp4] [--force]
//
// <pasta> tem de conter o JSON do projeto e public/projects/<id>/assets/ com as imagens
// referidas em project.assets. Se o JSON não for indicado, usa o único *.json da pasta.
// Por omissão o MP4 é escrito em <pasta>/<id>.mp4 e nunca substitui um ficheiro existente
// sem --force.
//
// Navegador: usa REMOTION_BROWSER_EXECUTABLE, senão o Microsoft Edge no caminho habitual,
// senão deixa o Remotion escolher.

const { bundle } = require('@remotion/bundler');
const { selectComposition, renderMedia } = require('@remotion/renderer');
const fs = require('fs');
const os = require('os');
const path = require('path');

const args = process.argv.slice(2);
const force = args.includes('--force');
const [dirArg, jsonArg, outArg] = args.filter((a) => a !== '--force');

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!dirArg) fail('Uso: node scripts/render-projeto.cjs <pasta> [projeto.json] [saida.mp4] [--force]');

const root = path.resolve(__dirname, '..');
const dir = path.resolve(dirArg);
if (!fs.existsSync(dir)) fail(`Pasta não encontrada: ${dir}`);

let jsonPath;
if (jsonArg) {
  jsonPath = path.resolve(dir, jsonArg);
} else {
  const found = fs.readdirSync(dir).filter((n) => n.toLowerCase().endsWith('.json'));
  if (found.length !== 1) fail(`Indica o JSON do projeto: a pasta tem ${found.length} ficheiros .json.`);
  jsonPath = path.join(dir, found[0]);
}

const project = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
const publicDir = path.join(dir, 'public');
const assetsDir = path.join(publicDir, 'projects', project.id, 'assets');
const missing = Object.values(project.assets || {}).filter((f) => !fs.existsSync(path.join(assetsDir, f)));
if (missing.length) fail(`Faltam ${missing.length} assets em ${assetsDir}: ${missing.join(', ')}`);

const output = path.resolve(outArg ? outArg : path.join(dir, `${project.id}.mp4`));
if (fs.existsSync(output) && !force) fail(`Já existe ${output}. Usa outro nome ou --force.`);

const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE || (fs.existsSync(edge) ? edge : null);

(async () => {
  const bundleDir = fs.mkdtempSync(path.join(os.tmpdir(), 'frameflow-bundle-'));
  try {
    const serveUrl = await bundle({
      entryPoint: path.join(root, 'src/remotion/index.tsx'),
      publicDir,
      outDir: bundleDir,
    });
    const inputProps = { project };
    const composition = await selectComposition({ serveUrl, id: 'FrameFlowProject', inputProps, browserExecutable });
    let last = -1;
    await renderMedia({
      serveUrl,
      composition,
      codec: 'h264',
      inputProps,
      browserExecutable,
      outputLocation: output,
      concurrency: 2,
      onProgress: ({ progress }) => {
        const step = Math.floor(progress * 10);
        if (step !== last) {
          last = step;
          console.log(`Render ${step * 10}%`);
        }
      },
    });
    console.log(`Concluído: ${output}`);
  } finally {
    fs.rmSync(bundleDir, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
