import { useEffect, useMemo, useState } from 'react';
import { Search, Upload, Box, ChevronRight, X } from 'lucide-react';
import { CATALOG, CUSTOM_MODEL_ID, type CatalogEntry, type CatalogGroup } from '../../core/catalog';
import { useUI } from '../../store/uiStore';
import { thumbnailFor, thumbnailForItem } from '../../view3d/thumbnails';
import { FURN_CATEGORIES } from '../../furniture/registry';
import { useFavorites, type Favorite } from '../../store/favorites';
import { Section } from '../common';
import { importModelFile } from '../../io/importModel';
import { allModels, type StoredModel } from '../../io/modelStore';
import { useProject, mutate, getProject } from '../../store/projectStore';
import { makeItem } from '../../core/factory';
import { activeLevelId } from '../../store/actions';
import { boundsOf } from '../../core/geometry';

function Thumb({ id }: { id: string }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    let alive = true;
    thumbnailFor(id).then((u) => alive && setSrc(u));
    return () => {
      alive = false;
    };
  }, [id]);
  if(src==="") return <div className="grid h-full place-items-center text-teal-600"><Box size={26}/></div>;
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
      onClick={() => useUI.getState().set({ sidebarOpen:window.innerWidth>=768, tool: active ? 'select' : 'item', placeCatalogId: entry.id, placeModelId: undefined, selection: null })}
      data-tip={`${entry.name} — tap to choose a spot in 2D or 3D, or drag it in`}
      className={`tip group flex flex-col overflow-hidden rounded-lg border text-left transition ${active ? 'border-cyan-500 ring-1 ring-cyan-500' : 'border-slate-200 hover:border-slate-300 hover:shadow-sm dark:border-slate-700 dark:hover:border-slate-500'}`}
    >
      <div className="aspect-square w-full bg-gradient-to-b from-slate-50 to-slate-100 p-1 dark:from-slate-800 dark:to-slate-900">
        <Thumb id={entry.id} />
      </div>
      <div className="truncate px-1.5 py-1 text-[10.5px] font-medium text-slate-700 dark:text-slate-200">{entry.name}</div>
    </button>
  );
}

