import { type ReactNode, useEffect, useId, useRef } from 'react';

/** Boîte de dialogue native : focus piégé, Échap et retour du focus sont gérés par le navigateur. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(26rem,calc(100%-2.5rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-5 text-text backdrop:bg-black/70">
      <div className="flex flex-col gap-4">
        <h2 id={id} className="font-display text-xl font-bold wrap-anywhere">{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
