# Kinora sur OCI, derrière le tunnel `OCI_martylab`

Même modèle que Vinora. Différence principale : Kinora n'a pas de comptes, la connexion est assurée par
**Cloudflare Access**.

## 1. Cloudflare

1. Zero Trust → Access → Applications : crée une application « Self-hosted » pour `kinora.martylab.fr`,
   avec une règle « Allow » limitée à ton adresse e-mail.
2. Note le domaine d'équipe (`<equipe>.cloudflareaccess.com`) et l'« Application Audience (AUD) Tag ».
3. Tunnel `OCI_martylab` → Routes : la destination de `kinora.martylab.fr` doit être
   `http://kinora-app-1:3000`.

## 2. Serveur

```bash
cd /srv/docker
git clone https://github.com/McFlymartinelo/Kinora.git
cd Kinora
cp .env.example .env
nano .env
```

À remplir : `ACCESS_TEAM_DOMAIN` (sans `https://`), `ACCESS_AUD`, `ACCESS_ALLOWED_EMAILS` et, pour la
recherche de films, `TMDB_TOKEN`. Laisse `TUNNEL_TOKEN` vide et `AUTH_MODE` commenté.

## 3. Démarrage

```bash
docker compose -f deploy/cloudflare/compose.yaml up -d --build
docker compose -f deploy/cloudflare/compose.yaml ps
```

`kinora` doit être « healthy ». Ouvre ensuite <https://kinora.martylab.fr> : Access demande ton adresse.

## Mise à jour

```bash
cd /srv/docker/Kinora
git pull
docker compose -f deploy/cloudflare/compose.yaml up -d --build
```

## Sauvegarde

```bash
docker compose -f deploy/cloudflare/compose.yaml exec kinora node -e "require('better-sqlite3')('/data/kinora.db').backup('/data/sauvegarde.db')"
docker compose -f deploy/cloudflare/compose.yaml cp kinora:/data/sauvegarde.db ./kinora-sauvegarde.db
```

## Dépannage

| Symptôme | Cause probable |
|---|---|
| `502` via Cloudflare | destination de la route, ou conteneur absent du réseau de `cloudflared` |
| le conteneur redémarre en boucle | variable `ACCESS_*` manquante : voir `logs kinora` |
| `401` après la connexion | `ACCESS_AUD` ou adresse autorisée incorrecte |
| pas d'icône à l'installation sur le téléphone | règle Access « Bypass » sur `/icons/*` et `/manifest.webmanifest` |
| `network apex-grid_default not found` | vérifier le réseau de `cloudflared` avec `docker ps --format '{{.Names}} {{.Networks}}'` |
