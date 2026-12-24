import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';

interface Props {
  /** Texte du bouton qui lance le spectacle. */
  start: string;
  /** Place du bouton sous le titre. */
  align: 'self-center' | 'self-start';
  name: string;
  close: string;
  className: string;
  children: (end: () => void) => ReactNode;
}

/** Le résumé d'un film mis en scène en plein écran, à la demande. */
export function Show({ start, align, ...stage }: Props) {
  const [playing, setPlaying] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={opener} type="button" onClick={() => setPlaying(true)}
        className={`mt-5 flex min-h-12 items-center rounded-xl bg-accent px-6 font-semibold text-on-accent hover:brightness-110 ${align}`}>
        {start}
      </button>
      {playing && <Stage {...stage} opener={opener} onClose={() => setPlaying(false)} />}
    </>
  );
}

function Stage({ name, close, className, children, opener, onClose }: Omit<Props, 'start' | 'align'> & { opener: RefObject<HTMLButtonElement | null>; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => {
      dialog.close();
      // Le navigateur ne peut pas rendre le focus à un bouton encore masqué par le spectacle.
      opener.current?.focus({ preventScroll: true });
    };
  }, [opener]);
  return (
    <dialog ref={ref} aria-label={name} className={className} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <button type="button" onClick={onClose}
        className="fixed top-[calc(1rem+env(safe-area-inset-top))] right-4 z-1 min-h-11 rounded-xl bg-raised px-4 text-sm font-semibold">{close}</button>
      {children(onClose)}
    </dialog>
  );
}
