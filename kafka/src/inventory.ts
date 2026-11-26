import type { Kafka } from 'kafkajs';
import { type OrderPlaced, TOPICS } from './events.js';
import { PermanentError, processWithRetry } from './reliable.js';

export interface InventoryTx {
  markProcessed(consumer: string, eventId: string): Promise<boolean>;
  decrementStock(productId: number, qty: number): Promise<boolean>;
}

export interface InventoryDb {
  transaction<T>(work: (tx: InventoryTx) => Promise<T>): Promise<T>;
}

export const CONSUMER = 'inventory-service';

export class OutOfStockError extends PermanentError {}

export async function handleOrderPlaced(db: InventoryDb, event: OrderPlaced): Promise<'applied' | 'duplicate'> {
  return db.transaction(async (tx) => {
    if (!(await tx.markProcessed(CONSUMER, event.eventId))) return 'duplicate';
    for (const item of event.order.items) {
      if (!(await tx.decrementStock(item.productId, item.qty))) {
        throw new OutOfStockError(`Product ${item.productId} has less than ${item.qty} in stock`);
      }
    }
    return 'applied';
  });
}

export function parseOrderPlaced(value: Buffer | string | null): OrderPlaced {
  if (!value) throw new PermanentError('Empty message');
  let event: OrderPlaced;
  try {
    event = JSON.parse(value.toString());
  } catch {
    throw new PermanentError('Message is not valid JSON');
  }
  if (event?.type !== 'order.placed' || !event.eventId || !Array.isArray(event.order?.items)) {
    throw new PermanentError('Not an order.placed event');
  }
  return event;
}

export async function startInventoryConsumer(kafka: Kafka, db: InventoryDb) {
  const consumer = kafka.consumer({ groupId: CONSUMER });
  const dltProducer = kafka.producer({ idempotent: true });
  await Promise.all([consumer.connect(), dltProducer.connect()]);
  await consumer.subscribe({ topic: TOPICS.orders, fromBeginning: false });

  await consumer.run({
    autoCommit: false,
    eachMessage: async ({ topic, partition, message }) => {
      await processWithRetry({
        topic,
        partition,
        message,
        handle: async (m) => { await handleOrderPlaced(db, parseOrderPlaced(m.value)); },
        sendToDlt: async (dead) => { await dltProducer.send({ topic: dead.topic, acks: -1, messages: [{ key: dead.key, value: dead.value, headers: dead.headers }] }); },
        commit: (offset) => consumer.commitOffsets([{ topic, partition, offset }]),
      });
    },
  });

  return async () => {
    await consumer.disconnect();
    await dltProducer.disconnect();
  };
}

export const POSTGRES_INVENTORY_SQL = {
  processedEvents: `CREATE TABLE IF NOT EXISTS processed_events (
  consumer TEXT NOT NULL,
  event_id UUID NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (consumer, event_id)
)`,
  markProcessed: 'INSERT INTO processed_events (consumer, event_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
  decrementStock: 'UPDATE products SET stock = stock - $2 WHERE id = $1 AND stock >= $2',
};
