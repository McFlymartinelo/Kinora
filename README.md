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

`shared/` contient les types et schémas communs, `server/` l'API Express et SQLite, `web/` le front React.

### Migrations

Les fichiers `server/migrations/NNN_nom.sql` sont appliqués au démarrage, dans l'ordre.
Une migration déjà appliquée ne doit plus être modifiée : ajoute un nouveau fichier.

## Déploiement

### 1. Protéger le domaine avec Cloudflare Access

À faire **avant** de publier le tunnel. Dans Cloudflare Zero Trust :

1. Crée une application Access de type « Self-hosted » pour `kinora.martylab.fr`.
2. Ajoute une règle « Allow » limitée à ton adresse e-mail.
3. Relève le domaine d'équipe (`<equipe>.cloudflareaccess.com`) et l'« Application Audience (AUD) Tag ».

Le serveur vérifie lui aussi le jeton d'Access. Il refuse de démarrer si la configuration est incomplète.

### 2. Démarrer

```bash
cp .env.example .env   # remplir les variables ACCESS_*
docker compose up -d --build
docker compose ps      # kinora doit être « healthy »
```

### 3. Brancher le tunnel

- **`cloudflared` déjà installé sur l'hôte** : fais pointer `kinora.martylab.fr` vers `http://localhost:3000`.
- **`cloudflared` dans Compose** : renseigne `TUNNEL_TOKEN`, fais pointer le domaine vers
  `http://kinora:3000`, puis lance `docker compose --profile tunnel up -d`.

Le port n'écoute que sur `127.0.0.1`. Ouvrir directement `http://localhost:3000` affiche une erreur 401 :
c'est normal, la connexion passe par Cloudflare.

### Sauvegarde

La base est dans le volume `kinora-data`. Copie cohérente, même application allumée :

```bash
docker compose exec kinora node -e "require('better-sqlite3')('/data/kinora.db').backup('/data/sauvegarde.db')"
docker compose cp kinora:/data/sauvegarde.db ./kinora-sauvegarde.db
```

`docker compose down` conserve les données ; `docker compose down -v` les **supprime**.
