// Lista de niveles aprobados y partida.
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('game'), ctx = canvas.getContext('2d');
  canvas.width = CONFIG.width * SCALE; canvas.height = CONFIG.height * SCALE;

  let game = null, current = 0, finger = null, tool = 'sand', started = false;

  function open(n) {
    current = n; finger = null; started = false;
    game = createGame(LEVELS[n], CONFIG);
    game.sprites = makeSprites(game.melon.a, game.melon.b);
    tool = Object.keys(game.budget).find(t => game.budget[t] > 0) || 'sand';
    $('list').hidden = true; $('play-panel').hidden = false;
    $('tools').dataset.tools = '';
    $('title').textContent = `${n + 1}. ${LEVELS[n].name}`;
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

  LEVELS.forEach((level, n) => {
    const b = document.createElement('button');
    b.className = 'big'; b.textContent = `${n + 1}. ${level.name}`; b.onclick = () => open(n);
    $('list').append(b);
  });
  $('empty').hidden = LEVELS.length > 0;

  runLoop(() => { if (game && started && !game.won) game.step(finger, tool); }, () => {
    if (!game) return;
    drawScene(ctx, game.room, game.melon, game.sprites, game.cfg, game.sand);
    toolBar($('tools'), game.budget, tool, t => tool = t);
    $('state').textContent = game.won ? '¡Conseguido!' : started ? '' : 'Toca para empezar';
    $('next').hidden = !game.won || current + 1 >= LEVELS.length;
  });
})();
