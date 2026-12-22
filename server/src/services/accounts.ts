import { createHash, randomBytes, scrypt, type ScryptOptions, timingSafeEqual } from 'node:crypto';
import type { Db } from '../db/index.js';

export const MIN_PASSWORD = 12;
export const SESSION_SECONDS = 30 * 86_400;
const SCRYPT = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

const derive = (password: string, salt: Buffer, options: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize('NFKC'), salt, 32, options, (err, key) => (err ? reject(err) : resolve(key))));

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, SCRYPT);
  return `scrypt$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

async function matches(password: string, stored: string): Promise<boolean> {
  const [, salt, key] = stored.split('$');
  const expected = Buffer.from(key!, 'base64url');
  return timingSafeEqual(await derive(password, Buffer.from(salt!, 'base64url'), SCRYPT), expected);
}

const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const now = () => Math.floor(Date.now() / 1000);

export class AccountService {
  /** Comparé quand l'adresse est inconnue : la réponse prend le même temps. */
  private readonly decoy = hashPassword(randomBytes(16).toString('hex'));

  constructor(private readonly db: Db) {}

  count(): number {
    return this.db.prepare('SELECT count(*) FROM users').pluck().get() as number;
  }

  /** Crée le compte, ou change son mot de passe et ferme ses sessions. */
  async save(email: string, password: string): Promise<'created' | 'updated'> {
    const address = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+$/.test(address)) throw new Error('Adresse e-mail invalide');
    if (password.length < MIN_PASSWORD) throw new Error(`Mot de passe trop court : ${MIN_PASSWORD} caractères au moins`);
    const hash = await hashPassword(password);
    return this.db.transaction(() => {
      const id = this.db.prepare('SELECT id FROM users WHERE email = ?').pluck().get(address) as number | undefined;
      if (id === undefined) {
        this.db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').run(address, hash);
        return 'created' as const;
      }
      this.db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, id);
      this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
      return 'updated' as const;
    })();
  }

  /** Jeton d'une nouvelle session, ou null si les identifiants sont faux. */
  async logIn(email: string, password: string): Promise<string | null> {
    const user = this.db.prepare('SELECT id, password_hash AS hash FROM users WHERE email = ?')
      .get(email.trim().toLowerCase()) as { id: number; hash: string } | undefined;
    const ok = await matches(password, user?.hash ?? (await this.decoy));
    if (!user || !ok) return null;
    const token = randomBytes(32).toString('base64url');
    this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now());
    this.db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(digest(token), user.id, now() + SESSION_SECONDS);
    return token;
  }

  emailFor(token: string): string | undefined {
    return this.db.prepare(
      'SELECT u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?',
    ).pluck().get(digest(token), now()) as string | undefined;
  }

  logOut(token: string): void {
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(digest(token));
  }
}
