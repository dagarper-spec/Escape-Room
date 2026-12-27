// Modo historia: habitaciones seguidas hacia la derecha, con cronómetro.
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('game'), ctx = canvas.getContext('2d');
  const W = CONFIG.width, PEEK = 24, VIEW = W + PEEK; // se ve un trozo de la habitación vecina
  canvas.width = VIEW * SCALE; canvas.height = CONFIG.height * SCALE;

  const query = new URLSearchParams(location.search);
  const RECORD_KEY = 'melon-record';
  let rooms = [], first = 0, index = 0, game = null, previous = null, next = null;
  let finger = null, tool = 'sand', started = false, finished = false, time = 0, lostFor = 0;
  let cam = -PEEK; // borde izquierdo de la vista, medido desde la habitación actual
  let sprites;

  const clock = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
  // el récord solo vale para la historia entera y con las mismas habitaciones
  const storyId = () => rooms.map(r => r.id).join();
  function record() {
    try { const r = JSON.parse(localStorage.getItem(RECORD_KEY)); return r && r.story === storyId() ? r.time : null; }
    catch (e) { return null; }
  }
  function saveRecord() {
    if (first !== 0 || query.has('borrador') || (record() !== null && record() <= time)) return false;
    try { localStorage.setItem(RECORD_KEY, JSON.stringify({ story: storyId(), time })); } catch (e) { return false; }
    return true;
  }

  const still = i => rooms[i] ? createGame(rooms[i], CONFIG) : null;

  function enter(i, carried) {
    index = i; finger = null; lostFor = 0;
    game = createGame(rooms[i], CONFIG, carried);
    next = still(i + 1);
    if (!Object.keys(game.budget).some(t => t === tool && game.budget[t] > 0)) {
      tool = Object.keys(game.budget).find(t => game.budget[t] > 0) || 'sand';
    }
    $('tools').dataset.tools = '';
    $('title').textContent = `${i + 1}/${rooms.length} · ${rooms[i].name}`;
  }
  function restart() {
    time = 0; started = false; finished = false; previous = null; cam = -PEEK;
    enter(first);
    $('state').textContent = '';
  }
  // Reintentar: como se entró, con los materiales repuestos. El reloj sigue.
  const retry = () => { if (game && !finished) enter(index, game.entry); };

  function update() {
    if (!game || !started || finished) return;
    time += CONFIG.step;
    game.step(finger && { x: finger.x + cam, y: finger.y }, tool);
    lostFor = game.lost ? lostFor + CONFIG.step : 0;
    if (lostFor > 0.9) retry();
    if (game.won) {
      if (index + 1 < rooms.length) {
        const { contacts, ...carried } = game.melon;
        previous = game; cam -= W;
        enter(index + 1, carried);
      } else {
        finished = true;
        const best = saveRecord();
        $('state').textContent = best ? '¡Meta! Nuevo récord' : '¡Meta!';
      }
    }
    // la cámara sigue al melón sin perder de vista la habitación
    const target = -PEEK + PEEK * Math.max(0, Math.min(1, game.melon.x / W));
    cam += (target - cam) * (1 - Math.exp(-6 * CONFIG.step));
  }

  function draw() {
    if (!game) return;
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.imageSmoothingEnabled = false;
    drawStoryBackdrop(ctx, game.cfg, index * W + cam, VIEW);
    const view = { ...game.cfg, wall: 0 };
    const room = (g, offset, state) => {
      if (offset - cam >= VIEW || offset - cam + W <= 0) return;
      ctx.save();
      ctx.translate(offset - cam, 0);
      if (g) drawScene(ctx, g.room, g.melon, sprites, view, g.sand, state);
      else drawSoil(ctx, view);
      ctx.restore();
    };
    room(previous, -W, { still: true });
    room(next, W, { still: true });
    room(game, 0, {});
    toolBar($('tools'), game.budget, tool, t => tool = t);
    const best = record();
    $('clock').textContent = `⏱ ${clock(time)}` + (best === null ? '' : ` · récord ${clock(best)}`);
    if (!finished) $('state').textContent = game.lost ? '¡Pinchado!' : started ? '' : 'Toca para empezar';
  }

  function start(list) {
    rooms = list;
    $('empty').hidden = rooms.length > 0;
    $('play-panel').hidden = !rooms.length;
    if (!rooms.length) return;
    first = Math.max(0, rooms.findIndex(r => r.id === query.get('desde')));
    sprites = makeSprites(CONFIG.melonSize, CONFIG.melonSize / CONFIG.ratio);
    restart();
  }

  fingerOn(canvas, (kind, p) => { finger = kind === 'up' ? null : p; started = true; }, VIEW);
  $('retry').onclick = retry;
  $('restart').onclick = restart;

  const published = list => list.filter(l => l.mode === 'room');
  if (query.has('borrador')) start(readDrafts().filter(l => l.id === query.get('borrador')));
  else if (getToken()) fetchPublished().then(r => start(published(r.list)), () => start(published(LEVELS)));
  else start(published(LEVELS));
  runLoop(update, draw);
})();
