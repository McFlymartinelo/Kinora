import path from 'node:path';
import { z } from 'zod';

const list = z
  .string()
  .default('')
  .transform((v) => v.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(0).max(65535).default(3000),
    HOST: z.string().default('127.0.0.1'),
    DATA_DIR: z.string().min(1).default(path.resolve(import.meta.dirname, '../../data')),
    MIGRATIONS_DIR: z.string().min(1).default(path.resolve(import.meta.dirname, '../migrations')),
    WEB_DIR: z.string().min(1).default(path.resolve(import.meta.dirname, '../../web/dist')),
    AUTH_MODE: z.enum(['access', 'password', 'none']).default('access'),
    ACCESS_TEAM_DOMAIN: z.string().default(''),
    ACCESS_AUD: z.string().default(''),
    ACCESS_ALLOWED_EMAILS: list,
    TMDB_TOKEN: z.string().trim().default(''),
  })
  .superRefine((c, ctx) => {
    const fail = (key: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [key], message });
    if (c.AUTH_MODE === 'none') {
      if (c.NODE_ENV === 'production') fail('AUTH_MODE', '« none » est interdit en production');
      return;
    }
    if (c.AUTH_MODE === 'password') return;
    if (!/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(c.ACCESS_TEAM_DOMAIN))
      fail('ACCESS_TEAM_DOMAIN', 'attendu : <equipe>.cloudflareaccess.com, sans https://');
    if (!c.ACCESS_AUD) fail('ACCESS_AUD', "identifiant AUD de l'application Access manquant");
    if (c.ACCESS_ALLOWED_EMAILS.length === 0)
      fail('ACCESS_ALLOWED_EMAILS', 'indique au moins une adresse autorisée');
  });

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = schema.safeParse(env);
  if (result.success) return result.data;
  const details = result.error.issues.map((i) => `  - ${i.path.join('.')} : ${i.message}`);
  throw new Error(`Configuration invalide :\n${details.join('\n')}`);
}
