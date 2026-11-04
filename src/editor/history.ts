import type { Project } from '../projects/schema';
import type { References } from '../projects/references';
export type Snapshot = { project: Project; references: References };
export type SnapshotHistory = { past: Snapshot[]; present: Snapshot; future: Snapshot[] };
export function commitSnapshot(history: SnapshotHistory, next: Snapshot): SnapshotHistory {
  if (history.present.references === next.references && JSON.stringify(history.present.project) === JSON.stringify(next.project)) return history;
  return { past: [...history.past.slice(-49), history.present], present: next, future: [] };
}
export function undoSnapshot(history: SnapshotHistory): SnapshotHistory {
  if (!history.past.length) return history;
  return { past: history.past.slice(0, -1), present: history.past[history.past.length - 1], future: [history.present, ...history.future] };
}
export function redoSnapshot(history: SnapshotHistory): SnapshotHistory {
  if (!history.future.length) return history;
  return { past: [...history.past, history.present], present: history.future[0], future: history.future.slice(1) };
}
