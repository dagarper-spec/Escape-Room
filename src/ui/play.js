// Lo común a la fábrica y a los niveles: lienzo, dedo, bucle y partida.
// Niveles que añade uno mismo: se quedan en este navegador.
const MINE_KEY = 'melon-mis-niveles';
function myLevels() {
  try { return JSON.parse(localStorage.getItem(MINE_KEY) || '[]').map(l => parseLevel(JSON.stringify(l))); }
  catch (e) { return []; }
}
function saveMine(list) {
  try { localStorage.setItem(MINE_KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
}
// Si ya hay uno con ese nombre, lo sustituye.
function addMine(level) {
  const list = myLevels(), i = list.findIndex(l => l.name === level.name);
  if (i < 0) list.push(level); else list[i] = level;
  return saveMine(list);
}

const TOOL_NAMES = { sand: '⏳ Arena', water: '💧 Agua', wood: '🪵 Madera', fire: '🔥 Fuego', steam: '💨 Vapor' };

function fingerOn(canvas, on) {
  const point = e => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * CONFIG.width, y: (e.clientY - r.top) / r.height * CONFIG.height };
  };
  let down = false;
  canvas.addEventListener('pointerdown', e => { down = true; canvas.setPointerCapture(e.pointerId); on('down', point(e)); });
  canvas.addEventListener('pointermove', e => { if (down) on('move', point(e)); });
  const up = e => { if (down) { down = false; on('up', point(e)); } };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
}

// Paso fijo acumulando el tiempo real (Delta Time).
function runLoop(update, draw) {
  let last = null, acc = 0;
  requestAnimationFrame(function frame(now) {
    if (last !== null) acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    for (; acc >= CONFIG.step; acc -= CONFIG.step) update();
    draw();
    requestAnimationFrame(frame);
  });
}

// Botones de lo que el jugador puede gastar, con lo que le queda.
function toolBar(box, budget, chosen, pick) {
  const names = Object.keys(TOOL_NAMES).filter(t => budget[t] > 0 || box.dataset.tools?.includes(t));
  if (box.dataset.tools !== names.join()) {
    box.dataset.tools = names.join();
    box.replaceChildren(...names.map(t => {
      const b = document.createElement('button');
      b.dataset.tool = t; b.onclick = () => pick(t);
      return b;
    }));
  }
  for (const b of box.children) {
    const t = b.dataset.tool, text = `${TOOL_NAMES[t]} ${budget[t]}`;
    if (b.textContent !== text) b.textContent = text;
    b.setAttribute('aria-pressed', t === chosen);
  }
}
