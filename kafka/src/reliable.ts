import type { KafkaMessage } from 'kafkajs';

export interface DeadLetter {
  topic: string;
  key: Buffer | string | null;
  value: Buffer | string | null;
  headers: Record<string, string>;
}

export interface ProcessOptions {
  topic: string;
  partition: number;
  message: Pick<KafkaMessage, 'key' | 'value' | 'offset' | 'headers'>;
  handle: (message: Pick<KafkaMessage, 'key' | 'value' | 'offset' | 'headers'>) => Promise<void>;
  sendToDlt: (dead: DeadLetter) => Promise<void>;
  commit: (offset: string) => Promise<void>;
  maxAttempts?: number;
  backoffMs?: (attempt: number) => number;
  sleep?: (ms: number) => Promise<void>;
  isRetryable?: (err: unknown) => boolean;
}

export class PermanentError extends Error {}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function processWithRetry({
  topic,
  partition,
  message,
  handle,
  sendToDlt,
  commit,
  maxAttempts = 3,
  backoffMs = (n) => 200 * 2 ** (n - 1),
  sleep = wait,
  isRetryable = (err) => !(err instanceof PermanentError),
}: ProcessOptions): Promise<'processed' | 'dead-lettered'> {
  const next = (BigInt(message.offset) + 1n).toString();
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await handle(message);
      await commit(next);
      return 'processed';
    } catch (err) {
      lastError = err;
      if (!isRetryable(err) || attempt === maxAttempts) break;
      await sleep(backoffMs(attempt));
    }
  }
  await sendToDlt({
    topic: `${topic}.DLT`,
    key: message.key,
    value: message.value,
    headers: {
      'x-original-topic': topic,
      'x-original-partition': String(partition),
      'x-original-offset': message.offset,
      'x-error': lastError instanceof Error ? lastError.message : String(lastError),
      'x-failed-at': new Date().toISOString(),
    },
  });
  await commit(next);
  return 'dead-lettered';
}
