import { staticFile } from 'remotion';
import type { Project } from './schema';
// Remotion resolves public/ consistently in the Player and renderer.
export function assetUrl(project: Project, asset: string): string {
  const path = project.assets[asset];
  if (!path) throw new Error(`Asset desconhecido: ${asset}`);
  return staticFile(`projects/${project.id}/assets/${path.split('/').map(encodeURIComponent).join('/')}`);
}
