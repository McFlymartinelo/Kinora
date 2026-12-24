import type { Loan } from '@kinora/shared';
import { useState } from 'react';
import { Link } from 'react-router';
import { Dressing, REVEAL } from '../components/Cover';
import { useLoans, useReturn } from '../components/LoanPanel';
import { Poster } from '../components/Poster';
import { ErrorMessage, Loading, PageTitle, secondaryButton } from '../components/ui';
import { Visitors } from '../components/Visitors';
import { daysSince, FORMAT_LABELS, longDate, plural } from '../labels';
import { useTheme } from '../theme';

export function Loans() {
  const { data, error, refetch } = useLoans();
  const giveBack = useReturn();
  const [returned, setReturned] = useState<string>();
  return (
    <div className="flex flex-col gap-5">
      <PageTitle>Mes prêts</PageTitle>
      <Visitors />
      {error && (
        <ErrorMessage error={error}>
          <button type="button" className={secondaryButton} onClick={() => refetch()}>Réessayer</button>
        </ErrorMessage>
      )}
      {!data && !error && <Loading />}
      <p role="status" className={returned ? 'rounded-xl border border-success bg-surface px-4 py-3' : 'sr-only'}>{returned}</p>
      {giveBack.isError && <ErrorMessage error={giveBack.error} />}
      {data && data.open.length === 0 && (
        <p className="py-6 text-center text-muted">Tout est chez toi. Pour prêter un boîtier, ouvre sa fiche.</p>
      )}
      {data && data.open.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {data.open.map((loan) => (
            <li key={loan.id} className="flex flex-col justify-between gap-4 rounded-2xl bg-surface p-4">
              <LoanSummary loan={loan}>
                <p className="text-sm">Depuis le {longDate(loan.loanedOn)} <span className="text-muted">({daysSince(loan.loanedOn)})</span></p>
              </LoanSummary>
              <button type="button" className={`${secondaryButton} bg-bg!`} disabled={giveBack.isPending} aria-label={`On me l'a rendu : ${loan.title}`}
                onClick={() => giveBack.mutate(loan.id, { onSuccess: () => setReturned(`« ${loan.title} » est revenu.`) })}>
                On me l'a rendu
              </button>
            </li>
          ))}
        </ul>
      )}
      {data && data.returned.length > 0 && (
        <details className="max-w-2xl rounded-2xl border border-line px-4 py-1">
          <summary className="flex min-h-11 items-center font-semibold">Historique : {plural(data.returned.length, 'retour')}</summary>
          <ul className="mt-2 mb-3 flex flex-col gap-4">
            {data.returned.map((loan) => (
              <li key={loan.id}>
                <LoanSummary loan={loan}>
                  <p className="text-sm text-muted">Du {longDate(loan.loanedOn)} au {longDate(loan.returnedOn!)}</p>
                </LoanSummary>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function LoanSummary({ loan, children }: { loan: Loan; children: React.ReactNode }) {
  const theme = useTheme();
  // Un film sorti est mis en scène : projeté, enseveli, à demi effacé, emballé, tamponné, couvert d'un ticket ou remplacé par un carton ou un cartel.
  const staged = !loan.returnedOn;
  const poster = (size: string) => <Poster title={loan.title} path={loan.posterPath} size="w185" decorative className={size} />;
  return (
    <div className="flex gap-3.5">
      {staged ? (
        <span ref={REVEAL[theme]} data-format={loan.format} data-loan="" className="cover relative block w-20 shrink-0 self-start">
          {poster('w-full')}
          <Dressing theme={theme} loan={loan} />
        </span>
      ) : poster('w-20 shrink-0 self-start')}
      <div className="flex min-w-0 flex-col gap-0.5 wrap-anywhere">
        <Link to={`/films/${loan.filmId}`} className="font-display text-lg leading-tight font-bold">{loan.title}</Link>
        <p className="text-sm text-muted">{FORMAT_LABELS[loan.format]}{loan.isSteelbook && ' · Steelbook'}</p>
        <p className="mt-1 font-semibold">{loan.returnedOn ? 'Prêté à' : 'Chez'} <span>{loan.borrower}</span></p>
        {children}
        {loan.notes && <p className="text-sm whitespace-pre-line text-muted">{loan.notes}</p>}
      </div>
    </div>
  );
}
