import { describe, expect, it, vi } from 'vitest';
import { orderPlaced, type Order } from './events.js';
import { handleOrderPlaced, type InventoryDb, type InventoryTx, parseOrderPlaced } from './inventory.js';
import { createOrderProducer } from './producer.js';
import { PermanentError, processWithRetry } from './reliable.js';

const order: Order = { id: 42, customerId: 7, items: [{ productId: 1, qty: 2, unitPrice: 10 }], total: 20 };

function memoryDb(stock: Record<number, number>) {
  const processed = new Set<string>();
  const db: InventoryDb = {
    async transaction(work) {
      const snapshot = { stock: { ...stock }, processed: new Set(processed) };
      const tx: InventoryTx = {
        async markProcessed(c, id) {
          const k = `${c}:${id}`;
          if (snapshot.processed.has(k)) return false;
          snapshot.processed.add(k);
          return true;
        },
        async decrementStock(id, qty) {
          if ((snapshot.stock[id] ?? 0) < qty) return false;
          snapshot.stock[id] -= qty;
          return true;
        },
      };
      const result = await work(tx);
      Object.assign(stock, snapshot.stock);
      snapshot.processed.forEach((k) => processed.add(k));
      return result;
    },
  };
  return { db, stock, processed };
}

const msg = (value: string, offset = '10') => ({ key: Buffer.from('42'), value: Buffer.from(value), offset, headers: {} });

describe('producer', () => {
  it('sends to the orders topic keyed by order id, with acks=all and the event id', async () => {
    const send = vi.fn().mockResolvedValue([]);
    const kafka = { producer: vi.fn(() => ({ send, connect: vi.fn(), disconnect: vi.fn() })) };
    const p = createOrderProducer(kafka as never);
    const event = await p.publishOrder(order);
    expect(kafka.producer).toHaveBeenCalledWith(expect.objectContaining({ idempotent: true }));
    const call = send.mock.calls[0][0];
    expect(call.topic).toBe('orders');
    expect(call.acks).toBe(-1);
    expect(call.messages[0].key).toBe('42');
    expect(JSON.parse(call.messages[0].value)).toMatchObject({ type: 'order.placed', eventId: event.eventId, order });
  });
});

describe('inventory consumer', () => {
  it('decrements stock once, even when the same event is delivered twice', async () => {
    const { db, stock } = memoryDb({ 1: 5 });
    const event = orderPlaced(order);
    expect(await handleOrderPlaced(db, event)).toBe('applied');
    expect(await handleOrderPlaced(db, event)).toBe('duplicate');
    expect(stock[1]).toBe(3);
  });

  it('rolls back and fails permanently when stock is short', async () => {
    const { db, stock, processed } = memoryDb({ 1: 1 });
    await expect(handleOrderPlaced(db, orderPlaced(order))).rejects.toBeInstanceOf(PermanentError);
    expect(stock[1]).toBe(1);
    expect(processed.size).toBe(0);
  });

  it('rejects malformed messages as permanent errors', () => {
    expect(() => parseOrderPlaced(Buffer.from('{oops'))).toThrow(PermanentError);
    expect(() => parseOrderPlaced(Buffer.from('{"type":"other"}'))).toThrow(PermanentError);
    expect(parseOrderPlaced(Buffer.from(JSON.stringify(orderPlaced(order)))).order.id).toBe(42);
  });
});

describe('processWithRetry (manual commit, retries, dead-letter topic)', () => {
  const base = { topic: 'orders', partition: 0, sleep: async () => {} };

  it('commits offset + 1 only after the handler succeeds', async () => {
    const commit = vi.fn(), sendToDlt = vi.fn();
    const r = await processWithRetry({ ...base, message: msg('{}'), handle: async () => {}, commit, sendToDlt });
    expect(r).toBe('processed');
    expect(commit).toHaveBeenCalledWith('11');
    expect(sendToDlt).not.toHaveBeenCalled();
  });

  it('retries a transient failure with backoff, then succeeds', async () => {
    const handle = vi.fn().mockRejectedValueOnce(new Error('db timeout')).mockResolvedValueOnce(undefined);
    const sleep = vi.fn(async () => {});
    const commit = vi.fn();
    expect(await processWithRetry({ ...base, sleep, message: msg('{}'), handle, commit, sendToDlt: vi.fn() })).toBe('processed');
    expect(handle).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(200);
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it('after max attempts, sends to the DLT with the reason and commits so the partition is not blocked', async () => {
    const commit = vi.fn(), sendToDlt = vi.fn();
    const handle = vi.fn().mockRejectedValue(new Error('payment gateway down'));
    expect(await processWithRetry({ ...base, message: msg('{"x":1}', '99'), handle, commit, sendToDlt, maxAttempts: 3 })).toBe('dead-lettered');
    expect(handle).toHaveBeenCalledTimes(3);
    expect(sendToDlt).toHaveBeenCalledWith(expect.objectContaining({
      topic: 'orders.DLT',
      headers: expect.objectContaining({ 'x-original-offset': '99', 'x-error': 'payment gateway down', 'x-original-topic': 'orders' }),
    }));
    expect(commit).toHaveBeenCalledWith('100');
  });

  it('does not retry a permanent error', async () => {
    const handle = vi.fn().mockRejectedValue(new PermanentError('bad message'));
    const sendToDlt = vi.fn();
    await processWithRetry({ ...base, message: msg('x'), handle, commit: vi.fn(), sendToDlt });
    expect(handle).toHaveBeenCalledTimes(1);
    expect(sendToDlt).toHaveBeenCalledTimes(1);
  });
});
