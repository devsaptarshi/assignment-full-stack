import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';

type AliveSocket = WebSocket & { isAlive?: boolean; userId?: string };

export interface HubOptions {
  server: Server;
  verifyToken: (token: string) => string | null;
  path?: string;
  heartbeatMs?: number;
}

export interface NotificationHub {
  sendToUser(userId: string, payload: unknown): number;
  broadcast(payload: unknown): number;
  connectedUsers(): number;
  close(): Promise<void>;
}

export function createNotificationHub({ server, verifyToken, path = '/ws', heartbeatMs = 30_000 }: HubOptions): NotificationHub {
  const wss = new WebSocketServer({ noServer: true });
  const clients = new Map<string, Set<AliveSocket>>();

  const onUpgrade = (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== path) return;
    const userId = verifyToken(url.searchParams.get('token') ?? '');
    if (!userId) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req, userId));
  };
  server.on('upgrade', onUpgrade);

  wss.on('connection', (ws: AliveSocket, _req: IncomingMessage, userId: string) => {
    ws.isAlive = true;
    ws.userId = userId;
    if (!clients.has(userId)) clients.set(userId, new Set());
    clients.get(userId)!.add(ws);

    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('close', () => remove(ws));
    ws.on('error', () => remove(ws));
    send(ws, { type: 'welcome', userId });
  });

  function remove(ws: AliveSocket) {
    const set = ws.userId ? clients.get(ws.userId) : undefined;
    if (!set) return;
    set.delete(ws);
    if (set.size === 0) clients.delete(ws.userId!);
  }

  function send(ws: WebSocket, payload: unknown) {
    if (ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(payload));
    return true;
  }

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients as Set<AliveSocket>) {
      if (ws.isAlive === false) { ws.terminate(); remove(ws); continue; }
      ws.isAlive = false;
      ws.ping();
    }
  }, heartbeatMs);
  heartbeat.unref();

  return {
    sendToUser(userId, payload) {
      let n = 0;
      for (const ws of clients.get(userId) ?? []) if (send(ws, payload)) n++;
      return n;
    },

    broadcast(payload) {
      let n = 0;
      for (const ws of wss.clients) if (send(ws, payload)) n++;
      return n;
    },
    connectedUsers: () => clients.size,
    close() {
      clearInterval(heartbeat);
      server.off('upgrade', onUpgrade);
      for (const ws of wss.clients) ws.terminate();
      clients.clear();
      return new Promise((resolve) => wss.close(() => resolve()));
    },
  };
}
