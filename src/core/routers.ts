import type { Item } from './types';

interface Preset {
  label: string;
  standard: string;
  mm: [number, number, number];
  antennas: number;
  color: string;
  tower?: boolean;
  single?: boolean;
}

// Approximate enclosure sizes, excluding antennas. Hardware revisions vary.
export const routers: Record<string, Preset> = {
  hax2: {
    label: 'Huawei WiFi AX2',
    standard: 'Wi-Fi 6 · AX1500',
    mm: [258, 164, 29],
    antennas: 4,
    color: '#fafafa',
  },
  hax3: {
    label: 'Huawei WiFi AX3',
    standard: 'Wi-Fi 6 · AX3000',
    mm: [225, 148, 45],
    antennas: 4,
    color: '#f7fafc',
  },
  hmesh3: {
    label: 'Huawei WiFi Mesh 3',
    standard: 'Wi-Fi 6 · AX3000 mesh',
    mm: [70, 107, 174],
    antennas: 0,
    tower: true,
    color: '#f6f7f8',
  },
  hws5200: {
    label: 'Huawei WiFi WS5200 (new)',
    standard: 'Wi-Fi 5 · AC1200',
    mm: [205, 120, 34],
    antennas: 4,
    color: '#fafafa',
  },
  hbe3: {
    label: 'Huawei WiFi BE3 Pro',
    standard: 'Wi-Fi 7 · dual band',
    mm: [178, 225, 60],
    antennas: 4,
    color: '#292e35',
  },
  ax55: {
    label: 'TP-Link Archer AX55',
    standard: 'Wi-Fi 6 · AX3000',
    mm: [261, 135, 41],
    antennas: 4,
    color: '#24282e',
  },
  x20: {
    label: 'TP-Link Deco X20',
    standard: 'Wi-Fi 6 · AX1800 mesh',
    mm: [110, 110, 114],
    antennas: 0,
    color: '#f1f5f9',
    tower: true,
  },
  wr840: {
    label: 'TP-Link TL-WR840N',
    standard: 'Wi-Fi 4 · N300',
    mm: [182, 128, 35],
    antennas: 2,
    color: '#f6f7f8',
    single: true,
  },
  ax53: {
    label: 'ASUS RT-AX53U',
    standard: 'Wi-Fi 6 · AX1800',
    mm: [190, 126, 44],
    antennas: 4,
    color: '#252936',
  },
  hap: {
    label: 'MikroTik hAP ax²',
    standard: 'Wi-Fi 6 · AX1800',
    mm: [120, 101, 37],
    antennas: 0,
    color: '#1c2027',
  },
  beryl: {
    label: 'GL.iNet Beryl AX (GL-MT3000)',
    standard: 'Wi-Fi 6 · AX3000',
    mm: [120, 83, 34],
    antennas: 2,
    color: '#195e77',
  },
};
export function preset(item: Pick<Item, 'customParams'>) {
  const key = String(item.customParams?.routerModel ?? '');
  return Object.hasOwn(routers, key) ? routers[key] : undefined;
}
export function applyRouter(item: Item, key: string) {
  const m = Object.hasOwn(routers, key) ? routers[key] : undefined;
  item.customParams = { ...item.customParams, routerModel: m ? key : 'custom' };
  if (!m) return;
  [item.width, item.depth, item.height] = m.mm.map((x) => x / 1000);
  item.color = m.color;
  if (item.partMaterials) delete item.partMaterials.body;
  Object.assign(item.customParams, { style: m.tower ? 'mesh' : 'antenna', antennas: m.antennas });
}
