import { parseProjectJson, type Project } from './schema';
export const bundledProjects = [
  { id: 'first-motion', label: 'Primeiros movimentos' },
  { id: 'storybook', label: 'Uma história em movimento' },
] as const;
export async function loadBundledProject(id: string): Promise<Project> {
  if (!bundledProjects.some(project => project.id === id)) throw new Error('Projeto de demonstração desconhecido.');
  const response = await fetch(`${import.meta.env.BASE_URL}projects/${id}/project.json`);
  if (!response.ok) throw new Error(`Não foi possível carregar o projeto (${response.status}).`);
  const project = parseProjectJson(await response.text());
  if (project.id !== id) throw new Error('O ID do projeto não corresponde à pasta.');
  return project;
}
