import { fieldIssues } from '@kinora/shared';
import { z } from 'zod';
import { HttpError } from './errors.js';

z.config(z.locales.fr());

export function parse<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const message = fieldIssues(result.error.issues)
    .map((i) => (i.path.length ? `${i.path.join('.')} : ${i.message}` : i.message))
    .join(' ; ');
  throw new HttpError(400, 'validation', message);
}

const idSchema = z.coerce.number().int().positive();
export const parseId = (value: unknown): number => parse(idSchema, value);
