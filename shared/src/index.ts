import { z } from 'zod';

export const FORMATS = ['dvd', 'bluray', 'uhd4k'] as const;
export const formatSchema = z.enum(FORMATS);
export type Format = z.infer<typeof formatSchema>;

export const CONDITIONS = ['new', 'very_good', 'good', 'fair', 'poor'] as const;
export const conditionSchema = z.enum(CONDITIONS);
export type Condition = z.infer<typeof conditionSchema>;

export const healthSchema = z.object({
  status: z.literal('ok'),
  schemaVersion: z.number().int(),
});
export type Health = z.infer<typeof healthSchema>;

export const meSchema = z.object({ email: z.string().nullable() });
export type Me = z.infer<typeof meSchema>;

/** Toutes les erreurs de l'API ont cette forme. */
export const apiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;
