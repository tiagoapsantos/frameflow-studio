import { useEffect, useState } from 'react';
import { Timeline } from './timeline/Timeline';
import { SyncedPlayer } from './timeline/SyncedPlayer';
import { setKeyframe, type TimelineProperty } from './timeline/model';
import { VisualEditor } from './editor/VisualEditor';
import { updateLayer, moveLayer, isAnimated } from './editor/model';
import { commitSnapshot, undoSnapshot, redoSnapshot, type SnapshotHistory } from './editor/history';
import { sortLayers, evaluateLayer } from './engine/animation';
import { updateEndpoint, setMotionEasing, hasIntermediateMotion } from './editor/keyframes';
import { bundledProjects, loadBundledProject } from './projects/load';
import { addImageLayer, importImage, type ImportedImage } from './projects/images';
import { deleteProject, getProject, listProjects, putProject, type LibraryProject, type ProjectSummary, type SavedProject } from './projects/storage';
import { ProjectLibrary } from './projects/ProjectLibrary';
import { exportBackup, importBackup } from './projects/backup';
import { parseProject } from './projects/schema';
import { exportMp4 } from './projects/export';
import { emptyReferences, importReference, containRect, type References, type ReferenceSlot } from './projects/references';
import type { Easing, Project } from './projects/schema';
import './styles.css';

