// Lista de niveles (aprobados y propios) y partida.
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('game'), ctx = canvas.getContext('2d');
  canvas.width = CONFIG.width * SCALE; canvas.height = CONFIG.height * SCALE;

  let all = [], game = null, current = 0, finger = null, tool = 'sand', started = false;

  function open(n) {
    current = n; finger = null; started = false;
    game = createGame(all[n], CONFIG);
    game.sprites = makeSprites(game.melon.a, game.melon.b);
    tool = Object.keys(game.budget).find(t => game.budget[t] > 0) || 'sand';
    $('list').hidden = true; $('play-panel').hidden = false;
    $('tools').dataset.tools = '';
    $('title').textContent = `${n + 1}. ${all[n].name}`;
  }
  function close() {
    game = null;
    $('list').hidden = false; $('play-panel').hidden = true;
    $('title').textContent = 'Niveles'; $('state').textContent = '';
  }

  fingerOn(canvas, (kind, p) => { finger = kind === 'up' ? null : p; started = true; });
  $('retry').onclick = () => open(current);
  $('back').onclick = close;
  $('next').onclick = () => open(current + 1);

  // Primero los aprobados y después los que ha añadido este navegador.
  function list() {
    const mine = myLevels();
    all = [...LEVELS, ...mine];
    $('levels').replaceChildren(...all.map((level, n) => {
      const row = document.createElement('div'), b = document.createElement('button');
      row.className = 'row';
      b.className = 'big'; b.textContent = `${n + 1}. ${level.name}`; b.onclick = () => open(n);
      row.append(b);
      if (n >= LEVELS.length) {
        const del = document.createElement('button');
        del.textContent = '✕'; del.setAttribute('aria-label', 'Quitar ' + level.name);
        del.onclick = () => {
          if (!confirm(`¿Quitar "${level.name}"?`)) return;
          saveMine(mine.filter((_, i) => i !== n - LEVELS.length)); list();
        };
        row.append(del);
      }
      return row;
    }));
    $('empty').hidden = all.length > 0;
  }
  $('add').onclick = () => {
    try {
      const level = parseLevel($('code').value.trim());
      if (!addMine(level)) { $('msg').textContent = 'Este navegador no deja guardar.'; return; }
      $('code').value = ''; $('msg').textContent = `Añadido: ${level.name}`; list();
    } catch (e) { $('msg').textContent = 'Ese código no es un nivel válido.'; }
  };
  list();

  runLoop(() => { if (game && started && !game.won) game.step(finger, tool); }, () => {
    if (!game) return;
    drawScene(ctx, game.room, game.melon, game.sprites, game.cfg, game.sand);
    toolBar($('tools'), game.budget, tool, t => tool = t);
    $('state').textContent = game.won ? '¡Conseguido!' : started ? '' : 'Toca para empezar';
    $('next').hidden = !game.won || current + 1 >= all.length;
  });
})();
