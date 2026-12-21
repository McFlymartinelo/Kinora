import { healthSchema, meSchema } from '@kinora/shared';
import { useEffect, useState } from 'react';

type State =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'ready'; email: string | null; schemaVersion: number };

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} : ${res.status}`);
  return res.json();
}

/** Page d'état provisoire : l'interface suivra la maquette. */
export function App() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    let active = true;
    Promise.all([getJson('/api/health'), getJson('/api/me')])
      .then(([health, me]) => {
        if (!active) return;
        setState({
          kind: 'ready',
          email: meSchema.parse(me).email,
          schemaVersion: healthSchema.parse(health).schemaVersion,
        });
      })
      .catch(() => active && setState({ kind: 'error' }));
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="grid min-h-dvh place-content-center gap-2 bg-neutral-950 p-6 text-center text-neutral-100">
      <h1 className="text-3xl font-semibold">Kinora</h1>
      <p role="status" className="text-neutral-300">
        {state.kind === 'loading' && 'Connexion au serveur…'}
        {state.kind === 'error' && 'Serveur injoignable ou session expirée. Recharge la page.'}
        {state.kind === 'ready' &&
          `Serveur opérationnel, base en version ${state.schemaVersion}, ${
            state.email ? `connecté : ${state.email}` : 'authentification désactivée'
          }.`}
      </p>
    </main>
  );
}
