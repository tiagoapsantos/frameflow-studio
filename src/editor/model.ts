import type { Layer, Project } from '../projects/schema';
import { parseProject } from '../projects/schema';
import { sortLayers } from '../engine/animation';
export type BaseProperty = 'x' | 'y' | 'scale' | 'opacity';
export function isAnimated(layer: Layer, property: BaseProperty): boolean { return layer.tracks.some(track => track.property === property); }
export function updateLayer(project: Project, id: string, patch: Partial<Pick<Layer, BaseProperty | 'visible'>>): Project {
  const layer = project.layers.find(item => item.id === id);
  if (!layer) return project;
  for (const key of ['x', 'y', 'scale', 'opacity'] as const) {
    if (patch[key] !== undefined && isAnimated(layer, key)) throw new Error(`A propriedade ${key} tem keyframes e não pode ser alterada aqui.`);
  }
  return parseProject({ ...project, layers: project.layers.map(item => item.id === id ? { ...item, ...patch } : item) });
}
export function moveLayer(project: Project, id: string, direction: 'up' | 'down'): Project {
  const sorted = sortLayers(project.layers);
  const index = sorted.findIndex(layer => layer.id === id);
  const other = direction === 'up' ? index + 1 : index - 1;
  if (index < 0 || other < 0 || other >= sorted.length) return project;
  [sorted[index], sorted[other]] = [sorted[other], sorted[index]];
  const order = new Map(sorted.map((layer, i) => [layer.id, i]));
  return parseProject({ ...project, layers: project.layers.map(layer => ({ ...layer, z: order.get(layer.id)! })) });
}
export type History = { past: Project[]; present: Project; future: Project[] };
export function commit(history: History, next: Project): History {
  if (JSON.stringify(history.present) === JSON.stringify(next)) return history;
  return { past: [...history.past.slice(-49), history.present], present: next, future: [] };
}
export function undo(history: History): History {
  if (!history.past.length) return history;
  return { past: history.past.slice(0, -1), present: history.past[history.past.length - 1], future: [history.present, ...history.future] };
}
export function redo(history: History): History {
  if (!history.future.length) return history;
  return { past: [...history.past, history.present], present: history.future[0], future: history.future.slice(1) };
}