const OPEN_KEY = 'fps.furnish.open.v1';
const loadOpen = (): Record<string, boolean> => {
  try {
    return JSON.parse(localStorage.getItem(OPEN_KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
};

const OTHER: Record<CatalogGroup, string> = { home: 'More home items', office: 'Office', outdoor: 'Outdoor & garden', lighting: 'More lights', build: 'Structure' };

function FavoriteTile({ fav }: { fav: Favorite }) {
  const tool = useUI((s) => s.tool);
  const placing = useUI((s) => s.placeCatalogId);
  const remove = useFavorites((s) => s.remove);
  const ref = `fav:${fav.id}`;
  const active = tool === 'item' && placing === ref;
  const [src, setSrc] = useState('');
  useEffect(() => {
    let alive = true;
    thumbnailForItem(fav.item).then((u) => alive && setSrc(u));
    return () => {
      alive = false;
    };
  }, [fav]);
  return (
    <div className={`group relative flex flex-col overflow-hidden rounded-lg border ${active ? 'border-cyan-500 ring-1 ring-cyan-500' : 'border-slate-200 dark:border-slate-700'}`}>
      <button
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData('application/x-fps', JSON.stringify({ type: 'favorite', id: fav.id }));
          e.dataTransfer.effectAllowed = 'copy';
        }}
        onClick={() => useUI.getState().set({ sidebarOpen:window.innerWidth>=768, tool: active ? 'select' : 'item', placeCatalogId: ref, placeModelId: undefined, selection: null })}
        className="text-left"
        title={`${fav.name}: tap to choose a spot in 2D or 3D, or drag it in`}
      >
        <div className="aspect-square w-full bg-gradient-to-b from-rose-50 to-slate-100 p-1 dark:from-slate-800 dark:to-slate-900">
          {src ? <img src={src} alt="" className="h-full w-full object-contain" draggable={false} /> : <div className="h-full w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800" />}
        </div>
        <div className="truncate px-1.5 py-1 text-[10.5px] font-medium text-slate-700 dark:text-slate-200">{fav.name}</div>
      </button>
      <button onClick={() => remove(fav.id)} className="absolute right-0.5 top-0.5 hidden rounded bg-white/90 p-0.5 text-slate-500 hover:text-red-600 group-hover:block dark:bg-slate-900/90" title="Remove favourite">
        <X size={12} />
      </button>
    </div>
  );
}

function Collapsible({ id, title, count, open, onToggle, children }: { id: string; title: string; count: number; open: boolean; onToggle: (id: string) => void; children: React.ReactNode }) {
  return (
    <div className="border-b border-slate-200 dark:border-slate-800">
      <button onClick={() => onToggle(id)} className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/60" aria-expanded={open}>
        <ChevronRight size={14} className={`shrink-0 transition ${open ? 'rotate-90' : ''}`} />
        <span className="flex-1">{title}</span>
        <span className="rounded-full bg-slate-100 px-1.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800">{count}</span>
      </button>
      {open && <div className="grid grid-cols-3 gap-1.5 px-3 pb-3">{children}</div>}
    </div>
  );
}

export default function FurnishPanel() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>(() => ({ 'Maldivian Joali & Outdoor Seating': true, favorites: true, ...loadOpen() }));
  const [models, setModels] = useState<StoredModel[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const items = useProject((s) => s.project.items);
  const favorites = useFavorites((s) => s.list);

  useEffect(() => {
    allModels()
      .then(setModels)
      .catch(() => setModels([]));
  }, [items.length]);

  const toggle = (id: string) =>
    setOpen((o) => {
      const n = { ...o, [id]: !o[id] };
      try {
        localStorage.setItem(OPEN_KEY, JSON.stringify(n));
      } catch {
        /* ignore */
      }
      return n;
    });

  const s = q.trim().toLowerCase();
  const match = (c: CatalogEntry) => !s || `${c.name} ${c.category} ${c.tags ?? ''}`.toLowerCase().includes(s);
  const sections = useMemo(() => {
    const out: { id: string; title: string; entries: CatalogEntry[] }[] = [];
    for (const cat of FURN_CATEGORIES) out.push({ id: cat, title: cat, entries: CATALOG.filter((c) => c.furnCategory === cat && match(c)) });
    for (const g of ['home', 'outdoor', 'office', 'lighting'] as CatalogGroup[])
      out.push({ id: `other-${g}`, title: OTHER[g], entries: CATALOG.filter((c) => !c.generated && !c.hidden && c.group === g && match(c)) });
    return out.filter((x) => x.entries.length);
  }, [s]); // eslint-disable-line react-hooks/exhaustive-deps
  const favs = favorites.filter((f) => !s || f.name.toLowerCase().includes(s));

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
            placeholder="Search furniture, fittings, joali…"
            className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-7 pr-2 text-sm outline-none focus:border-cyan-500 dark:border-slate-600 dark:bg-slate-900"
          />
        </div>
      </div>
      {favs.length > 0 && (
        <Collapsible id="favorites" title="My Favorites" count={favs.length} open={!!s || !!open.favorites} onToggle={toggle}>
          {favs.map((f) => (
            <FavoriteTile key={f.id} fav={f} />
          ))}
        </Collapsible>
      )}
      {sections.map((sec) => (
        <Collapsible key={sec.id} id={sec.id} title={sec.title} count={sec.entries.length} open={!!s || !!open[sec.id]} onToggle={toggle}>
          {sec.entries.map((c) => (
            <CatalogTile key={c.id} entry={c} />
          ))}
        </Collapsible>
      ))}
      {sections.length === 0 && favs.length === 0 && <p className="p-4 text-sm text-slate-500">Nothing matches “{q}”.</p>}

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
