import type { Project } from './schema';
import type { ImportedImage } from './images';
function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler uma imagem local.'));
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(blob);
  });
}
export async function exportMp4(project: Project, images: ImportedImage[], onProgress: (message: string, progress: number) => void): Promise<string> {
  const encoded = await Promise.all(images.map(async image => ({ id: image.id, data: await toBase64(image.blob) })));
  if (typeof window !== 'undefined' && window.frameflowDesktop) {
    const api = window.frameflowDesktop;
    const poll = setInterval(() => { void api.exportStatus().then(status => { if (status) onProgress(status.stage, status.progress); }).catch(() => {}); }, 500);
    try { return await api.startExport({project, images: encoded}); } finally { clearInterval(poll); }
  }
  let response: Response;
  try { response = await fetch('/api/render', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project, images: encoded }) }); }
  catch { throw new Error('Servidor de exportação indisponível. Inicia a aplicação com npm run dev.'); }
  if (!response.ok || !response.body) {
    const text = await response.text();
    try { const result: { error?: string } = JSON.parse(text); throw new Error(result.error ?? text); } catch (error) { if (error instanceof SyntaxError) throw new Error(text || 'Erro na exportação.'); throw error; }
  }
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let buffer = '', file = '';
  while (true) {
    const chunk = await reader.read(); buffer += decoder.decode(chunk.value, { stream: !chunk.done });
    const lines = buffer.split('\n'); buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line) continue;
      const event = JSON.parse(line) as { error?: string; stage?: string; progress?: number; done?: boolean; file?: string };
      if (event.error) throw new Error(event.error);
      if (event.stage) onProgress(event.stage, event.progress ?? 0);
      if (event.done && event.file) file = event.file;
    }
    if (chunk.done) break;
  }
  if (!file) throw new Error('A exportação terminou sem um ficheiro de saída.');
  return file;
}
