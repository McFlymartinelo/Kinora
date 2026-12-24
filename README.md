# Kinora

Catalogue personnel de films physiques (DVD, Blu-ray, 4K UHD, Steelbook), auto-hébergé.

## Développement

Node 22 ou plus récent.

```bash
npm ci
cp .env.example .env   # puis décommenter AUTH_MODE=none
npm run dev            # http://localhost:5173
```

| Commande | Rôle |
|---|---|
| `npm test` | tests du serveur et du front |
| `npm run typecheck` | vérification TypeScript |
| `npm run build` | compilation de production |
| `npm run e2e` | parcours dans Chromium, après `npm run build` (une fois : `npx playwright install chromium`) |

Pour essayer l'interface sans jeton TMDB, avec des films fictifs et une base jetable :

```bash
npm run build && npm run demo   # http://localhost:3000
```

Huit thèmes se choisissent dans Réglages (Salle obscure, Vidéoclub, Galerie claire, Bibliothèque, Galaxie lointaine,
Noël, Dune, Terre du Milieu) ; le choix reste sur l'appareil. Leurs couleurs, polices et arrondis sont dans
`web/src/index.css` et `web/src/univers.css`, leurs décors dans `web/src/decors/`, leur liste dans `web/src/theme.ts`.
Le mouvement de Vidéoclub, Bibliothèque, Galaxie lointaine, Dune, Terre du Milieu et Noël est dans
`web/src/components/` (`Club.tsx`, `Library.tsx`, `Galaxy.tsx`, `Dune.tsx`, `Middle.tsx`, `Winter.tsx`), et s'arrête si l'appareil demande de réduire les
animations. Chaque effet se coupe dans Réglages (`web/src/effects.ts`).

`shared/` contient les types et schémas communs, `server/` l'API Express et SQLite, `web/` le front React.

### API

Toutes les routes sont sous `/api`. Les erreurs ont la forme `{ "error": { "code", "message" } }`.

| Route | Rôle |
|---|---|
| `GET /shelves` | étagères, rangées et boîtiers, plus la pile « à ranger » |
| `POST /shelves`, `PUT\|DELETE /shelves/:id` | décrire un meuble ; les boîtiers ne sont jamais supprimés |
| `POST /shelves/move` | déplacer un boîtier (`copyId`, `rowId` ou `null`, `index`) |
| `POST /shelves/:id/position` | changer la place d'une étagère dans la pile (`index`, 0 = tout en haut) |
| `POST /shelves/:id/sort` | trier de A à Z (`addUnplaced` ajoute la pile « à ranger ») |
| `GET /loans`, `POST /loans`, `POST /loans/:id/return` | prêts en cours et historique |
| `GET\|POST /wishlist`, `PUT\|DELETE /wishlist/:id` | envies ; ajouter un exemplaire du bon format retire l'envie |
| `GET /stats` | chiffres de la collection |
| `GET /export/json`, `GET /export/csv` | sauvegarde complète, ou tableau d'une ligne par boîtier |
| `POST /import` | `content`, `mode` (`add` ou `replace`), `dryRun` pour vérifier sans rien écrire |
| `GET /ean/:ean` | ce que l'on sait d'un code-barres |
| `GET /tmdb/search?q=&year=` | recherche de films |
| `GET /tmdb/movies/:id` | fiche TMDB à valider avant l'ajout |
| `GET /copies` | liste : `q`, `format`, `steelbook`, `genre`, `sort`, `order`, `limit`, `offset` |
| `GET /copies/summary` | totaux et genres de la collection |
| `POST /copies` | ajout ; `films` accepte `{ tmdbId }`, `{ filmId }` ou `{ manual: { title, … } }` |
| `GET`, `PATCH`, `DELETE /copies/:id` | exemplaire |
| `GET /films/:id` | fiche film, exemplaires, films du même réalisateur |
| `PATCH /films/:id` | modification d'un film saisi à la main |
| `POST /films/:id/refresh` | recharge depuis TMDB ; `{ tmdbId }` relie un film manuel |
| `GET /images/:size/:file` | affiches, gardées sur le disque |

### TMDB

`TMDB_TOKEN` est le « jeton d'accès en lecture à l'API » de <https://www.themoviedb.org/settings/api>.
Sans lui, l'application fonctionne en saisie manuelle.

