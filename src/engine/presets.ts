import type { Easing, Track } from '../projects/schema';
type Range = { start: number; end: number; easing?: Easing };
function track(property: Track['property'], from: number, to: number, range: Range): Track {
  if (!Number.isInteger(range.start) || !Number.isInteger(range.end) || range.start < 0 || range.end <= range.start || !Number.isFinite(from) || !Number.isFinite(to)) throw new Error('Intervalo ou valores inválidos para o preset.');
  return { property, keyframes: [{ frame: range.start, value: from, easing: range.easing ?? 'ease-out' }, { frame: range.end, value: to }] };
}
export function entrance(direction: 'left' | 'right' | 'top' | 'bottom', target: { x: number; y: number; width: number; height: number }, composition: { width: number; height: number }, range: Range): Track[] {
  const horizontal = direction === 'left' || direction === 'right';
  const from = direction === 'left' ? -target.width : direction === 'right' ? composition.width : direction === 'top' ? -target.height : composition.height;
  return [track(horizontal ? 'x' : 'y', from, horizontal ? target.x : target.y, range)];
}
export function fade(from: number, to: number, range: Range): Track[] {
  if (from < 0 || from > 1 || to < 0 || to > 1) throw new Error('Opacidade deve estar entre 0 e 1.');
  return [track('opacity', from, to, range)];
}
export function moveAndScale(from: { x: number; y: number; scale: number }, to: { x: number; y: number; scale: number }, range: Range): Track[] {
  return [track('x', from.x, to.x, range), track('y', from.y, to.y, range), track('scale', from.scale, to.scale, range)];
}
// Reuse these tracks on a group, or create independent copies for multiple layers.
export function simultaneous(tracks: Track[], count: number): Track[][] {
  if (!Number.isInteger(count) || count < 0) throw new Error('Número de camadas inválido.');
  return Array.from({ length: count }, () => structuredClone(tracks));
}
