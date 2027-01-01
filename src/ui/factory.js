// Fábrica de niveles: dibujar (parado) y probar (en marcha) sobre los mismos datos.
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('game'), ctx = canvas.getContext('2d');
  canvas.width = CONFIG.width * SCALE; canvas.height = CONFIG.height * SCALE;

  const KEY = 'melon-fabrica', GRID = 4, DOOR_MIN = 16, CATA_GAIN = 2.6, CATA_MIN = 60, CATA_MAX = 180, FAN_MIN = 24, FAN_MAX = 88;
  const EDIT_TOOLS = ['stone', 'rock', 'spikes', 'pad', 'belt', 'fan', 'catapult', 'cup', 'button', 'door', 'torch', 'wood', 'sand', 'water', 'oil', 'powder', 'crack', 'fire', 'melon', 'erase'];
  let level = { ...emptyLevel(), id: newId() }, cells = decodeCells('');
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) { level = parseLevel(saved); level.id ||= newId(); cells = decodeCells(level.cells); }
  } catch (e) { /* sin guardado: nivel vacío */ }

  let tool = 'stone', line = null, finger = null, game = null, playTool = 'sand';
  const undo = [];
  let preview; // escena parada para dibujar el nivel

  const data = () => { level.cells = encodeCells(cells); return JSON.stringify(level); };
  const store = () => { try { localStorage.setItem(KEY, data()); return true; } catch (e) { return false; } };
  const say = text => $('msg').textContent = text;
  // Cada cambio queda guardado solo, como borrador de este nivel.
  function keep() {
    const ok = store() && saveDraft(level);
    if (!ok) say('Este navegador no deja guardar: usa "Copiar código".');
  }

  function refresh() { // vuelve a montar la escena parada
    level.cells = encodeCells(cells);
    preview = createGame(level, CONFIG);
    preview.sprites = makeSprites(preview.melon.a, preview.melon.b);
  }
  const remember = () => { undo.push(data()); if (undo.length > 40) undo.shift(); };
  function restore(text) { level = parseLevel(text); level.id ||= newId(); cells = decodeCells(level.cells); asRoom(); refresh(); syncForm(); }

  const isRoom = () => level.mode === 'room';
  const minX = () => isRoom() ? ENTRY : CONFIG.wall; // en habitaciones, la entrada queda libre
  const snap = p => ({
    x: Math.max(minX(), Math.min(CONFIG.width - CONFIG.wall, Math.round(p.x / GRID) * GRID)),
    y: Math.max(0, Math.min(CONFIG.floor, Math.round(p.y / GRID) * GRID)),
  });
  const inside = p => ({ x: Math.max(10, Math.min(130, p.x)), y: Math.max(7, Math.min(86, p.y)) });

  function brush(p, value) {
    const r = tool === 'erase' ? 4 : 3;
    for (let y = Math.max(0, Math.floor(p.y - r)); y <= Math.min(CONFIG.floor - 1, p.y + r); y++) {
      for (let x = Math.max(value === 'erase' ? 0 : minX(), Math.floor(p.x - r)); x <= Math.min(CONFIG.width - CONFIG.wall - 1, p.x + r); x++) {
        if (Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) > r) continue;
        const i = y * CONFIG.width + x;
        if (value === 'fire') cells[i] = cells[i] === 5 || cells[i] === 6 ? 6 : cells[i] === 9 || cells[i] === 10 ? 10 : 7; // sobre madera o aceite, lo enciende
        else cells[i] = value === 'sand' ? 1 + (Math.random() * 3 | 0) : { wood: 5, water: 4, oil: 9, powder: 11, erase: 0 }[value];
      }
    }
  }

  // Al pasar a habitación, se vacía la franja por la que entra el melón.
  function clearEntry() {
    const keepX = v => Math.max(ENTRY, v);
    for (let y = 0; y < CONFIG.height; y++) cells.fill(0, y * CONFIG.width, y * CONFIG.width + ENTRY);
    for (const key of ['strokes', 'spikes', 'pads', 'belts']) {
      level[key] = (level[key] || []).filter(s => s[0] > ENTRY || s[2] > ENTRY).map(([a, b, c, d]) => [keepX(a), b, keepX(c), d]);
    }
    for (const key of ['rocks', 'doors', 'cracks']) level[key] = (level[key] || []).filter(r => r[2] > ENTRY).map(([a, b, c, d]) => [keepX(a), b, c, d]);
    level.buttons = (level.buttons || []).filter(b => b[0] > ENTRY);
    level.torches = (level.torches || []).filter(t => t[0] > ENTRY + 2);
    level.fans = (level.fans || []).filter(f => f[0] > ENTRY);
    level.catapults = (level.catapults || []).filter(c => c[0] - 6 > ENTRY && cupSpot(c)[0] - 7 > ENTRY);
  }
  function eraseStrokes(p) {
    const miss = ([x0, y0, x1, y1]) => p.x < x0 - 1 || p.x > x1 + 1 || p.y < y0 - 1 || p.y > y1 + 1;
    level.rocks = (level.rocks || []).filter(miss);
    level.doors = (level.doors || []).filter(miss);
    level.cracks = (level.cracks || []).filter(miss);
    level.fans = (level.fans || []).filter(([x, y]) => Math.hypot(p.x - x, p.y - y) > 7);
    level.catapults = (level.catapults || []).filter(c => { // tocando la cuchara o el cubo
      const [cx, cy] = cupSpot(c);
      return Math.hypot(p.x - c[0], p.y - c[1]) > 7 && Math.hypot(p.x - cx, p.y - cy + 4) > 8;
    });
    level.torches = (level.torches || []).filter(([x, y]) => Math.hypot(p.x - x, p.y - y) > 6);
    level.buttons = (level.buttons || []).filter(([x, y]) => Math.abs(p.x - x) > 6 || Math.abs(p.y - y) > 4);
    const far = ([x0, y0, x1, y1]) => {
      const dx = x1 - x0, dy = y1 - y0;
      const t = Math.max(0, Math.min(1, ((p.x - x0) * dx + (p.y - y0) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(p.x - x0 - dx * t, p.y - y0 - dy * t) > 3;
    };
    level.strokes = level.strokes.filter(far);
    level.spikes = (level.spikes || []).filter(far);
    level.pads = (level.pads || []).filter(far);
    level.belts = (level.belts || []).filter(far);
  }

  // La madera en trazo recto se convierte en celdas (para que pueda arder).
  function woodLine(a, b) {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)) || 1, old = tool;
    for (let i = 0; i <= steps; i++) brushWood({ x: a.x + (b.x - a.x) * i / steps, y: a.y + (b.y - a.y) * i / steps });
    tool = old;
  }
  function brushWood(p) {
    for (let y = Math.floor(p.y - 2); y <= p.y + 2; y++) for (let x = Math.floor(p.x - 2); x <= p.x + 2; x++) {
      if (x >= minX() && x < CONFIG.width - CONFIG.wall && y >= 0 && y < CONFIG.floor &&
        Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) <= 2) cells[y * CONFIG.width + x] = 5;
    }
  }

  // Bloque de roca: de una esquina a la otra; como mínimo una casilla de grueso.
  function block(a, b) {
    const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y);
    let x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
    if (x1 === x0) x1 += GRID;
    if (y1 === y0) y1 += GRID;
    for (let y = y0; y < y1; y++) cells.fill(0, y * CONFIG.width + x0, y * CONFIG.width + x1);
    return [x0, y0, Math.min(x1, CONFIG.width - CONFIG.wall), Math.min(y1, CONFIG.floor)];
  }

  // La puerta se traza como un bloque, con altura de sobra para que quepa el melón.
  function door(a, b) {
    const [x0, y0, x1, y1] = block(a, b);
    const bottom = Math.min(CONFIG.floor, Math.max(y1, y0 + DOOR_MIN));
    return [x0, Math.min(y0, bottom - DOOR_MIN), x1, bottom];
  }
  // Primer apoyo (roca, tubo o suelo) bajo un punto.
  function surfaceY(x, from) {
    let y = Math.max(0, Math.round(from));
    const solid = () => (level.rocks || []).some(([x0, y0, x1, y1]) => x > x0 && x < x1 && y >= y0 && y < y1) ||
      level.strokes.some(([x0, y0, x1, y1]) => {
        const dx = x1 - x0, dy = y1 - y0;
        const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(x - x0 - dx * t, y - y0 - dy * t) <= STROKE_R;
      });
    while (y < CONFIG.floor && !solid()) y++;
    return y;
  }
  // La catapulta se apoya donde se empieza a arrastrar y dispara hacia donde se arrastra.
  function catapult(a, b) {
    let vx = (b.x - a.x) * CATA_GAIN, vy = Math.min(-20, (b.y - a.y) * CATA_GAIN);
    const speed = Math.hypot(vx, vy), k = Math.max(CATA_MIN, Math.min(CATA_MAX, speed)) / speed;
    vx = Math.round(vx * k); vy = Math.round(vy * k);
    const x = Math.round(Math.max(minX() + 7, Math.min(CONFIG.width - CONFIG.wall - 7, a.x)));
    return [x, surfaceY(x, a.y), vx, vy];
  }
  // Lleva el cubo de una catapulta (la de cuchara más cercana) a donde se toca.
  function moveCup(p) {
    const list = level.catapults || [];
    if (!list.length) { say('Primero coloca una catapulta.'); return; }
    const near = list.reduce((a, b) => Math.hypot(b[0] - p.x, b[1] - p.y) < Math.hypot(a[0] - p.x, a[1] - p.y) ? b : a);
    const cx = Math.round(Math.max(minX() + 7, Math.min(CONFIG.width - CONFIG.wall - 7, p.x)));
    const cy = Math.round(Math.max(10, Math.min(CONFIG.floor - 1, p.y + 4)));
    near.splice(4, 2, cx, cy);
    for (let y = cy - 10; y <= cy + 1; y++) cells.fill(0, y * CONFIG.width + cx - 7, y * CONFIG.width + cx + 7);
  }
  // Recorrido previsto del melón, en puntos (solo en la fábrica).
  function drawArc([x, y, vx, vy]) {
    ctx.fillStyle = '#fffaf4';
    for (let t = 0.08; t < 3; t += 0.08) {
      const px = x + vx * t, py = y - 7 + vy * t + CONFIG.gravity * t * t / 2;
      if (px < 0 || px > CONFIG.width || py > CONFIG.floor) break;
      if (py > 0) ctx.fillRect(px - 0.6, py - 0.6, 1.2, 1.2);
    }
  }
  // El botón cae desde donde se toca hasta la roca, tubo o suelo que haya debajo.
  function place(p) {
    const x = Math.max(minX() + 5, Math.min(CONFIG.width - CONFIG.wall - 5, Math.round(p.x)));
    const y = surfaceY(x, p.y);
    level.buttons = [...(level.buttons || []).filter(b => Math.abs(b[0] - x) > 10 || b[1] !== y), [x, y]];
  }

  // El ventilador sopla recto (arriba, abajo o a un lado); lo arrastrado es su alcance.
  function aim(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, len = d => Math.sign(d || 1) * Math.max(FAN_MIN, Math.min(FAN_MAX, Math.abs(d)));
    return Math.abs(dx) > Math.abs(dy) ? { x: a.x + len(dx), y: a.y } : { x: a.x, y: a.y + len(dy) };
  }

  function edit(kind, p) {
    if (kind === 'down') remember();
    if (tool === 'stone' || tool === 'wood' || tool === 'rock' || tool === 'spikes' || tool === 'pad' || tool === 'belt' || tool === 'fan' || tool === 'catapult' || tool === 'door' || tool === 'crack') {
      if (kind === 'down') line = { a: snap(p), b: snap(p) };
      if (!line) return;
      line.b = snap(p);
      if (tool === 'belt') line.b.y = line.a.y; // las cintas, siempre horizontales
      if (tool === 'fan') line.b = aim(line.a, line.b);
      if (kind !== 'up') return;
      const { a, b } = line;
      line = null;
      if (a.x === b.x && a.y === b.y) { undo.pop(); return; }
      if (tool === 'stone') level.strokes.push([a.x, a.y, b.x, b.y]);
      else if (tool === 'catapult') {
        (level.catapults ||= []).push(catapult(a, b));
        tool = 'cup'; pressed(); say('Ahora toca donde quieres su cubo (o déjalo donde está).');
      }
      else if (tool === 'fan') (level.fans ||= []).push([a.x, a.y, b.x, b.y]);
      else if (tool === 'belt') (level.belts ||= []).push([a.x, a.y, b.x, b.y]);
      else if (tool === 'pad') (level.pads ||= []).push([a.x, a.y, b.x, b.y]);
      else if (tool === 'spikes') (level.spikes ||= []).push([a.x, a.y, b.x, b.y]);
      else if (tool === 'rock') (level.rocks ||= []).push(block(a, b));
      else if (tool === 'crack') (level.cracks ||= []).push(block(a, b));
      else if (tool === 'door') (level.doors ||= []).push(door(a, b));
      else woodLine(a, b);
    } else if (tool === 'button') place(p);
    else if (tool === 'torch') { // donde se toque; si hay otra cerca, se mueve
      const at = [Math.max(minX() + 3, Math.min(137, Math.round(p.x))), Math.max(6, Math.min(CONFIG.floor - 2, Math.round(p.y)))];
      level.torches = [...(level.torches || []).filter(t => Math.hypot(t[0] - at[0], t[1] - at[1]) > 8), at];
    }
    else if (tool === 'cup') moveCup(p);
    else if (tool === 'melon') level.melon = inside(p);
    else if (tool === 'exit') level.exit = inside(p);
    else if (tool === 'erase') { eraseStrokes(p); brush(p, 'erase'); }
    else brush(p, tool);
    refresh();
    if (kind === 'up') {
      keep();
      if (level.doors?.length && !level.buttons?.length) say('La puerta necesita un botón para abrirse.');
      else if ($('msg').textContent.startsWith('La puerta')) say('');
    }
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
    $('publish').hidden = on;
    $('play').textContent = on ? 'Parar' : 'Probar';
    say(on ? 'Probando: pinta con lo que le has dado al jugador.' : '');
  }

  // Solo hay historia: cualquier nivel antiguo pasa a ser habitación.
  function asRoom() {
    if (isRoom()) return;
    level.mode = 'room';
    clearEntry();
  }
  // Familias: solo se ve la del grupo elegido.
  function family(name) {
    document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === name));
    document.querySelectorAll('[data-panel]').forEach(p => p.hidden = p.dataset.panel !== name);
  }
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => family(b.dataset.tab));
  $('notes').onclick = () => sheet('s-notes');
  $('menu').onclick = () => sheet('s-menu');
  $('open-code').onclick = () => { $('code').value = ''; sheet('s-code'); };
  $('open-github').onclick = () => sheet('s-github');

  EDIT_TOOLS.forEach(t => $('t-' + t).onclick = () => { tool = t; pressed(); });
  const pressed = () => EDIT_TOOLS.forEach(t => $('t-' + t).setAttribute('aria-pressed', t === tool));

  function syncForm() {
    $('name').value = level.name;
    for (const t in TOOL_NAMES) $('n-' + t).value = level.tools[t] || 0;
  }
  $('name').oninput = () => level.name = $('name').value;
  $('name').onchange = keep;
  for (const t in TOOL_NAMES) {
    $('n-' + t).oninput = () => level.tools[t] = Math.max(0, Math.round(+$('n-' + t).value || 0));
    $('n-' + t).onchange = keep;
  }

  $('play').onclick = () => setPlaying(!game);
  $('undo').onclick = () => { if (undo.length) { restore(undo.pop()); keep(); } };
  $('new').onclick = () => {
    remember(); restore(JSON.stringify({ ...emptyLevel(), id: newId(), mode: 'room' }));
    store(); say('Nuevo. El anterior sigue en Días o en Borradores.');
  };

  $('publish').onclick = async () => {
    const copy = JSON.parse(data());
    copy.name = copy.name.trim();
    if (!copy.name) { say('Ponle un nombre antes de publicar.'); scrollTo(0, 0); $('name').focus(); return; }
    if (!getToken()) { sheet('s-github'); say('Para publicar, conecta antes tu llave de GitHub.'); return; }
    $('publish').disabled = true; say('Publicando…'); scrollTo(0, 0);
    try {
      const oldId = copy.id;
      await changePublished(list => {
        const i = list.findIndex(l => l.id === oldId);
        // solo se sustituye el mismo nivel: con otro nombre o modo se publica aparte
        if (i >= 0 && list[i].name === copy.name && list[i].mode === copy.mode) list[i] = copy;
        else { if (i >= 0) copy.id = newId(); list.push(copy); }
        return list;
      }, `Publicar nivel: ${copy.name}`);
      // si se siguió dibujando mientras tanto, esos cambios siguen como borrador
      if (level.id === oldId) {
        level.id = copy.id;
        if (data() === JSON.stringify(copy)) removeDraft(oldId); else if (copy.id !== oldId) { removeDraft(oldId); keep(); }
      }
      store();
      say(`"${copy.name}" publicado. La web tarda un par de minutos en enseñarlo a los demás.`);
    } catch (e) { say('No se ha publicado. ' + e.message); }
    $('publish').disabled = false;
  };

  const linked = () => {
    $('linked').textContent = getToken() ? 'Conectado: ya puedes publicar y gestionar niveles.' : 'Sin conectar.';
    $('unlink').hidden = !getToken();
  };
  $('link').onclick = async () => {
    setToken($('token').value);
    $('token').value = '';
    if (getToken()) {
      say('Comprobando la llave…');
      try { await checkWrite(); say('Llave comprobada: puedes publicar.'); }
      catch (e) { setToken(''); say(e.message); }
    }
    linked(); scrollTo(0, 0); if (getToken()) sheet('s-github', false);
  };
  $('unlink').onclick = () => { setToken(''); linked(); say('Llave borrada de este navegador.'); };
  linked();

  // "Editar" desde la lista de niveles llega como fabrica.html?id=…
  async function openFromList(id) {
    let found = readDrafts().find(l => l.id === id);
    if (!found && getToken()) {
      try { found = (await fetchPublished()).list.find(l => l.id === id); } catch (e) { say(e.message); }
    }
    found ||= LEVELS.find(l => l.id === id);
    history.replaceState(null, '', 'fabrica.html');
    if (!found) { say('No encuentro ese nivel.'); return; }
    remember(); restore(JSON.stringify(found)); store();
    say(`Editando "${found.name}".`);
  }
  $('copy').onclick = () => {
    const text = data();
    $('code').value = text; sheet('s-code'); $('code').select();
    navigator.clipboard?.writeText(text).then(() => say('Código copiado: pégalo en el chat.'),
      () => say('Copia el texto del cuadro y pégalo en el chat.'));
  };
  $('load').onclick = () => {
    try { remember(); restore($('code').value.trim()); keep(); say('Nivel cargado.'); }
    catch (e) { undo.pop(); say('Ese código no es un nivel válido.'); }
  };

  function draw() {
    const scene = game || preview;
    drawScene(ctx, scene.room, scene.melon, scene.sprites, isRoom() ? { ...scene.cfg, wall: 0 } : scene.cfg, scene.sand);
    if (isRoom()) { // por dónde entra y por dónde sale
      ctx.fillStyle = 'rgba(255,250,244,.22)';
      if (!game) ctx.fillRect(0, 0, ENTRY, CONFIG.floor);
      ctx.fillStyle = 'rgba(213,100,77,.85)';
      for (let y = 10; y < CONFIG.floor - 6; y += 14) {
        ctx.beginPath(); ctx.moveTo(CONFIG.width - 4, y); ctx.lineTo(CONFIG.width - 0.5, y + 3); ctx.lineTo(CONFIG.width - 4, y + 6); ctx.fill();
      }
    }
    if (!game) {
      ctx.fillStyle = 'rgba(61,58,92,.22)';
      for (let y = GRID * 2; y < CONFIG.floor; y += GRID * 2) {
        for (let x = GRID * 2; x < CONFIG.width - CONFIG.wall; x += GRID * 2) ctx.fillRect(x - 0.25, y - 0.25, 0.5, 0.5);
      }
    }
    if (line && (tool === 'rock' || tool === 'door' || tool === 'crack')) {
      ctx.fillStyle = tool === 'door' ? 'rgba(213,116,94,.65)' : 'rgba(205,189,184,.7)';
      ctx.fillRect(Math.min(line.a.x, line.b.x), Math.min(line.a.y, line.b.y),
        Math.abs(line.b.x - line.a.x) || GRID, Math.abs(line.b.y - line.a.y) || GRID);
    } else if (line) {
      ctx.strokeStyle = tool === 'wood' ? '#a9744f' : tool === 'pad' ? '#3f9c98' : tool === 'belt' ? '#3d3a5c' : tool === 'fan' ? '#fffaf4' : tool === 'catapult' ? '#a9744f' : '#55527a'; ctx.lineWidth = tool === 'wood' ? 4 : 3;
      ctx.beginPath(); ctx.moveTo(line.a.x, line.a.y); ctx.lineTo(line.b.x, line.b.y); ctx.stroke();
    }
    if (!game) {
      (level.catapults || []).forEach(drawArc);
      if (line && tool === 'catapult') drawArc(catapult(line.a, line.b));
    }
    if (game) {
      toolBar($('play-tools'), game.budget, playTool, t => playTool = t);
      $('state').textContent = game.won ? '¡Superada!' : game.lost ? '¡Pinchado!' : 'Probando';
    } else $('state').textContent = '';
  }

  asRoom(); refresh(); syncForm(); pressed(); family('terrain');
  const wanted = new URLSearchParams(location.search).get('id');
  if (wanted) openFromList(wanted);
  runLoop(() => { if (game) game.step(finger, playTool); }, draw);
})();
