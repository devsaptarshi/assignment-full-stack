import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { signToken, verifyToken } from '../auth.js';
import { createNotificationHub, type NotificationHub } from './notificationHub.js';

const SECRET = 'test-secret';
let server: Server;
let hub: NotificationHub;
let port: number;

beforeEach(async () => {
  server = createServer();
  hub = createNotificationHub({ server, verifyToken: (t) => verifyToken(t, SECRET), heartbeatMs: 100 });
  await new Promise<void>((r) => server.listen(0, r));
  port = (server.address() as AddressInfo).port;
});
afterEach(async () => {
  await hub.close();
  await new Promise((r) => server.close(r));
});

function connect(token: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?token=${encodeURIComponent(token)}`);
  const messages: { type: string; [k: string]: unknown }[] = [];
  ws.on('message', (m) => messages.push(JSON.parse(String(m))));
  const ready = new Promise<void>((resolve, reject) => {
    ws.once('error', reject);
    ws.on('message', () => resolve());
  });
  return { ws, messages, ready };
}
const tick = (ms = 50) => new Promise((r) => setTimeout(r, ms));

describe('notification hub', () => {
  it('rejects a missing or invalid token with 401 before the socket opens', async () => {
    for (const token of ['', 'garbage', signToken('u1', 'other-secret')]) {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?token=${token}`);
      const status = await new Promise<number>((r) => ws.on('unexpected-response', (_req, res) => r(res.statusCode ?? 0)));
      expect(status).toBe(401);
    }
    expect(hub.connectedUsers()).toBe(0);
  });

  it('sends to every tab of one user, and broadcast reaches everyone', async () => {
    const a1 = connect(signToken('alice', SECRET));
    const a2 = connect(signToken('alice', SECRET));
    const b = connect(signToken('bob', SECRET));
    await Promise.all([a1.ready, a2.ready, b.ready]);
    expect(hub.connectedUsers()).toBe(2);

    expect(hub.sendToUser('alice', { type: 'mention', text: 'hi' })).toBe(2);
    expect(hub.sendToUser('nobody', { type: 'x' })).toBe(0);
    expect(hub.broadcast({ type: 'deploy' })).toBe(3);
    await tick();
    expect(a1.messages.map((m) => m.type)).toEqual(['welcome', 'mention', 'deploy']);
    expect(a2.messages.map((m) => m.type)).toEqual(['welcome', 'mention', 'deploy']);
    expect(b.messages.map((m) => m.type)).toEqual(['welcome', 'deploy']);
    [a1, a2, b].forEach((c) => c.ws.close());
  });

  it('removes closed sockets and drops a user when their last tab closes', async () => {
    const t1 = connect(signToken('carol', SECRET));
    const t2 = connect(signToken('carol', SECRET));
    await Promise.all([t1.ready, t2.ready]);
    t1.ws.close();
    await tick();
    expect(hub.sendToUser('carol', { type: 'x' })).toBe(1);
    t2.ws.close();
    await tick();
    expect(hub.connectedUsers()).toBe(0);
  });

  it('heartbeat: a client that stops answering pings is terminated and cleaned up', async () => {
    const c = connect(signToken('dave', SECRET));
    await c.ready;

    (c.ws as unknown as { _receiver: { removeAllListeners(e: string): void } })._receiver.removeAllListeners('ping');
    c.ws.pong = () => {};
    const closed = new Promise((r) => c.ws.on('close', r));
    await closed;
    await tick();
    expect(hub.connectedUsers()).toBe(0);
  });
});
