import { describe, expect, it } from 'vitest';
import { ease, evaluateLayer, evaluateTrack, sortLayers } from './animation';
import { entrance, fade, moveAndScale, simultaneous } from './presets';
import { parseProject, parseProjectJson, serializeProject } from '../projects/schema';
import storybook from '../../public/projects/storybook/project.json';
import first from '../../public/projects/first-motion/project.json';

const project = parseProject(storybook);
const track = { property: 'x' as const, keyframes: [{ frame: 10, value: -10 }, { frame: 20, value: 30 }] };
describe('interpolação e tempo', () => {
  it('limita valores antes e depois dos keyframes', () => { expect(evaluateTrack(track, 0)).toBe(-10); expect(evaluateTrack(track, 99)).toBe(30); });
  it('respeita exatamente primeiro e último keyframe', () => { expect(evaluateTrack(track, 10)).toBe(-10); expect(evaluateTrack(track, 20)).toBe(30); });
  it('interpola linearmente', () => expect(evaluateTrack(track, 15)).toBe(10));
  it.each([['linear', .25], ['ease-in', .0625], ['ease-out', .4375], ['ease-in-out', .125]] as const)('aplica %s', (kind, result) => expect(ease(.25, kind)).toBeCloseTo(result));
  it('usa easing do keyframe inicial do segmento', () => expect(evaluateTrack({ ...track, keyframes: [{ ...track.keyframes[0], easing: 'ease-in' }, track.keyframes[1]] }, 12.5)).toBeCloseTo(-7.5));
  it('permite um único keyframe', () => expect(evaluateTrack({ ...track, keyframes: [track.keyframes[0]] }, 50)).toBe(-10));
  it('respeita visibilidade inclusiva e camada oculta', () => { const layer = { ...project.layers[0], visibility: { from: 10, to: 20 } }; expect([9,10,20,21].map(f => evaluateLayer(layer, f).visible)).toEqual([false,true,true,false]); expect(evaluateLayer({ ...layer, visible: false }, 15).visible).toBe(false); });
});
describe('grupos e ordem', () => {
  it('conserva posições locais enquanto o grupo se move', () => { const group = project.layers.find(l => l.type === 'group')!; if (group.type !== 'group') throw Error(); const before = evaluateLayer(group, 55); const after = evaluateLayer(group, 110); expect(after.x - before.x).toBe(-500); expect(group.children.map(l => [l.x,l.y])).toEqual([[15,100],[55,0]]); });
  it('ordena por z de forma estável sem alterar os dados', () => { const layers = [project.layers[2],project.layers[0],project.layers[1]]; expect(sortLayers(layers).map(l => l.z)).toEqual([0,1,2]); expect(layers[0].z).toBe(2); });
  it('o último segundo é estático', () => { const sample = (frame: number) => JSON.stringify(project.layers.map(l => evaluateLayer(l,frame))); expect(sample(216)).toBe(sample(239)); });
});
describe('formato JSON', () => {
  it('valida as duas demonstrações e serializa sem perda', () => { expect(parseProject(first).id).toBe('first-motion'); expect(parseProjectJson(serializeProject(project))).toEqual(project); });
  it('rejeita sintaxe JSON inválida', () => expect(() => parseProjectJson('{')).toThrow('JSON inválido'));
  it('rejeita versão desconhecida', () => expect(() => parseProject({ ...storybook, version: 2 })).toThrow('version'));
  it('rejeita keyframes duplicados ou fora da duração', () => { const p = structuredClone(storybook); p.layers[1].tracks[0].keyframes[1].frame = 80; expect(() => parseProject(p)).toThrow('ordem crescente'); p.layers[1].tracks[0].keyframes[1].frame = 240; expect(() => parseProject(p)).toThrow('fora da composição'); });
  it('rejeita IDs duplicados e caminhos inseguros', () => { const p = structuredClone(storybook); p.layers[1].id = p.layers[0].id; expect(() => parseProject(p)).toThrow('duplicado'); expect(() => parseProject({ ...storybook, assets: { bad: '../foto.png' } })).toThrow('caminho relativo seguro'); });
  it('rejeita referência a imagem não declarada', () => { const layer = { ...project.layers[0], type:'image', asset:'missing' }; delete (layer as Record<string, unknown>).shape; delete (layer as Record<string, unknown>).color; expect(() => parseProject({ ...project, layers:[layer] })).toThrow('Asset não declarado'); });
});
describe('presets', () => {
  const target = { x: 30, y: 40, width: 100, height: 200 }, canvas = { width:1080, height:1920 }, range = { start: 5, end: 25 };
  it.each([['left',-100],['right',1080],['top',-200],['bottom',1920]] as const)('entrada %s começa fora do enquadramento', (direction, initial) => expect(entrance(direction,target,canvas,range)[0].keyframes[0].value).toBe(initial));
  it('gera fades e movimento com escala como tracks comuns editáveis', () => { expect(fade(1,0,range)[0].keyframes[1].value).toBe(0); expect(moveAndScale({x:0,y:0,scale:0.5},{x:5,y:10,scale:1},range).map(t=>t.property)).toEqual(['x','y','scale']); });
  it('cria cópias independentes para movimentos simultâneos', () => { const copies = simultaneous(fade(0,1,range),2); copies[0][0].keyframes[0].value = .5; expect(copies[1][0].keyframes[0].value).toBe(0); });
  it('rejeita intervalos inválidos', () => expect(() => fade(0,1,{start:5,end:5})).toThrow());
});
