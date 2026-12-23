import { eanSchema } from '@kinora/shared';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { CloseIcon, TorchIcon } from '../components/icons';
import { inputStyle, Notice, PageTitle, secondaryButton } from '../components/ui';
import type { CameraProblem, Scan } from '../scanner';

const PROBLEMS: Record<CameraProblem | 'unsupported', string> = {
  insecure: 'La caméra ne fonctionne que sur une adresse https.',
  denied: "L'accès à la caméra est refusé. Autorise-le dans les réglages du navigateur, puis réessaie.",
  missing: 'Aucune caméra trouvée sur cet appareil.',
  busy: "La caméra ne répond pas. Une autre application l'utilise peut-être.",
  unsupported: "Le lecteur de codes-barres n'a pas pu se charger.",
};

const roundButton = 'grid size-11 place-items-center rounded-full bg-black/60 text-white aria-pressed:bg-accent aria-pressed:text-on-accent';
const corner = 'absolute size-9 border-accent';

export function Scanner() {
  const navigate = useNavigate();
  // Le boîtier qui vient d'être ajouté est souvent encore devant la caméra.
  const [justAdded] = useState((useLocation().state as { ean?: string } | null)?.ean);
  const video = useRef<HTMLVideoElement>(null);
  const [scan, setScan] = useState<Scan>();
  const [torch, setTorch] = useState(false);
  const [problem, setProblem] = useState<keyof typeof PROBLEMS>();
  const [attempt, setAttempt] = useState(0);
  const [visible, setVisible] = useState(!document.hidden);
  const [error, setError] = useState('');

  // La caméra s'éteint quand l'application passe en arrière-plan ; iOS la couperait de toute façon.
  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let current: Scan | undefined;
    const open = async () => {
      // Le décodeur (environ 1 Mo) n'est chargé qu'ici.
      const { startScan, CameraError } = await import('../scanner');
      if (cancelled) return;
      try {
        current = await startScan(video.current!, (ean) => {
          navigator.vibrate?.(60);
          navigate(`/ajouter/code/${ean}`);
        }, justAdded);
        if (cancelled) current.stop();
        else setScan(current);
      } catch (err) {
        if (!cancelled) setProblem(err instanceof CameraError ? err.problem : 'busy');
      }
    };
    open().catch(() => !cancelled && setProblem('unsupported'));
    return () => {
      cancelled = true;
      current?.stop();
      setScan(undefined);
      setTorch(false);
    };
  }, [visible, attempt, justAdded, navigate]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = String(new FormData(event.currentTarget).get('ean')).replace(/[\s-]/g, '');
    const code = eanSchema.safeParse(typed);
    if (code.success) navigate(`/ajouter/code/${code.data}`);
    else {
      setError('Code invalide : recopie tous les chiffres sous les barres.');
      event.currentTarget.querySelector('input')?.focus();
    }
  }

  return (
    <div data-theme="salle" className="fixed inset-0 z-20 flex flex-col overflow-y-auto bg-black">
      <div className="relative flex min-h-90 flex-1 flex-col">
        {/* Sans piste sonore ni contenu à décrire : seule la zone de visée compte. */}
        <video ref={video} muted playsInline aria-hidden="true" className="absolute inset-0 size-full object-cover" />
        <div className="relative flex justify-between px-5 pt-[calc(1.75rem+env(safe-area-inset-top))]">
          <Link to="/" aria-label="Fermer le scan" className={roundButton}><CloseIcon size={20} /></Link>
          {scan?.setTorch && (
            <button type="button" aria-label="Lampe" aria-pressed={torch} className={roundButton}
              onClick={() => scan.setTorch!(!torch).then(() => setTorch(!torch), () => {})}>
              <TorchIcon size={20} />
            </button>
          )}
        </div>
        <div className="relative mx-auto my-auto flex w-full max-w-sm flex-col items-center gap-5 px-5 py-6 text-center">
          <div className="rounded-xl bg-black/70 px-4 py-2">
            <PageTitle size="text-2xl">Scanner un disque</PageTitle>
            {!problem && (
              <p role="status" className="mt-1 text-sm text-text">
                {scan ? 'Place le code-barres du boîtier dans le cadre' : 'Ouverture de la caméra…'}
              </p>
            )}
          </div>
          {problem ? (
            <div role="alert" className="flex w-full flex-col gap-3 rounded-2xl border border-danger bg-surface p-4">
              <p>{PROBLEMS[problem]}</p>
              <button type="button" className={secondaryButton}
                onClick={() => {
                  setProblem(undefined);
                  setAttempt(attempt + 1);
                }}>
                Réessayer
              </button>
            </div>
          ) : (
            <div aria-hidden="true" className="relative h-44 w-full max-w-80">
              <span className={`${corner} top-0 left-0 rounded-tl-2xl border-t-3 border-l-3`} />
              <span className={`${corner} top-0 right-0 rounded-tr-2xl border-t-3 border-r-3`} />
              <span className={`${corner} bottom-0 left-0 rounded-bl-2xl border-b-3 border-l-3`} />
              <span className={`${corner} right-0 bottom-0 rounded-br-2xl border-r-3 border-b-3`} />
            </div>
          )}
        </div>
      </div>
      <div className="relative rounded-t-3xl border-t border-line bg-surface px-5 pt-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-md flex-col gap-4">
          <Notice />
          <form onSubmit={submit} noValidate>
            <label htmlFor="ean" className="mb-2 block text-sm text-muted">Code illisible ? Tape ses chiffres</label>
            <div className="flex gap-2">
              <input id="ean" name="ean" inputMode="numeric" autoComplete="off" maxLength={20} placeholder="3333297313544"
                aria-invalid={error ? true : undefined} aria-describedby={error ? 'ean-error' : undefined}
                className={`${inputStyle} min-w-0 bg-bg!`} />
              <button type="submit" className="min-h-12 shrink-0 rounded-xl bg-accent px-5 font-semibold text-on-accent">Chercher</button>
            </div>
            {error && <p id="ean-error" className="mt-1.5 text-sm text-danger">{error}</p>}
          </form>
          <Link to="/ajouter" className={secondaryButton}>Chercher par titre</Link>
        </div>
      </div>
    </div>
  );
}
