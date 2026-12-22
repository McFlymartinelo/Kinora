# Kinora sur OCI, derrière le tunnel `OCI_martylab`

Même modèle que Vinora. La connexion se fait par e-mail et mot de passe, gérée par Kinora : pas besoin de
Cloudflare Access.

## 1. Cloudflare

Tunnel `OCI_martylab` → Routes : la destination de `kinora.martylab.fr` doit être `http://kinora-app-1:3000`.
S'il existe une application Access pour ce domaine, supprime-la, sinon il faudra se connecter deux fois.

## 2. Serveur

```bash
cd /srv/docker
git clone https://github.com/McFlymartinelo/Kinora.git   # ou « git pull » s'il est déjà là
cd Kinora
cp .env.example .env
nano .env
```

Seul `TMDB_TOKEN` est à remplir, pour la recherche de films. Laisse `ACCESS_*` et `TUNNEL_TOKEN` vides.

## 3. Démarrage

```bash
docker compose -f deploy/cloudflare/compose.yaml up -d --build
docker compose -f deploy/cloudflare/compose.yaml ps
```

`kinora` doit être « healthy ».

## 4. Créer ton compte

```bash
docker compose -f deploy/cloudflare/compose.yaml exec kinora node server/dist/create-account.js
```

La commande demande ton adresse e-mail et un mot de passe de 12 caractères au moins (rien ne s'affiche
pendant la frappe). La relancer avec la même adresse change le mot de passe et ferme les sessions ouvertes.
Ouvre ensuite <https://kinora.martylab.fr>.

Une session dure 30 jours. Après 5 échecs, l'adresse IP est bloquée 15 minutes.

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
| « E-mail ou mot de passe incorrect » | relancer `create-account.js` pour changer le mot de passe |
| « Trop d’essais » | attendre 15 minutes, ou redémarrer le conteneur |
| `network apex-grid_default not found` | vérifier le réseau de `cloudflared` avec `docker ps --format '{{.Names}} {{.Networks}}'` |
