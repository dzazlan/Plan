import assert from 'node:assert/strict';
import { signalAt } from '../src/core/wifi.ts';
const router = { x: 0, y: 0 },
  target = { x: 12, y: 0 };
const wall = { a: { x: 6, y: -5 }, b: { x: 6, y: 5 }, bulge: 0, material: 'concrete' };
const direct = signalAt([router], [], '5')(target);
const blocked = signalAt([router], [wall], '5')(target);
assert.ok(direct > -67 && blocked < -75);
assert.ok(signalAt([router], [wall], '2.4')(target) > blocked);
assert.ok(signalAt([router, target], [wall], '5')(target) > direct);
assert.equal(signalAt([router], [{ ...wall, a: { x: 6, y: 2 } }], '5')(target), direct);
const legacy = { ...router, customParams: { routerModel: 'wr840' } };
assert.equal(signalAt([legacy], [], '5')(target), -Infinity);
assert.ok(Number.isFinite(signalAt([legacy], [], '2.4')(target)));
assert.equal(signalAt([legacy, router], [], '5')(target), direct);
import { weakRooms, reference } from '../src/core/wifi.ts';
const huawei = { ...router, customParams: { routerModel: 'hax3' } };
const old = { ...router, customParams: { routerModel: 'hws5200' } };
const pt = { x: 25, y: 0 };
assert.ok(signalAt([huawei], [], '5')(pt) > -75);
assert.ok(signalAt([old], [], '5')(pt) < -75);
huawei.customParams[reference(huawei, '5').key] = -45;
assert.equal(reference(huawei, '5').db, -45);
assert.equal(reference(huawei, '2.4').measured, false);
assert.equal(
  weakRooms(
    [{ name: 'Test', points: [pt, { x: 26, y: 0 }, { x: 26, y: 1 }, { x: 25, y: 1 }] }],
    signalAt([huawei], [], '5'),
  )[0].percent,
  100,
);