const blobIds = new WeakMap<Blob, number>();
let nextBlobId = 1;
function blobId(blob:Blob):number { let id=blobIds.get(blob); if(!id){id=nextBlobId++;blobIds.set(blob,id);} return id; }
function fingerprint(data:SavedProject):string {
  return JSON.stringify({ project:data.project, images:data.images.map(({blob,...rest})=>({...rest,blob:blobId(blob)})), references:Object.fromEntries((['start','end'] as const).map(slot=>{const ref=data.references[slot];if(!ref)return [slot,null];const {blob,...rest}=ref;return [slot,{...rest,blob:blobId(blob)}];})) });
}function NumberField({ property, value, disabled, onCommit }: { property: 'x' | 'y' | 'scale' | 'opacity'; value: number; disabled: boolean; onCommit: (value: string) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const label = property === 'scale' ? 'Escala' : property === 'opacity' ? 'Opacidade' : property.toUpperCase();
  function finish() {
    const n = Number(text);
    if (text.trim() && Number.isFinite(n) && (property !== 'scale' || n > 0) && (property !== 'opacity' || (n >= 0 && n <= 1))) { if (n !== value) onCommit(text); }
    else setText(String(value));
  }
  return <label>{label}<input type="number" aria-label={property} step={property === 'scale' || property === 'opacity' ? '0.01' : '1'} min={property === 'scale' ? '0.01' : property === 'opacity' ? '0' : undefined} max={property === 'opacity' ? '1' : undefined} disabled={disabled} value={text} onChange={event => setText(event.target.value)} onBlur={finish} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>;
}
export default function App() {
  const [selected, setSelected] = useState('storybook');
  const [project, setProject] = useState<Project | null>(null);
  const [images, setImages] = useState<ImportedImage[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [renderStatus, setRenderStatus] = useState('');
  const [exporting, setExporting] = useState(false);
  const [history, setHistory] = useState<SnapshotHistory | null>(null);
  const [references, setReferences] = useState<References>(emptyReferences);
  const [referenceUrls, setReferenceUrls] = useState<Partial<Record<ReferenceSlot, string>>>({});
  const [selectedLayer, setSelectedLayer] = useState<string | null>(null);
  const [mode, setMode] = useState<'base' | 'start' | 'end' | 'timeline' | 'preview'>('base');
  const [easing, setEasing] = useState<Easing>('linear');
  const [playhead, setPlayhead] = useState(0);
  const [library, setLibrary] = useState<ProjectSummary[]>([]);
  const [activeRecord, setActiveRecord] = useState<{id:string;updatedAt:number} | null>(null);
  const [baseline, setBaseline] = useState<string | null>(null);
  const [workspaceRevision, setWorkspaceRevision] = useState(0);
  const [dialog, setDialog] = useState<{kind:'confirm'|'prompt'; message:string; value:string; resolve:(value:string|null)=>void} | null>(null);
  const dirty = !!project && baseline !== null && fingerprint({project,images,references}) !== baseline;
  function changeSnapshot(nextProject: Project, nextReferences: References) { if (!project) return; const result = commitSnapshot(history ?? { past: [], present: { project, references }, future: [] }, { project: nextProject, references: nextReferences }); setHistory(result); setProject(result.present.project); setReferences(result.present.references); }
  function change(next: Project) { changeSnapshot(next, references); }
  function changeReferences(next: References) { if (project) changeSnapshot(project, next); }
  function navigateHistory(direction: 'undo' | 'redo') { if (!history) return; const result = direction === 'undo' ? undoSnapshot(history) : redoSnapshot(history); setHistory(result); setProject(result.present.project); setReferences(result.present.references); }
  const activeLayer = project?.layers.find(layer => layer.id === selectedLayer);
  const editFrame = mode === 'end' && project ? project.composition.durationInFrames - 1 : mode === 'timeline' || mode === 'preview' ? Math.min(playhead, (project?.composition.durationInFrames ?? 1) - 1) : 0;
  const endpointMode = mode === 'start' || mode === 'end';
  const timelineMode = mode === 'timeline';
  const keyframeMode = endpointMode || timelineMode;
  const activeValues = activeLayer ? evaluateLayer(activeLayer, editFrame) : undefined;
  function setNumber(property: 'x' | 'y' | 'scale' | 'opacity', value: string) { if (!project || !activeLayer || value.trim() === '') return; const number = Number(value); if (!Number.isFinite(number) || (property === 'scale' && number <= 0) || (property === 'opacity' && (number < 0 || number > 1))) return; if (timelineMode) change(setKeyframe(project, activeLayer.id, property, editFrame, number)); else if (endpointMode && property !== 'opacity') change(updateEndpoint(project, activeLayer.id, editFrame, { [property]: number }, easing)); else change(updateLayer(project, activeLayer.id, { [property]: number })); }
  useEffect(() => {
    let active = true;
    loadBundledProject('storybook').then(value => { if (active) { const refs=emptyReferences(); setProject(value); setBaseline(fingerprint({project:value,images:[],references:refs})); } }).catch((err: unknown) => { if (active) setError(err instanceof Error ? err.message : 'Erro ao carregar projeto.'); });
    listProjects().then(items => { if (active) setLibrary(items); }).catch((err: unknown) => { if (active) setError(err instanceof Error ? err.message : 'Erro ao abrir biblioteca.'); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event:BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);  useEffect(() => {
    const next = Object.fromEntries(images.map(image => [`image-${image.id}`, URL.createObjectURL(image.blob)]));
    setUrls(next);
    return () => { Object.values(next).forEach(url => URL.revokeObjectURL(url)); };
  }, [images]);
  useEffect(() => {
    const next: Partial<Record<ReferenceSlot, string>> = {};
    for (const slot of ['start', 'end'] as const) if (references[slot]) next[slot] = URL.createObjectURL(references[slot]!.blob);
    setReferenceUrls(next);
    return () => { Object.values(next).forEach(url => URL.revokeObjectURL(url)); };
  }, [references.start?.blob, references.end?.blob]);
  async function handleReference(slot: ReferenceSlot, file: File | undefined) {
    if (!file) return;
    setBusy(true); setError(''); setMessage('');
    try { const reference = await importReference(file); changeReferences({ ...references, [slot]: reference }); setMessage('Referência importada. Guarda o projeto para a conservar.'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Erro ao importar referência.'); }
    finally { setBusy(false); }
  }
  function bringIntoView() {
    if (!project || !activeLayer || mode === 'preview') return;
    const patch = { x: (project.composition.width - activeLayer.width) / 2, y: (project.composition.height - activeLayer.height) / 2 };
    if (timelineMode) { let next = project; for (const prop of ['x','y'] as TimelineProperty[]) next = setKeyframe(next, activeLayer.id, prop, editFrame, patch[prop as 'x'|'y']); change(next); }
    else if (endpointMode) change(updateEndpoint(project, activeLayer.id, editFrame, patch, easing));
    else change(updateLayer(project, activeLayer.id, patch));
  }  async function handleFiles(files: FileList | null) {
    if (!project || !files?.length) return;
    setBusy(true); setError(''); setMessage('');
    const accepted: ImportedImage[] = []; const errors: string[] = [];
    for (const file of Array.from(files)) {
      try { accepted.push(await importImage(file)); } catch (err) { errors.push(err instanceof Error ? err.message : `${file.name}: erro ao importar.`); }
    }
    try {
      const updated = accepted.reduce(addImageLayer, project);
      setProject(updated); setHistory(null); setSelectedLayer(accepted.length ? 'image-' + accepted[accepted.length - 1].id : selectedLayer); setImages(previous => [...previous, ...accepted]);
      if (accepted.length) setMessage(`${accepted.length} imagem(ns) importada(s). Guarda o projeto para as conservar.`);
      if (errors.length) setError(errors.join('\n'));
    } catch (err) { setError(err instanceof Error ? err.message : 'Erro ao adicionar camadas.'); }
    finally { setBusy(false); }
  }
  async function exportVideo() {
    if (!project) return;
    setBusy(true); setExporting(true); setError(''); setMessage(''); setRenderStatus('A preparar imagens…');
    try {
      const file = await exportMp4(project, images, (stage, progress) => setRenderStatus(`${stage} ${Math.round(progress * 100)}%`));
      setRenderStatus(''); setMessage(`MP4 guardado em ${file}`);
    } catch (err) { setRenderStatus(''); setError(`Falha na exportação: ${err instanceof Error ? err.message : 'erro desconhecido.'}`); }
    finally { setBusy(false); setExporting(false); }
  }
  function ask(kind:'confirm'|'prompt',message:string,value=''):Promise<string|null> { return new Promise(resolve => setDialog({kind,message,value,resolve})); }
  function finishDialog(value:string|null) { if(!dialog)return; const resolve=dialog.resolve;setDialog(null);resolve(value); }
  async function discardWarning(action:string):Promise<boolean> { return !dirty || (await ask('confirm',`Existem alterações por guardar. ${action} pode descartá-las. Continuar?`)) === 'yes'; }
  async function refreshLibrary() { setLibrary(await listProjects()); }
  function applyWorking(data:SavedProject, record:LibraryProject | null) {
    setProject(data.project); setImages(data.images); setReferences(data.references); setHistory(null); setSelectedLayer(null); setPlayhead(0); setMode('base'); setWorkspaceRevision(value => value + 1);
    setActiveRecord(record ? {id:record.id,updatedAt:record.updatedAt} : null); setBaseline(fingerprint(data));
  }
  function describeError(err:unknown):string { return err instanceof Error ? err.message : 'Erro desconhecido.'; }
  async function save() {
    if (!project) return;
    setBusy(true); setError(''); setMessage('');
    try { const data={project,images,references}; const saved=await putProject(data,activeRecord?.id,activeRecord?.updatedAt); setActiveRecord({id:saved.id,updatedAt:saved.updatedAt}); setBaseline(fingerprint(data)); await refreshLibrary(); setMessage('Projeto guardado na biblioteca local.'); }
    catch(err) { setError(`Não foi possível guardar: ${describeError(err)}`); }
    finally { setBusy(false); }
  }
  async function openRecord(id:string) {
    if (!await discardWarning('Abrir outro projeto')) return;
    setBusy(true); setError(''); setMessage('');
    try { const item=await getProject(id); if(!item)throw new Error('O projeto já não existe.'); applyWorking(item,item); setMessage('Projeto aberto.'); }
    catch(err){setError(`Não foi possível abrir: ${describeError(err)}`);} finally {setBusy(false);}
  }
  async function openDemo(id:string) {
    if (!await discardWarning('Abrir uma demonstração')) return;
    setBusy(true);setError('');setMessage('');
    try { const value=await loadBundledProject(id); applyWorking({project:value,images:[],references:emptyReferences()},null);setSelected(id); }
    catch(err){setError(`Não foi possível abrir: ${describeError(err)}`);}finally{setBusy(false);}
  }
  async function newProject() {
    if (!await discardWarning('Criar outro projeto')) return;
    const name=(await ask('prompt','Nome do novo projeto:','Novo projeto'))?.trim(); if(!name)return;
    setBusy(true);setError('');setMessage('');
    try { const value=parseProject({version:1,id:`project-${crypto.randomUUID()}`,name,composition:{width:1080,height:1920,fps:24,durationInFrames:240},assets:{},layers:[]});const item=await putProject({project:value,images:[],references:emptyReferences()});applyWorking(item,item);await refreshLibrary();setMessage('Projeto criado.'); }
    catch(err){setError(`Não foi possível criar: ${describeError(err)}`);}finally{setBusy(false);}
  }
  async function renameProject() {
    if(!project)return; const name=(await ask('prompt','Novo nome do projeto:',project.name))?.trim(); if(!name || name===project.name)return;
    change(parseProject({...project,name}));setMessage('Nome alterado. Guarda o projeto para conservar a alteração.');
  }
  async function duplicateProject() {
    if(!project)return;
    if(dirty && (await ask('confirm','Existem alterações por guardar. A cópia inclui-as; o projeto original guardado não será alterado. Continuar?')) !== 'yes')return;
    const name=(await ask('prompt','Nome da cópia:',`${project.name} (cópia)`))?.trim();if(!name)return;
    setBusy(true);setError('');setMessage('');
    try { const item=await putProject({project:parseProject({...project,name}),images,references});applyWorking(item,item);await refreshLibrary();setMessage('Cópia criada.'); }
    catch(err){setError(`Não foi possível duplicar: ${describeError(err)}`);}finally{setBusy(false);}
  }
  async function removeProject(id:string) {
    const item=library.find(entry=>entry.id===id); if(!item)return;
    if(dirty && (await ask('confirm','Existem alterações por guardar no projeto aberto. A eliminação não as guarda. Continuar?')) !== 'yes')return;
    if((await ask('confirm',`Eliminar o projeto "${item.name}" da biblioteca local? Esta operação não pode ser desfeita.`)) !== 'yes')return;
    setBusy(true);setError('');setMessage('');
    try { const fallback=activeRecord?.id===id ? await loadBundledProject('storybook') : null; await deleteProject(id); if(fallback){applyWorking({project:fallback,images:[],references:emptyReferences()},null);setSelected('storybook');} await refreshLibrary();setMessage('Projeto eliminado da biblioteca.'); }
    catch(err){setError(`Não foi possível eliminar: ${describeError(err)}`);}finally{setBusy(false);}
  }
  async function downloadBackup() {
    if(!project)return;setBusy(true);setError('');setMessage('');
    try { const blob=await exportBackup({project,images,references});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=`frameflow-${Date.now()}.frameflow`;document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),60000);setMessage('Backup preparado para guardar no computador.'); }
    catch(err){setError(`Não foi possível exportar o backup: ${describeError(err)}`);}finally{setBusy(false);}
  }
  async function restoreBackup(file:File) {
    setBusy(true);setError('');setMessage('');
    try { const data=await importBackup(file); if(!await discardWarning('Abrir o backup importado'))return;const item=await putProject(data);applyWorking(item,item);await refreshLibrary();setMessage('Backup importado como novo projeto.'); }
    catch(err){setError(`Não foi possível importar o backup: ${describeError(err)}`);}finally{setBusy(false);}
  }  return <div className="app">{dialog && <div className="dialog-backdrop"><form className="library-dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" onSubmit={event=>{event.preventDefault();if(dialog.kind==='confirm')finishDialog('yes');else if(dialog.value.trim())finishDialog(dialog.value.trim());}}><p id="dialog-title">{dialog.message}</p>{dialog.kind==='prompt' && <input autoFocus aria-label="Nome do projeto" value={dialog.value} onChange={event=>setDialog({...dialog,value:event.target.value})} />}<div><button type="button" onClick={()=>finishDialog(null)}>Cancelar</button><button type="submit" disabled={dialog.kind==='prompt' && !dialog.value.trim()}>Confirmar</button></div></form></div>}
    <header><div className="brand"><span className="brand-mark">F</span><div><strong>FrameFlow <span>Studio</span></strong><small>ESTÚDIO DE ANIMAÇÃO</small></div></div><span className="badge">DEMONSTRAÇÃO</span></header>
    <main><section className="intro"><div><p className="eyebrow">O TEU ESPAÇO CRIATIVO</p><h1>As tuas ideias,<br /><em>em movimento.</em></h1><p className="description">Explora composições animadas em camadas, definidas por projetos JSON.</p></div><div className="specs"><span>1080 × 1920</span><span>24 FPS</span><span>10 SEG</span></div></section>
      <ProjectLibrary projects={library} activeId={activeRecord?.id ?? null} dirty={dirty} busy={busy || !project} onNew={() => void newProject()} onSave={() => void save()} onRename={() => void renameProject()} onDuplicate={() => void duplicateProject()} onOpen={id => void openRecord(id)} onDelete={id => void removeProject(id)} onExport={() => void downloadBackup()} onImport={file => void restoreBackup(file)} /><section className="workspace"><div className="workspace-heading"><div><p className="eyebrow">PROJETO LOCAL</p><h2>{project?.name ?? 'A carregar…'}</h2></div><label className="project-select">Demonstração <select disabled={busy} value={activeRecord ? '' : selected} onChange={event => { void openDemo(event.target.value); }}><option value="" disabled>Escolher demonstração</option>{bundledProjects.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label></div><div className="workspace-body"><div className="stage editor-stage"><div className="stage-toolbar"><button className={mode === 'base' ? 'active' : ''} aria-pressed={mode === 'base'} onClick={() => { setMode('base'); setPlayhead(0); }}>Base</button><button className={mode === 'start' ? 'active' : ''} aria-pressed={mode === 'start'} disabled={!project || project.composition.durationInFrames < 2} onClick={() => { setMode('start'); setPlayhead(0); }}>Frame inicial</button><button className={mode === 'end' ? 'active' : ''} aria-pressed={mode === 'end'} disabled={!project || project.composition.durationInFrames < 2} onClick={() => { setMode('end'); setPlayhead(project!.composition.durationInFrames - 1); }}>Frame final</button><button className={mode === 'timeline' ? 'active' : ''} aria-pressed={mode === 'timeline'} onClick={() => setMode('timeline')}>Frame atual</button><button className={mode === 'preview' ? 'active' : ''} aria-pressed={mode === 'preview'} onClick={() => setMode('preview')}>Pré-visualizar</button><button disabled={busy || !history?.past.length} onClick={() => navigateHistory('undo')}>Desfazer</button><button disabled={busy || !history?.future.length} onClick={() => navigateHistory('redo')}>Refazer</button></div>{project ? mode !== 'preview' ? <><p className="editor-hint">{mode === 'base' ? 'Transformação base · fotograma 0' : `Keyframe ${editFrame} · ${mode === 'start' ? 'inicial' : mode === 'end' ? 'final' : 'timeline'}`} · {mode === 'start' || mode === 'end' ? (references[mode]?.visible ? `Referência ${mode === 'start' ? 'inicial' : mode === 'end' ? 'final' : 'timeline'}: ${references[mode]!.name}` : 'Referência oculta ou não importada') : 'Sem referência'}.</p><VisualEditor project={project} urls={urls} selectedId={selectedLayer} onSelect={setSelectedLayer} onChange={change} disabled={busy} frame={editFrame} editMode={timelineMode ? 'timeline' : endpointMode ? 'keyframe' : 'base'} easing={easing} reference={mode === 'start' || mode === 'end' ? references[mode] : null} referenceUrl={mode === 'start' || mode === 'end' ? referenceUrls[mode] : undefined} /></> : <SyncedPlayer key={project.id} project={project} urls={urls} frame={editFrame} onFrame={setPlayhead} /> : <p>A carregar…</p>}</div><aside><p className="eyebrow">REFERÊNCIAS VISUAIS</p><p className="aside-description">Visíveis apenas no editor e excluídas do MP4. A imagem é centrada e ajustada sem recorte.</p>{(['start','end'] as const).map(slot => { const reference = references[slot]; const label = slot === 'start' ? 'Frame inicial' : 'Frame final'; const layout = reference && project ? containRect(reference, project.composition) : null; return <div className="reference-control" key={slot}><strong>{label}</strong><label className="file-button">{reference ? 'Substituir referência' : 'Importar referência'}<input aria-label={`Importar referência ${label}`} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" disabled={busy || !project} onChange={event => { void handleReference(slot, event.target.files?.[0]); event.target.value = ''; }} /></label>{reference && <><p className="aside-description">{reference.name} · {reference.width} × {reference.height}px{layout?.mismatched ? ' · proporção diferente: margens visíveis' : ' · proporção da composição'}</p><label className="reference-toggle"><input type="checkbox" checked={reference.visible} disabled={busy} onChange={event => changeReferences({ ...references, [slot]: { ...reference, visible: event.target.checked } })} /> Mostrar {label}</label><label className="reference-opacity">Opacidade {Math.round(reference.opacity * 100)}%<input aria-label={`Opacidade ${label}`} type="range" min="0" max="100" value={Math.round(reference.opacity * 100)} disabled={busy} onChange={event => changeReferences({ ...references, [slot]: { ...reference, opacity: Number(event.target.value) / 100 } })} /></label><button className="reference-remove" disabled={busy} onClick={() => changeReferences({ ...references, [slot]: null })}>Remover {label}</button></>}</div>; })}<p className="eyebrow layer-heading">IMAGENS LOCAIS</p><label className="file-button">Importar PNG / WebP<input type="file" accept="image/png,image/webp,.png,.webp" multiple disabled={busy || !project} onChange={event => { void handleFiles(event.target.files); event.target.value = ''; }} /></label><p className="aside-description">Cada imagem cria uma camada. Guarda antes de mudar de demonstração.</p><p className="aside-description">Usa a biblioteca de projetos para guardar e reabrir.</p><button className="export-button" disabled={busy || !project} onClick={() => void exportVideo()}>Exportar MP4</button>{exporting && renderStatus !== 'A preparar imagens…' && window.frameflowDesktop && <button onClick={() => { void window.frameflowDesktop?.cancelExport(); }}>Cancelar exportação</button>}{renderStatus && <p className="notice" role="status">{renderStatus}</p>}{message && <p className="notice" role="status">{message}</p>}{error && <p className="error" role="alert">{error}</p>}
      {images.length > 0 && <div className="image-list"><h3>Imagens importadas</h3>{images.map(image => <div className="image-item" key={image.id}><div className="thumbnail">{urls[`image-${image.id}`] && <img src={urls[`image-${image.id}`]} alt={`Pré-visualização de ${image.name}`} />}</div><div><strong>{image.name}</strong><small>{image.width} × {image.height} px · camada {image.name}</small></div></div>)}</div>}
      <p className="eyebrow layer-heading">ESTRUTURA</p><h3>Camadas <span>{String(project?.layers.length ?? 0).padStart(2, '0')}</span></h3><div className="layer-list">{project && [...sortLayers(project.layers)].reverse().map((layer, index) => <div className={`layer editor-layer ${selectedLayer === layer.id ? 'selected' : ''}`} key={layer.id}><button className="layer-select" onClick={() => setSelectedLayer(layer.id)} aria-pressed={selectedLayer === layer.id}><span className="swatch" style={{ background: 'color' in layer ? layer.color : '#77879b' }} /><span><strong>{layer.label}</strong><small>{layer.type === 'shape' ? 'Forma' : layer.type === 'text' ? 'Texto' : layer.type === 'group' ? 'Grupo' : 'Imagem'} · Z {layer.z}</small></span></button><button title={layer.visible ? 'Ocultar camada' : 'Mostrar camada'} aria-label={`${layer.visible ? 'Ocultar' : 'Mostrar'} ${layer.label}`} disabled={busy} onClick={() => change(updateLayer(project, layer.id, { visible: !layer.visible }))}>{layer.visible ? '◉' : '○'}</button><button title="Subir camada" aria-label={`Subir ${layer.label}`} disabled={busy || index === 0} onClick={() => change(moveLayer(project, layer.id, 'up'))}>↑</button><button title="Descer camada" aria-label={`Descer ${layer.label}`} disabled={busy || index === project.layers.length - 1} onClick={() => change(moveLayer(project, layer.id, 'down'))}>↓</button></div>)}</div>{activeLayer && <div className="properties"><p className="eyebrow">CAMADA SELECIONADA</p><h3>{activeLayer.label}</h3><p className="aside-description">{timelineMode ? `A editar keyframes no fotograma ${editFrame}.` : endpointMode ? `A editar keyframes de posição e escala no fotograma ${editFrame}. Opacidade edita o valor base.` : 'A editar valores base. Propriedades animadas estão bloqueadas.'}</p><button className="reference-remove" disabled={busy || mode === 'preview' || (!keyframeMode && (isAnimated(activeLayer, 'x') || isAnimated(activeLayer, 'y')))} onClick={bringIntoView}>Trazer para a área visível</button><div className="property-grid">{(['x','y','scale','opacity'] as const).map(property => <NumberField key={activeLayer.id + property + mode} property={property} value={(timelineMode || (endpointMode && property !== 'opacity')) ? activeValues![property] : activeLayer[property]} disabled={busy || ((!keyframeMode || (endpointMode && property === 'opacity')) && isAnimated(activeLayer, property))} onCommit={value => setNumber(property, value)} />)}</div>{endpointMode && <><label className="project-select easing-control">Interpolação para novas tracks<select aria-label="Interpolação" value={easing} onChange={event => setEasing(event.target.value as Easing)}><option value="linear">Linear</option><option value="ease-in">Ease-in</option><option value="ease-out">Ease-out</option><option value="ease-in-out">Ease-in-out</option></select></label><button className="export-button" disabled={busy || !project || hasIntermediateMotion(activeLayer, project.composition.durationInFrames - 1) || !activeLayer.tracks.some(track => ['x','y','scale'].includes(track.property))} onClick={() => { if (project) change(setMotionEasing(project, activeLayer.id, easing)); }}>Aplicar interpolação</button>{project && hasIntermediateMotion(activeLayer, project.composition.durationInFrames - 1) ? <p className="aside-description">Existem keyframes intermédios: os extremos podem ser editados e os intermédios são preservados; a interpolação global está bloqueada.</p> : <p className="aside-description">Aplicar altera o primeiro segmento das tracks de movimento existentes.</p>}<p className="aside-description">Para iniciar fora do enquadramento, introduz X ou Y negativo ou superior às dimensões da composição.</p></>}{!keyframeMode && activeLayer.tracks.some(track => ['x','y','scale','opacity'].includes(track.property)) && <p className="aside-description">Esta camada tem animações; os keyframes não são alterados no modo base.</p>}</div>}</aside></div>{project && <Timeline key={workspaceRevision} project={project} frame={editFrame} selectedLayer={selectedLayer} onLayer={id => { setSelectedLayer(id); setMode('timeline'); }} onFrame={frame => { setPlayhead(frame); if (mode !== 'preview') setMode('timeline'); }} onChange={change} disabled={busy} />}</section>
    </main><footer><span>FRAMEFLOW STUDIO <b> / </b> MOTOR DE ANIMAÇÃO</span><span>FEITO PARA CRIAR MOVIMENTO ✳</span></footer>
  </div>;
}














