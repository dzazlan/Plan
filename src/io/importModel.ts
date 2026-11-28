import { formatOf, measure, parseModel, putModel, type StoredModel } from './modelStore';
import { uid, boundsOf } from '../core/geometry';
import { makeItem } from '../core/factory';
import { CUSTOM_MODEL_ID } from '../core/catalog';
import { getProject, mutate } from '../store/projectStore';
import { activeLevelId } from '../store/actions';
import { useUI } from '../store/uiStore';

/** Stores a .glb/.gltf/.obj file locally and drops it into the plan at the drawing centre. */
export async function importModelFile(file: File, at?: { x: number; y: number }): Promise<void> {
  const format = formatOf(file.name);
  const notify = useUI.getState().notify;
  if (!format) {
    notify('Only .glb, .gltf and .obj models can be imported');
    return;
  }
  if (format === 'gltf') {
    const text = await file.text();
    if (/"uri"\s*:\s*"(?!data:)/.test(text)) notify('This .gltf references external files; use a .glb or embedded .gltf for best results');
  }
  const data = await file.arrayBuffer();
  const model: StoredModel = { id: uid('model'), name: file.name.replace(/\.[^.]+$/, ''), format, data };
  let size = { x: 1, y: 1, z: 1 };
  try {
    const obj = await parseModel(model);
    const s = measure(obj);
    size = { x: s.x, y: s.y, z: s.z };
  } catch (e) {
    notify(`Could not read ${file.name}: ${(e as Error).message}`);
    return;
  }
  // guess the unit the model was authored in
  const max = Math.max(size.x, size.y, size.z);
  const k = max > 200 ? 0.001 : max > 30 ? 0.01 : max > 0 ? 1 : 1;
  await putModel(model);
  const p = getProject();
  const levelId = activeLevelId();
  let pos = at;
  if (!pos) {
    const b = boundsOf(p.walls.filter((w) => w.levelId === levelId).flatMap((w) => [w.a, w.b]));
    pos = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  }
  const it = makeItem(levelId, CUSTOM_MODEL_ID, pos.x, pos.y, {
    modelId: model.id,
    name: model.name,
    width: Math.max(0.05, size.x * k),
    height: Math.max(0.05, size.y * k),
    depth: Math.max(0.05, size.z * k),
    color: '#cccccc',
  });
  mutate((d) => {
    d.items.push(it);
  });
  useUI.getState().set({ selection: { kind: 'item', id: it.id }, tool: 'select' });
  notify(`Imported “${model.name}” — resize it in the inspector`);
}
