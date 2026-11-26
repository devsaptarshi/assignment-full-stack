import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { USERS } from './api';
import { filterAndSort, splitMatches } from './filterSort';
import { UsersTable } from './UsersTable';

const instant = () => Promise.resolve(USERS.map((u) => ({ ...u })));
const names = () => screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0].textContent);

describe('filterAndSort', () => {
  it('filters by name case-insensitively and by active', () => {
    expect(filterAndSort(USERS, 'ALI', false, null).map((u) => u.name)).toEqual(['Alice Johnson']);
    expect(filterAndSort(USERS, '', true, null).every((u) => u.active)).toBe(true);
  });
  it('sorts by a column both ways, keeping ties stable', () => {
    expect(filterAndSort(USERS, '', false, { key: 'name', dir: 'desc' })[0].name).toBe('Eva Martinez');
    expect(filterAndSort(USERS, '', false, { key: 'role', dir: 'asc' }).map((u) => u.id)).toEqual([2, 1, 3, 5, 4]);
    expect(filterAndSort(USERS, '', false, { key: 'active', dir: 'desc' }).slice(0, 3).every((u) => u.active)).toBe(true);
  });
  it('splits text around matches for highlighting, escaping regex characters', () => {
    expect(splitMatches('Alice Johnson', 'jo')).toEqual([{ text: 'Alice ', match: false }, { text: 'Jo', match: true }, { text: 'hnson', match: false }]);
    expect(splitMatches('a.b', '.')).toEqual([{ text: 'a', match: false }, { text: '.', match: true }, { text: 'b', match: false }]);
  });
});

describe('<UsersTable />', () => {
  it('shows loading, then all users with the four columns', async () => {
    render(<UsersTable load={instant} />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    await screen.findByRole('table');
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent?.replace(/[▲▼↕]/g, '').trim())).toEqual(['Name', 'Role', 'Department', 'Status']);
    expect(names()).toHaveLength(5);
  });

  it('filters in real time, highlights the match, and shows only active users when ticked', async () => {
    const user = userEvent.setup();
    render(<UsersTable load={instant} />);
    await screen.findByRole('table');
    await user.type(screen.getByLabelText('Filter by name'), 'e');
    expect(names()).not.toContain('Bob Smith');
    expect(names()).toHaveLength(4);
    await user.clear(screen.getByLabelText('Filter by name'));
    await user.type(screen.getByLabelText('Filter by name'), 'MART');
    expect(names()).toEqual(['Eva Martinez']);
    expect(screen.getByText('Mart', { selector: 'mark' })).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Filter by name'));
    await user.click(screen.getByLabelText('Active only'));
    expect(names()).toEqual(['Alice Johnson', 'Carol White', 'David Lee']);
    expect(window.location.search).toContain('active=1');
  });

  it('sorts when a header is clicked, toggling direction', async () => {
    const user = userEvent.setup();
    render(<UsersTable load={instant} />);
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: /Name/ }));
    expect(names()[0]).toBe('Alice Johnson');
    expect(screen.getAllByRole('columnheader')[0]).toHaveAttribute('aria-sort', 'ascending');
    await user.click(screen.getByRole('button', { name: /Name/ }));
    expect(names()[0]).toBe('Eva Martinez');
    expect(window.location.search).toContain('sort=name&dir=desc');
  });

  it('restores filter and sort from the URL', async () => {
    window.history.replaceState(null, '', '/?q=e&sort=dept&dir=asc');
    render(<UsersTable load={instant} />);
    await screen.findByRole('table');
    expect(screen.getByLabelText('Filter by name')).toHaveValue('e');
    expect(names()[0]).toBe('Carol White');
  });

  it('shows an error when loading fails', async () => {
    render(<UsersTable load={() => Promise.reject(new Error('Network down'))} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Network down');
  });
});
