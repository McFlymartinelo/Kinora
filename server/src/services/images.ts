import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { ImageSize } from '@kinora/shared';
import { HttpError } from '../errors.js';
import { MAX_AGE } from './cache.js';
import type { FetchFn } from './tmdb.js';

const MAX_BYTES = 5 * 1024 * 1024;

/** Affiches TMDB téléchargées une fois, puis servies depuis le disque. */
export class ImageStore {
  private readonly pending = new Map<string, Promise<void>>();

  constructor(
    readonly dir: string,
    private readonly fetchFn: FetchFn = fetch,
  ) {}

  /** Renvoie le chemin relatif à `dir`. `file` doit déjà être validé. */
  async ensure(size: ImageSize, file: string): Promise<string> {
    const relative = path.join(size, file);
    const target = path.join(this.dir, relative);
    if (await fs.stat(target).then(() => true, () => false)) return relative;
    let download = this.pending.get(relative);
    if (!download) {
      download = this.download(size, file, target).finally(() => this.pending.delete(relative));
      this.pending.set(relative, download);
    }
    await download;
    return relative;
  }

  private async download(size: ImageSize, file: string, target: string): Promise<void> {
    let status: number;
    let type: string;
    let data: Buffer;
    try {
      const res = await this.fetchFn(`https://image.tmdb.org/t/p/${size}/${file}`, {
        signal: AbortSignal.timeout(15_000),
      });
      status = res.status;
      type = res.headers.get('content-type') ?? '';
      data = Buffer.from(await res.arrayBuffer());
    } catch (err) {
      console.error('Image TMDB injoignable :', err);
      throw new HttpError(502, 'image_unavailable', 'Image momentanément indisponible');
    }
    if (status === 404) throw new HttpError(404, 'not_found', 'Image introuvable');
    if (status !== 200 || !/^image\/(jpeg|png)/.test(type) || data.length > MAX_BYTES)
      throw new HttpError(502, 'image_unavailable', 'Image momentanément indisponible');
    // Renommage atomique : une image à moitié écrite n'est jamais servie.
    await fs.mkdir(path.dirname(target), { recursive: true });
    const temp = `${target}.${randomUUID()}.tmp`;
    await fs.writeFile(temp, data);
    await fs.rename(temp, target);
  }

  /** Supprime les images de plus de 6 mois ; elles seront retéléchargées au besoin. */
  async purge(now = Date.now()): Promise<void> {
    const entries = await fs.readdir(this.dir, { recursive: true, withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const file = path.join(entry.parentPath, entry.name);
      const age = now - (await fs.stat(file)).mtimeMs;
      if (age > MAX_AGE * 1000 || (file.endsWith('.tmp') && age > 3_600_000)) await fs.rm(file, { force: true });
    }
  }
}
