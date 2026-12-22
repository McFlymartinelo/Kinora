import type { Db } from '../db/index.js';
import { HttpError } from '../errors.js';

export const DAY = 86_400;
/** Les conditions de TMDB interdisent de garder leurs contenus plus de 6 mois. */
export const MAX_AGE = 180 * DAY;

export type Clock = () => number;
export const unixNow: Clock = () => Math.floor(Date.now() / 1000);

interface LoadOptions {
  provider: string;
  key: string;
  ttl: number;
  /** Ignore une réponse encore fraîche. */
  force?: boolean;
}

export class ApiCache {
  private readonly pending = new Map<string, Promise<unknown>>();

  constructor(
    private readonly db: Db,
    private readonly now: Clock = unixNow,
  ) {}

  /**
   * Renvoie la réponse en cache, sinon appelle `fetcher`. Les appels simultanés
   * sont regroupés. Si le service est en panne, une réponse périmée est réutilisée.
   */
  async load(o: LoadOptions, fetcher: () => Promise<unknown>): Promise<unknown> {
    const now = this.now();
    const row = this.db
      .prepare('SELECT body, fetched_at, expires_at FROM api_cache WHERE provider = ? AND key = ?')
      .get(o.provider, o.key) as { body: string; fetched_at: number; expires_at: number } | undefined;
    if (row && !o.force && row.expires_at > now) return JSON.parse(row.body);

    const id = `${o.provider} ${o.key}`;
    let request = this.pending.get(id);
    if (!request) {
      request = fetcher()
        .then((body) => {
          this.store(o, body);
          return body;
        })
        .finally(() => this.pending.delete(id));
      this.pending.set(id, request);
    }
    try {
      return await request;
    } catch (err) {
      const outage = err instanceof HttpError && (err.status >= 500 || err.status === 429);
      if (outage && !o.force && row && now - row.fetched_at < MAX_AGE) return JSON.parse(row.body);
      throw err;
    }
  }

  private store(o: LoadOptions, body: unknown): void {
    const now = this.now();
    this.db
      .prepare(
        `INSERT INTO api_cache (provider, key, status, body, fetched_at, expires_at)
         VALUES (?, ?, 200, ?, ?, ?)
         ON CONFLICT (provider, key) DO UPDATE SET
           body = excluded.body, fetched_at = excluded.fetched_at, expires_at = excluded.expires_at`,
      )
      .run(o.provider, o.key, JSON.stringify(body), now, now + o.ttl);
  }

  /** Raccourcit la durée de validité d'une réponse, comptée depuis sa réception. */
  shorten({ provider, key }: { provider: string; key: string }, ttl: number): void {
    this.db
      .prepare('UPDATE api_cache SET expires_at = min(expires_at, fetched_at + ?) WHERE provider = ? AND key = ?')
      .run(ttl, provider, key);
  }

  purge(): void {
    this.db.prepare('DELETE FROM api_cache WHERE fetched_at <= ?').run(this.now() - MAX_AGE);
  }
}

export interface Limit {
  max: number;
  seconds: number;
}

/** Compteurs persistants : un redémarrage ne remet pas les quotas à zéro. */
export class RateLimiter {
  constructor(
    private readonly db: Db,
    private readonly provider: string,
    private readonly limits: Limit[],
    private readonly now: Clock = unixNow,
  ) {}

  /** Réserve un appel, ou échoue sans rien consommer si une limite est atteinte. */
  take(): void {
    const now = this.now();
    this.db.transaction(() => {
      for (const { max, seconds } of this.limits) {
        const start = now - (now % seconds);
        this.db
          .prepare('DELETE FROM api_quota WHERE provider = ? AND window_seconds = ? AND window_start < ?')
          .run(this.provider, seconds, start);
        const used = this.db
          .prepare(
            'SELECT used FROM api_quota WHERE provider = ? AND window_seconds = ? AND window_start = ?',
          )
          .pluck()
          .get(this.provider, seconds, start) as number | undefined;
        if ((used ?? 0) >= max)
          throw new HttpError(429, 'rate_limited', 'Trop de requêtes, réessaie un peu plus tard', {
            'Retry-After': String(start + seconds - now),
          });
      }
      for (const { seconds } of this.limits)
        this.db
          .prepare(
            `INSERT INTO api_quota (provider, window_start, window_seconds, used) VALUES (?, ?, ?, 1)
             ON CONFLICT DO UPDATE SET used = used + 1`,
          )
          .run(this.provider, now - (now % seconds), seconds);
    })();
  }
}
