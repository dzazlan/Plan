import { Component, type ErrorInfo, type ReactNode } from 'react';

const RELOAD_FLAG = 'fps.reloadedForUpdate';

/** True when a lazily loaded chunk failed to download, usually because a new version was deployed. */
function isChunkError(e: unknown) {
  const msg = String((e as Error)?.message ?? e);
  return /dynamically imported module|Importing a module script failed|Failed to fetch|error loading dynamically|ChunkLoadError|Unable to preload/i.test(msg);
}

/** Reload once to pick up a newly deployed version. Returns false if we already tried. */
export function reloadForUpdate(): boolean {
  try {
    if (sessionStorage.getItem(RELOAD_FLAG)) return false;
    sessionStorage.setItem(RELOAD_FLAG, '1');
  } catch {
    return false;
  }
  location.reload();
  return true;
}

export function clearReloadFlag() {
  try {
    sessionStorage.removeItem(RELOAD_FLAG);
  } catch {
    /* ignore */
  }
}

function downloadBackup() {
  const data: Record<string, string | null> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (k.startsWith('fps.')) data[k] = localStorage.getItem(k);
    }
  } catch {
    /* ignore */
  }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `floor-plan-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

type Props = { children: ReactNode; label?: string; full?: boolean };

export default class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Floor Plan] crash in', this.props.label ?? 'app', error, info.componentStack);
    if (isChunkError(error)) reloadForUpdate();
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const btn = 'rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50';
    if (!this.props.full)
      return (
        <div className="grid h-full w-full place-items-center bg-slate-50 p-6 text-center text-sm text-slate-600">
          <div className="max-w-md">
            <p className="font-semibold text-slate-800">The {this.props.label ?? 'view'} hit a problem.</p>
            <p className="mt-1 break-words text-xs text-slate-500">{error.message}</p>
            <div className="mt-3 flex justify-center gap-2">
              <button className={btn} onClick={() => this.setState({ error: null })}>
                Try again
              </button>
              <button className={btn} onClick={() => location.reload()}>
                Reload page
              </button>
            </div>
          </div>
        </div>
      );
    return (
      <div className="grid min-h-screen place-items-center bg-slate-100 p-6 font-sans text-slate-700">
        <div className="max-w-lg rounded-xl bg-white p-6 shadow">
          <h1 className="text-lg font-semibold text-slate-900">Floor Plan couldn’t start</h1>
          <p className="mt-2 text-sm">Your saved plan is still in this browser. Try reloading first. If it keeps happening, download a backup and then reset.</p>
          <pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-slate-100 p-2 text-xs text-slate-600">{error.message}</pre>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className={btn} onClick={() => location.reload()}>
              Reload
            </button>
            <button className={btn} onClick={downloadBackup}>
              Download backup
            </button>
            <button
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-100"
              onClick={() => {
                if (!confirm('Download a backup first? This clears the saved plan and settings in this browser.')) return;
                try {
                  Object.keys(localStorage)
                    .filter((k) => k.startsWith('fps.'))
                    .forEach((k) => localStorage.removeItem(k));
                } catch {
                  /* ignore */
                }
                location.reload();
              }}
            >
              Reset saved data
            </button>
          </div>
        </div>
      </div>
    );
  }
}
