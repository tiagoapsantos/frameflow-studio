import { AbsoluteFill, Img, useCurrentFrame } from 'remotion';
import type { Layer, Project } from '../projects/schema';
import { evaluateLayer, sortLayers } from '../engine/animation';
import { assetUrl } from '../projects/assets';

type RenderProps = { project: Project; assetUrls?: Record<string, string> };
function RenderLayer({ layer, project, frame, assetUrls }: RenderProps & { layer: Layer; frame: number }) {
  const state = evaluateLayer(layer, frame);
  if (!state.visible) return null;
  const style: React.CSSProperties = { position: 'absolute', left: state.x, top: state.y, width: layer.width, height: layer.height, opacity: state.opacity, transform: `rotate(${state.rotation}deg) scale(${state.scale})`, transformOrigin: 'center center' };
  if (layer.type === 'group') return <div style={style}>{sortLayers(layer.children).map(child => <RenderLayer key={child.id} layer={child} project={project} frame={frame} assetUrls={assetUrls} />)}</div>;
  if (layer.type === 'image') return <Img alt={layer.label} src={assetUrls?.[layer.asset] ?? assetUrl(project, layer.asset)} style={{ ...style, objectFit: 'contain' }} />;
  if (layer.type === 'text') return <div style={{ ...style, color: layer.color, fontSize: layer.fontSize, fontWeight: layer.fontWeight ?? 700, lineHeight: 1.05, whiteSpace: 'pre-wrap' }}>{layer.text}</div>;
  return <div style={{ ...style, background: layer.color, borderRadius: layer.shape === 'ellipse' ? '50%' : layer.radius ?? 0 }} />;
}
export function ProjectComposition({ project, assetUrls }: RenderProps) {
  const frame = useCurrentFrame();
  return <AbsoluteFill style={{ overflow: 'hidden', fontFamily: 'Arial, sans-serif' }}>{sortLayers(project.layers).map(layer => <RenderLayer key={layer.id} layer={layer} project={project} frame={frame} assetUrls={assetUrls} />)}</AbsoluteFill>;
}

