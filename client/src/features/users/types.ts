export interface User {
  id: number;
  name: string;
  role: string;
  dept: string;
  active: boolean;
}

export type SortKey = 'name' | 'role' | 'dept' | 'active';
export type SortDir = 'asc' | 'desc';

export interface SortState {
  key: SortKey;
  dir: SortDir;
}
