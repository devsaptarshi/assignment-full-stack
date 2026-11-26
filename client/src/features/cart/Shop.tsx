import { useAppDispatch, useAppSelector } from '../../store';
import { addItem, clearCart, removeItem, selectCartCount, selectCartItems, selectCartTotal, updateQty } from './cartSlice';

export interface Product {
  id: number;
  name: string;
  price: number;
}

export const PRODUCTS: Product[] = [
  { id: 101, name: 'Mechanical Keyboard', price: 89.99 },
  { id: 102, name: 'Wireless Mouse', price: 24.5 },
  { id: 103, name: 'USB-C Hub', price: 39.0 },
  { id: 104, name: '27" Monitor', price: 229.99 },
];

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function ProductList({ products = PRODUCTS }: { products?: Product[] }) {
  const dispatch = useAppDispatch();
  return (
    <section className="card">
      <h2>Products</h2>
      <ul className="list">
        {products.map((p) => (
          <li key={p.id}>
            <span>{p.name}</span>
            <span className="muted">{money.format(p.price)}</span>
            <button type="button" onClick={() => dispatch(addItem(p))} aria-label={`Add ${p.name} to cart`}>Add</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function CartPanel() {
  const dispatch = useAppDispatch();
  const items = useAppSelector(selectCartItems);
  const total = useAppSelector(selectCartTotal);
  const count = useAppSelector(selectCartCount);

  return (
    <aside className="card" aria-label="Cart">
      <h2>Cart ({count})</h2>
      {items.length === 0 ? (
        <p className="muted">Your cart is empty.</p>
      ) : (
        <>
          <ul className="list">
            {items.map((i) => (
              <li key={i.id}>
                <span>{i.name}</span>
                <input
                  type="number"
                  min={0}
                  value={i.qty}
                  aria-label={`Quantity of ${i.name}`}
                  onChange={(e) => dispatch(updateQty({ id: i.id, qty: Number(e.target.value) }))}
                />
                <span>{money.format(i.price * i.qty)}</span>
                <button type="button" onClick={() => dispatch(removeItem(i.id))} aria-label={`Remove ${i.name}`}>Remove</button>
              </li>
            ))}
          </ul>
          <div className="total">
            <strong>Total: <span data-testid="cart-total">{money.format(total)}</span></strong>
            <button type="button" onClick={() => dispatch(clearCart())}>Clear cart</button>
          </div>
        </>
      )}
    </aside>
  );
}

export function Shop() {
  return (
    <div className="grid">
      <ProductList />
      <CartPanel />
    </div>
  );
}
