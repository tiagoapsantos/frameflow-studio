import { useEffect, useRef, useState } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import { Layer as CanvasLayer, Rect, Stage } from 'react-konva';
import type Konva from 'konva';
import { ProjectComposition } from '../components/ProjectComposition';
import { evaluateLayer, sortLayers } from '../engine/animation';
import type { Easing, Layer, Project } from '../projects/schema';
import { isAnimated, updateLayer } from './model';
import { updateEndpoint } from './keyframes';
import { setKeyframe, type TimelineProperty } from '../timeline/model';
import type { ReferenceImage } from '../projects/references';

type Props = { project: Project; urls: Record<string, string>; selectedId: string | null; onSelect: (id: string | null) => void; onChange: (project: Project) => void; disabled: boolean; frame: number; editMode: 'base' | 'keyframe' | 'timeline'; easing: Easing; reference: ReferenceImage | null; referenceUrl: string | undefined };
function Handle({ layer, frame, editMode, selected, onSelect, onPreview, onCommit, disabled }: { layer: Layer; frame: number; editMode: Props['editMode']; selected: boolean; onSelect: () => void; onPreview: (patch: { x?: number; y?: number }) => void; onCommit: (patch: { x?: number; y?: number }) => void; disabled: boolean }) {
  const state = evaluateLayer(layer, frame);
  const canDrag = !disabled && (editMode !== 'base' || (layer.type === 'image' && !isAnimated(layer, 'x') && !isAnimated(layer, 'y')));
  if (!state.visible) return null;
  const position = (node: Konva.Node) => ({ x: node.x() - layer.width / 2, y: node.y() - layer.height / 2 });
  return <Rect x={state.x + layer.width / 2} y={state.y + layer.height / 2} width={layer.width} height={layer.height} offsetX={layer.width / 2} offsetY={layer.height / 2} scaleX={state.scale} scaleY={state.scale} rotation={state.rotation} fill="rgba(0,0,0,0.001)" stroke={selected ? '#a5edcc' : undefined} strokeWidth={4} strokeScaleEnabled={false} draggable={canDrag} onClick={onSelect} onTap={onSelect} onDragStart={onSelect} onDragMove={e => onPreview(position(e.target))} onDragEnd={e => onCommit(position(e.target))} />;
}
function ResizeHandles({ layer, frame, onPreview, onCommit }: { layer: Layer; frame: number; onPreview: (scale: number) => void; onCommit: (scale: number) => void }) {
  const state = evaluateLayer(layer, frame), radians = state.rotation * Math.PI / 180;
  const cos = Math.cos(radians), sin = Math.sin(radians), cx = state.x + layer.width / 2, cy = state.y + layer.height / 2;
  return <>{[[-1,-1],[1,-1],[-1,1],[1,1]].map(([sx, sy]) => {
    const dx = sx * layer.width / 2, dy = sy * layer.height / 2, vx = dx * cos - dy * sin, vy = dx * sin + dy * cos;
    const getScale = (node: Konva.Node) => Math.max(.01, ((node.x() - cx) * vx + (node.y() - cy) * vy) / (vx * vx + vy * vy));
    return <Rect key={`${sx}-${sy}`} x={cx + vx * state.scale} y={cy + vy * state.scale} width={48} height={48} offsetX={24} offsetY={24} fill="#a5edcc" stroke="#182544" strokeWidth={3} draggable onDragMove={event => onPreview(getScale(event.target))} onDragEnd={event => onCommit(getScale(event.target))} />;
  })}</>;
}
export function VisualEditor({ project, urls, selectedId, onSelect, onChange, disabled, frame, editMode, easing, reference, referenceUrl }: Props) {
  const container = useRef<HTMLDivElement>(null), player = useRef<PlayerRef>(null);
  const [width, setWidth] = useState(270);
  const [draft, setDraft] = useState<Project | null>(null);
  useEffect(() => { const el = container.current; if (!el) return; const observer = new ResizeObserver(entries => setWidth(entries[0].contentRect.width)); observer.observe(el); return () => observer.disconnect(); }, []);
  useEffect(() => { setDraft(null); player.current?.seekTo(frame); }, [project, frame]);
  const display = draft ?? project;
  const { width: canvasWidth, height: canvasHeight, fps, durationInFrames } = project.composition;
  const ratio = width / canvasWidth;
  function update(id: string, patch: { x?: number; y?: number; scale?: number }, final: boolean) {
    const layer = project.layers.find(item => item.id === id);
    if (!layer) return;
    const current = evaluateLayer(layer, frame);
    const changes = Object.fromEntries(Object.entries(patch).filter(([property, value]) => value !== undefined && value !== current[property as 'x' | 'y' | 'scale'])) as typeof patch;
    const next = editMode === 'base' ? updateLayer(project, id, changes) : editMode === 'keyframe' ? updateEndpoint(project, id, frame, changes, easing) : Object.entries(changes).reduce((current, [property, value]) => setKeyframe(current, id, property as TimelineProperty, frame, value), project);
    if (final) { setDraft(null); onChange(next); } else setDraft(next);
  }
  const selected = project.layers.find(layer => layer.id === selectedId);
  const canScale = selected && evaluateLayer(selected, frame).visible && !disabled && (editMode !== 'base' || (selected.type === 'image' && !isAnimated(selected, 'scale')));
  return <div className="editor-canvas" ref={container} style={{ aspectRatio: `${canvasWidth}/${canvasHeight}` }}>
    <Player ref={player} component={ProjectComposition} inputProps={{ project: display, assetUrls: urls }} durationInFrames={durationInFrames} compositionWidth={canvasWidth} compositionHeight={canvasHeight} fps={fps} style={{ width: '100%', height: '100%' }} />
    {reference?.visible && referenceUrl && <img className="reference-overlay" alt="" aria-hidden="true" src={referenceUrl} style={{ opacity: reference.opacity }} />}<div className="editor-overlay"><Stage width={width} height={canvasHeight * ratio} scaleX={ratio} scaleY={ratio} onMouseDown={e => { if (e.target === e.target.getStage()) onSelect(null); }} onTouchStart={e => { if (e.target === e.target.getStage()) onSelect(null); }}><CanvasLayer>{sortLayers(project.layers).map(layer => <Handle key={layer.id} layer={layer} frame={frame} editMode={editMode} selected={selectedId === layer.id} disabled={disabled} onSelect={() => onSelect(layer.id)} onPreview={patch => update(layer.id, patch, false)} onCommit={patch => update(layer.id, patch, true)} />)}{selected && canScale && <ResizeHandles layer={selected} frame={frame} onPreview={scale => update(selected.id, { scale }, false)} onCommit={scale => update(selected.id, { scale }, true)} />}</CanvasLayer></Stage></div>
  </div>;
}



