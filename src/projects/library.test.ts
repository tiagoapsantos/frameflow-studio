import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { exportBackup, importBackup } from './backup';
import { deleteProject, getProject, listProjects, loadLocalProject, putProject, type SavedProject } from './storage';
import { addImageLayer } from './images';
import { parseProject } from './schema';
import data from '../../public/projects/storybook/project.json';
const png=new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0]);
const image={id:'123e4567-e89b-42d3-a456-426614174000',name:'imagem.png',width:100,height:200,blob:new Blob([png],{type:'image/png'})};
const reference={name:'ref.png',width:100,height:200,visible:true,opacity:.4,blob:new Blob([png],{type:'image/png'})};
const source:SavedProject={project:addImageLayer(parseProject(data),image),images:[image],references:{start:reference,end:{...reference,name:'ref-final.png'}}};
beforeEach(()=>{vi.stubGlobal('indexedDB',new IDBFactory());vi.stubGlobal('createImageBitmap',vi.fn().mockResolvedValue({width:100,height:200,close:vi.fn()}));});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});
function legacyDb(value:unknown):Promise<void>{return new Promise((resolve,reject)=>{const req=indexedDB.open('frameflow-studio',1);req.onupgradeneeded=()=>req.result.createObjectStore('projects').put(value,'local-project');req.onsuccess=()=>{req.result.close();resolve();};req.onerror=()=>reject(req.error);});}
describe('biblioteca local',()=>{
  it('migra uma cópia do projeto antigo sem apagar o original',async()=>{await legacyDb(source);const list=await listProjects();expect(list).toHaveLength(1);expect(list[0].id).toBe('legacy-local-project');expect((await getProject(list[0].id))?.project).toEqual(source.project);expect((await loadLocalProject())?.project).toEqual(source.project);await deleteProject(list[0].id);expect(await listProjects()).toHaveLength(0);expect((await loadLocalProject())?.project).toEqual(source.project);});
  it('cria, duplica, atualiza e elimina projetos isoladamente',async()=>{const one=await putProject(source);const two=await putProject({...source,project:{...source.project,name:'Cópia'}});expect(one.id).not.toBe(two.id);const changed=await putProject({...source,project:{...source.project,name:'Alterado'}},one.id,one.updatedAt);expect((await getProject(two.id))?.project.name).toBe('Cópia');await expect(putProject(source,one.id,one.updatedAt)).rejects.toThrow('noutro separador');expect(changed.updatedAt).toBeGreaterThan(one.updatedAt);await deleteProject(one.id);expect(await getProject(one.id)).toBeNull();expect(await listProjects()).toHaveLength(1);});
});
describe('backup portátil',()=>{
  it('recupera JSON, keyframes, imagens e referências com bytes originais',async()=>{const file=await exportBackup(source);const restored=await importBackup(file);expect(restored.project).toEqual(source.project);expect(new Uint8Array(await restored.images[0].blob.arrayBuffer())).toEqual(png);expect(new Uint8Array(await restored.references.start!.blob.arrayBuffer())).toEqual(png);expect(restored.references.start?.opacity).toBe(.4);expect(restored.references.end?.name).toBe('ref-final.png');expect(new Uint8Array(await restored.references.end!.blob.arrayBuffer())).toEqual(png);});
  it('rejeita versão desconhecida e corrupção do manifesto ou ficheiros',async()=>{const backup=JSON.parse(await (await exportBackup(source)).text());const wrongVersion={...backup,version:2};await expect(importBackup(new Blob([JSON.stringify(wrongVersion)]))).rejects.toThrow('versão');backup.images[0].name='adulterado.png';await expect(importBackup(new Blob([JSON.stringify(backup)]))).rejects.toThrow('Integridade');});
  it('rejeita bytes corrompidos mesmo quando o manifesto é recalculado',async()=>{
    const backup=JSON.parse(await (await exportBackup(source)).text());
    backup.images[0].file.data='AA==';
    const {manifestSha256: _old,...manifest}=backup;
    const bytes=new TextEncoder().encode(JSON.stringify(manifest));
    backup.manifestSha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),value=>value.toString(16).padStart(2,'0')).join('');
    await expect(importBackup(new Blob([JSON.stringify(backup)]))).rejects.toThrow('corrompida');
  });  it('inclui assets empacotados e normaliza referências na cópia sem alterar o original',async()=>{
    const layer=source.project.layers.find(item=>item.type==='image')!;
    const project=parseProject({...source.project,assets:{original:'fundo.png'},layers:source.project.layers.map(item=>item.id===layer.id ? {...item,asset:'original'} : item)});
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(png,{status:200,headers:{'Content-Type':'image/png'}})));
    const restored=await importBackup(await exportBackup({project,images:[],references:{start:null,end:null}}));
    const restoredLayer=restored.project.layers.find(item=>item.id===layer.id)!;
    expect(restoredLayer.type==='image' && restoredLayer.asset).toBe(`image-${restored.images[0].id}`);
    expect(project.assets).toEqual({original:'fundo.png'}); expect(new Uint8Array(await restored.images[0].blob.arrayBuffer())).toEqual(png);
  });  it('rejeita imagens cujo conteúdo não possa ser descodificado',async()=>{const file=await exportBackup(source);vi.stubGlobal('createImageBitmap',vi.fn().mockRejectedValue(new Error('inválido')));await expect(importBackup(file)).rejects.toThrow('descodificada');});
});




