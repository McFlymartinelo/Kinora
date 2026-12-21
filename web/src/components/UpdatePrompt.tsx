import { useRegisterSW } from 'virtual:pwa-register/react';

export function UpdatePrompt() {
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Une application installée reste ouverte longtemps : on vérifie toutes les heures.
      if (registration) setInterval(() => void registration.update().catch(() => {}), 3_600_000);
    },
  });
  if (!needRefresh) return null;
  return (
    <div role="status"
      className="fixed inset-x-5 top-[calc(1rem+env(safe-area-inset-top))] z-10 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-accent bg-raised p-3 pl-4">
      Nouvelle version disponible
      <button type="button" onClick={() => updateServiceWorker()}
        className="min-h-11 rounded-xl bg-accent px-4 font-semibold text-on-accent">
        Mettre à jour
      </button>
    </div>
  );
}
