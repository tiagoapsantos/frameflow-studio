import { describe, expect, it } from 'vitest';
import 'fake-indexeddb/auto';
import { addImageLayer } from '../projects/images';
import { loadLocalProject, saveLocalProject } from '../projects/storage';
import { parseProject } from '../projects/schema';
import demo from '../../public/projects/storybook/project.json';
import { commit, isAnimated, moveLayer, redo, undo, updateLayer, type History } from './model';
import { sortLayers, evaluateLayer } from '../engine/animation';

const original = parseProject(demo);
const image = { id: 'abc', name: 'imagem.png', width: 400, height: 200, blob: new Blob(['image'], { type: 'image/png' }) };
const project = addImageLayer(original, image);
const id = 'image-abc';
describe('edição de camadas', () => {
  it('altera posição e escala base sem modificar dimensões nem tracks', () => {
    const next = updateLayer(project, id, { x: 80, y: 120, scale: .5 });
    const layer = next.layers.find(item => item.id === id)!;
    expect(layer).toMatchObject({ x: 80, y: 120, width: 400, height: 200, scale: .5, tracks: [] });
    expect(evaluateLayer(layer, 0)).toMatchObject({ x: 80, y: 120, scale: .5 });
    expect(project.layers.find(item => item.id === id)?.x).not.toBe(80);
  });
  it('impede edição de uma propriedade animada e preserva os keyframes', () => {
    const animated = original.layers.find(layer => layer.id === 'book')!;
    expect(isAnimated(animated, 'x')).toBe(true);
    expect(() => updateLayer(original, animated.id, { x: 10 })).toThrow('keyframes');
    expect(updateLayer(original, animated.id, { y: 20 }).layers.find(layer => layer.id === animated.id)?.tracks).toEqual(animated.tracks);
  });
  it('altera visibilidade e ordem de sobreposição', () => {
    const hidden = updateLayer(project, id, { visible: false });
    expect(evaluateLayer(hidden.layers.find(layer => layer.id === id)!, 0).visible).toBe(false);
    const moved = moveLayer(hidden, id, 'down');
    const order = sortLayers(moved.layers).map(layer => layer.id);
    expect(order[order.length - 2]).toBe(id); expect(sortLayers(moveLayer(moved, id, 'up').layers).at(-1)?.id).toBe(id);
  });
  it('permite desfazer e refazer e descarta o futuro ao editar', () => {
    let h: History = { past: [], present: project, future: [] };
    h = commit(h, updateLayer(h.present, id, { x: 42 })); h = commit(h, updateLayer(h.present, id, { y: 50 }));
    h = undo(h); expect(h.present.layers.find(l => l.id === id)?.y).not.toBe(50);
    h = redo(h); expect(h.present.layers.find(l => l.id === id)?.y).toBe(50);
    h = undo(h); h = commit(h, updateLayer(h.present, id, { x: 10 })); expect(h.future).toHaveLength(0);
  });
  it('guarda e reabre as alterações e a imagem', async () => {
    const edited = updateLayer(project, id, { x: 70, y: 90, scale: .5, opacity: .7, visible: false });
    await saveLocalProject(edited, [image]); const reopened = await loadLocalProject();
    expect(reopened?.project).toEqual(edited); expect(reopened?.images[0].blob.size).toBe(image.blob.size);
  });
});
