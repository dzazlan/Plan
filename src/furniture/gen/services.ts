import type { Generator } from '../types';
import { PT, R, L, C, box, opt } from '../common';
import { glowMaterial } from '../finishes';

// Service points that electrical and plumbing runs start from or end at.

export const SERVICES: Generator[] = [
  {
    id: 'ac-outdoor', name: 'AC outdoor condenser', category: 'Fittings & Lighting',
    tags: 'energy power solar cooling', size: [0.91, 0.36, 0.66], elevation: 0, wallMount: false,
    parts: [PT.body('painted', '#e8edef'), PT.metal('chrome', '#24455a', 'Grille')],
    params: [],
    build: (c) => {
      c.k.box(c.w, c.h, c.d, 0, 0, 0, c.mat('body'));
      for (let i = 0; i < 12; i++)
        c.k.box(c.w * .74, .017, .01, 0, c.h * (.72 - i * .045), c.d / 2, c.mat('metal'));
    },
    plan: (c) => [box(c.w, c.d, .01), R(-c.w*.37, c.d/2-.04, c.w*.74, .04, {fill:'#24455a'})],
  },
  {
    id: 'pv-battery', name: 'Solar battery', category: 'Fittings & Lighting',
    tags: 'energy power solar cooling', size: [0.65, 0.34, 1], elevation: 0, wallMount: false,
    parts: [PT.body('painted', '#e8edef'), PT.metal('chrome', '#24455a', 'Grille')],
    params: [],
    build: (c) => {
      c.k.box(c.w, c.h, c.d, 0, 0, 0, c.mat('body'));
      for (let i = 0; i < 3; i++)
        c.k.box(c.w * .74, .017, .01, 0, c.h * (.72 - i * .045), c.d / 2, c.mat('metal'));
    },
    plan: (c) => [box(c.w, c.d, .01), R(-c.w*.37, c.d/2-.04, c.w*.74, .04, {fill:'#24455a'})],
  },
  {
    id: 'pv-inverter', name: 'Solar inverter', category: 'Fittings & Lighting',
    tags: 'energy power solar cooling', size: [0.48, 0.21, 0.6], elevation: 1.1, wallMount: true,
    parts: [PT.body('painted', '#e8edef'), PT.metal('chrome', '#24455a', 'Grille')],
    params: [],
    build: (c) => {
      c.k.box(c.w, c.h, c.d, 0, 0, 0, c.mat('body'));
      for (let i = 0; i < 3; i++)
        c.k.box(c.w * .74, .017, .01, 0, c.h * (.72 - i * .045), c.d / 2, c.mat('metal'));
    },
    plan: (c) => [box(c.w, c.d, .01), R(-c.w*.37, c.d/2-.04, c.w*.74, .04, {fill:'#24455a'})],
  },
  {
    id: 'elec-db',
    name: 'Distribution board (DB)',
    category: 'Fittings & Lighting',
    tags: 'consumer unit breaker panel mcb electrical db',
    size: [0.36, 0.11, 0.42],
    elevation: 1.5,
    wallMount: true,
    parts: [PT.body('painted', '#eeeeec', 'Enclosure'), PT.custom('front', 'Cover', 'plastic', '#d9dadc'), PT.metal('chrome', '#e9eaec', 'Breakers')],
    params: [{ key: 'ways', label: 'Ways (breakers)', kind: 'int', min: 4, max: 24, def: 12 }, { key: 'open', label: 'Cover open', kind: 'bool', def: false }],
    onParam: (item, key, p) => {
      if (key === 'ways') item.width = Math.max(0.24, 0.09 + p.n('ways') * 0.0225 / (p.n('ways') > 12 ? 2 : 1));
      if (key === 'ways') item.height = p.n('ways') > 12 ? 0.6 : 0.42;
    },
    build: (c) => {
      c.k.box(c.w, c.h, c.d - 0.02, 0, 0, -0.01, c.mat('body'));
      const rows = c.n('ways') > 12 ? 2 : 1;
      const per = Math.ceil(c.n('ways') / rows);
      for (let r = 0; r < rows; r++) {
        const y = c.h * (rows === 1 ? 0.45 : 0.28 + r * 0.4);
        c.k.box(c.w - 0.06, 0.012, 0.01, 0, y - 0.03, c.d / 2 - 0.02, c.mat('metal'));
        for (let i = 0; i < per; i++) c.k.box(0.016, 0.07, 0.03, -c.w / 2 + 0.04 + ((c.w - 0.08) * (i + 0.5)) / per, y - 0.035, c.d / 2 - 0.03, glowMaterial(i === 0 && r === 0 ? '#d23b3b' : '#f4f4f2', 0.02));
      }
      const door = c.k.sub(-c.w / 2, 0, c.d / 2 - 0.005, c.b('open') ? -1.9 : 0);
      door.box(c.w, c.h * 0.96, 0.012, c.w / 2, c.h * 0.02, 0, c.mat('front'));
    },
    plan: (c) => [box(c.w, c.d, 0.005), L([-c.w / 2, -c.d / 2, c.w / 2, c.d / 2]), R(-c.w / 2, c.d / 2 - 0.02, c.w, 0.02, { fill: '#1e293b' })],
  },
  {
    id: 'plumb-inlet',
    name: 'Water main / tank feed',
    category: 'Fittings & Lighting',
    tags: 'water supply inlet tank meter stop valve plumbing',
    size: [0.2, 0.2, 0.5],
    parts: [PT.custom('pipe', 'Pipe', 'plastic', '#3b82f6'), PT.metal('brass', '#c9a24a', 'Valve')],
    params: [{ key: 'meter', label: 'Water meter', kind: 'bool', def: true }],
    build: (c) => {
      c.k.cyl(0.03, 0.03, c.h, 0, 0, 0, c.mat('pipe'), 12);
      c.k.cyl(0.045, 0.045, 0.08, 0, c.h * 0.55, 0, c.mat('metal'), 12);
      c.k.box(0.12, 0.02, 0.02, 0, c.h * 0.55 + 0.1, 0, c.mat('metal'));
      if (c.b('meter')) {
        c.k.cyl(0.06, 0.06, 0.07, 0, c.h * 0.3, 0, c.mat('metal'), 16).rotation.x = Math.PI / 2;
      }
    },
    plan: () => [C(0, 0, 0.08), L([-0.06, 0, 0.06, 0]), L([0, -0.06, 0, 0.06])],
  },
  {
    id: 'plumb-heater',
    name: 'Water heater',
    category: 'Fittings & Lighting',
    tags: 'geyser boiler hot water cylinder plumbing',
    size: [0.45, 0.45, 0.75],
    elevation: 1.6,
    wallMount: true,
    parts: [PT.body('painted', '#f4f4f2', 'Tank'), PT.metal('chrome', '#e9eaec', 'Fittings')],
    params: [{ key: 'litres', label: 'Capacity', kind: 'select', def: '50', options: opt(['30', '30 L'], ['50', '50 L'], ['80', '80 L'], ['100', '100 L']) }, { key: 'on', label: 'Heating (lamp)', kind: 'bool', def: false }],
    onParam: (item, key, p) => {
      if (key === 'litres') item.height = { '30': 0.55, '50': 0.75, '80': 0.95, '100': 1.1 }[p.s('litres')] ?? 0.75;
    },
    build: (c) => {
      const r = Math.min(c.w, c.d) / 2;
      c.k.cyl(r, r, c.h - 0.1, 0, 0.05, 0, c.mat('body'), 24);
      c.k.sphere(r, 0, c.h - 0.05, 0, c.mat('body'), 1, 0.2, 1);
      c.k.sphere(r, 0, 0.05, 0, c.mat('body'), 1, 0.2, 1);
      for (const s of [-1, 1]) c.k.cyl(0.012, 0.012, 0.12, s * 0.08, -0.07, 0, c.mat('metal'), 8);
      c.k.box(0.03, 0.03, 0.01, r * 0.5, c.h * 0.4, r * 0.97, c.b('on') ? glowMaterial('#ff5a3c', 2) : glowMaterial('#999', 0.02));
    },
    plan: (c) => [C(0, 0, Math.min(c.w, c.d) / 2), L([-0.08, 0, 0.08, 0]), C(0, 0, 0.04, '#ef4444')],
  },
  {
    id: 'plumb-drain',
    name: 'Floor drain / gully',
    category: 'Fittings & Lighting',
    tags: 'floor trap drain outlet gully inspection chamber sewer plumbing',
    size: [0.15, 0.15, 0.01],
    parts: [PT.metal('brushed-steel', '#b8bcc1', 'Grate')],
    params: [{ key: 'kind', label: 'Type', kind: 'select', def: 'floor', options: opt(['floor', 'Floor drain'], ['chamber', 'Inspection chamber (outside)'], ['stack', 'Soil stack / outlet']) }],
    onParam: (item, key, p) => {
      if (key !== 'kind') return;
      const s = { floor: [0.15, 0.15, 0.01], chamber: [0.6, 0.6, 0.06], stack: [0.16, 0.16, 0.6] }[p.s('kind')] ?? [0.15, 0.15, 0.01];
      [item.width, item.depth, item.height] = s;
    },
    build: (c) => {
      if (c.s('kind') === 'stack') {
        c.k.cyl(0.055, 0.055, c.h, 0, 0, 0, glowMaterial('#9ca3af', 0.02), 16);
        return;
      }
      c.k.box(c.w, Math.max(0.006, c.h), c.d, 0, 0, 0, c.mat('metal'));
      const n = 5;
      for (let i = 0; i < n; i++) c.k.box(c.w * 0.8, 0.004, 0.008, 0, Math.max(0.006, c.h), -c.d * 0.35 + (i * c.d * 0.7) / (n - 1), glowMaterial('#333', 0));
    },
    plan: (c) => (c.s('kind') === 'stack' ? [C(0, 0, c.w / 2), C(0, 0, c.w / 4)] : [box(c.w, c.d, 0.005), L([-c.w / 2, -c.d / 2, c.w / 2, c.d / 2]), L([c.w / 2, -c.d / 2, -c.w / 2, c.d / 2])]),
  },
];
