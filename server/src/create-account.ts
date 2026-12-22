/** Crée le compte, ou change son mot de passe. À lancer dans un terminal. */
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { loadConfig } from './config.js';
import { openDatabase } from './db/index.js';
import { AccountService, MIN_PASSWORD } from './services/accounts.js';

let hidden = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!hidden) process.stdout.write(chunk);
    done();
  },
});

if (!process.stdin.isTTY) {
  console.error('Lance cette commande dans un terminal interactif.');
  process.exit(1);
}
const config = loadConfig();
const terminal = createInterface({ input: process.stdin, output, terminal: true });
async function ask(question: string, secret = false) {
  // La question s'affiche tout de suite ; seule la saisie qui suit est masquée.
  const pending = terminal.question(question);
  hidden = secret;
  const answer = await pending;
  hidden = false;
  if (secret) process.stdout.write('\n');
  return answer;
}

const db = openDatabase(path.join(config.DATA_DIR, 'kinora.db'), config.MIGRATIONS_DIR);
try {
  const email = await ask('Adresse e-mail : ');
  const password = await ask(`Mot de passe (${MIN_PASSWORD} caractères au moins) : `, true);
  if (password !== (await ask('Encore une fois : ', true))) throw new Error('Les deux mots de passe diffèrent');
  const result = await new AccountService(db).save(email, password);
  console.log(result === 'created' ? 'Compte créé.' : 'Mot de passe changé, anciennes sessions fermées.');
} catch (err) {
  console.error((err as Error).message);
  process.exitCode = 1;
} finally {
  terminal.close();
  db.close();
}
