// Dónde viven los niveles:
//  · Borradores: en este navegador, se guardan solos al dibujar.
//  · Publicados: en levels/levels.js de GitHub; los ve todo el mundo.
// Publicar necesita una llave de GitHub que solo se guarda en este navegador.
const REPO = 'dagarper-spec/Escape-Room', LEVELS_FILE = 'levels/levels.js', BRANCH = 'main';
const DRAFTS_KEY = 'melon-mis-niveles', TOKEN_KEY = 'melon-llave';

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function readKey(key) { try { return localStorage.getItem(key) || ''; } catch (e) { return ''; } }
function writeKey(key, value) {
  try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); return true; }
  catch (e) { return false; }
}

function readDrafts() {
  try {
    const list = JSON.parse(readKey(DRAFTS_KEY) || '[]');
    const missing = list.filter(l => !l.id);
    if (missing.length) { missing.forEach(l => l.id = newId()); writeDrafts(list); } // los de antes
    return list;
  } catch (e) { return []; }
}
const writeDrafts = list => writeKey(DRAFTS_KEY, JSON.stringify(list));
function saveDraft(level) {
  const list = readDrafts(), i = list.findIndex(l => l.id === level.id);
  const copy = JSON.parse(JSON.stringify(level));
  if (i < 0) list.push(copy); else list[i] = copy;
  return writeDrafts(list);
}
const removeDraft = id => writeDrafts(readDrafts().filter(l => l.id !== id));

const getToken = () => readKey(TOKEN_KEY);
const setToken = token => writeKey(TOKEN_KEY, token.trim());

// El archivo es JavaScript con un nivel por línea.
const levelsFile = list => '// Niveles publicados. Los escribe la fábrica: un nivel por línea.\nconst LEVELS = [\n' +
  list.map(l => JSON.stringify(l) + ',\n').join('') + '];\n';
const readLevelsFile = text => text.split('\n').filter(line => line.startsWith('{'))
  .map(line => JSON.parse(line.replace(/,\s*$/, '')));

async function github(method, body) {
  const url = `https://api.github.com/repos/${REPO}/contents/${LEVELS_FILE}` + (method === 'GET' ? `?ref=${BRANCH}` : '');
  let reply;
  try {
    reply = await fetch(url, {
      method, cache: 'no-store', body: body && JSON.stringify(body),
      headers: { Authorization: 'Bearer ' + getToken(), Accept: 'application/vnd.github+json' },
    });
  } catch (e) { throw new Error('No hay conexión con GitHub.'); }
  if (reply.ok) return reply.json();
  throw Object.assign(new Error({
    401: 'La llave no vale o ha caducado.',
    403: 'La llave no tiene permiso para escribir. En GitHub, edítala y pon "Contents" en "Read and write" solo para Escape-Room.',
    404: 'La llave no llega a este repositorio.',
    409: 'La lista cambió a la vez. Inténtalo otra vez.',
  }[reply.status] || `GitHub respondió con el error ${reply.status}.`), { status: reply.status });
}

// GitHub pide el archivo en base64 (con acentos y emojis, byte a byte).
const encodeList = list => btoa(Array.from(new TextEncoder().encode(levelsFile(list)), b => String.fromCharCode(b)).join(''));

async function fetchPublished() {
  const file = await github('GET');
  const bytes = Uint8Array.from(atob(file.content.replace(/\s/g, '')), c => c.charCodeAt(0));
  return { list: readLevelsFile(new TextDecoder().decode(bytes)), sha: file.sha };
}

// Comprueba el permiso de escritura sin cambiar nada: se envía con una versión
// inventada, así que GitHub la rechaza (409 o 422) solo si la llave puede escribir.
async function checkWrite() {
  const { list } = await fetchPublished();
  // Se manda la lista tal cual: aunque llegara a aceptarse, no se perdería nada.
  try { await github('PUT', { message: 'Comprobar llave', content: encodeList(list), sha: '0'.repeat(40), branch: BRANCH }); }
  catch (e) { if (e.status !== 409 && e.status !== 422) throw e; }
}

// Lee la lista más reciente, le aplica el cambio y la guarda.
async function changePublished(change, message) {
  const { list, sha } = await fetchPublished();
  const next = change(list);
  await github('PUT', { message, sha, branch: BRANCH, content: encodeList(next) });
  return next;
}
if (typeof module !== 'undefined') {
  module.exports = { levelsFile, readLevelsFile, changePublished, fetchPublished, checkWrite, readDrafts, saveDraft, removeDraft, setToken };
}
