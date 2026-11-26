import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';
import { makeStore } from '../../store';
import reducer, { addItem, clearCart, removeItem, selectCartCount, selectCartTotal, updateQty } from './cartSlice';
import { Shop } from './Shop';

const kb = { id: 1, name: 'Keyboard', price: 89.99 };
const mouse = { id: 2, name: 'Mouse', price: 24.5 };

describe('cartSlice', () => {
  it('adds items and bumps quantity for the same product', () => {
    let s = reducer(undefined, addItem(kb));
    s = reducer(s, addItem(kb));
    s = reducer(s, addItem(mouse));
    expect(s.items).toEqual([{ ...kb, qty: 2 }, { ...mouse, qty: 1 }]);
  });
  it('updates quantity, and 0 removes the line', () => {
    let s = reducer(undefined, addItem(kb));
    s = reducer(s, updateQty({ id: 1, qty: 5 }));
    expect(s.items[0].qty).toBe(5);
    s = reducer(s, updateQty({ id: 1, qty: 0 }));
    expect(s.items).toEqual([]);
  });
  it('removes an item and clears the cart', () => {
    let s = reducer(undefined, addItem(kb));
    s = reducer(s, addItem(mouse));
    s = reducer(s, removeItem(1));
    expect(s.items.map((i) => i.id)).toEqual([2]);
    expect(reducer(s, clearCart()).items).toEqual([]);
  });
  it('computes the total and count, rounded to cents', () => {
    const items = [{ id: 1, name: 'a', price: 0.1, qty: 1 }, { id: 2, name: 'b', price: 0.2, qty: 1 }, { ...kb, qty: 2 }];
    expect(selectCartTotal({ cart: { items } })).toBe(180.28);
    expect(selectCartCount({ cart: { items } })).toBe(4);
  });
});

describe('<Shop />', () => {
  it('adds from the product list, shows totals, removes and clears', async () => {
    const user = userEvent.setup();
    render(<Provider store={makeStore()}><Shop /></Provider>);
    expect(screen.getByText('Your cart is empty.')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Add Mechanical Keyboard to cart'));
    await user.click(screen.getByLabelText('Add Mechanical Keyboard to cart'));
    await user.click(screen.getByLabelText('Add Wireless Mouse to cart'));
    expect(screen.getByLabelText('Quantity of Mechanical Keyboard')).toHaveValue(2);
    expect(screen.getByTestId('cart-total')).toHaveTextContent('$204.48');
    expect(screen.getByRole('heading', { name: 'Cart (3)' })).toBeInTheDocument();
    await user.click(screen.getByLabelText('Remove Mechanical Keyboard'));
    expect(screen.getByTestId('cart-total')).toHaveTextContent('$24.50');
    await user.click(screen.getByRole('button', { name: 'Clear cart' }));
    expect(screen.getByText('Your cart is empty.')).toBeInTheDocument();
  });
});
