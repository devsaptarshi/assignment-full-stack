import { CompressionTypes, type Kafka, type Producer } from 'kafkajs';
import { type Order, type OrderPlaced, orderPlaced, TOPICS } from './events.js';

export function createOrderProducer(kafka: Kafka) {
  const producer: Producer = kafka.producer({ idempotent: true, maxInFlightRequests: 5 });

  async function publishOrder(order: Order): Promise<OrderPlaced> {
    const event = orderPlaced(order);
    await producer.send({
      topic: TOPICS.orders,
      acks: -1,
      compression: CompressionTypes.GZIP,
      messages: [
        {
          key: String(order.id),
          value: JSON.stringify(event),
          headers: { eventId: event.eventId, type: event.type },
        },
      ],
    });
    return event;
  }

  return {
    connect: () => producer.connect(),
    disconnect: () => producer.disconnect(),
    publishOrder,
  };
}
