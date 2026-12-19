import { useEffect, useState, type ReactNode } from 'react';
import { useSettings } from '../store/uiStore';
import { lengthToInput, parseLength, type LengthHint } from '../core/units';
import { X } from 'lucide-react';

export function IconButton({ children, title, onClick, active, disabled, className = '', shortcut }: { children: ReactNode; title: string; onClick?: () => void; active?: boolean; disabled?: boolean; className?: string; shortcut?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-tip={shortcut ? `${title} (${shortcut})` : title}
      aria-label={title}
      title={shortcut ? `${title} (${shortcut})` : title}
      className={`tip relative grid h-9 w-9 shrink-0 place-items-center rounded-lg transition disabled:opacity-35 ${
        active ? 'bg-cyan-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="border-b border-slate-200 px-3 py-3 last:border-0 dark:border-slate-800">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{title}</h3>
        {right}
      </div>
      {children}
    </section>
  );
}

const inputCls =
  'w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 outline-none transition focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100';

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-0.5 flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
        {label}
        {hint && <span className="font-normal opacity-70">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

/** Text input that commits on Enter/blur and reverts on invalid input. */
function useCommitted(value: string): [string, (v: string) => void, () => void] {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return [text, setText, () => setText(value)];
}

export function LengthInput({ label, value, onChange, hint = 'large', min = 0 }: { label: string; value: number; onChange: (m: number) => void; hint?: LengthHint; min?: number }) {
  const units = useSettings((s) => s.units);
  const shown = lengthToInput(value, units, hint);
  const [text, setText, reset] = useCommitted(shown);
  const commit = () => {
    const v = parseLength(text, units, hint);
    if (v === null || v < min) reset();
    else if (Math.abs(v - value) > 1e-6) onChange(v);
    else reset();
  };
  const placeholder = units === 'metric' ? (hint === 'small' ? 'e.g. 15 cm' : 'e.g. 3.6 m') : hint === 'small' ? 'e.g. 15 cm' : `e.g. 12.6 = 12' 6"`;
  return (
    <Field label={label}>
      <input
        className={inputCls}
        value={text}
        placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') reset();
        }}
      />
    </Field>
  );
}

export function NumberInput({ label, value, onChange, step = 1, min, max, suffix }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; suffix?: string }) {
  const [text, setText, reset] = useCommitted(String(Math.round(value * 1000) / 1000));
  const commit = () => {
    const v = parseFloat(text);
    if (isNaN(v)) return reset();
    const c = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
    onChange(c);
  };
  return (
    <Field label={label} hint={suffix}>
      <input
        className={inputCls}
        type="number"
        step={step}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
      />
    </Field>
  );
}

export function TextInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [text, setText] = useCommitted(value);
  return (
    <Field label={label}>
      <input
        className={inputCls}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text !== value && onChange(text)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
      />
    </Field>
  );
}

export function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <Field label={label}>
      <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function ColorInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <div className="flex items-center gap-2">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-8 w-10 cursor-pointer rounded border border-slate-300 bg-transparent p-0.5 dark:border-slate-600" />
        <span className="font-mono text-xs text-slate-500">{value}</span>
      </div>
    </Field>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-2 py-1 text-sm text-slate-700 dark:text-slate-200">
      {label}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 rounded-full transition ${checked ? 'bg-cyan-600' : 'bg-slate-300 dark:bg-slate-600'}`}
      >
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${checked ? 'left-[18px]' : 'left-0.5'}`} />
      </button>
    </label>
  );
}

export function Button({ children, onClick, variant = 'default', className = '', title, disabled }: { children: ReactNode; onClick?: () => void; variant?: 'default' | 'primary' | 'danger' | 'ghost'; className?: string; title?: string; disabled?: boolean }) {
  const v = {
    default: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700',
    primary: 'bg-cyan-600 text-white hover:bg-cyan-700',
    danger: 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950 dark:text-red-300',
    ghost: 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
  }[variant];
  return (
    <button type="button" title={title} disabled={disabled} onClick={onClick} className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition disabled:opacity-40 ${v} ${className}`}>
      {children}
    </button>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div className={`max-h-[90vh] w-full overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900 ${wide ? 'max-w-4xl' : 'max-w-lg'}`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h2>
          <button onClick={onClose} className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="max-h-[calc(90vh-56px)] overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, small }: { value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void; small?: boolean }) {
  return (
    <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          onClick={() => onChange(o.value)}
          className={`flex items-center gap-1 rounded-md font-medium transition ${small ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'} ${
            value === o.value ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-600 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
