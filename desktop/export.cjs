const { dialog, app } = require('electron');
const { existsSync } = require('node:fs');
const { cp, mkdir, mkdtemp, rm, writeFile, rename } = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { selectComposition, renderMedia, makeCancelSignal } = require('@remotion/renderer');
const { parseProject } = require('../dist-desktop/schema.cjs');
const maxBytes = 100 * 1024 * 1024;
let job = null;
function validate(input) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.images) || input.images.length > 100) throw new Error('Dados ou lista de imagens inválidos.');
  const project = parseProject(input.project);
  if (JSON.stringify(input.project).length > 5 * 1024 * 1024) throw new Error('Projeto demasiado grande.');
  const seen = new Set(); let size = 0;
  const images = input.images.map(image => {
    if (!image || typeof image.id !== 'string' || !/^[a-f0-9-]{36}$/i.test(image.id) || typeof image.data !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(image.data)) throw new Error('Dados de imagem inválidos.');
    size += image.data.length; if (size > maxBytes * 4 / 3) throw new Error('Imagens excedem o limite de 100 MB.');
    const id = `image-${image.id}`;
    if (seen.has(id)) throw new Error('Imagem duplicada.');
    seen.add(id);
    const filename = project.assets[id];
    if (filename !== `${id}.png` && filename !== `${id}.webp`) throw new Error('Referência de imagem inválida.');
    const bytes = Buffer.from(image.data, 'base64');
    const png = bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const webp = bytes.length >= 12 && bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP';
    if (!(filename.endsWith('.png') ? png : webp)) throw new Error(`Imagem inválida: ${id}`);
    return {filename, bytes};
  });
  const visit = layers => layers.forEach(layer => { if (layer.type === 'image' && layer.asset.startsWith('image-') && !seen.has(layer.asset)) throw new Error(`Imagem em falta: ${layer.label}`); if (layer.type === 'group') visit(layer.children); });
  visit(project.layers);
  return {project, images};
}
function registerExport(ipcMain, assertTrusted) {
  ipcMain.handle('frameflow:export-status', event => { assertTrusted(event); return job && job.owner === event.sender.id ? {stage:job.stage, progress:job.progress} : null; });
  ipcMain.handle('frameflow:export-cancel', event => { assertTrusted(event); if (job && job.owner === event.sender.id) { job.cancelled = true; job.cancel(); job.stage = 'A cancelar…'; return true; } return false; });
  ipcMain.handle('frameflow:export-start', async (event, input) => {
    assertTrusted(event);
    if (job) throw new Error('Já existe uma exportação em curso.');
    const {project, images} = validate(input);
    const signal = makeCancelSignal();
    const current = job = {owner:event.sender.id, stage:'A escolher destino…', progress:0, cancelled:false, cancel:signal.cancel};
    let temp, partialDir;
    const check = () => { if (current.cancelled) throw new Error('Exportação cancelada.'); };
    try {
      const result = await dialog.showSaveDialog({title:'Guardar vídeo MP4', defaultPath:'frameflow.mp4', filters:[{name:'Vídeo MP4',extensions:['mp4']}]});
      if (result.canceled || !result.filePath) throw new Error('Exportação cancelada.');
      check();
      const edge = process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Microsoft','Edge','Application','msedge.exe');
      const browserExecutable = app.isPackaged ? path.join(process.resourcesPath, 'chromium', 'chrome-headless-shell.exe') : (edge && existsSync(edge) ? edge : null);
      if (!browserExecutable || !existsSync(browserExecutable)) throw new Error('Navegador de renderização não encontrado.');
      current.stage = 'A preparar recursos…';
      temp = await mkdtemp(path.join(os.tmpdir(),'frameflow-render-'));
      const bundle = path.join(temp,'bundle');
      await cp((app.isPackaged ? path.join(process.resourcesPath,'remotion') : path.join(__dirname,'../dist-desktop/remotion')), bundle, {recursive:true});
      const folder = path.join(bundle,'public','projects',project.id,'assets');
      await mkdir(folder,{recursive:true});
      for (const image of images) { check(); await writeFile(path.join(folder,image.filename),image.bytes,{flag:'wx'}); }
      check();
      partialDir = await mkdtemp(path.join(path.dirname(result.filePath),'.frameflow-'));
      const partial = path.join(partialDir,'video.mp4');
      const inputProps = {project};
      current.stage = 'A preparar composição…';
      const composition = await selectComposition({serveUrl:bundle,id:'FrameFlowProject',inputProps,browserExecutable});
      check(); current.stage = 'A renderizar…';
      await renderMedia({serveUrl:bundle,composition,codec:'h264',inputProps,browserExecutable,outputLocation:partial,concurrency:2,cancelSignal:signal.cancelSignal,onProgress:({progress}) => { current.progress = progress; }});
      check();
      await rename(partial,result.filePath);
      return result.filePath;
    } catch (error) { if (current.cancelled) throw new Error('Exportação cancelada.'); throw error; }
    finally { if (temp) await rm(temp,{recursive:true,force:true}).catch(()=>{}); if (partialDir) await rm(partialDir,{recursive:true,force:true}).catch(()=>{}); if (job === current) job = null; }
  });
}
module.exports = { registerExport, validate };

