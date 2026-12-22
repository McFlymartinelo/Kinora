import { loginSchema } from '@kinora/shared';
import express, { type Request, type RequestHandler, Router } from 'express';
import { HttpError } from '../errors.js';
import { type AccountService, SESSION_SECONDS } from '../services/accounts.js';

const COOKIE = 'kinora_session';
const WINDOW_MS = 15 * 60_000;
/** Échecs tolérés par adresse IP, puis pour tout le monde (attaque répartie). */
const PER_IP = 5;
const OVERALL = 100;

function sessionToken(req: Request): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === COOKIE && value) return value;
  }
  return undefined;
}

/** Compteur d'essais en mémoire : un redémarrage le remet à zéro. */
function limiter() {
  const failures = new Map<string, { count: number; until: number }>();
  const entry = (key: string) => {
    const time = Date.now();
    for (const [k, v] of failures) if (v.until <= time) failures.delete(k);
    let found = failures.get(key);
    if (!found) failures.set(key, (found = { count: 0, until: time + WINDOW_MS }));
    return found;
  };
  return {
    /** Compte l'essai avant de vérifier, pour que des essais simultanés ne passent pas tous. */
    attempt(ip: string) {
      const mine = entry(`ip:${ip}`);
      const all = entry('all');
      const blocked = mine.count >= PER_IP ? mine : all.count >= OVERALL ? all : null;
      if (blocked)
        throw new HttpError(429, 'too_many_attempts', 'Trop d’essais. Réessaie dans quelques minutes.', {
          'Retry-After': String(Math.ceil((blocked.until - Date.now()) / 1000)),
        });
      mine.count++;
      all.count++;
      return () => {
        failures.delete(`ip:${ip}`);
        all.count--;
      };
    },
  };
}

export function passwordAuth(accounts: AccountService, { secureCookie }: { secureCookie: boolean }) {
  const limit = limiter();
  const cookie = { httpOnly: true, secure: secureCookie, sameSite: 'lax', path: '/' } as const;

  /** Routes accessibles sans session. */
  const routes = Router();
  routes.post('/login', express.json({ limit: '4kb' }), async (req, res) => {
    const input = loginSchema.safeParse(req.body);
    if (!input.success) throw new HttpError(400, 'bad_request', 'Indique ton e-mail et ton mot de passe.');
    // Derrière le tunnel, seul cet en-tête donne l'adresse du visiteur.
    const succeeded = limit.attempt(req.get('cf-connecting-ip') ?? req.ip ?? '');
    const token = await accounts.logIn(input.data.email, input.data.password);
    if (!token) throw new HttpError(401, 'bad_credentials', 'E-mail ou mot de passe incorrect.');
    succeeded();
    res.set('Cache-Control', 'no-store').cookie(COOKIE, token, { ...cookie, maxAge: SESSION_SECONDS * 1000 }).status(204).end();
  });
  routes.post('/logout', (req, res) => {
    const token = sessionToken(req);
    if (token) accounts.logOut(token);
    res.clearCookie(COOKIE, cookie).status(204).end();
  });

  const requireSession: RequestHandler = (req, res, next) => {
    const token = sessionToken(req);
    const email = token && accounts.emailFor(token);
    if (!email) throw new HttpError(401, 'login_required', 'Connexion requise');
    res.locals.email = email;
    res.locals.account = true;
    next();
  };

  return { routes, requireSession };
}
