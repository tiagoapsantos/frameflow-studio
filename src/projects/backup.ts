import { z } from 'zod';
import { imageFormat, type ImportedImage } from './images';
import { referenceFormat, validateReferences, type ReferenceImage, type References } from './references';
import { parseProject, type Layer, type Project } from './schema';
import { validateSavedProject, type SavedProject } from './storage';
const MAX_BACKUP_BYTES = 150 * 1024 * 1024;
const MAX_MEDIA_BYTES = 100 * 1024 * 1024;
const binarySchema = z.object({ mime: z.enum(['image/png','image/webp','image/jpeg']), data: z.string().min(1), sha256: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
const imageSchema = z.object({ id:z.string().uuid(), name:z.string().min(1), width:z.number().int().positive(), height:z.number().int().positive(), file:binarySchema }).strict();
const referenceSchema = z.object({ name:z.string().min(1), width:z.number().int().positive(), height:z.number().int().positive(), visible:z.boolean(), opacity:z.number().min(0).max(1), file:binarySchema }).strict();
const backupSchema = z.object({ format:z.literal('frameflow-backup'), version:z.literal(1), project:z.unknown(), projectSha256:z.string().regex(/^[a-f0-9]{64}$/), manifestSha256:z.string().regex(/^[a-f0-9]{64}$/), images:z.array(imageSchema).max(200), references:z.object({start:referenceSchema.nullable(),end:referenceSchema.nullable()}).strict() }).strict();
type Binary = z.infer<typeof binarySchema>;
async function digest(bytes: Uint8Array): Promise<string> { const copy = Uint8Array.from(bytes); const hash=await crypto.subtle.digest('SHA-256',copy); return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join(''); }
function encode(bytes: Uint8Array): string { let binary=''; for(let i=0;i<bytes.length;i+=32768) binary += String.fromCharCode(...bytes.subarray(i,i+32768)); return btoa(binary); }
function decode(data:string): Uint8Array { if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(data)) throw new Error('Dados de imagem em base64 inválidos.'); let text:string; try { text=atob(data); } catch { throw new Error('Dados de imagem inválidos.'); } return Uint8Array.from(text,c=>c.charCodeAt(0)); }
async function pack(blob:Blob): Promise<Binary> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const format=referenceFormat(bytes);
  if (!format || blob.type !== `image/${format}`) throw new Error('Formato de imagem inválido no projeto.');
  return { mime:blob.type as Binary['mime'], data:encode(bytes), sha256:await digest(bytes) };
}
async function unpack(file:Binary): Promise<Blob> {
  const bytes=decode(file.data);
  if (bytes.length > MAX_MEDIA_BYTES || referenceFormat(bytes) !== file.mime.slice(6) || await digest(bytes) !== file.sha256) throw new Error('Imagem corrompida ou integridade SHA-256 inválida.');
  return new Blob([Uint8Array.from(bytes)],{type:file.mime});
}
function mapLayers(layers:Layer[], mapping:Map<string,string>):Layer[] { return layers.map(layer => layer.type === 'group' ? { ...layer, children:mapLayers(layer.children,mapping) } : layer.type === 'image' && mapping.has(layer.asset) ? { ...layer, asset:mapping.get(layer.asset)! } : layer); }
async function portableAssets(data:SavedProject): Promise<{project:Project; images:ImportedImage[]}> {
  const project=parseProject(data.project), images=[...data.images], mapping=new Map<string,string>();
  const assets: Record<string,string> = { ...project.assets };
  for (const [assetId, relative] of Object.entries(project.assets)) {
    const existing=images.find(image=>`image-${image.id}` === assetId);
    if (existing && !['image/png','image/webp'].includes(existing.blob.type)) throw new Error('O asset ' + assetId + ' não é PNG ou WebP.');
    if (existing && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(existing.id) && relative === `${assetId}.${existing.blob.type === 'image/png' ? 'png' : 'webp'}`) continue;
    let blob:Blob, width:number, height:number, name:string;
    if (existing) { ({blob,width,height,name}=existing); images.splice(images.indexOf(existing),1); }
    else {
      const url=`${import.meta.env.BASE_URL}projects/${project.id}/assets/${relative.split('/').map(encodeURIComponent).join('/')}`;
      const response=await fetch(url); if (!response.ok) throw new Error(`Asset não encontrado: ${assetId}.`);
      blob=await response.blob(); const format=imageFormat(new Uint8Array(await blob.slice(0,12).arrayBuffer()));
      if (!format) throw new Error(`Asset ${assetId} não é PNG ou WebP.`);
      blob=blob.slice(0,blob.size,`image/${format}`);
      let bitmap:ImageBitmap; try { bitmap=await createImageBitmap(blob); } catch { throw new Error(`Asset ${assetId} não pode ser descodificado.`); }
      width=bitmap.width;height=bitmap.height;bitmap.close();name=relative.split('/').pop() || 'imagem';
    }
    if (!['image/png','image/webp'].includes(blob.type)) throw new Error(`Asset ${assetId} não é PNG ou WebP.`);
    const id=crypto.randomUUID(), newId=`image-${id}`;
    images.push({id,name,width,height,blob}); mapping.set(assetId,newId); delete assets[assetId]; assets[newId]=`${newId}.${blob.type === 'image/png' ? 'png' : 'webp'}`;
  }
  return { project:parseProject({ ...project, assets, layers:mapLayers(project.layers,mapping) }), images };
}
export async function exportBackup(input:SavedProject):Promise<Blob> {
  const data=validateSavedProject(input);
  const {project,images}=await portableAssets(data);
  if (images.length>200 || images.reduce((total,image)=>total+image.blob.size,0) + (data.references.start?.blob.size ?? 0) + (data.references.end?.blob.size ?? 0)>MAX_MEDIA_BYTES) throw new Error('O projeto excede o limite de 100 MB de imagens.');
  if (new Set(images.map(image=>image.id)).size !== images.length) throw new Error('O projeto contém assets duplicados.');
  const packedImages=await Promise.all(images.map(async ({blob,...metadata})=>({...metadata,file:await pack(blob)})));
  async function packRef(ref:ReferenceImage|null) { if(!ref)return null; const {blob,...metadata}=ref; return {...metadata,file:await pack(blob)}; }
  const backup={format:'frameflow-backup',version:1,project,projectSha256:await digest(new TextEncoder().encode(JSON.stringify(project))),images:packedImages,references:{start:await packRef(data.references.start),end:await packRef(data.references.end)}};
  const manifestSha256=await digest(new TextEncoder().encode(JSON.stringify(backup)));
  const result=new Blob([JSON.stringify({ ...backup, manifestSha256 })],{type:'application/json'});
  if(result.size>MAX_BACKUP_BYTES) throw new Error('O backup excede o limite de 150 MB.');
  return result;
}
async function verifyImage(blob:Blob,width:number,height:number):Promise<void> {
  let bitmap:ImageBitmap;
  try { bitmap=await createImageBitmap(blob); } catch { throw new Error('Imagem do backup não pode ser descodificada.'); }
  try { if(bitmap.width!==width || bitmap.height!==height) throw new Error('Dimensões de imagem não coincidem com o backup.'); } finally { bitmap.close(); }
}export async function importBackup(file:Blob):Promise<SavedProject> {
  if(file.size>MAX_BACKUP_BYTES)throw new Error('O backup excede o limite de 150 MB.');
  let raw:unknown;try{raw=JSON.parse(await file.text());}catch{throw new Error('Ficheiro de backup JSON inválido.');}
  const parsed=backupSchema.safeParse(raw); if(!parsed.success)throw new Error('Formato ou versão do backup inválido.');
  const backup=parsed.data;
  const manifest={format:backup.format,version:backup.version,project:backup.project,projectSha256:backup.projectSha256,images:backup.images,references:backup.references};
  if(await digest(new TextEncoder().encode(JSON.stringify(manifest))) !== backup.manifestSha256) throw new Error('Integridade do manifesto inválida.');
  if(await digest(new TextEncoder().encode(JSON.stringify(backup.project))) !== backup.projectSha256) throw new Error('Integridade do projeto inválida.');
  const project=parseProject(backup.project), ids=new Set<string>(); let total=0;
  const images:ImportedImage[]=[];
  for(const item of backup.images){
    if(ids.has(item.id))throw new Error('Asset duplicado no backup.'); ids.add(item.id);
    const asset=`image-${item.id}`;
    if(!['image/png','image/webp'].includes(item.file.mime) || project.assets[asset] !== `${asset}.${item.file.mime === 'image/png'?'png':'webp'}`) throw new Error('Referência de asset inválida no backup.');
    const blob=await unpack(item.file); total+=blob.size;
    await verifyImage(blob,item.width,item.height);
    images.push({id:item.id,name:item.name,width:item.width,height:item.height,blob});
  }
  if(Object.keys(project.assets).some(id=>!ids.has(id.startsWith('image-') ? id.slice(6) : ''))) throw new Error('O backup não contém todos os assets do projeto.');
  async function readRef(ref:z.infer<typeof referenceSchema>|null):Promise<ReferenceImage|null>{ if(!ref)return null;const {file,...metadata}=ref;const blob=await unpack(file);total+=blob.size;await verifyImage(blob,ref.width,ref.height);return {...metadata,blob}; }
  const references:References={start:await readRef(backup.references.start),end:await readRef(backup.references.end)};
  if(total>MAX_MEDIA_BYTES)throw new Error('O backup excede o limite de 100 MB de imagens.');
  validateReferences(references);
  return validateSavedProject({project,images,references});
}





