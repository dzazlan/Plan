import type { CeilingFinish, CeilingSpec, TimberSize } from '../core/types';
import { FINISHES, TIMBER, TIMBER_SIZES, allowableSpan } from '../ceiling/ceiling';
import { formatLength } from '../core/units';
import { useSettings } from '../store/uiStore';
import { LengthInput, Select, Toggle } from './common';

/** Editor for a timber-grid ceiling: finish, height, pine sizes and spacing, joist direction and hangers. */
export function CeilingFields({ spec, levelHeight, onChange }: { spec: CeilingSpec; levelHeight: number; onChange: (patch: Partial<CeilingSpec>) => void }) {
  const units = useSettings((s) => s.units);
  const fmt = (m: number) => formatLength(m, units);
  const atTop = spec.height <= 0;
  const joistAllow = allowableSpan(spec.joist, spec.finish, spec.joistSpacing);
  const sizes = TIMBER_SIZES.map((s) => ({ value: s, label: TIMBER[s].name }));
  return (
    <div className="space-y-1.5">
      <Select<CeilingFinish>
        label="Finish"
        value={spec.finish}
        options={(Object.keys(FINISHES) as CeilingFinish[]).map((f) => ({ value: f, label: FINISHES[f].name }))}
        onChange={(v) => onChange({ finish: v })}
      />
      <Toggle label={`Ceiling at the top of the walls (${fmt(levelHeight)})`} checked={atTop} onChange={(v) => onChange({ height: v ? 0 : Math.max(2.1, levelHeight - 0.3) })} />
      {!atTop && <LengthInput label="Ceiling height above floor" value={spec.height} min={1.8} onChange={(v) => onChange({ height: v })} />}
      <div className="grid grid-cols-2 gap-2">
        <Select<TimberSize> label="Main joists" value={spec.joist} options={sizes} onChange={(v) => onChange({ joist: v })} />
        <LengthInput label="Joist spacing" value={spec.joistSpacing} min={0.2} onChange={(v) => onChange({ joistSpacing: v })} />
        <Select<TimberSize> label="Cross battens" value={spec.batten} options={sizes} onChange={(v) => onChange({ batten: v })} />
        <LengthInput label="Batten spacing" value={spec.battenSpacing} min={0.2} onChange={(v) => onChange({ battenSpacing: v })} />
      </div>
      <Select<CeilingSpec['direction']>
        label="Joists run"
        value={spec.direction}
        options={[
          { value: 'auto', label: 'Across the short side (auto)' },
          { value: 'y', label: 'Up and down the plan' },
          { value: 'x', label: 'Left to right on the plan' },
        ]}
        onChange={(v) => onChange({ direction: v })}
      />
      <Toggle label="Joists hung from the roof / slab above" checked={spec.hangers} onChange={(v) => onChange({ hangers: v })} />
      {spec.hangers && <LengthInput label="Hanger spacing along each joist" value={spec.hangerSpacing} min={0.3} onChange={(v) => onChange({ hangerSpacing: v })} />}
      <p className="text-[10.5px] leading-snug text-slate-500">
        {TIMBER[spec.joist].name} joists at these centres span up to about {fmt(joistAllow)} under {FINISHES[spec.finish].short.toLowerCase()}
        {spec.hangers ? ' between hangers.' : ' wall to wall. Hang them from the roof for wider rooms.'}
      </p>
    </div>
  );
}
