import { useMemo, useState } from 'react';
import { PlanBuilder } from '../../templates/templates';
import { makeRoof } from '../../structure/spec';
import type { RoofType } from '../../core/types';
import { useProject } from '../../store/projectStore';
import { useUI } from '../../store/uiStore';
import { registry } from '../../core/registry';

function house(n: number, size: number, style: string, roof: RoofType, furnish: boolean) {
  const b = new PlanBuilder('Island home · ' + n + ' bedroom');
  const w = size * (n + 1),
    h = size + 5;
  const exterior = b.chain(
    [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ],
    {},
    true,
  );
  b.open(exterior[2], w / 2, 'door-single');
  b.open(exterior[3], 2, 'window');
  b.open(exterior[1], 2, 'window');
  const floor = style === 'Lagoon' ? 'tile-terrazzo' : style === 'Pearl' ? 'marble' : 'wood-oak';
  const colour = style === 'Lagoon' ? '#508c87' : style === 'Pearl' ? '#b9ac97' : '#be8561';
  for (let i = 0; i <= n; i++) {
    const x = i * size,
      bath = i === n;
    if (i) b.wall(x, 0, x, size);
    const wall = b.wall(x, size, x + size, size);
    b.open(wall, size - 0.72, 'door-single', { width: 0.85 });
    b.open(exterior[0], x + size / 2, 'window', { sill: bath ? 1.6 : 0.95, height: bath ? 0.5 : 1.1 });
    b.room(
      bath ? 'Bathroom' : 'Bedroom ' + (i + 1),
      [
        [x, 0],
        [x + size, 0],
        [x + size, size],
        [x, size],
      ],
      bath ? 'tile-white' : floor,
    );
    if (!furnish) continue;
    if (bath) {
      b.item('shower', x + 0.65, 0.65);
      b.item('toilet', x + size - 0.6, 0.5);
      b.item('vanity', x + 0.35, size - 0.85, 90);
      b.item('plumb-drain', x + 0.65, 0.65);
    } else {
      b.item('bed-double', x + 1.5, 1.2, 0, { width: 1.6, depth: 2, color: colour });
      b.item('nightstand', x + 0.35, 0.45);
      b.item('wardrobe', x + 1.1, size - 0.32, 180, { width: 1.9, depth: 0.6 });
      b.item('fan-ceiling', x + size / 2, size / 2);
    }
  }
  b.room(
    'Living & kitchen',
    [
      [0, size],
      [w, size],
      [w, h],
      [0, h],
    ],
    floor,
  );
  if (furnish) {
    b.item('sofa-3', 1, size + 2.6, 90, { color: colour });
    b.item('rug', 2.2, size + 2.6, 90);
    b.item('coffee-table', 2.25, size + 2.6, 90);
    b.item('fridge', w - 0.5, size + 1.5);
    b.item('k-sink', w - 0.36, size + 2.6, -90, { width: 1 });
    b.item('stove', w - 0.36, size + 3.6, -90);
    b.item('kitchen-counter', w - 0.36, size + 4.45, -90, { width: 0.86 });
    b.item('dining-table-4', w - 2.7, size + 2.35);
    for (const offset of [-1, 1])
      b.item('dining-chair', w - 2.7, size + 2.35 + offset, offset === 1 ? 0 : 180);
    b.item('pendant-light', w - 2.7, size + 2.35);
  }
  b.p.roofs.push(
    makeRoof(
      b.level,
      exterior.map((q) => q.a),
      roof,
    ),
  );
  return b.p;
}
export default function HomeGuide() {
  const [n, N] = useState(2),
    [size, S] = useState(4),
    [style, C] = useState('Lagoon'),
    [roof, R] = useState<RoofType>('flat'),
    [furnish, F] = useState(true);
  const home = useMemo(() => house(n, size, style, roof, furnish), [n, size, style, roof, furnish]);
  const width = (n + 1) * size,
    height = size + 5;
  function apply() {
    const store = useProject.getState();
    if (!window.confirm('Replace the current drawing with this home? You can undo this change.')) return;
    store.mutate((d) => {
      Object.assign(d, structuredClone(home), { site: d.site, energy: d.energy });
    });
    useUI
      .getState()
      .set({
        activeLevelId: home.levels[0].id,
        view: '2d',
        selection: null,
        multi: [],
        tool: 'select',
        sidebarTab: 'build',
        sidebarOpen: window.innerWidth >= 700,
      });
    setTimeout(() => registry.fit2d?.(), 100);
  }
  return (
    <div className="energy">
      <div className="lagoon">
        <small>HOME STUDIO</small>
        <h2>Design my home</h2>
        <p>Start with a single-storey layout.</p>
      </div>
      <label>
        Bedrooms
        <select value={n} onChange={(a) => N(+a.target.value)}>
          {[1, 2, 3, 4].map((i) => (
            <option key={i}>{i}</option>
          ))}
        </select>
      </label>
      <label>
        Room width
        <select value={size} onChange={(a) => S(+a.target.value)}>
          {[3.6, 4, 4.5].map((i) => (
            <option key={i} value={i}>
              {i} m
            </option>
          ))}
        </select>
      </label>
      <label>
        Finishes
        <select value={style} onChange={(a) => C(a.target.value)}>
          {['Lagoon', 'Pearl', 'Timber'].map((i) => (
            <option key={i}>{i}</option>
          ))}
        </select>
      </label>
      <label>
        Roof
        <select value={roof} onChange={(a) => R(a.target.value as RoofType)}>
          {['flat', 'gable', 'hip', 'shed'].map((i) => (
            <option key={i}>{i}</option>
          ))}
        </select>
      </label>
      <label>
        Include furniture
        <input type="checkbox" checked={furnish} onChange={(a) => F(a.target.checked)} />
      </label>
      <svg
        viewBox={[-0.2, -0.2, width + 0.4, height + 0.4].join(' ')}
        aria-label="Home preview"
        className="w-full max-h-60"
      >
        {home.rooms.map((r) => (
          <polygon
            key={r.id}
            points={r.points.map((p) => p.x + ',' + p.y).join(' ')}
            fill={r.floorColor}
            stroke="#20514d"
            strokeWidth=".12"
          />
        ))}
        {home.items
          .filter((i) => i.elevation < 1)
          .map((i) => (
            <rect
              key={i.id}
              x={i.x - i.width / 2}
              y={i.y - i.depth / 2}
              width={i.width}
              height={i.depth}
              transform={'rotate(' + (i.rotation * 180) / Math.PI + ' ' + i.x + ' ' + i.y + ')'}
              fill={i.color}
              stroke="#1a4248"
              strokeWidth=".04"
              rx=".08"
            />
          ))}
      </svg>
      <article>
        {width.toFixed(1)} × {height} m · {(width * height).toFixed(1)} m² · {home.items.length} items
      </article>
      <p>
        One bathroom and an open kitchen. Check fit, circulation and setbacks before building. This
        replaces the drawing and keeps site and energy settings.
      </p>
      <button className="primary" onClick={apply}>
        Use this layout
      </button>
    </div>
  );
}
