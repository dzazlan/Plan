import {routers} from '../../core/routers';
import type { Generator } from '../types';
import { PT, R, L, C, box, opt } from '../common';
import { glowMaterial } from '../finishes';

// Network and data equipment: the points that data (Cat6) and fibre runs start from or end at.
// Wall-mounted items follow the DB convention: back on the wall at -z, front face at +z.

const LED_GREEN = () => glowMaterial('#22c55e', 1.2);
const LED_BLUE = () => glowMaterial('#38bdf8', 1.2);
const PORT = () => glowMaterial('#1f2937', 0);

/** Rack height in metres for a U count (1U = 44.45 mm) plus top/bottom frame. */
const rackH = (u: number) => u * 0.04445 + 0.1;

export const NETWORK: Generator[] = [
  {
    id: 'net-rack',
    name: 'Wall-mount network rack / cabinet',
    category: 'Network & Data',
    tags: 'network cabinet rack 19 inch server data comms patch wall mount enclosure',
    size: [0.6, 0.45, rackH(9)],
    elevation: 1.6,
    wallMount: true,
    parts: [PT.body('painted', '#2b2f36', 'Cabinet'), PT.glass('glass-tinted', '#4b5563', 'Door glass'), PT.metal('brushed-steel', '#9ca3af', 'Rails & panels')],
    params: [
      { key: 'u', label: 'Rack size', kind: 'select', def: '9', options: opt(['6', '6U'], ['9', '9U'], ['12', '12U'], ['15', '15U'], ['18', '18U']) },
      { key: 'depth', label: 'Depth', kind: 'select', def: '450', options: opt(['350', '350 mm'], ['450', '450 mm'], ['600', '600 mm']) },
      { key: 'patch', label: 'Patch panel', kind: 'bool', def: true },
      { key: 'switch', label: 'Network switch', kind: 'bool', def: true },
      { key: 'router', label: 'Router / firewall shelf', kind: 'bool', def: true },
      { key: 'pdu', label: 'Power strip (PDU)', kind: 'bool', def: true },
      { key: 'open', label: 'Door open', kind: 'bool', def: false },
    ],
    onParam: (item, key, p) => {
      if (key === 'u') item.height = rackH(Number(p.s('u')) || 9);
      if (key === 'depth') item.depth = (Number(p.s('depth')) || 450) / 1000;
    },
    build: (c) => {
      const t = 0.015;
      const body = c.mat('body');
      // Shell: back, sides, top, bottom
      c.k.box(c.w, c.h, t, 0, 0, -c.d / 2 + t / 2, body);
      for (const s of [-1, 1]) c.k.box(t, c.h, c.d - t, s * (c.w / 2 - t / 2), 0, t / 2, body);
      c.k.box(c.w, t, c.d - t, 0, c.h - t, t / 2, body);
      c.k.box(c.w, t, c.d - t, 0, 0, t / 2, body);
      // 19" rails
      const railX = 0.4826 / 2;
      for (const s of [-1, 1]) c.k.box(0.016, c.h - 0.06, 0.02, s * railX, 0.03, c.d / 2 - 0.06, c.mat('metal'));
      // Equipment, stacked from the top down in 1U slots
      const U = 0.04445;
      let top = c.h - 0.05;
      const unit = (h: number, color: string, ports: number, led: boolean) => {
        const y = top - h;
        c.k.box(0.44, h - 0.004, c.d * 0.6, 0, y, c.d / 2 - 0.05 - c.d * 0.3, glowMaterial(color, 0));
        c.k.box(0.4826, h - 0.004, 0.004, 0, y, c.d / 2 - 0.05, glowMaterial(color, 0));
        const rows = h > U * 1.5 ? 2 : 1;
        const per = Math.ceil(ports / rows);
        for (let r = 0; r < rows; r++) for (let i = 0; i < per; i++) {
          const x = -0.18 + (0.36 * (i + 0.5)) / per;
          c.k.box(0.011, 0.009, 0.003, x, y + h * (rows === 1 ? 0.35 : 0.2 + r * 0.45), c.d / 2 - 0.047, PORT());
        }
        if (led) c.k.box(0.006, 0.006, 0.003, 0.21, y + h * 0.6, c.d / 2 - 0.047, LED_GREEN());
        top = y;
      };
      if (c.b('patch')) unit(U, '#111827', 24, false);
      if (c.b('patch') && c.b('switch')) unit(U, '#374151', 0, false); // cable manager
      if (c.b('switch')) unit(U, '#1f2937', 24, true);
      if (c.b('router')) {
        // Cantilever shelf with a router and an ONT sitting on it
        const y = top - U * 2;
        c.k.box(0.44, 0.004, c.d * 0.6, 0, y, c.d / 2 - 0.05 - c.d * 0.3, c.mat('metal'));
        c.k.soft(0.24, 0.04, 0.16, -0.08, y + 0.004, c.d / 2 - 0.16, glowMaterial('#f8fafc', 0), 0.01);
        c.k.box(0.005, 0.005, 0.003, -0.12, y + 0.03, c.d / 2 - 0.08, LED_BLUE());
        c.k.soft(0.12, 0.035, 0.1, 0.13, y + 0.004, c.d / 2 - 0.14, glowMaterial('#e5e7eb', 0), 0.008);
        top = y;
      }
      if (c.b('pdu') && top - U > 0.04) {
        const y = 0.04;
        c.k.box(0.4826, U - 0.004, 0.05, 0, y, c.d / 2 - 0.08, glowMaterial('#111827', 0));
        for (let i = 0; i < 6; i++) c.k.box(0.03, 0.025, 0.003, -0.17 + i * 0.065, y + 0.008, c.d / 2 - 0.054, glowMaterial('#f1f5f9', 0));
      }
      // Glass door, hinged on the left
      const door = c.k.sub(-c.w / 2, 0, c.d / 2, c.b('open') ? -1.9 : 0);
      door.box(c.w, c.h, 0.012, c.w / 2, 0, 0, body);
      door.box(c.w - 0.08, c.h - 0.08, 0.014, c.w / 2, 0.04, 0, c.mat('glass'));
      door.box(0.02, 0.1, 0.02, c.w - 0.03, c.h / 2 - 0.05, 0.015, c.mat('metal'));
    },
    plan: (c) => [box(c.w, c.d, 0.005), R(-c.w / 2, c.d / 2 - 0.02, c.w, 0.02, { fill: '#1e293b' }), L([-0.24, -c.d / 2 + 0.04, -0.24, c.d / 2 - 0.04]), L([0.24, -c.d / 2 + 0.04, 0.24, c.d / 2 - 0.04]), L([-c.w / 2, -c.d / 2, c.w / 2, c.d / 2], false, { dash: true })],
  },
  {
    id: 'net-fiber-box',
    name: 'Fibre wall box (ONT / termination)',
    category: 'Network & Data',
    tags: 'fiber fibre optic ftth ont onu termination box splice isp internet gpon wall',
    size: [0.2, 0.06, 0.25],
    elevation: 1.5,
    wallMount: true,
    parts: [PT.body('plastic', '#f5f5f4', 'Box'), PT.custom('accent', 'Fibre accent', 'plastic', '#16a34a')],
    params: [
      { key: 'kind', label: 'Type', kind: 'select', def: 'atb', options: opt(['atb', 'Fibre termination box (ATB)'], ['ont', 'ONT / fibre modem'], ['both', 'Termination box + ONT']) },
      { key: 'ports', label: 'SC adaptors', kind: 'int', min: 1, max: 8, def: 2 },
    ],
    onParam: (item, key, p) => {
      if (key === 'kind') {
        const s = { atb: [0.2, 0.06, 0.25], ont: [0.18, 0.04, 0.14], both: [0.3, 0.07, 0.3] }[p.s('kind')] ?? [0.2, 0.06, 0.25];
        [item.width, item.depth, item.height] = s;
      }
    },
    build: (c) => {
      const k = c.s('kind');
      c.k.soft(c.w, c.h, c.d, 0, 0, 0, c.mat('body'), 0.01);
      // Front cover seam and badge stripe
      c.k.box(c.w * 0.9, 0.004, 0.003, 0, c.h * 0.78, c.d / 2, c.mat('accent'));
      const n = c.n('ports');
      for (let i = 0; i < n; i++) c.k.box(0.012, 0.012, 0.004, -c.w * 0.35 + (c.w * 0.7 * (i + 0.5)) / n, 0.02, c.d / 2, glowMaterial(i % 2 ? '#2563eb' : '#16a34a', 0));
      if (k !== 'atb') {
        for (let i = 0; i < 4; i++) c.k.box(0.008, 0.008, 0.003, -c.w * 0.3 + i * 0.022, c.h * 0.6, c.d / 2, i === 2 ? glowMaterial('#f59e0b', 1) : LED_GREEN());
      }
      // Drop cable entry at the bottom
      c.k.cyl(0.006, 0.006, 0.1, -c.w * 0.3, -0.1, 0, c.mat('accent'), 8);
    },
    plan: (c) => [box(c.w, c.d, 0.005), R(-c.w / 2, c.d / 2 - 0.012, c.w, 0.012, { fill: '#16a34a' }), C(0, 0, 0.02, '#16a34a')],
  },
  {
    id: 'net-router',
    name: 'Wi-Fi router',
    category: 'Network & Data',
    tags: 'wifi wireless router modem mesh gateway internet '+Object.values(routers).map(m=>m.label).join(' '),
    size: [0.22, 0.15, 0.04],
    elevation: 0.75,
    parts: [PT.body('plastic', '#f8fafc', 'Case'), PT.custom('ant', 'Antennas', 'plastic', '#111827')],
    params: [
      { key: 'style', label: 'Style', kind: 'select', def: 'antenna', options: opt(['antenna', 'With antennas'], ['mesh', 'Mesh node (tower)']) },
      { key: 'antennas', label: 'Antennas', kind: 'int', min: 0, max: 6, def: 4 },
    ],
    onParam: (item, key, p) => {
      if (key === 'style') {
        const m = p.s('style') === 'mesh';
        [item.width, item.depth, item.height] = m ? [0.11, 0.11, 0.18] : [0.22, 0.15, 0.04];
      }
    },
    build: (c) => {
      if (c.s('style') === 'mesh') {
        if(c.item.customParams?.routerModel==='x20'){
          c.k.cyl(c.w/2,c.w/2,c.h,0,0,0,c.mat('body'),48).scale.z=c.d/c.w;
          c.k.cyl(c.w*.44,c.w*.44,.002,0,c.h,0,PORT(),48).scale.z=c.d/c.w;
        }else c.k.soft(c.w, c.h, c.d, 0, 0, 0, c.mat('body'), 0.03);
        c.k.box(0.006, 0.006, 0.003, 0, c.h * 0.85, c.d / 2, LED_BLUE());
        return;
      }
      c.k.soft(c.w, c.h, c.d, 0, 0, 0, c.mat('body'), 0.012);
      for (let i = 0; i < 5; i++) c.k.box(0.006, 0.005, 0.003, -c.w * 0.3 + i * 0.025, c.h * 0.55, c.d / 2, i === 0 ? LED_BLUE() : LED_GREEN());
      for(let j=0;j<12;j++) c.k.box(.002,.001,c.d*.35,(j-5.5)*c.w*.055,c.h,-c.d*.15,PORT());
      const n = c.n('antennas');
      for (let i = 0; i < n; i++) {
        const x = -c.w / 2 + 0.02 + ((c.w - 0.04) * i) / Math.max(1, n - 1);
        c.k.box(0.012, Math.min(.16,c.w*.72), 0.006, n === 1 ? 0 : x, c.h, -c.d / 2 + 0.01, c.mat('ant'));
      }
    },
    plan: (c) => (c.s('style') === 'mesh' ? [C(0, 0, c.w / 2), C(0, 0, c.w / 5, '#38bdf8')] : [box(c.w, c.d, 0.01), L(arcPts3(0, 0, 0.05)), L(arcPts3(0, 0, 0.08)), C(0, 0.01, 0.012, '#38bdf8')]),
  },
  {
    id: 'net-switch',
    name: 'Network switch',
    category: 'Network & Data',
    tags: 'ethernet switch lan gigabit poe hub',
    size: [0.26, 0.12, 0.03],
    elevation: 0.75,
    parts: [PT.body('painted', '#334155', 'Case')],
    params: [
      { key: 'ports', label: 'Ports', kind: 'select', def: '8', options: opt(['5', '5-port'], ['8', '8-port'], ['16', '16-port'], ['24', '24-port (rack)']) },
      { key: 'poe', label: 'PoE (powers APs / cameras)', kind: 'bool', def: true },
    ],
    onParam: (item, key, p) => {
      if (key === 'ports') item.width = { '5': 0.15, '8': 0.2, '16': 0.33, '24': 0.44 }[p.s('ports')] ?? 0.2;
    },
    build: (c) => {
      c.k.box(c.w, c.h, c.d, 0, 0, 0, c.mat('body'));
      const n = Number(c.s('ports')) || 8;
      const rows = n > 16 ? 2 : 1;
      const per = Math.ceil(n / rows);
      for (let r = 0; r < rows; r++)
        for (let i = 0; i < per; i++) {
          const x = -c.w * 0.42 + (c.w * 0.8 * (i + 0.5)) / per;
          c.k.box(Math.min(0.012, (c.w * 0.7) / per), 0.009, 0.003, x, c.h * (rows === 1 ? 0.3 : 0.12 + r * 0.45), c.d / 2, PORT());
          c.k.box(0.003, 0.003, 0.003, x, c.h * (rows === 1 ? 0.72 : 0.9), c.d / 2, c.b('poe') && i % 3 === 0 ? glowMaterial('#f59e0b', 1) : LED_GREEN());
        }
    },
    plan: (c) => {
      const n = Math.min(12, Number(c.s('ports')) || 8);
      const marks = Array.from({ length: n }, (_, i) => R(-c.w * 0.42 + (c.w * 0.84 * i) / n, c.d / 2 - 0.025, (c.w * 0.84) / n - 0.004, 0.015, { fill: '#1f2937' }));
      return [box(c.w, c.d, 0.005), ...marks];
    },
  },
  {
    id: 'net-patch-panel',
    name: 'Patch panel',
    category: 'Network & Data',
    tags: 'patch panel cat6 keystone rack 19 inch termination punch down',
    size: [0.48, 0.12, 0.045],
    elevation: 1.8,
    wallMount: true,
    parts: [PT.body('painted', '#111827', 'Panel'), PT.metal('brushed-steel', '#9ca3af', 'Bracket')],
    params: [{ key: 'ports', label: 'Ports', kind: 'select', def: '24', options: opt(['12', '12-port'], ['24', '24-port'], ['48', '48-port (2U)']) }],
    onParam: (item, key, p) => {
      if (key === 'ports') item.height = p.s('ports') === '48' ? 0.089 : 0.045;
    },
    build: (c) => {
      // Wall bracket and panel
      for (const s of [-1, 1]) c.k.box(0.02, c.h, c.d, s * (c.w / 2 - 0.01), 0, 0, c.mat('metal'));
      c.k.box(c.w, c.h, 0.004, 0, 0, c.d / 2 - 0.002, c.mat('body'));
      const n = Number(c.s('ports')) || 24;
      const rows = n > 24 ? 2 : 1;
      const per = n / rows;
      for (let r = 0; r < rows; r++)
        for (let i = 0; i < per; i++) {
          const g = Math.floor(i / 6);
          const x = -0.2 + ((0.4 - 0.012 * 3) * (i + 0.5)) / per + g * 0.012;
          c.k.box(0.011, 0.009, 0.003, x, c.h * (rows === 1 ? 0.3 : 0.15 + r * 0.5), c.d / 2, glowMaterial('#f8fafc', 0));
        }
    },
    plan: (c) => [box(c.w, c.d, 0.003), R(-c.w / 2 + 0.02, c.d / 2 - 0.01, c.w - 0.04, 0.01, { fill: '#111827' })],
  },
  {
    id: 'net-ap',
    name: 'Wi-Fi access point (ceiling)',
    category: 'Network & Data',
    tags: 'wifi access point wap ap ceiling wireless poe unifi',
    size: [0.2, 0.2, 0.035],
    elevation: 2.65,
    ceilingMount: true,
    parts: [PT.body('plastic', '#f8fafc', 'Housing')],
    params: [{ key: 'shape', label: 'Shape', kind: 'select', def: 'round', options: opt(['round', 'Round disc'], ['square', 'Square']) }, { key: 'ring', label: 'Status ring lit', kind: 'bool', def: true }],
    build: (c) => {
      const r = Math.min(c.w, c.d) / 2;
      if (c.s('shape') === 'square') c.k.soft(c.w, c.h, c.d, 0, 0, 0, c.mat('body'), 0.012);
      else c.k.cyl(r, r * 0.92, c.h, 0, 0, 0, c.mat('body'), 32);
      if (c.b('ring')) c.k.cyl(r * 0.35, r * 0.35, 0.003, 0, -0.002, 0, LED_BLUE(), 24);
    },
    plan: (c) => {
      const r = Math.min(c.w, c.d) / 2;
      return [c.s('shape') === 'square' ? box(c.w, c.d, 0.02) : C(0, 0, r), L(arcPts3(0, 0.02, r * 0.45)), L(arcPts3(0, 0.02, r * 0.7)), C(0, 0, r * 0.12, '#38bdf8')];
    },
  },
  {
    id: 'net-socket',
    name: 'LAN wall socket (RJ45 keystone)',
    category: 'Network & Data',
    tags: 'lan ethernet rj45 cat6 keystone data outlet network point wall jack tv coax',
    size: [0.086, 0.03, 0.086],
    elevation: 0.3,
    wallMount: true,
    parts: [PT.body('plastic', '#fbfbfa', 'Plate'), PT.custom('jack', 'Jack', 'plastic', '#2563eb')],
    params: [
      { key: 'ports', label: 'RJ45 ports', kind: 'int', min: 1, max: 4, def: 2 },
      { key: 'tv', label: 'TV coax outlet', kind: 'bool', def: false },
    ],
    onParam: (item, key, p) => {
      if (key === 'ports' || key === 'tv') item.width = p.n('ports') + (p.b('tv') ? 1 : 0) > 2 ? 0.146 : 0.086;
    },
    build: (c) => {
      c.k.soft(c.w, c.h, 0.01, 0, 0, -c.d / 2 + 0.005, c.mat('body'), 0.004);
      const n = c.n('ports');
      const slots = n + (c.b('tv') ? 1 : 0);
      for (let i = 0; i < slots; i++) {
        const x = -c.w / 2 + (c.w * (i + 0.5)) / slots;
        if (i < n) c.k.box(0.016, 0.014, 0.004, x, c.h * 0.43, -c.d / 2 + 0.011, c.mat('jack'));
        else c.k.cyl(0.006, 0.006, 0.008, x, c.h * 0.5, -c.d / 2 + 0.012, glowMaterial('#d4d4d8', 0), 12).rotation.x = Math.PI / 2;
      }
    },
    // Standard data-outlet symbol: triangle on the wall face.
    plan: (c) => [L([-0.045, -c.d / 2, 0.045, -c.d / 2, 0, c.d / 2 + 0.06], true, { fill: '#2563eb' })],
  },
  {
    id: 'net-cctv',
    name: 'CCTV / IP camera',
    category: 'Network & Data',
    tags: 'cctv ip camera security poe dome bullet surveillance',
    size: [0.12, 0.12, 0.1],
    elevation: 2.6,
    wallMount: true,
    parts: [PT.body('plastic', '#f8fafc', 'Housing'), PT.custom('lens', 'Lens', 'plastic', '#111827')],
    params: [{ key: 'style', label: 'Style', kind: 'select', def: 'dome', options: opt(['dome', 'Dome'], ['bullet', 'Bullet']) }],
    build: (c) => {
      if (c.s('style') === 'bullet') {
        c.k.box(0.05, 0.05, 0.06, 0, c.h * 0.4, -c.d / 2 + 0.03, c.mat('body'));
        const b = c.k.cyl(0.035, 0.035, 0.16, 0, c.h * 0.65, 0, c.mat('body'), 20);
        b.rotation.x = Math.PI / 2 - 0.3;
        c.k.cyl(0.022, 0.022, 0.01, 0, c.h * 0.55, c.d / 2 + 0.02, c.mat('lens'), 16).rotation.x = Math.PI / 2;
        return;
      }
      c.k.box(c.w * 0.6, 0.04, 0.02, 0, c.h * 0.5, -c.d / 2 + 0.01, c.mat('body'));
      c.k.sphere(0.055, 0, c.h * 0.5, 0, c.mat('lens'), 1, 0.9, 1);
      c.k.cyl(0.06, 0.06, 0.02, 0, c.h * 0.5, 0, c.mat('body'), 24);
    },
    plan: () => [C(0, 0, 0.05), L([-0.05, 0.02, 0, 0.25, 0.05, 0.02], false, { dash: true })],
  },
];

/** Half-arc (wifi wave) facing +y in plan. */
function arcPts3(cx: number, cy: number, r: number): number[] {
  const pts: number[] = [];
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI / 4 + (Math.PI / 2) * (i / 8);
    pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  return pts;
}
