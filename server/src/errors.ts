import type { ErrorRequestHandler, RequestHandler } from 'express';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly headers: Record<string, string> = {},
  ) {
    super(message);
  }
}

export const apiNotFound: RequestHandler = (_req, _res, next) =>
  next(new HttpError(404, 'not_found', 'Ressource introuvable'));

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) {
    res.set(err.headers).status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }
  // Erreurs 4xx d'Express (JSON invalide, corps trop volumineux, URL mal encodée…).
  const status = Number(err?.status);
  if (status >= 400 && status < 500) {
    res.status(status).json({ error: { code: 'bad_request', message: 'Requête invalide' } });
    return;
  }
  console.error(err);
  res.status(500).json({ error: { code: 'internal', message: 'Erreur interne du serveur' } });
};
