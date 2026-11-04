import { imageFormat } from './images';
export type ReferenceSlot = 'start' | 'end';
export type ReferenceImage = { name: string; width: number; height: number; blob: Blob; visible: boolean; opacity: number };
export type References = Record<ReferenceSlot, ReferenceImage | null>;
export function emptyReferences(): References { return { start: null, end: null }; }
export function referenceFormat(bytes: Uint8Array): 'png' | 'webp' | 'jpeg' | null {
  const known = imageFormat(bytes);
  if (known) return known;
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? 'jpeg' : null;
}
export async function importReference(file: File): Promise<ReferenceImage> {
  const extension = file.name.split('.').pop()?.toLowerCase();
  const expected = extension === 'jpg' || extension === 'jpeg' ? 'jpeg' : extension;
  if (expected !== 'png' && expected !== 'webp' && expected !== 'jpeg') throw new Error(`${file.name}: apenas PNG, JPG e WebP são suportados.`);
  const format = referenceFormat(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  if (format !== expected) throw new Error(`${file.name}: o conteúdo não corresponde ao formato indicado.`);
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new Error(`${file.name}: não foi possível abrir a imagem.`); }
  try {
    if (!bitmap.width || !bitmap.height) throw new Error(`${file.name}: dimensões inválidas.`);
    return { name: file.name, width: bitmap.width, height: bitmap.height, blob: file.slice(0, file.size, `image/${format}`), visible: true, opacity: .5 };
  } finally { bitmap.close(); }
}
export function containRect(image: { width: number; height: number }, canvas: { width: number; height: number }) {
  const scale = Math.min(canvas.width / image.width, canvas.height / image.height);
  const width = image.width * scale, height = image.height * scale;
  return { x: (canvas.width - width) / 2, y: (canvas.height - height) / 2, width, height, mismatched: Math.abs(image.width / image.height - canvas.width / canvas.height) > 0.00001 };
}
export function validateReferences(value: unknown): References {
  if (value === undefined) return emptyReferences(); // Projects saved by earlier versions.
  if (!value || typeof value !== 'object') throw new Error('Referências guardadas inválidas.');
  const record = value as Record<string, unknown>;
  for (const key of ['start', 'end'] as const) {
    const item = record[key];
    if (item === null) continue;
    if (!item || typeof item !== 'object') throw new Error('Referências guardadas incompletas.');
    const ref = item as ReferenceImage;
    if (typeof ref.name !== 'string' || !Number.isFinite(ref.width) || ref.width <= 0 || !Number.isFinite(ref.height) || ref.height <= 0 || !(ref.blob instanceof Blob) || !['image/png','image/jpeg','image/webp'].includes(ref.blob.type) || typeof ref.visible !== 'boolean' || !Number.isFinite(ref.opacity) || ref.opacity < 0 || ref.opacity > 1) throw new Error('Referência guardada inválida.');
  }
  return { start: record.start as ReferenceImage | null, end: record.end as ReferenceImage | null };
}
