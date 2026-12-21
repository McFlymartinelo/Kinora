import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from '../src/App';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("affiche l'état du serveur et le compte connecté", async () => {
  vi.stubGlobal('fetch', async (url: string) =>
    Response.json(url === '/api/me' ? { email: 'moi@example.com' } : { status: 'ok', schemaVersion: 1 }),
  );
  render(<App />);
  expect(await screen.findByText(/version 1, connecté : moi@example.com/)).toBeTruthy();
});

it('signale une session expirée', async () => {
  vi.stubGlobal('fetch', async () => new Response('', { status: 401 }));
  render(<App />);
  expect(await screen.findByText(/session expirée/)).toBeTruthy();
});
