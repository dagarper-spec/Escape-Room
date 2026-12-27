// node tests/store.test.js — publicar, ordenar y borrar contra un GitHub de mentira
const assert = require('assert');
const mem = {};
global.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => mem[k] = v, removeItem: k => delete mem[k] };
const S = require('../src/core/store.js');
const real = S.readLevelsFile(require('fs').readFileSync(__dirname + '/../levels/levels.js', 'utf8'));

let file = S.levelsFile(real), version = 1, puts = 0;
global.fetch = async (url, o) => {
  assert(url.startsWith('https://api.github.com/repos/dagarper-spec/Escape-Room/contents/levels/levels.js'));
  const read = o.headers.Authorization === 'Bearer lectura';
  if (!read && o.headers.Authorization !== 'Bearer buena') return { ok: false, status: 401 };
  if (read && o.method === 'PUT') return { ok: false, status: 403 };
  if (o.method === 'GET') return { ok: true, json: async () => ({ sha: 'v' + version, content: Buffer.from(file).toString('base64') }) };
  const body = JSON.parse(o.body);
  if (body.sha !== 'v' + version) return { ok: false, status: 409 };
  file = Buffer.from(body.content, 'base64').toString('utf8'); version++; puts++;
  return { ok: true, json: async () => ({}) };
};

(async () => {
  assert(real.length >= 6 && new Set(real.map(l => l.id)).size === real.length, 'cada nivel con su identificador');
  S.setToken('mala');
  await assert.rejects(S.fetchPublished(), /no vale/);
  S.setToken('lectura');
  await assert.rejects(S.checkWrite(), /permiso/);
  S.setToken(' buena ');
  await S.checkWrite();
  assert.strictEqual(puts, 0, 'comprobar no escribe');
  await S.changePublished(list => [...list, { ...real[0], id: 'x', name: '🍉 Ñandú' }], 'añadir');
  let now = (await S.fetchPublished()).list;
  assert.strictEqual(now.at(-1).name, '🍉 Ñandú'); // acentos y emojis intactos
  assert.strictEqual(now.length, real.length + 1);
  await S.changePublished(list => list.filter(l => l.id !== 'x'), 'borrar');
  assert.strictEqual(file, S.levelsFile(real));
  assert.strictEqual(new Function(file + 'return LEVELS;')().length, real.length); // sigue siendo JavaScript válido
  S.saveDraft({ id: 'a', name: '1' }); S.saveDraft({ id: 'a', name: '2' });
  assert.deepStrictEqual(S.readDrafts(), [{ id: 'a', name: '2' }]);
  S.removeDraft('a');
  assert.strictEqual(S.readDrafts().length, 0);
  console.log('OK', puts, 'escrituras');
})().catch(e => { console.error(e.message); process.exit(1); });
