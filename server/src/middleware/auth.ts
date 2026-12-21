import type { RequestHandler } from 'express';
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { Config } from '../config.js';
import { HttpError } from '../errors.js';

type AccessConfig = Pick<Config, 'ACCESS_TEAM_DOMAIN' | 'ACCESS_AUD' | 'ACCESS_ALLOWED_EMAILS'>;

/**
 * Vérifie le jeton signé que Cloudflare Access ajoute à chaque requête. Ainsi,
 * une requête qui contournerait le tunnel est refusée par le serveur lui-même.
 */
export function cloudflareAccess(
  config: AccessConfig,
  keys: JWTVerifyGetKey = createRemoteJWKSet(
    new URL(`https://${config.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`),
  ),
): RequestHandler {
  return async (req, res, next) => {
    const token = req.get('cf-access-jwt-assertion');
    if (!token) throw new HttpError(401, 'unauthenticated', 'Connexion requise');

    let email: unknown;
    try {
      const { payload } = await jwtVerify(token, keys, {
        issuer: `https://${config.ACCESS_TEAM_DOMAIN}`,
        audience: config.ACCESS_AUD,
        algorithms: ['RS256'],
        requiredClaims: ['exp'],
      });
      email = payload.email;
    } catch (err) {
      if (isTokenError(err)) throw new HttpError(401, 'unauthenticated', 'Session invalide');
      console.error('Clés Cloudflare Access injoignables :', err);
      throw new HttpError(503, 'auth_unavailable', 'Vérification de la session impossible');
    }
    if (typeof email !== 'string' || !config.ACCESS_ALLOWED_EMAILS.includes(email.toLowerCase()))
      throw new HttpError(403, 'forbidden', 'Compte non autorisé');

    res.locals.email = email;
    next();
  };
}

function isTokenError(err: unknown): boolean {
  return (
    err instanceof errors.JWTClaimValidationFailed ||
    err instanceof errors.JWTExpired ||
    err instanceof errors.JWTInvalid ||
    err instanceof errors.JWSInvalid ||
    err instanceof errors.JWSSignatureVerificationFailed ||
    err instanceof errors.JOSEAlgNotAllowed ||
    err instanceof errors.JOSENotSupported ||
    err instanceof errors.JWKSNoMatchingKey
  );
}

/** Refuse les écritures déclenchées depuis un autre site (CSRF). */
export const sameOriginWrites: RequestHandler = (req, _res, next) => {
  const site = req.get('sec-fetch-site');
  const isRead = ['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (!isRead && site && site !== 'same-origin' && site !== 'none')
    throw new HttpError(403, 'cross_site', 'Requête inter-site refusée');
  next();
};
