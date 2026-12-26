// Fábrica de niveles: dibujar (parado) y probar (en marcha) sobre los mismos datos.
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('game'), ctx = canvas.getContext('2d');
  canvas.width = CONFIG.width * SCALE; canvas.height = CONFIG.height * SCALE;

  const KEY = 'melon-fabrica', GRID = 4;
  const EDIT_TOOLS = ['stone', 'wood', 'sand', 'water', 'fire', 'melon', 'exit', 'erase'];
  let level = emptyLevel(), cells = decodeCells('');
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) { level = parseLevel(saved); cells = decodeCells(level.cells); }
  } catch (e) { /* sin guardado: nivel vacío */ }

  let tool = 'stone', line = null, finger = null, game = null, playTool = 'sand';
  const undo = [];
  let preview; // escena parada para dibujar el nivel

  const data = () => { level.cells = encodeCells(cells); return JSON.stringify(level); };
  const store = () => { try { localStorage.setItem(KEY, data()); return true; } catch (e) { return false; } };
  const say = text => $('msg').textContent = text;

  function refresh() { // vuelve a montar la escena parada
    level.cells = encodeCells(cells);
    preview = createGame(level, CONFIG);
    preview.sprites = makeSprites(preview.melon.a, preview.melon.b);
  }
  const remember = () => { undo.push(data()); if (undo.length > 40) undo.shift(); };
  function restore(text) { level = parseLevel(text); cells = decodeCells(level.cells); refresh(); syncForm(); }

  const snap = p => ({
    x: Math.max(CONFIG.wall, Math.min(CONFIG.width - CONFIG.wall, Math.round(p.x / GRID) * GRID)),
    y: Math.max(0, Math.min(CONFIG.floor, Math.round(p.y / GRID) * GRID)),
  });
  const inside = p => ({ x: Math.max(10, Math.min(130, p.x)), y: Math.max(7, Math.min(86, p.y)) });

  function brush(p, value) {
    const r = tool === 'erase' ? 4 : 3;
    for (let y = Math.max(0, Math.floor(p.y - r)); y <= Math.min(CONFIG.floor - 1, p.y + r); y++) {
      for (let x = Math.max(CONFIG.wall, Math.floor(p.x - r)); x <= Math.min(CONFIG.width - CONFIG.wall - 1, p.x + r); x++) {
        if (Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) > r) continue;
        const i = y * CONFIG.width + x;
        if (value === 'fire') cells[i] = cells[i] === 5 || cells[i] === 6 ? 6 : 7; // sobre madera, la enciende
        else cells[i] = value === 'sand' ? 1 + (Math.random() * 3 | 0) : { wood: 5, water: 4, erase: 0 }[value];
      }
    }
  }

  function eraseStrokes(p) {
    level.strokes = level.strokes.filter(([x0, y0, x1, y1]) => {
      const dx = x1 - x0, dy = y1 - y0;
      const t = Math.max(0, Math.min(1, ((p.x - x0) * dx + (p.y - y0) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(p.x - x0 - dx * t, p.y - y0 - dy * t) > 3;
    });
  }

  // La madera en trazo recto se convierte en celdas (para que pueda arder).
  function woodLine(a, b) {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)) || 1, old = tool;
    for (let i = 0; i <= steps; i++) brushWood({ x: a.x + (b.x - a.x) * i / steps, y: a.y + (b.y - a.y) * i / steps });
    tool = old;
  }
  function brushWood(p) {
    for (let y = Math.floor(p.y - 2); y <= p.y + 2; y++) for (let x = Math.floor(p.x - 2); x <= p.x + 2; x++) {
      if (x >= CONFIG.wall && x < CONFIG.width - CONFIG.wall && y >= 0 && y < CONFIG.floor &&
        Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) <= 2) cells[y * CONFIG.width + x] = 5;
    }
  }

  function edit(kind, p) {
    if (kind === 'down') remember();
    if (tool === 'stone' || tool === 'wood') {
      if (kind === 'down') line = { a: snap(p), b: snap(p) };
      if (!line) return;
      line.b = snap(p);
      if (kind !== 'up') return;
      const { a, b } = line;
      line = null;
      if (a.x === b.x && a.y === b.y) { undo.pop(); return; }
      if (tool === 'stone') level.strokes.push([a.x, a.y, b.x, b.y]); else woodLine(a, b);
    } else if (tool === 'melon') level.melon = inside(p);
    else if (tool === 'exit') level.exit = inside(p);
    else if (tool === 'erase') { eraseStrokes(p); brush(p, 'erase'); }
    else brush(p, tool);
    refresh();
  }

  fingerOn(canvas, (kind, p) => {
    if (game) finger = kind === 'up' ? null : p;
    else edit(kind, p);
  });

  function setPlaying(on) {
    finger = line = null;
    game = on ? createGame(JSON.parse(data()), CONFIG) : null;
    if (on) {
      game.sprites = preview.sprites;
      playTool = Object.keys(game.budget).find(t => game.budget[t] > 0) || 'sand';
      store();
    }
    $('edit-panel').hidden = on;
    $('play-tools').hidden = !on;
    $('play-tools').dataset.tools = '';
    $('play').textContent = on ? '■ Parar' : '▶ Probar';
    say(on ? 'Probando: pinta con lo que le has dado al jugador.' : '');
  }

  EDIT_TOOLS.forEach(t => $('t-' + t).onclick = () => { tool = t; pressed(); });
  const pressed = () => EDIT_TOOLS.forEach(t => $('t-' + t).setAttribute('aria-pressed', t === tool));

  function syncForm() {
    $('name').value = level.name;
    for (const t in TOOL_NAMES) $('n-' + t).value = level.tools[t] || 0;
  }
  $('name').oninput = () => level.name = $('name').value;
  for (const t in TOOL_NAMES) {
    $('n-' + t).oninput = () => level.tools[t] = Math.max(0, Math.round(+$('n-' + t).value || 0));
  }

  $('play').onclick = () => setPlaying(!game);
  $('undo').onclick = () => { if (undo.length) restore(undo.pop()); };
  $('new').onclick = () => { remember(); restore(JSON.stringify(emptyLevel())); say('Nivel nuevo (Deshacer recupera el anterior).'); };
  $('save').onclick = () => say(store() ? 'Guardado en este navegador.' : 'Este navegador no deja guardar: usa "Copiar código".');
  $('publish').onclick = () => {
    level.cells = encodeCells(cells);
    say(addMine(JSON.parse(data())) ? `"${level.name}" ya está en Niveles, en este navegador.` : 'Este navegador no deja guardar.');
    scrollTo(0, 0);
  };
  $('copy').onclick = () => {
    const text = data();
    $('code').value = text; $('code-box').open = true; $('code').select();
    navigator.clipboard?.writeText(text).then(() => say('Código copiado: pégalo en el chat.'),
      () => say('Copia el texto del cuadro y pégalo en el chat.'));
  };
  $('load').onclick = () => {
    try { remember(); restore($('code').value.trim()); say('Nivel cargado.'); }
    catch (e) { undo.pop(); say('Ese código no es un nivel válido.'); }
  };

  function draw() {
    const scene = game || preview;
    drawScene(ctx, scene.room, scene.melon, scene.sprites, scene.cfg, scene.sand);
    if (!game) {
      ctx.fillStyle = 'rgba(148,163,184,.25)';
      for (let y = GRID * 2; y < CONFIG.floor; y += GRID * 2) {
        for (let x = GRID * 2; x < CONFIG.width - CONFIG.wall; x += GRID * 2) ctx.fillRect(x - 0.25, y - 0.25, 0.5, 0.5);
      }
    }
    if (line) {
      ctx.strokeStyle = tool === 'wood' ? '#a16207' : '#94a3b8'; ctx.lineWidth = tool === 'wood' ? 4 : 3;
      ctx.beginPath(); ctx.moveTo(line.a.x, line.a.y); ctx.lineTo(line.b.x, line.b.y); ctx.stroke();
    }
    if (game) {
      toolBar($('play-tools'), game.budget, playTool, t => playTool = t);
      $('state').textContent = game.won ? '¡Conseguido!' : 'Probando';
    } else $('state').textContent = 'Dibujando';
  }

  refresh(); syncForm(); pressed();
  runLoop(() => { if (game && !game.won) game.step(finger, playTool); }, draw);
})();
