import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { cp, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { existsSync } from 'node:fs';

const root = process.cwd();
const maxBytes = 100 * 1024 * 1024;
let running = false;
export function localRenderPlugin() {
  return { name: 'frameflow-local-render', configureServer(server) {
    server.middlewares.use('/api/render', async (req, res, next) => {
      if (req.method !== 'POST') return next();
      const remote = req.socket.remoteAddress;
      const origin = req.headers.origin;
      const expected = `http://${req.headers.host}`;
      if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remote) || !origin || origin !== expected || !/^127\.0\.0\.1:\d+$/.test(req.headers.host ?? '') || !req.headers['content-type']?.startsWith('application/json')) {
        res.writeHead(403).end('Pedido local inválido.'); return;
      }
      if (running) { res.writeHead(409).end('Já existe uma exportação em curso.'); return; }
      running = true;
      let temp;
      try {
        let size = 0; const chunks = [];
        for await (const chunk of req) { size += chunk.length; if (size > maxBytes) throw new Error('Projeto excede o limite de 100 MB para exportação.'); chunks.push(chunk); }
        const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        const { parseProject } = await server.ssrLoadModule('/src/projects/schema.ts');
        const project = parseProject(input.project);
        if (!Array.isArray(input.images) || input.images.length > 100) throw new Error('Lista de imagens inválida.');
        const seen = new Set();
        await mkdir(path.join(root, '.render-jobs'), { recursive: true });
        temp = await mkdtemp(path.join(root, '.render-jobs', 'job-'));
        const publicDir = path.join(temp, 'public');
        await cp(path.join(root, 'public'), publicDir, { recursive: true });
        for (const image of input.images) {
          if (!image || typeof image.id !== 'string' || !/^[a-f0-9-]{36}$/i.test(image.id) || typeof image.data !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(image.data)) throw new Error('Dados de imagem inválidos.');
          const id = `image-${image.id}`;
          if (seen.has(id)) throw new Error('Imagem duplicada.');
          seen.add(id);
          const filename = project.assets[id];
          if (filename !== `${id}.png` && filename !== `${id}.webp`) throw new Error(`Referência de imagem inválida: ${id}`);
          const bytes = Buffer.from(image.data, 'base64');
          const png = bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
          const webp = bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP';
          if (!(filename.endsWith('.png') ? png : webp)) throw new Error(`Formato inválido: ${id}`);
          const folder = path.join(publicDir, 'projects', project.id, 'assets');
          await mkdir(folder, { recursive: true }); await writeFile(path.join(folder, filename), bytes, { flag: 'wx' });
        }
        const visit = layers => layers.forEach(layer => { if (layer.type === 'image' && layer.asset.startsWith('image-') && !seen.has(layer.asset)) throw new Error(`Imagem importada em falta: ${layer.label}`); if (layer.type === 'group') visit(layer.children); });
        visit(project.layers);
        res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        const send = obj => res.write(JSON.stringify(obj) + '\n');
        send({ stage: 'A preparar composição…', progress: 0 });
        const serveUrl = await bundle({ entryPoint: path.join(root, 'src/remotion/index.tsx'), publicDir, outDir: path.join(temp, 'bundle') });
        const inputProps = { project };
        const edge = process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Microsoft', 'Edge', 'Application', 'msedge.exe');
        const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE || (edge && existsSync(edge) ? edge : undefined);
        const composition = await selectComposition({ serveUrl, id: 'FrameFlowProject', inputProps, browserExecutable });
        const folder = path.join(root, 'exports'); await mkdir(folder, { recursive: true });
        const name = `frameflow-${randomUUID()}.mp4`;
        const partial = path.join(temp, 'video.mp4');
        await renderMedia({ serveUrl, composition, codec: 'h264', inputProps, browserExecutable, outputLocation: partial, concurrency: 2,
          onProgress: ({ progress }) => send({ stage: 'A renderizar…', progress }) });
        await rename(partial, path.join(folder, name));
        send({ done: true, file: `exports/${name}`, progress: 1 });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Erro desconhecido.';
        if (!res.headersSent) res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.write(JSON.stringify({ error: message }) + '\n');
      } finally { if (temp) await rm(temp, { recursive: true, force: true }).catch(() => {}); running = false; res.end(); }
    });
  } };
}




