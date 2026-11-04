import { describe, expect, it } from 'vitest';
import 'fake-indexeddb/auto';
import { parseProject } from '../projects/schema';
import { evaluateLayer } from '../engine/animation';
import { loadLocalProject, saveLocalProject } from '../projects/storage';
import { emptyReferences } from '../projects/references';
import { commitSnapshot, redoSnapshot, undoSnapshot, type SnapshotHistory } from '../editor/history';
import { setKeyframe, moveKeyframe, removeKeyframe } from './model';
import data from '../../public/projects/storybook/project.json';
const project = parseProject(data);
describe('timeline de frames', () => {
  it('adiciona, altera, move e remove keyframes sem mexer noutras propriedades', () => {
    let result=setKeyframe(project,'bg','x',48,100);
    expect(result.layers.find(l=>l.id==='bg')!.tracks.find(t=>t.property==='x')!.keyframes.map(k=>k.frame)).toEqual([0,48]);
    result=setKeyframe(result,'bg','x',48,120);
    result=moveKeyframe(result,{layerId:'bg',property:'x',frame:48},72);
    expect(evaluateLayer(result.layers.find(l=>l.id==='bg')!,72).x).toBe(120);
    result=removeKeyframe(result,{layerId:'bg',property:'x',frame:72});
    expect(result.layers.find(l=>l.id==='bg')!.tracks.find(t=>t.property==='x')!.keyframes.map(k=>k.frame)).toEqual([0]);
    expect(result.layers.find(l=>l.id==='bg')!.tracks.find(t=>t.property==='y')).toBeUndefined();
  });
  it('impede colisões, frames decimais e o frame 240', () => {
    const result=setKeyframe(project,'bg','x',239,10);
    expect(()=>moveKeyframe(result,{layerId:'bg',property:'x',frame:239},0)).toThrow('Já existe');
    expect(()=>setKeyframe(project,'bg','x',240,10)).toThrow('entre 0 e 239');
    expect(()=>setKeyframe(project,'bg','x',2.5,10)).toThrow('inteiro');
    expect(()=>moveKeyframe(result,{layerId:'bg',property:'x',frame:239},-1)).toThrow();
  });
  it('mantém os keyframes intermédios e o easing ao mudar o tempo', () => {
    const before=project.layers.find(l=>l.id==='book')!.tracks.find(t=>t.property==='x')!.keyframes;
    const result=moveKeyframe(project,{layerId:'book',property:'x',frame:20},10);
    const keys=result.layers.find(l=>l.id==='book')!.tracks.find(t=>t.property==='x')!.keyframes;
    expect(keys[0]).toEqual({...before[0],frame:10}); expect(keys[1]).toEqual(before[1]);
  });
  it('edita grupo e opacidade sem alterar os filhos', () => {
    const before=project.layers.find(l=>l.id==='friends')!;
    const result=setKeyframe(project,'friends','opacity',120,.5);
    const group=result.layers.find(l=>l.id==='friends')!;
    expect(evaluateLayer(group,120).opacity).toBe(.5);
    expect(group.type==='group' && group.children).toEqual(before.type==='group' && before.children);
  });
  it('move keyframes de rotação existentes sem alterar os restantes', () => {
    const result=moveKeyframe(project,{layerId:'friends',property:'rotation',frame:55},60);
    const keys=result.layers.find(l=>l.id==='friends')!.tracks.find(t=>t.property==='rotation')!.keyframes;
    expect(keys.map(key=>key.frame)).toEqual([60,110]);
  });  it('integra undo, redo e persistência de tempo', async () => {
    const next=setKeyframe(project,'bg','y',120,200);
    let h:SnapshotHistory={past:[],present:{project,references:emptyReferences()},future:[]};
    h=commitSnapshot(h,{...h.present,project:next}); h=undoSnapshot(h); expect(h.present.project).toEqual(project);
    h=redoSnapshot(h); expect(h.present.project).toEqual(next);
    await saveLocalProject(h.present.project,[],h.present.references); expect((await loadLocalProject())?.project).toEqual(next);
  });
});

