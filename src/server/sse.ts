import type { Response } from 'express';

const clientsByUser = new Map<number, Set<Response>>();

export function registerSseClient(userId: number, res: Response) {
  let set = clientsByUser.get(userId);
  if (!set) {
    set = new Set();
    clientsByUser.set(userId, set);
  }
  set.add(res);
}

export function unregisterSseClient(userId: number, res: Response) {
  const set = clientsByUser.get(userId);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) {
    clientsByUser.delete(userId);
  }
}

export function emitToUser(userId: number, event: string, payload: unknown) {
  const set = clientsByUser.get(userId);
  if (!set || set.size === 0) return;
  const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of set) {
    try {
      res.write(data);
    } catch {
      set.delete(res);
    }
  }
}
