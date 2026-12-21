// Test du chat (JWT + envoi/réception). Services lancés, puis depuis frontend/ (Node 22+) :
//   node scripts/test-chat.mjs
// Variables requises : TOKEN_A, TOKEN_B (deux étudiants du groupe), TOKEN_C (étudiant hors groupe), PROJECT_ID, TEAM_ID
// Optionnel : JWT_SECRET (si vous avez changé la valeur par défaut)
import crypto from 'node:crypto';
import { Client } from '@stomp/stompjs';

const { TOKEN_A, TOKEN_B, TOKEN_C, PROJECT_ID, TEAM_ID } = process.env;
if (![TOKEN_A, TOKEN_B, TOKEN_C, PROJECT_ID, TEAM_ID].every(Boolean)) {
  console.error('Définissez TOKEN_A, TOKEN_B, TOKEN_C, PROJECT_ID, TEAM_ID');
  process.exit(1);
}
const SECRET = process.env.JWT_SECRET || '404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970';
const path = `projects/${PROJECT_ID}/teams/${TEAM_ID}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Même contenu que TOKEN_A, mais expiré et re-signé
const expired = () => {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const claims = JSON.parse(Buffer.from(TOKEN_A.split('.')[1], 'base64url'));
  const past = Math.floor(Date.now() / 1000) - 3600;
  const data = `${b64({ alg: 'HS512' })}.${b64({ ...claims, iat: past - 60, exp: past })}`;
  return `${data}.${crypto.createHmac('sha512', SECRET).update(data).digest('base64url')}`;
};

let failed = 0;
const check = (label, ok) => {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}`);
  if (!ok) failed += 1;
};

const status = async (token) =>
  (await fetch(`http://localhost:8080/api/v1/chat/${path}/messages`, { headers: { Authorization: `Bearer ${token}` } })).status;

// Se connecte et s'abonne ; received contient les messages reçus
const open = async (token) => {
  const received = [];
  let refused = false;
  const client = new Client({ brokerURL: 'ws://localhost:8080/ws/chat', reconnectDelay: 0, connectHeaders: { Authorization: `Bearer ${token}` } });
  client.onConnect = () => client.subscribe(`/topic/${path}`, (f) => received.push(JSON.parse(f.body)));
  client.onStompError = () => { refused = true; };
  client.activate();
  await wait(2500);
  return { client, received, ok: client.connected && !refused };
};

check('REST JWT correct -> 200', (await status(TOKEN_A)) === 200);
check('REST JWT expiré -> 401', (await status(expired())) === 401);
check('REST non-membre -> 403', (await status(TOKEN_C)) === 403);

const a = await open(TOKEN_A);
const b = await open(TOKEN_B);
const c = await open(TOKEN_C);
const x = await open(expired());
check('WS membre A accepté', a.ok);
check('WS membre B accepté', b.ok);
check('WS non-membre refusé', !c.ok);
check('WS JWT expiré refusé', !x.ok);

const exchange = async (from, to, label) => {
  const content = `test ${label} ${Date.now()}`;
  if (from.client.connected) from.client.publish({ destination: `/app/${path}/send`, body: JSON.stringify({ content }) });
  await wait(2000);
  check(`${label} : message reçu`, to.received.some((m) => m.content === content));
};
await exchange(a, b, 'A -> B');
await exchange(b, a, 'B -> A');
check('Le non-membre n\'a rien reçu', c.received.length === 0);

await Promise.all([a, b, c, x].map((s) => s.client.deactivate()));
process.exit(failed ? 1 : 0);
