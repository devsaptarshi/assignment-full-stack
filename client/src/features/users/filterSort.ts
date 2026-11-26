import type { SortState, User } from './types';

export function filterAndSort(users: User[], query: string, activeOnly: boolean, sort: SortState | null): User[] {
  const q = query.trim().toLowerCase();
  const rows = users.filter((u) => (!q || u.name.toLowerCase().includes(q)) && (!activeOnly || u.active));
  if (!sort) return rows;
  const factor = sort.dir === 'asc' ? 1 : -1;
  return rows
    .map((u, i) => ({ u, i }))
    .sort((a, b) => {
      const x = a.u[sort.key];
      const y = b.u[sort.key];
      const cmp = typeof x === 'boolean' ? Number(x) - Number(y) : String(x).localeCompare(String(y));
      return cmp * factor || a.i - b.i;
    })
    .map(({ u }) => u);
}

export function splitMatches(text: string, query: string): { text: string; match: boolean }[] {
  const q = query.trim();
  if (!q) return [{ text, match: false }];
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.split(new RegExp(`(${escaped})`, 'gi')).filter(Boolean).map((part) => ({ text: part, match: part.toLowerCase() === q.toLowerCase() }));
}
