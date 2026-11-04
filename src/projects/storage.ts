import { parseProject, type Project } from './schema';
import type { ImportedImage } from './images';
import { emptyReferences, validateReferences, type References } from './references';
const DB_NAME = 'frameflow-studio';
const LEGACY = 'projects';
const LIBRARY = 'project-library';
const SLOT = 'local-project';
export type SavedProject = { project: Project; images: ImportedImage[]; references: References };
export type LibraryProject = SavedProject & { id: string; updatedAt: number };
export type ProjectSummary = { id: string; name: string; updatedAt: number };
export function validateSavedProject(value: unknown): SavedProject {
  if (!value || typeof value !== 'object') throw new Error('Projeto guardado inválido.');
  const result = value as SavedProject;
  const project = parseProject(result.project);
  if (!Array.isArray(result.images) || result.images.some(image => !image || !(image.blob instanceof Blob) || typeof image.id !== 'string' || !project.assets[`image-${image.id}`])) throw new Error('Os assets do projeto guardado estão incompletos.');
  return { project, images: result.images, references: validateReferences(result.references) };
}
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(LEGACY)) db.createObjectStore(LEGACY);
      if (!db.objectStoreNames.contains(LIBRARY)) {
        const library = db.createObjectStore(LIBRARY, { keyPath: 'id' });
        const old = request.transaction!.objectStore(LEGACY).get(SLOT);
        old.onsuccess = () => {
          if (old.result) {
            // Copy the original without deleting or modifying it, even if later validation fails.
            library.add({ ...old.result, id: 'legacy-local-project', updatedAt: Date.now() });
          }
        };
      }
    };
    request.onsuccess = () => { const db = request.result; db.onversionchange = () => db.close(); resolve(db); };
    request.onerror = () => reject(request.error ?? new Error('Não foi possível abrir o armazenamento local.'));
    request.onblocked = () => reject(new Error('O armazenamento está bloqueado por outro separador.'));
  });
}
async function readRequest<T>(storeName: string, callback: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase();
  try { return await new Promise<T>((resolve, reject) => { const tx = db.transaction(storeName, 'readonly'); const request = callback(tx.objectStore(storeName)); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error ?? new Error('Erro de leitura local.')); }); }
  finally { db.close(); }
}
export async function listProjects(): Promise<ProjectSummary[]> {
  const records = await readRequest<LibraryProject[]>(LIBRARY, store => store.getAll());
  return records.map(item => ({ id: item.id, name: typeof item.project?.name === 'string' ? item.project.name : 'Projeto antigo (inválido)', updatedAt: item.updatedAt })).sort((a,b) => b.updatedAt - a.updatedAt);
}
export async function getProject(id: string): Promise<LibraryProject | null> {
  const raw = await readRequest<LibraryProject | undefined>(LIBRARY, store => store.get(id));
  if (!raw) return null;
  return { ...validateSavedProject(raw), id: raw.id, updatedAt: raw.updatedAt };
}
export async function putProject(data: SavedProject, id?: string, expectedUpdatedAt?: number): Promise<LibraryProject> {
  const valid = validateSavedProject(data);
  const record: LibraryProject = { ...valid, id: id ?? crypto.randomUUID(), updatedAt: Math.max(Date.now(), (expectedUpdatedAt ?? 0) + 1) };
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(LIBRARY, 'readwrite'), store = tx.objectStore(LIBRARY);
      let conflict = false;
      if (id) {
        const check = store.get(id);
        check.onsuccess = () => { if (!check.result || (expectedUpdatedAt !== undefined && check.result.updatedAt !== expectedUpdatedAt)) { conflict = true; tx.abort(); return; } store.put(record); };
      } else store.add(record);
      tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error ?? new Error('Não foi possível guardar o projeto.'));
      tx.onabort = () => reject(conflict ? new Error('O projeto foi alterado ou eliminado noutro separador. Reabre-o antes de guardar.') : tx.error ?? new Error('Não foi possível guardar o projeto.'));
    });
    return record;
  } finally { db.close(); }
}
export async function deleteProject(id: string): Promise<void> {
  const db = await openDatabase();
  try { await new Promise<void>((resolve, reject) => { const tx = db.transaction(LIBRARY, 'readwrite'); tx.objectStore(LIBRARY).delete(id); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error ?? new Error('Não foi possível eliminar o projeto.')); tx.onabort = () => reject(tx.error ?? new Error('Eliminação cancelada.')); }); }
  finally { db.close(); }
}
// Kept for compatibility with the original single-slot API. The application uses the library API.
export async function saveLocalProject(project: Project, images: ImportedImage[], references: References = emptyReferences()): Promise<void> {
  const valid = validateSavedProject({ project, images, references }); const db = await openDatabase();
  try { await new Promise<void>((resolve, reject) => { const tx = db.transaction(LEGACY, 'readwrite'); tx.objectStore(LEGACY).put(valid, SLOT); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error ?? new Error('Erro ao guardar.')); tx.onabort = () => reject(tx.error ?? new Error('Gravação cancelada.')); }); }
  finally { db.close(); }
}
export async function loadLocalProject(): Promise<SavedProject | null> {
  const value = await readRequest<unknown>(LEGACY, store => store.get(SLOT));
  return value === undefined ? null : validateSavedProject(value);
}


