import fs from 'fs';
import path from 'path';
import { asc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { mediaChunks, mediaFiles } from '../db/schema.ts';

export const UPLOAD_DIR = path.resolve(process.cwd(), 'data', 'uploads');
const CHUNK_BYTES = 512 * 1024; // 512 KB raw binary per PostgreSQL row

const inflightRehydrations = new Map<string, Promise<string | null>>();

export function sanitizeMediaFileName(raw: string): string | null {
  const base = path.basename(String(raw ?? ''));
  if (!base || !/^[a-zA-Z0-9_.-]+$/.test(base)) return null;
  const resolved = path.resolve(UPLOAD_DIR, base);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) return null;
  return base;
}

export function getMediaDiskPath(fileName: string): string | null {
  const clean = sanitizeMediaFileName(fileName);
  if (!clean) return null;
  return path.join(UPLOAD_DIR, clean);
}

/**
 * Saves uploaded media bytes to BOTH local disk cache (fast Express Range streaming)
 * AND chunked PostgreSQL rows (durable across container restarts and Republish).
 */
export async function saveMediaPersistent(fileName: string, buffer: Buffer): Promise<string> {
  const clean = sanitizeMediaFileName(fileName);
  if (!clean) throw new Error('Номи файл нодуруст аст.');

  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const fullPath = path.join(UPLOAD_DIR, clean);
  fs.writeFileSync(fullPath, buffer);

  const chunks: Array<{ fileName: string; chunkIndex: number; dataBase64: string }> = [];
  let idx = 0;
  for (let offset = 0; offset < buffer.length; offset += CHUNK_BYTES) {
    const slice = buffer.subarray(offset, Math.min(offset + CHUNK_BYTES, buffer.length));
    chunks.push({
      fileName: clean,
      chunkIndex: idx++,
      dataBase64: slice.toString('base64'),
    });
  }

  // Insert chunks sequentially in small batches to keep DB memory/packet usage safe
  const BATCH_SIZE = 4;
  for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
    await db.insert(mediaChunks).values(chunks.slice(i, i + BATCH_SIZE)).onConflictDoNothing();
  }

  return fullPath;
}

/**
 * Returns the local disk path for a media file. If missing from disk (e.g. after a
 * container restart or Republish), rehydrates it once from PostgreSQL media_chunks.
 */
export async function ensureMediaOnDisk(rawFileName: string): Promise<string | null> {
  const clean = sanitizeMediaFileName(rawFileName);
  if (!clean) return null;

  const target = path.join(UPLOAD_DIR, clean);
  if (fs.existsSync(target)) {
    try {
      const stat = fs.statSync(target);
      if (stat.size > 0) return target;
    } catch {
      // fall through to DB rehydration
    }
  }

  const existingPromise = inflightRehydrations.get(clean);
  if (existingPromise) return existingPromise;

  const promise = (async (): Promise<string | null> => {
    try {
      const rows = await db
        .select({
          chunkIndex: mediaChunks.chunkIndex,
          dataBase64: mediaChunks.dataBase64,
        })
        .from(mediaChunks)
        .where(eq(mediaChunks.fileName, clean))
        .orderBy(asc(mediaChunks.chunkIndex));

      if (!rows.length) return null;

      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      const tmpPath = `${target}.${process.pid}.${Date.now()}.tmp`;
      const ws = fs.createWriteStream(tmpPath);
      await new Promise<void>((resolve, reject) => {
        ws.on('error', reject);
        for (const row of rows) {
          ws.write(Buffer.from(row.dataBase64, 'base64'));
        }
        ws.end(() => resolve());
      });
      fs.renameSync(tmpPath, target);
      return target;
    } catch (err) {
      console.error('ensureMediaOnDisk rehydration failed for', clean, err);
      return null;
    } finally {
      inflightRehydrations.delete(clean);
    }
  })();

  inflightRehydrations.set(clean, promise);
  return promise;
}

/**
 * Deletes a media file from disk cache AND Cloud SQL (media_chunks + media_files).
 */
export async function deleteMediaPersistent(mediaUrlOrName: string): Promise<void> {
  if (!mediaUrlOrName) return;
  const raw = mediaUrlOrName.startsWith('/api/media/')
    ? mediaUrlOrName.slice('/api/media/'.length)
    : mediaUrlOrName;
  const clean = sanitizeMediaFileName(raw);
  if (!clean) return;

  const target = path.join(UPLOAD_DIR, clean);
  try {
    if (fs.existsSync(target)) fs.unlinkSync(target);
  } catch {
    // ignore unlink error
  }
  await Promise.all([
    db.delete(mediaChunks).where(eq(mediaChunks.fileName, clean)).catch(() => {}),
    db.delete(mediaFiles).where(eq(mediaFiles.fileName, clean)).catch(() => {}),
  ]);
}

/**
 * Reads an image file (from disk cache or PostgreSQL fallback) as base64 for AI moderation.
 */
export async function readMediaImageBase64(
  mediaUrl: string,
): Promise<{ mimeType: string; data: string } | null> {
  if (!mediaUrl) return null;
  if (mediaUrl.startsWith('data:image/')) {
    const m = mediaUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,(.+)$/i);
    if (!m) return null;
    const rawMime = m[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : m[1].toLowerCase();
    return { mimeType: rawMime, data: m[2] };
  }
  if (!mediaUrl.startsWith('/api/media/')) return null;

  const raw = mediaUrl.slice('/api/media/'.length);
  const clean = sanitizeMediaFileName(raw);
  if (!clean) return null;

  const ext = path.extname(clean).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
  };
  const mimeType = mimeMap[ext];
  if (!mimeType) return null;

  const resolved = await ensureMediaOnDisk(clean);
  if (!resolved) return null;

  try {
    const stat = fs.statSync(resolved);
    if (stat.size <= 0 || stat.size > 4.5 * 1024 * 1024) return null;
    return { mimeType, data: fs.readFileSync(resolved).toString('base64') };
  } catch {
    return null;
  }
}
