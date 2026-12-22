import { HttpError } from '../errors.js';
import { type ApiCache, DAY } from './cache.js';
import type { FetchFn } from './tmdb.js';

const MAX_RECORDS = 5;

/**
 * Catalogue général de la BnF, ouvert et sans clé. Le dépôt légal y fait entrer la plupart
 * des DVD et Blu-ray vendus en France, avec leur code-barres.
 */
export class BnfCatalogue {
  constructor(
    private readonly cache: ApiCache,
    private readonly fetchFn: FetchFn = fetch,
  ) {}

  /** Titre et support du disque, ou null si le code est inconnu. */
  async title(ean: string): Promise<string | null> {
    const key = { provider: 'bnf', key: ean };
    const { title } = (await this.cache.load({ ...key, ttl: 90 * DAY }, async () => ({
      title: discTitle(await this.request(ean), ean),
    }))) as { title: string | null };
    // Une sortie récente peut entrer au catalogue : on redemande après une semaine.
    if (title === null) this.cache.shorten(key, 7 * DAY);
    return title;
  }

  private async request(ean: string): Promise<string> {
    const params = new URLSearchParams({
      version: '1.2',
      operation: 'searchRetrieve',
      recordSchema: 'unimarcXchange',
      maximumRecords: String(MAX_RECORDS),
      query: `bib.ean all "${ean}"`,
    });
    let status: number;
    let body: string;
    try {
      const res = await this.fetchFn(`https://catalogue.bnf.fr/api/SRU?${params}`, { signal: AbortSignal.timeout(8_000) });
      status = res.status;
      body = await res.text();
    } catch (err) {
      console.error('Catalogue de la BnF injoignable :', err);
      throw new HttpError(502, 'ean_unavailable', 'Le catalogue de la BnF est injoignable');
    }
    // Une requête refusée répond 200, sans nombre de notices.
    if (status !== 200 || !/numberOfRecords>\d+</.test(body)) {
      console.error(`Le catalogue de la BnF a répondu ${status}`);
      throw new HttpError(502, 'ean_unavailable', 'Réponse inattendue du catalogue de la BnF');
    }
    return body;
  }
}

type Subfield = { code: string; value: string };

/** « Avengers : l'ère d'Ultron [4K Ultra HD] », d'après la notice UNIMARC de ce code-barres. */
export function discTitle(xml: string, ean: string): string | null {
  for (const [, record] of xml.matchAll(/<(?:\w+:)?recordData>([\s\S]*?)<\/(?:\w+:)?recordData>/g)) {
    const values = (tag: string, code = 'a') =>
      fields(record!, tag).flatMap((f) => f.filter((s) => s.code === code).map((s) => s.value));
    if (!values('073').includes(ean)) continue;
    const support = discSupport(values('215').join(' '), [...values('300'), ...values('307')]);
    // Un livre ou une cassette peut aussi porter un code-barres.
    const [titleField] = fields(record!, '200');
    if (!support || !titleField) continue;
    const title = readTitle(titleField);
    if (title) return `${title} [${support}]`;
  }
  return null;
}

function discSupport(description: string, notes: string[]): string | null {
  const bluray = /\bBD\b|blu[\s-]?ray/i.test(description);
  // La description dit « BD vidéo » même pour un disque 4K : seules les notes le précisent.
  if (bluray && notes.some((n) => /\b4K\b/i.test(n) && /\bsupports?\b|également en 4K/i.test(n))) return '4K Ultra HD';
  if (bluray) return 'Blu-ray';
  return /\bDVD\b/i.test(description) ? 'DVD' : null;
}

/** $a titre, $h numéro de partie, $i titre de partie, $e complément du titre. */
function readTitle(field: Subfield[]): string {
  let title = '';
  for (const { code, value } of field) {
    if (code === 'a') {
      if (title) break; // coffret : le premier film suffit pour lancer la recherche
      title = value;
    } else if (code === 'h') title += ` ${value}`;
    else if (code === 'i' || (code === 'e' && !/^(?:3D|l['’]intégrale)$/i.test(value))) title += ` : ${value}`;
  }
  return title;
}

function fields(record: string, tag: string): Subfield[][] {
  const datafield = new RegExp(`<(?:\\w+:)?datafield tag="${tag}"[^>]*>([\\s\\S]*?)</(?:\\w+:)?datafield>`, 'g');
  return [...record.matchAll(datafield)].map(([, content]) =>
    [...content!.matchAll(/<(?:\w+:)?subfield code="(\w)">([^<]*)</g)].map(([, code, value]) => ({
      code: code!,
      value: unescapeXml(value!).trim(),
    })),
  );
}

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' };
const unescapeXml = (text: string) => text.replace(/&(lt|gt|quot|apos|amp);/g, (_, name: string) => ENTITIES[name]!);
