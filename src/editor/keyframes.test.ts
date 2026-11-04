import { describe, expect, it } from 'vitest';
import 'fake-indexeddb/auto';
import { parseProject } from '../projects/schema';
import { evaluateLayer } from '../engine/animation';
import { commit, undo, redo, type History } from './model';
import { hasIntermediateMotion, setMotionEasing, updateEndpoint } from './keyframes';
import { saveLocalProject, loadLocalProject } from '../projects/storage';
import data from '../../public/projects/storybook/project.json';

const project = parseProject(data);
describe('keyframes dos extremos', () => {
  it('cria extremos de posição e escala e interpola valores', () => {
    let edited = updateEndpoint(project, 'bg', 0, { x: -200, y: 5, scale: .5 }, 'linear');
    edited = updateEndpoint(edited, 'bg', 239, { x: 278, y: 244, scale: 1.5 }, 'linear');
    const layer = edited.layers.find(l => l.id === 'bg')!;
    expect(evaluateLayer(layer, 0)).toMatchObject({ x: -200, y: 5, scale: .5 });
    expect(evaluateLayer(layer, 239)).toMatchObject({ x: 278, y: 244, scale: 1.5 });
    expect(evaluateLayer(layer, 119.5).x).toBe(39);
    expect(layer.x).toBe(0);
  });
  it('preserva os keyframes intermédios e as suas curvas', () => {
    const before = project.layers.find(l => l.id === 'book')!;
    const edited = updateEndpoint(project, 'book', 239, { x: 400 }, 'linear');
    const track = edited.layers.find(l => l.id === 'book')!.tracks.find(t => t.property === 'x')!;
    expect(track.keyframes.filter(k => k.frame > 0 && k.frame < 239)).toEqual(before.tracks.find(t => t.property === 'x')!.keyframes);
    expect(track.keyframes.map(k => k.frame)).toEqual([0,20,68,239]);
    expect(hasIntermediateMotion(before, 239)).toBe(true);
    expect(() => setMotionEasing(edited, 'book', 'ease-in')).toThrow('intermédios');
  });
  it.each([['linear', .25], ['ease-in', .0625], ['ease-out', .4375], ['ease-in-out', .125]] as const)('aplica %s apenas quando escolhido', (easing, expected) => {
    let edited = updateEndpoint(project, 'bg', 239, { x: 100 }, 'linear');
    edited = setMotionEasing(edited, 'bg', easing);
    const layer = edited.layers.find(l => l.id === 'bg')!;
    expect(evaluateLayer(layer, 239 * .25).x).toBeCloseTo(100 * expected);
  });
  it('permite editar o grupo mantendo os filhos e propriedades base', () => {
    const group = project.layers.find(l => l.id === 'friends')!;
    const changed = updateEndpoint(project, 'friends', 0, { y: -100 }, 'linear');
    const after = changed.layers.find(l => l.id === 'friends')!;
    expect(after.type === 'group' && group.type === 'group' && after.children).toEqual(group.type === 'group' && group.children);
    expect(after.y).toBe(group.y); expect(evaluateLayer(after, 0).y).toBe(-100);
  });
  it('integra undo/redo e persistência', async () => {
    let h: History = { past: [], present: project, future: [] };
    const next = updateEndpoint(project, 'bg', 239, { x: 120 }, 'ease-in');
    h = commit(h, next); h = undo(h); expect(h.present).toEqual(project);
    h = redo(h); expect(h.present).toEqual(next);
    await saveLocalProject(h.present, []); expect((await loadLocalProject())?.project).toEqual(next);
  });
  it('rejeita fotogramas que não sejam extremos', () => expect(() => updateEndpoint(project, 'bg', 10, { x: 20 }, 'linear')).toThrow('fotograma inicial ou final'));
});
