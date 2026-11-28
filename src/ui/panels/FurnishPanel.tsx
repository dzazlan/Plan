import { useEffect, useMemo, useState } from 'react';
import { Search, Upload, Box } from 'lucide-react';
import { CATALOG, CUSTOM_MODEL_ID, type CatalogEntry, type CatalogGroup } from '../../core/catalog';
import { useUI } from '../../store/uiStore';
import { thumbnailFor } from '../../view3d/thumbnails';
import { Section, Segmented } from '../common';
import { importModelFile } from '../../io/importModel';
import { allModels, type StoredModel } from '../../io/modelStore';
import { useProject, mutate, getProject } from '../../store/projectStore';
import { makeItem } from '../../core/factory';
import { activeLevelId } from '../../store/actions';
import { boundsOf } from '../../core/geometry';

function Thumb({ id }: { id: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let alive = true;
    thumbnailFor(id).then((u) => alive && setSrc(u));
    return () => {
      alive = false;
    };
  }, [id]);
  return src ? <img src={src} alt="" className="h-full w-full object-contain" draggable={false} /> : <div className="h-full w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800" />;
}

export function CatalogTile({ entry }: { entry: CatalogEntry }) {
  const tool = useUI((s) => s.tool);
  const placing = useUI((s) => s.placeCatalogId);
  const active = tool === 'item' && placing === entry.id;
  return (
    <button
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('application/x-fps', JSON.stringify({ type: 'item', id: entry.id }));
        e.dataTransfer.effectAllowed = 'copy';
      }}
      onClick={() => useUI.getState().set({ tool: active ? 'select' : 'item', placeCatalogId: entry.id, placeModelId: undefined, selection: null })}
      data-tip={`${entry.name} — click then click the plan, or drag it in`}
      className={`tip group flex flex-col overflow-hidden rounded-lg border text-left transition ${active ? 'border-cyan-500 ring-1 ring-cyan-500' : 'border-slate-200 hover:border-slate-300 hover:shadow-sm dark:border-slate-700 dark:hover:border-slate-500'}`}
    >
      <div className="aspect-square w-full bg-gradient-to-b from-slate-50 to-slate-100 p-1 dark:from-slate-800 dark:to-slate-900">
        <Thumb id={entry.id} />
      </div>
      <div className="truncate px-1.5 py-1 text-[10.5px] font-medium text-slate-700 dark:text-slate-200">{entry.name}</div>
    </button>
  );
}

const GROUPS: { value: CatalogGroup; label: string }[] = [
  { value: 'home', label: 'Home' },
  { value: 'office', label: 'Office' },
  { value: 'outdoor', label: 'Outdoor' },
  { value: 'lighting', label: 'Lights' },
];

export default function FurnishPanel() {
  const [group, setGroup] = useState<CatalogGroup>('home');
  const [q, setQ] = useState('');
  const [models, setModels] = useState<StoredModel[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const items = useProject((s) => s.project.items);

  useEffect(() => {
    allModels()
      .then(setModels)
      .catch(() => setModels([]));
  }, [items.length]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return CATALOG.filter((c) => c.group !== 'build' && (s ? `${c.name} ${c.category} ${c.tags ?? ''}`.toLowerCase().includes(s) : c.group === group));
  }, [q, group]);
  const cats = useMemo(() => {
    const m = new Map<string, CatalogEntry[]>();
    for (const c of list) m.set(c.category, [...(m.get(c.category) ?? []), c]);
    return [...m.entries()];
  }, [list]);

  const onFiles = async (files: FileList | null) => {
    if (!files) return;
    for (const f of Array.from(files)) await importModelFile(f);
    setModels(await allModels());
  };

  const placeExisting = (m: StoredModel) => {
    const p = getProject();
    const ref = p.items.find((i) => i.modelId === m.id);
    const lvl = activeLevelId();
    const b = boundsOf(p.walls.filter((w) => w.levelId === lvl).flatMap((w) => [w.a, w.b]));
    const it = makeItem(lvl, CUSTOM_MODEL_ID, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, {
      modelId: m.id,
      name: m.name,
      width: ref?.width ?? 1,
      depth: ref?.depth ?? 1,
      height: ref?.height ?? 1,
    });
    mutate((d) => {
      d.items.push(it);
    });
    useUI.getState().set({ selection: { kind: 'item', id: it.id }, tool: 'select' });
  };

  return (
    <div>
      <div className="sticky top-0 z-10 space-y-2 border-b border-slate-200 bg-white/95 px-3 py-2 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="relative">
          <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.stopPropagation()}
            placeholder="Search furniture…"
            className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-7 pr-2 text-sm outline-none focus:border-cyan-500 dark:border-slate-600 dark:bg-slate-900"
          />
        </div>
        {!q && <Segmented value={group} options={GROUPS} onChange={setGroup} />}
      </div>
      {cats.map(([cat, entries]) => (
        <Section key={cat} title={cat}>
          <div className="grid grid-cols-3 gap-1.5">
            {entries.map((c) => (
              <CatalogTile key={c.id} entry={c} />
            ))}
          </div>
        </Section>
      ))}
      {cats.length === 0 && <p className="p-4 text-sm text-slate-500">Nothing matches “{q}”.</p>}

      <Section title="Import your own 3D model">
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragOver(false);
            onFiles(e.dataTransfer.files);
          }}
          className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed px-3 py-4 text-center text-xs transition ${dragOver ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-950' : 'border-slate-300 text-slate-500 hover:border-slate-400 dark:border-slate-600'}`}
        >
          <Upload size={20} />
          <span>
            Drop <b>.glb</b>, <b>.gltf</b> or <b>.obj</b> here, or click to browse
          </span>
          <span className="text-[10px] opacity-75">Stored only in this browser · embedded in saved project files</span>
          <input type="file" accept=".glb,.gltf,.obj" multiple className="hidden" onChange={(e) => onFiles(e.target.files)} />
        </label>
        {models.length > 0 && (
          <div className="mt-2 space-y-1">
            {models.map((m) => (
              <button key={m.id} onClick={() => placeExisting(m)} className="flex w-full items-center gap-2 rounded-lg border border-slate-200 px-2 py-1.5 text-left text-xs hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
                <Box size={14} className="text-cyan-600" />
                <span className="flex-1 truncate">{m.name}</span>
                <span className="uppercase text-slate-400">{m.format}</span>
              </button>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}
