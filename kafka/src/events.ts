import { randomUUID } from 'node:crypto';

export const TOPICS = {
  orders: 'orders',
  paymentsResults: 'payments.results',
  ordersDlt: 'orders.DLT',
} as const;

export interface OrderItem {
  productId: number;
  qty: number;
  unitPrice: number;
}

export interface Order {
  id: number;
  customerId: number;
  items: OrderItem[];
  total: number;
}

export interface OrderPlaced {
  eventId: string;
  type: 'order.placed';
  occurredAt: string;
  order: Order;
}

export const orderPlaced = (order: Order): OrderPlaced => ({
  eventId: randomUUID(),
  type: 'order.placed',
  occurredAt: new Date().toISOString(),
  order,
});
