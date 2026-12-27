// Lo común a la fábrica y a los niveles: lienzo, dedo, bucle y partida.
const TOOL_NAMES = { sand: '⏳ Arena', water: '💧 Agua', wood: '🪵 Madera', fire: '🔥 Fuego', steam: '💨 Vapor' };

// width: ancho visible en unidades del juego (la historia ve algo más que una habitación).
function fingerOn(canvas, on, width = CONFIG.width) {
  const point = e => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * width, y: (e.clientY - r.top) / r.height * CONFIG.height };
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
