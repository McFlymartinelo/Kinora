import type { Loan, LoanInput, Loans, OpenLoan } from '@kinora/shared';
import type { Db } from '../db/index.js';
import { HttpError } from '../errors.js';

const SELECT = `SELECT l.id, l.copy_id AS copyId, l.borrower, l.loaned_on AS loanedOn, l.returned_on AS returnedOn, l.notes,
    f.id AS filmId, coalesce(c.title, f.title) AS title, c.format, c.is_steelbook AS isSteelbook, f.poster_path AS posterPath
  FROM loans l JOIN copies c ON c.id = l.copy_id JOIN films f ON f.id =
    (SELECT film_id FROM copy_films WHERE copy_id = c.id ORDER BY position LIMIT 1)`;

export class LoanService {
  constructor(private readonly db: Db) {}

  all(): Loans {
    const read = (rest: string) =>
      (this.db.prepare(`${SELECT} ${rest}`).all() as (Omit<Loan, 'isSteelbook'> & { isSteelbook: 0 | 1 })[]).map(
        (l) => ({ ...l, isSteelbook: l.isSteelbook === 1 }),
      );
    return {
      open: read('WHERE l.returned_on IS NULL ORDER BY l.loaned_on, l.id'),
      returned: read('WHERE l.returned_on IS NOT NULL ORDER BY l.returned_on DESC, l.id DESC LIMIT 100'),
      borrowers: this.db
        .prepare('SELECT borrower FROM loans GROUP BY fold(borrower) ORDER BY max(loaned_on) DESC LIMIT 50')
        .pluck()
        .all() as string[],
    };
  }

  /** Prêts en cours d'un lot d'exemplaires, donné en JSON. */
  openFor(copyIds: string): Map<number, OpenLoan> {
    const found = this.db
      .prepare(
        `SELECT copy_id AS copyId, id, borrower, loaned_on AS loanedOn FROM loans
         WHERE returned_on IS NULL AND copy_id IN (SELECT value FROM json_each(?))`,
      )
      .all(copyIds) as (OpenLoan & { copyId: number })[];
    return new Map(found.map(({ copyId, ...loan }) => [copyId, loan]));
  }

  create({ copyId, borrower, loanedOn, notes }: LoanInput): void {
    if (!this.db.prepare('SELECT 1 FROM copies WHERE id = ?').get(copyId))
      throw new HttpError(404, 'not_found', 'Exemplaire introuvable');
    if (this.db.prepare('SELECT 1 FROM loans WHERE copy_id = ? AND returned_on IS NULL').get(copyId))
      throw new HttpError(409, 'already_loaned', 'Ce boîtier est déjà prêté');
    this.db
      .prepare('INSERT INTO loans (copy_id, borrower, loaned_on, notes) VALUES (?, ?, ?, ?)')
      .run(copyId, borrower, loanedOn, notes ?? null);
  }

  giveBack(id: number, returnedOn: string): void {
    const loan = this.db.prepare('SELECT loaned_on AS loanedOn, returned_on AS returnedOn FROM loans WHERE id = ?').get(id) as
      | { loanedOn: string; returnedOn: string | null }
      | undefined;
    if (!loan) throw new HttpError(404, 'not_found', 'Prêt introuvable');
    if (loan.returnedOn) return; // déjà rendu : un double appui ne change pas la date
    if (returnedOn < loan.loanedOn) throw new HttpError(400, 'validation', 'Le retour ne peut pas précéder le prêt');
    this.db.prepare('UPDATE loans SET returned_on = ? WHERE id = ?').run(returnedOn, id);
  }
}