Les conditions de TMDB limitent la conservation de leurs contenus à 6 mois : les fiches sont
rafraîchies après 30 jours, les réponses et les images effacées après 180 jours.

### Migrations

Les fichiers `server/migrations/NNN_nom.sql` sont appliqués au démarrage, dans l'ordre.
Une migration déjà appliquée ne doit plus être modifiée : ajoute un nouveau fichier.

## Déploiement

Sur un serveur où `cloudflared` tourne déjà dans Docker, avec une connexion par e-mail et mot de passe :
[deploy/cloudflare/README.md](deploy/cloudflare/README.md). Les étapes ci-dessous utilisent Cloudflare Access.

### 1. Protéger le domaine avec Cloudflare Access

À faire **avant** de publier le tunnel. Dans Cloudflare Zero Trust :

1. Crée une application Access de type « Self-hosted » pour `kinora.martylab.fr`.
2. Ajoute une règle « Allow » limitée à ton adresse e-mail.
3. Relève le domaine d'équipe (`<equipe>.cloudflareaccess.com`) et l'« Application Audience (AUD) Tag ».

Le serveur vérifie lui aussi le jeton d'Access. Il refuse de démarrer si la configuration est incomplète.

### 2. Démarrer

```bash
cp .env.example .env   # remplir ACCESS_* et TMDB_TOKEN
docker compose up -d --build
docker compose ps      # kinora doit être « healthy »
```

### 3. Brancher le tunnel

- **`cloudflared` déjà installé sur l'hôte** : fais pointer `kinora.martylab.fr` vers `http://localhost:3000`.
- **`cloudflared` dans Compose** : renseigne `TUNNEL_TOKEN`, fais pointer le domaine vers
  `http://kinora:3000`, puis lance `docker compose --profile tunnel up -d`.

Le port n'écoute que sur `127.0.0.1`. Ouvrir directement `http://localhost:3000` affiche une erreur 401 :
c'est normal, la connexion passe par Cloudflare.

### Codes-barres

Le scan demande une adresse `https` et l'autorisation d'utiliser la caméra. La lecture se fait sur le
téléphone, avec [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) ; aucune image n'est envoyée.

Le serveur cherche ensuite le code dans l'ordre : les boîtiers déjà validés dans Kinora, le
catalogue de la BnF (éditions françaises, sans clé), puis UPCitemdb (offre gratuite sans clé : 100 recherches
par jour). Le titre obtenu est cherché sur TMDB, et rien n'est
ajouté sans ta validation. Si le code est inconnu, cherche le titre : Kinora retient ton choix.

### Installer sur le téléphone

Ouvre `https://kinora.martylab.fr`, puis « Installer l'application » (Android) ou Partager →
« Sur l'écran d'accueil » (iOS). Si l'icône n'apparaît pas, Access bloque sans doute son
téléchargement : ajoute une application Access avec une règle « Bypass » limitée à `/icons/*` et
`/manifest.webmanifest`. Ces fichiers ne contiennent rien de personnel.

### Sauvegarde

La base est dans le volume `kinora-data`, avec les affiches (retéléchargeables). Copie cohérente, même application allumée :

```bash
docker compose exec kinora node -e "require('better-sqlite3')('/data/kinora.db').backup('/data/sauvegarde.db')"
docker compose cp kinora:/data/sauvegarde.db ./kinora-sauvegarde.db
```

Dans Réglages, « Exporter en JSON » télécharge toute la collection : exemplaires, étagères, prêts, envies
et codes-barres. Les affiches et les fiches TMDB n'y sont pas ; elles sont retéléchargées après un import.
« Tout remplacer » garde d'abord une copie de la base dans `/data/sauvegardes` (les trois dernières).

Pour importer une liste existante, un CSV avec une colonne « Titre » suffit. Colonnes reconnues : celles de
l'export CSV. Séparateur `;`, `,` ou tabulation ; films d'un coffret séparés par `|`. L'export CSV ne contient
ni les envies, ni l'historique des prêts, et l'import CSV ignore la colonne « Rangement » : pour une sauvegarde,
utilise le JSON.

`docker compose down` conserve les données ; `docker compose down -v` les **supprime**.
