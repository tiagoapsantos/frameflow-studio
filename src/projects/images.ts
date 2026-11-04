import { parseProject, type Project } from './schema';

export type ImportedImage = { id: string; name: string; width: number; height: number; blob: Blob };

export function imageFormat(bytes: Uint8Array): 'png' | 'webp' | null {
  if (bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((v, i) => bytes[i] === v)) return 'png';
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'webp';
  return null;
}
export async function importImage(file: File): Promise<ImportedImage> {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension !== 'png' && extension !== 'webp') throw new Error(`${file.name}: apenas ficheiros PNG ou WebP são suportados.`);
  const format = imageFormat(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  if (format !== extension) throw new Error(`${file.name}: conteúdo inválido ou não corresponde à extensão.`);
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new Error(`${file.name}: não foi possível descodificar a imagem.`); }
  try {
    if (!bitmap.width || !bitmap.height) throw new Error(`${file.name}: dimensões inválidas.`);
    return { id: crypto.randomUUID(), name: file.name, width: bitmap.width, height: bitmap.height, blob: file.slice(0, file.size, `image/${format}`) };
  } finally { bitmap.close(); }
}
export function addImageLayer(project: Project, image: ImportedImage): Project {
  const id = `image-${image.id}`;
  const { width, height } = image;
  const scale = Math.min(1, project.composition.width * 0.75 / width, project.composition.height * 0.75 / height);
  const maxZ = Math.max(-1, ...project.layers.map(layer => layer.z));
  return parseProject({ ...project, assets: { ...project.assets, [id]: `${id}.${image.blob.type === 'image/png' ? 'png' : 'webp'}` }, layers: [...project.layers, {
    id, label: image.name, type: 'image', asset: id, x: (project.composition.width - width) / 2, y: (project.composition.height - height) / 2,
    width, height, scale, rotation: 0, opacity: 1, visible: true, z: maxZ + 1, tracks: [],
  }] });
}
