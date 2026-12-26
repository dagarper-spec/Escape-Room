// Controles de prueba. El toque simula una fuerza externa sobre el melón.
function bindControls(canvas, app) {
  const $ = id => document.getElementById(id);

  let start = null;
  const point = e => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * CONFIG.width, y: (e.clientY - r.top) / r.height * CONFIG.height };
  };
  canvas.addEventListener('pointerdown', e => {
    start = point(e); app.pointer = start; canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => { if (app.pointer) app.pointer = point(e); });
  canvas.addEventListener('pointercancel', () => start = app.pointer = null);
  canvas.addEventListener('pointerup', e => {
    app.pointer = null;
    if (!start || app.tool !== 'push') { start = null; return; }
    const end = point(e), m = app.melon;
    let ix = (end.x - start.x) * 2.5, iy = (end.y - start.y) * 2.5;
    if (Math.hypot(ix, iy) < 5) { // toque sin arrastrar: empuja desde donde tocas
      const dx = m.x - start.x, dy = m.y - start.y, d = Math.hypot(dx, dy);
      if (d > m.a * 2 || d < 0.1) { start = null; return; }
      ix = dx / d * 30; iy = dy / d * 30;
    }
    push(m, start.x, start.y, ix, iy);
    start = null;
  });

  const tools = ['sand', 'water', 'wood', 'fire', 'steam', 'erase', 'push'];
  const paint = () => tools.forEach(t => $('tool-' + t).setAttribute('aria-pressed', app.tool === t));
  tools.forEach(t => $('tool-' + t).onclick = () => { app.tool = t; paint(); });
  paint();

  const sliders = { ramp: 'rampDeg', ratio: 'ratio', friction: 'friction' };
  for (const [id, key] of Object.entries(sliders)) {
    const el = $(id), out = $(id + '-v');
    el.value = CONFIG[key];
    const show = () => out.textContent = id === 'ramp' ? el.value + '°' : (+el.value).toFixed(2);
    show();
    el.addEventListener('input', () => { CONFIG[key] = +el.value; show(); app.reset(app.pose); });
  }
  $('on-ramp').onclick = () => app.reset('ramp');
  $('lying').onclick = () => app.reset('lying');
  $('tip').onclick = () => app.reset('tip');
}
