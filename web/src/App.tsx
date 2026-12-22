import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Route, Routes } from 'react-router';
import { z } from 'zod';
import { ApiError } from './api';
import { Layout } from './components/Layout';
import { PageTitle, secondaryButton } from './components/ui';
import { AddByCode } from './pages/AddByCode';
import { AddManual } from './pages/AddManual';
import { AddSearch } from './pages/AddSearch';
import { AddTmdb } from './pages/AddTmdb';
import { Collection } from './pages/Collection';
import { EditCopy } from './pages/EditCopy';
import { EditFilm } from './pages/EditFilm';
import { Film } from './pages/Film';
import { LinkFilm } from './pages/LinkFilm';
import { Scanner } from './pages/Scanner';
import { Loans } from './pages/Loans';
import { Login } from './pages/Login';
import { Settings } from './pages/Settings';
import { Shelves } from './pages/Shelves';
import { Shelves3D } from './pages/Shelves3D';
import { StatsPage } from './pages/Stats';
import { AddWish, WishFound, Wishlist } from './pages/Wishlist';

z.config(z.locales.fr());

const createClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        // Une réponse claire du serveur ne changera pas en réessayant aussitôt.
        retry: (count, err) => count < 2 && err instanceof ApiError && err.code === 'offline',
      },
    },
  });

export function App() {
  const [client] = useState(createClient);
  return (
    <QueryClientProvider client={client}>
      <Routes>
        <Route path="se-connecter" element={<Login />} />
        <Route element={<Layout />}>
          <Route index element={<Collection />} />
          <Route path="etageres" element={<Shelves />} />
          <Route path="etageres/3d" element={<Shelves3D />} />
          <Route path="scanner" element={<Scanner />} />
          <Route path="ajouter" element={<AddSearch />} />
          <Route path="ajouter/tmdb/:tmdbId" element={<AddTmdb />} />
          <Route path="ajouter/code/:ean" element={<AddByCode />} />
          <Route path="ajouter/manuel" element={<AddManual />} />
          <Route path="films/:id" element={<Film />} />
          <Route path="films/:id/modifier" element={<EditFilm />} />
          <Route path="films/:id/relier" element={<LinkFilm />} />
          <Route path="exemplaires/:id" element={<EditCopy />} />
          <Route path="prets" element={<Loans />} />
          <Route path="envies" element={<Wishlist />} />
          <Route path="envies/ajouter" element={<AddWish />} />
          <Route path="envies/:id/achete" element={<WishFound />} />
          <Route path="statistiques" element={<StatsPage />} />
          <Route path="reglages" element={<Settings />} />
          <Route path="*" element={
            <div className="mx-auto flex max-w-sm flex-col gap-5">
              <PageTitle>Page introuvable</PageTitle>
              <Link to="/" className={secondaryButton}>Voir ma collection</Link>
            </div>
          } />
        </Route>
      </Routes>
    </QueryClientProvider>
  );
}
