import { evaluateLayer } from '../engine/animation';
import { parseProject, type Easing, type Layer, type Project, type Track } from '../projects/schema';
export type MotionProperty = 'x' | 'y' | 'scale';
export type EndpointPatch = Partial<Record<MotionProperty, number>>;
const motionProperties: MotionProperty[] = ['x', 'y', 'scale'];
export function hasIntermediateMotion(layer: Layer, lastFrame: number): boolean {
  return layer.tracks.some(track => motionProperties.includes(track.property as MotionProperty) && track.keyframes.some(key => key.frame > 0 && key.frame < lastFrame));
}
export function updateEndpoint(project: Project, id: string, frame: number, patch: EndpointPatch, easing: Easing): Project {
  const last = project.composition.durationInFrames - 1;
  if (last < 1 || (frame !== 0 && frame !== last)) throw new Error('A edição exige um fotograma inicial ou final de uma composição com pelo menos dois fotogramas.');
  const layer = project.layers.find(item => item.id === id);
  if (!layer) return project;
  const tracks: Track[] = layer.tracks.map(track => ({ ...track, keyframes: track.keyframes.map(key => ({ ...key })) }));
  for (const property of motionProperties) {
    const value = patch[property];
    if (value === undefined) continue;
    if (!Number.isFinite(value) || (property === 'scale' && value <= 0)) throw new Error('Valor de transformação inválido.');
    let track = tracks.find(item => item.property === property);
    if (!track) {
      track = { property, keyframes: [{ frame: 0, value: layer[property], easing }, { frame: last, value: layer[property] }] };
      tracks.push(track);
    }
    // Materialize missing endpoints from the existing animation before applying the edit.
    // Outside the first/last keyframe evaluation is constant, preserving intermediate keys.
    const originalValue = (at: number) => evaluateLayer(layer, at)[property];
    if (!track.keyframes.some(key => key.frame === 0)) track.keyframes.push({ frame: 0, value: originalValue(0), easing: 'linear' });
    if (!track.keyframes.some(key => key.frame === last)) track.keyframes.push({ frame: last, value: originalValue(last) });
    track.keyframes.sort((a, b) => a.frame - b.frame);
    track.keyframes.find(key => key.frame === frame)!.value = value;
  }
  return parseProject({ ...project, layers: project.layers.map(item => item.id === id ? { ...item, tracks } : item) });
}
// Changing easing on complex tracks would silently change intermediate segments, so reject it.
export function setMotionEasing(project: Project, id: string, easing: Easing): Project {
  const layer = project.layers.find(item => item.id === id);
  if (!layer) return project;
  const last = project.composition.durationInFrames - 1;
  if (last < 1) throw new Error('A composição necessita de pelo menos dois fotogramas.');
  if (hasIntermediateMotion(layer, last)) throw new Error('A camada tem keyframes intermédios; a interpolação não pode ser alterada globalmente.');
  let result = project;
  const state = evaluateLayer(layer, 0);
  for (const property of motionProperties) {
    if (!layer.tracks.some(track => track.property === property)) continue;
    result = updateEndpoint(result, id, 0, { [property]: state[property] }, easing);
  }
  const nextLayer = result.layers.find(item => item.id === id)!;
  const tracks = nextLayer.tracks.map(track => motionProperties.includes(track.property as MotionProperty) ? { ...track, keyframes: track.keyframes.map(key => key.frame === 0 ? { ...key, easing } : key) } : track);
  return parseProject({ ...result, layers: result.layers.map(item => item.id === id ? { ...item, tracks } : item) });
}

