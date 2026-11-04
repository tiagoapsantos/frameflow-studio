import { useEffect, useRef, useState } from 'react';
import { evaluateLayer, sortLayers } from '../engine/animation';
import { parseProject, type Layer, type Project } from '../projects/schema';
import { moveKeyframe, removeKeyframe, setKeyframe, timelineProperties, type KeySelection, type TimelineProperty } from './model';

type Props = { project: Project; frame: number; selectedLayer: string | null; onLayer: (id: string) => void; onFrame: (frame: number) => void; onChange: (project: Project) => void; disabled: boolean };
const labels: Record<TimelineProperty,string> = { x:'X', y:'Y', scale:'Escala', rotation:'Rotação', opacity:'Opacidade' };
function KeyLane({ duration, keys, selected, disabled, onPick, onMove, onFrame, description }: { duration:number; keys:number[]; selected:number | null; disabled:boolean; description:string; onPick:(frame:number)=>void; onMove:(from:number,to:number)=>void; onFrame:(frame:number)=>void }) {
  const lane = useRef<HTMLDivElement>(null);
  const drag = useRef<{ from:number; target:number; startX:number; moved:boolean } | null>(null);
  const [ghost,setGhost] = useState<{from:number;to:number} | null>(null);
  function at(clientX:number) { const rect=lane.current!.getBoundingClientRect(); return Math.min(duration - 1,Math.max(0,Math.round((clientX-rect.left)/rect.width*(duration)))); }
  return <div className="key-lane" ref={lane} onClick={event => { if (event.target === event.currentTarget) onFrame(at(event.clientX)); }}>
    {keys.map(key => <button key={key} type="button" className={`key-marker ${selected === key ? 'selected' : ''}`} style={{ left:`${(ghost?.from === key ? ghost.to : key)/duration*100}%` }} aria-label={`${description} · keyframe ${key}`} title={`Frame ${key}`} disabled={disabled}
      onPointerDown={event => { event.stopPropagation(); event.currentTarget.setPointerCapture(event.pointerId); drag.current={from:key,target:key,startX:event.clientX,moved:false}; onPick(key); }}
      onPointerMove={event => { if (!drag.current) return; const moved=Math.abs(event.clientX-drag.current.startX)>3; drag.current.moved ||= moved; if (drag.current.moved) { drag.current.target=at(event.clientX); setGhost({from:key,to:drag.current.target}); } }}
      onPointerUp={event => { event.stopPropagation(); const current=drag.current; drag.current=null; setGhost(null); if (current?.moved && current.from !== current.target) onMove(current.from,current.target); }}
      onPointerCancel={() => { drag.current=null; setGhost(null); }} />)}
  </div>;
}
function VisibilityControls({ project, layer, onChange, disabled }: { project: Project; layer: Layer; onChange: (project:Project)=>void; disabled:boolean }) {
  const last = project.composition.durationInFrames - 1;
  const [from,setFrom] = useState(String(layer.visibility?.from ?? 0));
  const [to,setTo] = useState(String(layer.visibility?.to ?? last));
  const [error,setError] = useState('');
  useEffect(() => { setFrom(String(layer.visibility?.from ?? 0)); setTo(String(layer.visibility?.to ?? last)); setError(''); }, [layer.id, layer.visibility?.from, layer.visibility?.to, last]);
  function apply() {
    const a=Number(from), b=Number(to);
    if (!from.trim() || !to.trim() || !Number.isInteger(a) || !Number.isInteger(b) || a<0 || b>last || a>b) { setError(`Usa frames inteiros de 0 a ${last}, com início até ao fim.`); return; }
    onChange(parseProject({ ...project, layers: project.layers.map(item => item.id === layer.id ? { ...item, visibility: { from:a, to:b } } : item) })); setError('');
  }
  function clear() { onChange(parseProject({ ...project, layers: project.layers.map(item => { if (item.id !== layer.id) return item; const { visibility: _visibility, ...rest } = item; return rest; }) })); setError(''); }
  return <><div className="timeline-controls"><span>Visibilidade de {layer.label}</span><label>De <input aria-label="Visível desde frame" type="number" min={0} max={last} value={from} onChange={e=>setFrom(e.target.value)} /></label><label>Até <input aria-label="Visível até frame" type="number" min={0} max={last} value={to} onChange={e=>setTo(e.target.value)} /></label><button disabled={disabled} onClick={apply}>Aplicar período</button><button disabled={disabled || !layer.visibility} onClick={clear}>Limpar período</button><span>Extremos inclusivos.</span></div>{error && <p role="alert" className="error">{error}</p>}</>;
}export function Timeline({ project, frame, selectedLayer, onLayer, onFrame, onChange, disabled }: Props) {
  const [selected, setSelected] = useState<KeySelection | null>(null);
  const [property, setProperty] = useState<TimelineProperty>('x');
  const [time, setTime] = useState('0');
  const [error, setError] = useState('');
  const { durationInFrames:duration, fps } = project.composition;
  const last = duration-1;
  const active = project.layers.find(layer => layer.id===selectedLayer);
  useEffect(() => { if (selected && !project.layers.find(l => l.id === selected.layerId)?.tracks.find(t => t.property === selected.property)?.keyframes.some(k => k.frame === selected.frame)) setSelected(null); }, [project,selected]);
  useEffect(() => { if (selected && selected.layerId !== selectedLayer) setSelected(null); }, [selected, selectedLayer]);
  useEffect(() => { if (selected) setTime(String(selected.frame)); },[selected]);
  function tryChange(fn:()=>void) { try { fn(); setError(''); } catch(e) { setError(e instanceof Error ? e.message : 'Não foi possível editar o keyframe.'); } }
  function pick(id:string, prop:TimelineProperty, keyFrame:number) { onLayer(id); onFrame(keyFrame); setProperty(prop); setSelected({layerId:id,property:prop,frame:keyFrame}); }
  function move(selection:KeySelection, to:number) { tryChange(() => { onChange(moveKeyframe(project,selection,to)); setSelected({...selection,frame:to}); onFrame(to); }); }
  function add() { if (!active) return; tryChange(() => { if (active.tracks.find(t=>t.property===property)?.keyframes.some(k=>k.frame===frame)) throw new Error('Já existe um keyframe desta propriedade neste fotograma.'); onChange(setKeyframe(project,active.id,property,frame)); setSelected({layerId:active.id,property,frame}); }); }
  const durationSeconds = duration / fps;
  const ticks = Array.from({length:Math.floor(durationSeconds)+1},(_,i)=>i);
  return <section className="timeline" aria-label="Timeline de animação"><div className="timeline-header"><div><p className="eyebrow">ANIMAÇÃO</p><h2>Timeline</h2><p className="timeline-note">Frame {frame} / {last} · {(frame/fps).toFixed(2)} s · duração {durationSeconds.toFixed(2)} s</p></div><label>Playhead <input type="range" aria-label="Playhead" min={0} max={last} step={1} value={frame} onChange={e=>onFrame(Number(e.target.value))} /></label></div>
    <p className="timeline-note">Seleciona uma camada e propriedade. Inserir um keyframe pode alterar a interpolação dos segmentos adjacentes. Para uma pausa, cria dois keyframes com o mesmo valor.</p>
    <div className="timeline-scroll"><div className="timeline-content"><div className="timeline-ruler"><span className="timeline-label">Tempo</span><div className="ruler-track">{ticks.map(t=><span key={t} style={{left:`${t/durationSeconds*100}%`}}>{t}s</span>)}<i style={{left:`${frame/duration*100}%`}} /></div></div>{[...sortLayers(project.layers)].reverse().map(layer => <div className="timeline-row" key={layer.id}><button className={`timeline-layer ${layer.id===selectedLayer?'selected':''}`} onClick={()=>onLayer(layer.id)} title={layer.label}>{layer.label}</button><div className="timeline-tracks">{timelineProperties.map(prop => { const track=layer.tracks.find(t=>t.property===prop); return <div className="timeline-track" key={prop}><span>{labels[prop]}</span><KeyLane description={`${layer.label} · ${labels[prop]}`} duration={duration} keys={track?.keyframes.map(k=>k.frame) ?? []} selected={selected?.layerId===layer.id && selected.property===prop ? selected.frame : null} disabled={disabled} onFrame={onFrame} onPick={keyFrame=>pick(layer.id,prop,keyFrame)} onMove={(from,to)=>move({layerId:layer.id,property:prop,frame:from},to)} /></div>; })}<i className="timeline-playhead" style={{left:`calc(49px + (100% - 63px) * ${frame/duration})`}} /></div></div>)}</div></div>
    <div className="timeline-controls"><label>Propriedade <select aria-label="Propriedade do keyframe" value={property} onChange={e=>{setProperty(e.target.value as TimelineProperty);setSelected(null);}}>{timelineProperties.map(p=><option key={p} value={p}>{labels[p]}</option>)}</select></label><button disabled={disabled || !active} onClick={add}>Adicionar no playhead</button>{selected && <><span>{project.layers.find(l=>l.id===selected.layerId)?.label} · {labels[selected.property]}</span><label>Frame <input aria-label="Frame do keyframe" type="number" min={0} max={last} step={1} value={time} onChange={e=>setTime(e.target.value)} /></label><button disabled={disabled} onClick={()=>{ if (!time.trim()) {setError('Introduz um fotograma inteiro.');return;} move(selected,Number(time)); }}>Alterar tempo</button><button disabled={disabled} onClick={()=>tryChange(()=>{ onChange(removeKeyframe(project,selected)); setSelected(null); })}>Remover keyframe</button></>}</div>{active && <p className="timeline-note">Camada: {active.label} · valor atual {labels[property]}: {evaluateLayer(active,frame)[property].toFixed(2)}. Uma track nova iniciada depois do frame 0 inclui um keyframe inicial com o valor base.</p>}{error && <p role="alert" className="error">{error}</p>}{active && <VisibilityControls key={active.id} project={project} layer={active} onChange={onChange} disabled={disabled} />}
  </section>;
}




