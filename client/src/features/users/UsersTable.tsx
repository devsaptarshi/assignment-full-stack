import { useEffect, useMemo, useState } from 'react';
import { fetchUsers } from './api';
import { filterAndSort, splitMatches } from './filterSort';
import type { SortKey, User } from './types';
import { useTableUrlState } from './useTableUrlState';

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'role', label: 'Role' },
  { key: 'dept', label: 'Department' },
  { key: 'active', label: 'Status' },
];

type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; users: User[] };

function Highlight({ text, query }: { text: string; query: string }) {
  return <>{splitMatches(text, query).map((p, i) => (p.match ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>))}</>;
}

export function UsersTable({ load = fetchUsers }: { load?: (signal: AbortSignal) => Promise<User[]> }) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [{ query, activeOnly, sort }, update] = useTableUrlState();

  useEffect(() => {
    const ctrl = new AbortController();
    load(ctrl.signal)
      .then((users) => setState({ status: 'ready', users }))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setState({ status: 'error', message: err instanceof Error ? err.message : 'Could not load users' });
      });
    return () => ctrl.abort();
  }, [load]);

  const users = state.status === 'ready' ? state.users : [];
  const rows = useMemo(() => filterAndSort(users, query, activeOnly, sort), [users, query, activeOnly, sort]);

  const toggleSort = (key: SortKey) => {
    update({ sort: sort?.key === key ? { key, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' } });
  };

  return (
    <section className="card">
      <h2>Users</h2>
      <div className="toolbar">
        <input
          type="search"
          placeholder="Filter by name…"
          aria-label="Filter by name"
          value={query}
          onChange={(e) => update({ query: e.target.value })}
        />
        <label className="check">
          <input type="checkbox" checked={activeOnly} onChange={(e) => update({ activeOnly: e.target.checked })} />
          Active only
        </label>
      </div>

      {state.status === 'loading' && <p role="status">Loading users…</p>}
      {state.status === 'error' && <p role="alert" className="error">{state.message}</p>}
      {state.status === 'ready' && (
        <table>
          <thead>
            <tr>
              {COLUMNS.map((c) => {
                const dir = sort?.key === c.key ? sort.dir : null;
                return (
                  <th key={c.key} aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'}>
                    <button type="button" className="th-btn" onClick={() => toggleSort(c.key)}>
                      {c.label} <span aria-hidden="true">{dir === 'asc' ? '▲' : dir === 'desc' ? '▼' : '↕'}</span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id}>
                <td><Highlight text={u.name} query={query} /></td>
                <td>{u.role}</td>
                <td>{u.dept}</td>
                <td><span className={`badge ${u.active ? 'on' : 'off'}`}>{u.active ? 'Active' : 'Inactive'}</span></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={COLUMNS.length} className="empty">No users match these filters.</td></tr>
            )}
          </tbody>
        </table>
      )}
    </section>
  );
}
