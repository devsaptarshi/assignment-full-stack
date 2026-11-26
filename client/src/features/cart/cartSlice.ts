import { createSelector, createSlice, type PayloadAction } from '@reduxjs/toolkit';

export interface CartItem {
  id: number;
  name: string;
  price: number;
  qty: number;
}

export interface CartState {
  items: CartItem[];
}

const initialState: CartState = { items: [] };

const cartSlice = createSlice({
  name: 'cart',
  initialState,
  reducers: {
    addItem(state, action: PayloadAction<Omit<CartItem, 'qty'> & { qty?: number }>) {
      const { qty = 1, ...product } = action.payload;
      const existing = state.items.find((i) => i.id === product.id);
      if (existing) existing.qty += qty;
      else state.items.push({ ...product, qty });
    },
    removeItem(state, action: PayloadAction<number>) {
      state.items = state.items.filter((i) => i.id !== action.payload);
    },

    updateQty(state, action: PayloadAction<{ id: number; qty: number }>) {
      const { id, qty } = action.payload;
      const item = state.items.find((i) => i.id === id);
      if (!item) return;
      const next = Math.floor(qty);
      if (!Number.isFinite(next) || next <= 0) state.items = state.items.filter((i) => i.id !== id);
      else item.qty = next;
    },
    clearCart(state) {
      state.items = [];
    },
  },
});

export const { addItem, removeItem, updateQty, clearCart } = cartSlice.actions;
export default cartSlice.reducer;

type WithCart = { cart: CartState };
export const selectCartItems = (state: WithCart) => state.cart.items;

export const selectCartTotal = createSelector([selectCartItems], (items) =>
  Math.round(items.reduce((sum, i) => sum + i.price * i.qty, 0) * 100) / 100,
);
export const selectCartCount = createSelector([selectCartItems], (items) => items.reduce((n, i) => n + i.qty, 0));
