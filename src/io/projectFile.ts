import type { Project } from '../core/types';
import { normalizeProject } from '../core/factory';
import { CUSTOM_MODEL_ID } from '../core/catalog';
import { embedModels, restoreModels, type EmbeddedModel } from './modelStore';
import { downloadBlob, safeName } from './download';

interface ProjectFile {
  app: 'floor-plan-studio';
  savedAt: string;
  project: Project;
  models?: EmbeddedModel[];
}

export async function saveProjectFile(p: Project) {
  const ids = p.items.filter((i) => i.catalogId === CUSTOM_MODEL_ID && i.modelId).map((i) => i.modelId!);
  const file: ProjectFile = { app: 'floor-plan-studio', savedAt: new Date().toISOString(), project: p, models: await embedModels(ids) };
  downloadBlob(new Blob([JSON.stringify(file)], { type: 'application/json' }), `${safeName(p.name)}.json`);
}

export async function readProjectFile(f: File): Promise<Project> {
  const text = await f.text();
  const data = JSON.parse(text) as Partial<ProjectFile> & Partial<Project>;
  if (data.app === 'floor-plan-studio' && data.project) {
    if (data.models?.length) await restoreModels(data.models);
    return normalizeProject(data.project);
  }
  // bare project JSON
  if (Array.isArray(data.walls) || Array.isArray(data.levels)) return normalizeProject(data);
  throw new Error('This file is not a Floor Plan Studio project.');
}
