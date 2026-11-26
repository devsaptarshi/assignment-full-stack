import { useState } from 'react';
import { Provider } from 'react-redux';
import { Shop } from './features/cart/Shop';
import { UsersTable } from './features/users/UsersTable';
import { store } from './store';
import './App.css';

type Tab = 'users' | 'cart';

export default function App() {
  const [tab, setTab] = useState<Tab>(() => (window.location.hash === '#cart' ? 'cart' : 'users'));
  const go = (t: Tab) => { setTab(t); window.location.hash = t; };

  return (
    <Provider store={store}>
      <main className="app">
        <header>
          <h1>Full Stack Assessment</h1>
          <nav role="tablist">
            <button role="tab" aria-selected={tab === 'users'} onClick={() => go('users')}>Task 1 · Users table</button>
            <button role="tab" aria-selected={tab === 'cart'} onClick={() => go('cart')}>Task 2 · Cart</button>
          </nav>
        </header>
        {tab === 'users' ? <UsersTable /> : <Shop />}
      </main>
    </Provider>
  );
}
