import { useCallback, useEffect, useState } from 'react';
import type { SortDir, SortKey, SortState } from './types';

const SORT_KEYS: SortKey[] = ['name', 'role', 'dept', 'active'];

export interface TableState {
  query: string;
  activeOnly: boolean;
  sort: SortState | null;
}

function read(): TableState {
  const p = new URLSearchParams(window.location.search);
  const key = p.get('sort') as SortKey | null;
  const dir: SortDir = p.get('dir') === 'desc' ? 'desc' : 'asc';
  return {
    query: p.get('q') ?? '',
    activeOnly: p.get('active') === '1',
    sort: key && SORT_KEYS.includes(key) ? { key, dir } : null,
  };
}

export function useTableUrlState(): [TableState, (patch: Partial<TableState>) => void] {
  const [state, setState] = useState<TableState>(read);

  useEffect(() => {
    const onPop = () => setState(read());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const update = useCallback((patch: Partial<TableState>) => {
    setState((prev) => {
      const next = { ...prev, ...patch };
      const p = new URLSearchParams(window.location.search);
      if (next.query) p.set('q', next.query); else p.delete('q');
      if (next.activeOnly) p.set('active', '1'); else p.delete('active');
      if (next.sort) { p.set('sort', next.sort.key); p.set('dir', next.sort.dir); } else { p.delete('sort'); p.delete('dir'); }
      const qs = p.toString();
      window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
      return next;
    });
  }, []);

  return [state, update];
}
