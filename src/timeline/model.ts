import { evaluateLayer } from '../engine/animation';
import { parseProject, type Layer, type Project, type Track } from '../projects/schema';
export type TimelineProperty = 'x' | 'y' | 'scale' | 'rotation' | 'opacity';
export const timelineProperties: TimelineProperty[] = ['x', 'y', 'scale', 'rotation', 'opacity'];
export type KeySelection = { layerId: string; property: TimelineProperty; frame: number };
function validFrame(project: Project, frame: number) {
  if (!Number.isInteger(frame) || frame < 0 || frame >= project.composition.durationInFrames) throw new Error(`O fotograma deve ser inteiro entre 0 e ${project.composition.durationInFrames - 1}.`);
}
function replaceTracks(project: Project, id: string, edit: (layer: Layer) => Track[]): Project {
  const layer = project.layers.find(item => item.id === id);
  if (!layer) throw new Error('Camada não encontrada.');
  return parseProject({ ...project, layers: project.layers.map(item => item.id === id ? { ...item, tracks: edit(layer) } : item) });
}
export function setKeyframe(project: Project, id: string, property: TimelineProperty, frame: number, value?: number): Project {
  validFrame(project, frame);
  return replaceTracks(project, id, layer => {
    const actual = value ?? evaluateLayer(layer, frame)[property];
    if (!Number.isFinite(actual) || (property === 'opacity' && (actual < 0 || actual > 1)) || (property === 'scale' && actual <= 0)) throw new Error('Valor inválido para a propriedade.');
    const tracks = layer.tracks.map(track => ({ ...track, keyframes: track.keyframes.map(key => ({ ...key })) }));
    let track = tracks.find(item => item.property === property);
    if (!track) { track = { property, keyframes: frame === 0 ? [] : [{ frame: 0, value: layer[property], easing: 'linear' }] }; tracks.push(track); }
    const key = track.keyframes.find(item => item.frame === frame);
    if (key) key.value = actual;
    else {
      const prev = [...track.keyframes].reverse().find(item => item.frame < frame);
      track.keyframes.push({ frame, value: actual, ...(prev?.easing ? { easing: prev.easing } : {}) });
      track.keyframes.sort((a, b) => a.frame - b.frame);
    }
    return tracks;
  });
}
export function moveKeyframe(project: Project, selected: KeySelection, nextFrame: number): Project {
  validFrame(project, nextFrame);
  return replaceTracks(project, selected.layerId, layer => layer.tracks.map(track => {
    if (track.property !== selected.property) return track;
    if (!track.keyframes.some(key => key.frame === selected.frame)) throw new Error('Keyframe não encontrado.');
    if (nextFrame !== selected.frame && track.keyframes.some(key => key.frame === nextFrame)) throw new Error('Já existe um keyframe desta propriedade nesse fotograma.');
    return { ...track, keyframes: track.keyframes.map(key => key.frame === selected.frame ? { ...key, frame: nextFrame } : key).sort((a,b) => a.frame-b.frame) };
  }));
}
export function removeKeyframe(project: Project, selected: KeySelection): Project {
  return replaceTracks(project, selected.layerId, layer => {
    const track = layer.tracks.find(item => item.property === selected.property);
    if (!track?.keyframes.some(key => key.frame === selected.frame)) throw new Error('Keyframe não encontrado.');
    return layer.tracks.flatMap(item => item !== track ? [item] : item.keyframes.length === 1 ? [] : [{ ...item, keyframes: item.keyframes.filter(key => key.frame !== selected.frame) }]);
  });
}

