import { z } from 'zod';

const finite = z.number().finite();
const frame = z.number().int().nonnegative();
const easing = z.enum(['linear', 'ease-in', 'ease-out', 'ease-in-out']);
const property = z.enum(['x', 'y', 'scale', 'rotation', 'opacity']);
const keyframe = z.object({ frame, value: finite, easing: easing.optional() }).strict();
const track = z.object({ property, keyframes: z.array(keyframe).min(1) }).strict().superRefine((track, ctx) => {
  track.keyframes.forEach((key, i) => {
    if (i && key.frame <= track.keyframes[i - 1].frame) ctx.addIssue({ code: 'custom', path: ['keyframes', i, 'frame'], message: 'Os frames devem estar em ordem crescente, sem duplicados.' });
    if (track.property === 'opacity' && (key.value < 0 || key.value > 1)) ctx.addIssue({ code: 'custom', path: ['keyframes', i, 'value'], message: 'A opacidade deve estar entre 0 e 1.' });
  });
});
const base = {
  id: z.string().min(1), label: z.string().min(1), x: finite, y: finite,
  width: finite.positive(), height: finite.positive(), scale: finite, rotation: finite,
  opacity: finite.min(0).max(1), visible: z.boolean(), z: z.number().int(),
  visibility: z.object({ from: frame, to: frame }).strict().optional(),
  tracks: z.array(track),
};
const shape = z.object({ ...base, type: z.literal('shape'), color: z.string().min(1), shape: z.enum(['rectangle', 'ellipse']), radius: finite.nonnegative().optional() }).strict();
const text = z.object({ ...base, type: z.literal('text'), color: z.string().min(1), text: z.string(), fontSize: finite.positive(), fontWeight: z.number().int().min(100).max(900).optional() }).strict();
const image = z.object({ ...base, type: z.literal('image'), asset: z.string().min(1) }).strict();
// Recursive groups use the same local coordinate system as their children.
export type Layer = z.infer<typeof shape> | z.infer<typeof text> | z.infer<typeof image> | (z.infer<typeof groupBase> & { children: Layer[] });
const groupBase = z.object({ ...base, type: z.literal('group') }).strict();
const layerSchema: z.ZodType<Layer> = z.lazy(() => z.union([shape, text, image, groupBase.extend({ children: z.array(layerSchema) })]));
const relativePath = z.string().min(1).refine(path => !path.startsWith('/') && !path.includes('\\') && !path.includes(':') && !path.split('/').some(part => part === '..' || part === '.' || part === '') && !/[?#%]/.test(path), 'Usa um caminho relativo seguro, sem segmentos . ou .., barras invertidas, URL ou parâmetros.');
export const projectSchema = z.object({
  version: z.literal(1), id: z.string().regex(/^[a-z0-9-]+$/), name: z.string().min(1),
  composition: z.object({ width: z.number().int().positive(), height: z.number().int().positive(), fps: z.number().int().positive(), durationInFrames: z.number().int().positive() }).strict(),
  assets: z.record(z.string(), relativePath), layers: z.array(layerSchema),
}).strict().superRefine((project, ctx) => {
  const ids = new Set<string>();
  const visit = (layers: Layer[], path: (string | number)[]) => layers.forEach((layer, index) => {
    const p = [...path, index];
    if (ids.has(layer.id)) ctx.addIssue({ code: 'custom', path: [...p, 'id'], message: 'ID de camada duplicado.' });
    ids.add(layer.id);
    if (layer.visibility && (layer.visibility.from > layer.visibility.to || layer.visibility.to >= project.composition.durationInFrames)) ctx.addIssue({ code: 'custom', path: [...p, 'visibility'], message: 'Período de visibilidade inválido ou fora da composição.' });
    const properties = new Set<string>();
    layer.tracks.forEach((track, ti) => {
      if (properties.has(track.property)) ctx.addIssue({ code: 'custom', path: [...p, 'tracks', ti, 'property'], message: 'Propriedade animada duplicada.' });
      properties.add(track.property);
      track.keyframes.forEach((key, ki) => { if (key.frame >= project.composition.durationInFrames) ctx.addIssue({ code: 'custom', path: [...p, 'tracks', ti, 'keyframes', ki, 'frame'], message: 'Frame fora da composição.' }); });
    });
    if (layer.type === 'image' && !(layer.asset in project.assets)) ctx.addIssue({ code: 'custom', path: [...p, 'asset'], message: 'Asset não declarado no projeto.' });
    if (layer.type === 'group') visit(layer.children, [...p, 'children']);
  });
  visit(project.layers, ['layers']);
});
export type Project = z.infer<typeof projectSchema>;
export type Track = z.infer<typeof track>;
export type Easing = z.infer<typeof easing>;
export function parseProject(input: unknown): Project {
  const result = projectSchema.safeParse(input);
  if (!result.success) throw new Error('Projeto inválido:\n' + result.error.issues.map(issue => `- ${issue.path.join('.') || 'projeto'}: ${issue.message}`).join('\n'));
  return result.data;
}
export function parseProjectJson(json: string): Project {
  let value: unknown;
  try { value = JSON.parse(json); } catch { throw new Error('JSON inválido: verifica a sintaxe do ficheiro.'); }
  return parseProject(value);
}
export function serializeProject(project: Project): string { return JSON.stringify(parseProject(project), null, 2); }
