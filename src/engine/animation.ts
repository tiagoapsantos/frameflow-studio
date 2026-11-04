import type { Easing, Layer, Track } from '../projects/schema';

export function ease(t: number, easing: Easing = 'linear'): number {
  switch (easing) {
    case 'ease-in': return t * t;
    case 'ease-out': return 1 - (1 - t) ** 2;
    case 'ease-in-out': return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
    default: return t;
  }
}
export function evaluateTrack(track: Track, frame: number): number {
  const keys = track.keyframes;
  if (frame <= keys[0].frame) return keys[0].value;
  if (frame >= keys[keys.length - 1].frame) return keys[keys.length - 1].value;
  for (let i = 1; i < keys.length; i++) {
    const end = keys[i], start = keys[i - 1];
    if (frame <= end.frame) return start.value + (end.value - start.value) * ease((frame - start.frame) / (end.frame - start.frame), start.easing);
  }
  return keys[keys.length - 1].value;
}
export function evaluateLayer(layer: Layer, frame: number) {
  const values = { x: layer.x, y: layer.y, scale: layer.scale, rotation: layer.rotation, opacity: layer.opacity };
  for (const track of layer.tracks) values[track.property] = evaluateTrack(track, frame);
  return { ...values, visible: layer.visible && (!layer.visibility || (frame >= layer.visibility.from && frame <= layer.visibility.to)) };
}
export function sortLayers(layers: Layer[]): Layer[] { return [...layers].sort((a, b) => a.z - b.z); }
