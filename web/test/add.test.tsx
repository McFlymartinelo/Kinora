import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../src/App';

const film = {
  tmdbId: 101, title: 'Le Phare éteint', originalTitle: 'Le Phare éteint', year: 1998, overview: 'Synopsis',
  runtimeMinutes: 124, rating: 7.8, certification: '12', posterPath: null, backdropPath: null, trailerYoutubeKey: null,
  genres: [{ tmdbId: 53, name: 'Thriller' }], directors: [{ tmdbId: 5, name: 'Zoé Réal', profilePath: null }], cast: [],
};
let posted: unknown[];
let respond: (url: string) => Response | undefined;

beforeEach(() => {
  posted = [];
  respond = () => undefined;
  vi.stubGlobal('scrollTo', () => {});
  // Un téléphone : le bouton d'ajout ouvre la caméra. Sans animations, que jsdom ne sait pas jouer.
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion'), addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const special = respond(url);
    if (special) return special;
    if (init?.method === 'POST') {
      posted.push(JSON.parse(String(init.body)));
      return Response.json({ id: 1, displayTitle: 'Le Phare éteint' }, { status: 201 });
    }
    if (url.startsWith('/api/tmdb/search')) return Response.json({ results: [{ ...film, filmId: null }] });
    if (url.startsWith('/api/tmdb/movies')) return Response.json(film);
    return Response.json({ items: [], total: 0 });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const open = (path: string) => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);

it('cherche, confirme et ajoute un film TMDB', async () => {
  const user = userEvent.setup();
  open('/');
  await user.click(screen.getByRole('link', { name: 'Ajouter un film', hidden: false, current: false }));
  // jsdom n'a pas de caméra : le motif est expliqué et les autres voies restent ouvertes.
  expect((await screen.findByRole('alert')).textContent).toContain('https');
  await user.click(screen.getByRole('link', { name: 'Chercher par titre' }));
  const input = screen.getByRole('searchbox', { name: 'Titre du film' });
  await user.type(input, 'phare');
  const result = await screen.findByRole('link', { name: /Le Phare éteint/ });
  expect(document.activeElement).toBe(input);
  await user.click(result);
  await screen.findByText('1998 · 2 h 04 · Thriller');
  await user.click(screen.getByRole('radio', { name: '4K UHD' }));
  await user.click(screen.getByRole('checkbox', { name: 'Boîtier Steelbook' }));
  await user.click(screen.getAllByRole('checkbox', { name: 'Français' })[0]!);
  await user.selectOptions(screen.getByRole('combobox', { name: 'Sous-titres : ajouter une langue' }), 'es');
  await user.click(screen.getByRole('button', { name: 'Ajouter à ma collection' }));
  await screen.findByText('« Le Phare éteint » est dans ta collection.');
  expect(posted).toEqual([expect.objectContaining({
    films: [{ tmdbId: 101 }], format: 'uhd4k', isSteelbook: true, region: 'Toutes', condition: null,
    audio: ['fr'], subtitles: ['es'], ean: null,
  })]);
});

it('saisie manuelle : montre les erreurs, puis envoie le film', async () => {
  const user = userEvent.setup();
  open('/ajouter/manuel');
  const submit = screen.getByRole('button', { name: 'Ajouter à ma collection' });
  await user.type(screen.getByLabelText('Année'), 'abc');
  await user.type(screen.getByLabelText('Code-barres (EAN)'), '4006381333932');
  await user.click(submit);
  const title = screen.getByLabelText('Titre (obligatoire)');
  expect(title.getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByLabelText('Année').getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByText('Code-barres invalide')).toBeTruthy();
  expect(document.activeElement).toBe(title);
  expect(posted).toEqual([]);

  await user.type(title, 'Film rare');
  await user.clear(screen.getByLabelText('Année'));
  await user.type(screen.getByLabelText(/^Réalisation/), 'A. Un, B. Deux');
  await user.clear(screen.getByLabelText('Code-barres (EAN)'));
  await user.type(screen.getByLabelText('Code-barres (EAN)'), '4 006381 333931');
  await user.click(submit);
  await waitFor(() => expect(posted).toHaveLength(1));
  expect(posted[0]).toMatchObject({
    ean: '4006381333931',
    films: [{ manual: { title: 'Film rare', year: null, directors: ['A. Un', 'B. Deux'], genres: [] } }],
  });
});

it('explique une session expirée et une erreur du serveur', async () => {
  respond = () => new Response('', { status: 401 });
  open('/');
  expect((await screen.findByRole('alert')).textContent).toContain('session a expiré');
  cleanup();
  respond = () => Response.json({ error: { code: 'tmdb_auth', message: 'TMDB refuse le jeton configuré' } }, { status: 502 });
  open('/ajouter/tmdb/101');
  expect((await screen.findByRole('alert')).textContent).toContain('TMDB refuse le jeton configuré');
});
