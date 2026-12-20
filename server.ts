import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import { mediaFiles } from './src/db/schema.ts';
import { getOrCreateUser } from './src/db/users.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { validateMediaUpload } from './src/utils/validation.ts';
import { aiRouter } from './src/server/routes/ai.ts';
import { socialRouter } from './src/server/routes/social.ts';
import { messagingRouter } from './src/server/routes/messaging.ts';
import { adminRouter } from './src/server/routes/admin.ts';
import { musicRouter } from './src/server/routes/music.ts';
import { liveRouter } from './src/server/routes/live.ts';
import { accountRouter } from './src/server/routes/account.ts';
import { gifsRouter } from './src/server/routes/gifs.ts';
import { extrasRouter } from './src/server/routes/extras.ts';
import { premiumRouter } from './src/server/routes/premium.ts';
import { registerSseClient, unregisterSseClient } from './src/server/sse.ts';
import { UPLOAD_DIR, ensureMediaOnDisk, saveMediaPersistent } from './src/server/mediaStore.ts';

const PORT = Number(process.env['PORT'] ?? 3000);
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const EXT_MAP: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/pjpeg': '.jpg',
  'image/png': '.png',
  'image/x-png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
  'image/bmp': '.bmp',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'audio/webm': '.webm',
  'audio/mpeg': '.mp3',
  'audio/ogg': '.ogg',
  'audio/wav': '.wav',
  'audio/mp4': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/aac': '.aac',
};

async function start() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '35mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'YouTime' });
  });

  // Real media upload endpoint (stores bytes safely on disk, metadata in PostgreSQL)
  app.post('/api/uploads', requireAuth, async (req: AuthRequest, res) => {
    try {
      const me = await getOrCreateUser({
        uid: req.user!.uid,
        email: req.user!.email ?? '',
        name: req.user!.name,
        picture: req.user!.picture,
      });
      const dataUrl = String(req.body?.dataUrl ?? '');
      const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (!match) {
        res.status(400).json({ error: 'Формати файл нодуруст аст.' });
        return;
      }
      const mimeType = match[1].toLowerCase();
      const buffer = Buffer.from(match[2], 'base64');
      const check = validateMediaUpload(mimeType, buffer.length);
      if (!check.valid) {
        res.status(400).json({ error: check.error });
        return;
      }
      const ext = EXT_MAP[mimeType] ?? '.bin';
      const fileName = `${Date.now()}_${crypto.randomBytes(8).toString('hex')}${ext}`;
      const fullPath = await saveMediaPersistent(fileName, buffer);

      await db.insert(mediaFiles).values({
        ownerId: me.id,
        fileName,
        mimeType,
        sizeBytes: buffer.length,
        storagePath: fullPath,
      });

      res.status(201).json({ url: `/api/media/${fileName}`, mimeType, sizeBytes: buffer.length });
    } catch (error) {
      console.error('POST /api/uploads failed:', error);
      res.status(500).json({ error: 'Боргузории файл номуваффақ шуд.' });
    }
  });

  app.get('/api/media/:fileName', async (req, res) => {
    const raw = path.basename(String(req.params['fileName'] ?? ''));
    if (!/^[a-zA-Z0-9_.-]+$/.test(raw)) {
      res.status(400).end();
      return;
    }
    const target = await ensureMediaOnDisk(raw);
    if (!target) {
      res.status(404).end();
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(target, { acceptRanges: true });
  });

  // Live SSE events (notifications & chat messages)
  app.get('/api/events', requireAuth, async (req: AuthRequest, res) => {
    try {
      const me = await getOrCreateUser({ uid: req.user!.uid, email: req.user!.email ?? '' });
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();
      res.write(`event: ready\ndata: {"ok":true}\n\n`);
      registerSseClient(me.id, res);
      const heartbeat = setInterval(() => {
        try {
          res.write(': ping\n\n');
        } catch {
          clearInterval(heartbeat);
        }
      }, 25000);
      req.on('close', () => {
        clearInterval(heartbeat);
        unregisterSseClient(me.id, res);
      });
    } catch (error) {
      console.error('GET /api/events failed:', error);
      res.status(500).end();
    }
  });

  // API Routes
  app.use('/api/ai', aiRouter);
  app.use('/api/messages', messagingRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/music', musicRouter);
  app.use('/api/live', liveRouter);
  app.use('/api/gifs', gifsRouter);
  app.use('/api/premium', premiumRouter);
  app.use('/api', accountRouter);
  app.use('/api', extrasRouter);
  app.use('/api', socialRouter);

  const isProd = process.env['NODE_ENV'] === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`YouTime server running on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start YouTime server:', err);
  process.exit(1);
});
