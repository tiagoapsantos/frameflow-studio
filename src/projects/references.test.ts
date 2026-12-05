import { afterEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { containRect, emptyReferences, importReference, referenceFormat, validateReferences } from './references';
import { loadLocalProject, saveLocalProject } from './storage';
import { exportMp4 } from './export';
import { parseProject } from './schema';
import { commitSnapshot, undoSnapshot, redoSnapshot, type SnapshotHistory } from '../editor/history';
import data from '../../public/projects/storybook/project.json';
const png = new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0]);
const jpeg = new Uint8Array([255,216,255,224,0,0,0,0,0,0,0,0]);
const webp = new Uint8Array([82,73,70,70,1,0,0,0,87,69,66,80]);
const project = parseProject(data);
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
describe('referências', () => {
  it('reconhece PNG, JPEG e WebP e rejeita assinaturas inválidas', () => {
    expect([png,jpeg,webp,new Uint8Array([1])].map(referenceFormat)).toEqual(['png','jpeg','webp',null]);
  });
  it('importa referências, conserva os bytes e rejeita ficheiros inválidos', async () => {
    const close = vi.fn(); vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({width: 1920,height:1080,close}));
    const start = await importReference(new File([png], 'inicio.png')); const end = await importReference(new File([jpeg], 'fim.jpg'));
    expect(start).toMatchObject({width:1920,height:1080,visible:true,opacity:.5}); expect(end.blob.type).toBe('image/jpeg');
    expect(new Uint8Array(await start.blob.arrayBuffer())).toEqual(png); expect(close).toHaveBeenCalledTimes(2);
    await expect(importReference(new File([png], 'errado.jpg'))).rejects.toThrow('não corresponde');
    await expect(importReference(new File([png], 'errado.gif'))).rejects.toThrow('apenas PNG');
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('inválido')));
    await expect(importReference(new File([png], 'quebrado.png'))).rejects.toThrow('não foi possível');
  });
  it('centra e preserva proporção sem recorte, sinalizando margens', () => {
    const canvas = { width:1080,height:1920 };
    expect(containRect({width:1080,height:1920},canvas)).toEqual({x:0,y:0,width:1080,height:1920,mismatched:false});
    expect(containRect({width:1920,height:1080},canvas)).toEqual({x:0,y:656.25,width:1080,height:607.5,mismatched:true});
  });
  it('guarda, substitui, remove e reabre cada referência independentemente', async () => {
    const start = {name:'a.png',width:1080,height:1920,blob:new Blob([png],{type:'image/png'}),visible:true,opacity:.35};
    const end = {name:'b.jpg',width:1920,height:1080,blob:new Blob([jpeg],{type:'image/jpeg'}),visible:false,opacity:.8};
    await saveLocalProject(project, [], {start,end}); let saved = await loadLocalProject();
    expect(saved?.references.start).toMatchObject({name:'a.png',opacity:.35}); expect(saved?.references.end).toMatchObject({name:'b.jpg',visible:false});
    expect(new Uint8Array(await saved!.references.end!.blob.arrayBuffer())).toEqual(jpeg);
    const next = {start:null,end:{...end,name:'substituida.jpg'}}; await saveLocalProject(project,[],next); saved = await loadLocalProject();
    expect(saved?.references.start).toBeNull(); expect(saved?.references.end?.name).toBe('substituida.jpg');
  });
  it('aceita gravações antigas sem referências e rejeita dados corrompidos', () => {
    expect(validateReferences(undefined)).toEqual(emptyReferences()); expect(() => validateReferences({start:{},end:null})).toThrow('inválida');
  });
  it('integra referências no histórico sem alterar a composição', () => {
    const base = emptyReferences(); const ref = {name:'a.png',width:1,height:1,blob:new Blob([png],{type:'image/png'}),visible:true,opacity:.5};
    let h: SnapshotHistory = {past:[],present:{project,references:base},future:[]};
    h = commitSnapshot(h,{project,references:{...base,start:ref}}); h = undoSnapshot(h); expect(h.present.references.start).toBeNull();
    h = redoSnapshot(h); expect(h.present.references.start).toBe(ref); expect(h.present.project).toBe(project);
  });
  it('não envia referências no pedido de exportação', async () => {
    let body: Record<string, unknown> | undefined;
    vi.stubGlobal('fetch', vi.fn(async (_url, init: RequestInit) => { body = JSON.parse(String(init.body)); return new Response('{"done":true,"file":"exports/test.mp4"}\n', {status:200}); }));
    expect(await exportMp4(project, [], () => {})).toBe('exports/test.mp4');
    expect(Object.keys(body!).sort()).toEqual(['images','project']); expect(body!.project).toEqual(project);
  });
  it('usa a ponte desktop sem enviar referências ou chamar o servidor web', async () => {
    const startExport = vi.fn(async () => 'video.mp4');
    const fetchMock = vi.fn();
    vi.stubGlobal('window', { frameflowDesktop: { startExport, exportStatus: vi.fn(), cancelExport: vi.fn() } });
    vi.stubGlobal('fetch', fetchMock);
    try {
      expect(await exportMp4(project, [], () => {})).toBe('video.mp4');
      expect(startExport).toHaveBeenCalledWith({project, images: []});
      expect(fetchMock).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });
});
