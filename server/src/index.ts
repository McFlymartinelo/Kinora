import path from 'node:path';
import { createApp } from './app.js';
import { loadConfig, type Config } from './config.js';
import { openDatabase } from './db/index.js';
import { cloudflareAccess } from './middleware/auth.js';
import { createServices, startMaintenance } from './services/index.js';

let config: Config;
try {
  config = loadConfig();
} catch (err) {
  console.error((err as Error).message);
  process.exit(1);
}

const db = openDatabase(path.join(config.DATA_DIR, 'kinora.db'), config.MIGRATIONS_DIR);
const auth = config.AUTH_MODE === 'access' ? cloudflareAccess(config) : null;
if (!auth) console.warn('Authentification désactivée (développement)');

if (!config.TMDB_TOKEN) console.warn('TMDB_TOKEN absent : seule la saisie manuelle est possible');

const services = createServices(db, config);
const stopMaintenance = startMaintenance(services);
const server = createApp({ db, services, webDir: config.WEB_DIR, auth }).listen(
  config.PORT,
  config.HOST,
  (err?: Error) => {
    if (err) throw err;
    console.log(`Kinora écoute sur http://${config.HOST}:${config.PORT}`);
  },
);

function shutdown() {
  stopMaintenance();
  server.close(() => {
    db.close();
    process.exit(0);
  });
  server.closeIdleConnections();
  setTimeout(() => process.exit(1), 8000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
