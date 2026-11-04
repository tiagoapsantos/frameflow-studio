import { beforeEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { addImageLayer, imageFormat, importImage } from './images';
import { loadLocalProject, saveLocalProject } from './storage';
import { parseProject } from './schema';
import first from '../../public/projects/first-motion/project.json';

const png = new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0]);
const webp = new Uint8Array([82,73,70,70,1,0,0,0,87,69,66,80]);
const project = parseProject(first);
beforeEach(() => { vi.restoreAllMocks(); });
describe('importação de imagens', () => {
  it('identifica assinaturas PNG e WebP', () => { expect(imageFormat(png)).toBe('png'); expect(imageFormat(webp)).toBe('webp'); expect(imageFormat(new Uint8Array([0]))).toBeNull(); });
  it('importa múltiplos formatos mantendo bytes, tipo e dimensões', async () => {
    const close = vi.fn(); vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 3000, height: 1500, close }));
    const imported = await Promise.all([importImage(new File([png], 'a.png')), importImage(new File([webp], 'b.webp'))]);
    expect(imported.map(i => [i.width, i.height, i.blob.type])).toEqual([[3000,1500,'image/png'],[3000,1500,'image/webp']]);
    expect(new Uint8Array(await imported[0].blob.arrayBuffer())).toEqual(png); expect(close).toHaveBeenCalledTimes(2);
  });
  it('rejeita formato não suportado, assinatura falsa e imagem corrompida', async () => {
    await expect(importImage(new File([png], 'a.jpg'))).rejects.toThrow('apenas ficheiros');
    await expect(importImage(new File([webp], 'a.png'))).rejects.toThrow('não corresponde');
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('bad image')));
    await expect(importImage(new File([png], 'a.png'))).rejects.toThrow('descodificar');
  });
  it('cria camada com dimensões originais, proporções e referência relativa', () => {
    const image = { id:'abc', name:'teste.png', width:3000, height:1500, blob:new Blob([png], {type:'image/png'}) };
    const result = addImageLayer(project, image); const layer = result.layers.at(-1)!;
    expect(layer).toMatchObject({ type:'image', asset:'image-abc', width:3000, height:1500, scale:0.27 });
    expect(result.assets['image-abc']).toBe('image-abc.png'); expect(project.layers).toHaveLength(3);
  });
});
describe('persistência local', () => {
  it('guarda e reabre o projeto e os bytes originais das imagens', async () => {
    const image = { id:'xyz', name:'transparente.webp', width:120, height:80, blob:new Blob([webp], {type:'image/webp'}) };
    const input = addImageLayer(project, image); await saveLocalProject(input, [image]);
    const saved = await loadLocalProject(); expect(saved?.project).toEqual(input);
    expect(saved?.images[0].blob.type).toBe('image/webp'); expect(new Uint8Array(await saved!.images[0].blob.arrayBuffer())).toEqual(webp);
  });
  it('substitui o único projeto guardado sem acumular assets antigos', async () => {
    await saveLocalProject(project, []); const saved = await loadLocalProject();
    expect(saved?.project).toEqual(project); expect(saved?.images).toEqual([]);
  });
});
