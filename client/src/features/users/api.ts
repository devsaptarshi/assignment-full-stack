import type { User } from './types';

export const USERS: User[] = [
  { id: 1, name: 'Alice Johnson', role: 'Engineer', dept: 'Frontend', active: true },
  { id: 2, name: 'Bob Smith', role: 'Designer', dept: 'UX', active: false },
  { id: 3, name: 'Carol White', role: 'Engineer', dept: 'Backend', active: true },
  { id: 4, name: 'David Lee', role: 'Manager', dept: 'Product', active: true },
  { id: 5, name: 'Eva Martinez', role: 'Engineer', dept: 'Frontend', active: false },
];

export function fetchUsers(signal?: AbortSignal, delayMs = 300): Promise<User[]> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(USERS.map((u) => ({ ...u }))), delayMs);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    });
  });
}
