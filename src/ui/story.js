// Modo historia: habitaciones seguidas hacia la derecha, con cronómetro.
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('game'), ctx = canvas.getContext('2d');
  const W = CONFIG.width; // una pantalla = una habitación: todo lo que se ve se puede pintar
  canvas.width = W * SCALE; canvas.height = CONFIG.height * SCALE;

  const query = new URLSearchParams(location.search);
  const SAVE_KEY = 'melon-dias', PER_DAY = 8; // días abiertos y récord de cada uno
  const SIZES = { 8: 10 }; // excepciones: el Día 9 tiene diez salas
  const sizeOf = d => SIZES[d] || PER_DAY;
  const startOf = d => { let n = 0; for (let i = 0; i < d; i++) n += sizeOf(i); return n; };
  let hop = null; // salto de entrada a una repisa: solo se dibuja
  let rooms = [], first = 0, index = 0, game = null, previous = null, next = null;
  let finger = null, tool = 'sand', started = false, finished = false, time = 0, lostFor = 0;
  let note = '', noteTime = 0, whole = true; // aviso de día completado; ¿se juega el día entero?
  let cam = 0; // borde izquierdo de la vista, medido desde la habitación actual
  const SLIDE = 1.8; // segundos que tarda la cámara en pasar a la habitación siguiente
  const PEEK = 46, NEAR = 93; // en el último tercio la cámara avanza y enseña un tercio de la siguiente
  let peek = 0, push = 0, camSpeed = 0; // cuánto se ha asomado y con qué velocidad arranca el viaje
  // ¿queda algo por resolver delante? Entonces no se avanza: taparía la parte izquierda.
  const blocked = g => [...g.room.doors.filter(d => d.open < 0.9), ...g.room.cracks.filter(c => !c.broken),
    ...g.room.rocks.filter(r => r.y1 >= 88), ...(g.level.spikes || []).map(([x0]) => ({ x0 }))].some(b => b.x0 > g.melon.x);
  let from = 0, slide = 1; // de dónde salió la cámara y cuánto lleva del viaje (0..1)
  // arranca y frena sin tirones
  // Curva de Hermite: sale de "from" con velocidad "push" y llega a 0 frenando.
  const travel = t => from * (1 + t * t * (2 * t - 3)) + push * t * (1 - t) * (1 - t);
  // La cámara se ladea un poco hacia el lado donde está el melón. Es tan poco que
  // no esconde nada, y se queda quieta mientras hay un dedo en la pantalla.
  const LEAN = 2; // unidades como mucho (la habitación mide 140)
  let lean = 0;
  let sprites;
  const sound = createSound(), mute = $('mute');
  const showMute = () => {
    mute.setAttribute('aria-label', sound.on ? 'Silenciar' : 'Activar sonido');
    mute.innerHTML = icon(sound.on ? 'sound' : 'muted');
  };
  mute.onclick = () => { sound.toggle(); showMute(); };
  showMute();
  // cualquier toque (lienzo o botón) deja sonar al navegador
  // (en táctil el permiso llega al levantar el dedo)
  for (const type of ['pointerdown', 'pointerup']) document.addEventListener(type, e => { if (!mute.contains(e.target)) sound.unlock(); });

  const clock = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
  const dayOf = i => { let d = 0; while (i >= startOf(d + 1)) d++; return d; };
  const hourOf = i => Math.floor((i - startOf(dayOf(i))) * 8 / sizeOf(dayOf(i))); // 0..7 para el cielo
  const days = () => rooms.length ? dayOf(rooms.length - 1) + 1 : 0;
  // el récord de un día solo vale mientras tenga las mismas habitaciones
  const dayId = d => rooms.slice(startOf(d), startOf(d + 1)).map(r => r.id).join();
  function saved() {
    try { return { open: 0, records: {}, ...JSON.parse(localStorage.getItem(SAVE_KEY)) }; }
    catch (e) { return { open: 0, records: {} }; }
  }
  const record = d => { const r = saved().records[d]; return r && r.day === dayId(d) ? r.time : null; };
  // Al acabar un día: guarda el récord (si se jugó entero) y abre el siguiente.
  function finishDay(d) {
    const data = saved(), previousBest = record(d), best = whole && (previousBest === null || time < previousBest);
    if (query.has('borrador')) return false;
    if (best) data.records[d] = { day: dayId(d), time };
    // un día a medias no abre el siguiente: aún no existe
    if (d + 1 < days()) data.open = Math.max(data.open, d + 1);
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { return false; }
    return best;
  }
  function enter(i, carried) {
    index = i; finger = null; lostFor = 0;
    game = createGame(rooms[i], CONFIG, carried);
    game.level = rooms[i];
    next = i + 1 < rooms.length ? createGame(rooms[i + 1], CONFIG) : null; // solo para verla: no se simula
    if (!Object.keys(game.budget).some(t => t === tool && game.budget[t] > 0)) {
      tool = Object.keys(game.budget).find(t => game.budget[t] > 0) || 'sand';
    }
    $('tools').dataset.tools = '';
    hop = carried && rooms[i].keepStart ? { x: carried.x - W, y: carried.y } : null;
    const inDay = i - startOf(dayOf(i)), count = Math.min(sizeOf(dayOf(i)), rooms.length - startOf(dayOf(i)));
    sound.setSong(dayOf(i)); // cada día, una canción
    $('title').textContent = `Día ${dayOf(i) + 1} · ${MOMENTS[Math.floor(hourOf(i) / 2)]}`;
    $('dots').replaceChildren(...Array.from({ length: count }, (_, n) => {
      const dot = document.createElement('i');
      dot.className = n <= inDay ? 'on' : '';
      return dot;
    }));
  }
  function restart() {
    time = 0; started = false; finished = false; previous = null; cam = 0; slide = 1; lean = 0; peek = 0; note = ''; noteTime = 0;
    whole = first === startOf(dayOf(first));
    enter(first);
    $('state').textContent = '';
  }
  // Reintentar: como se entró, con los materiales repuestos. El reloj sigue.
  const retry = () => { if (game) { finished = false; enter(index, game.entry); } };

  function update() {
    if (!game || !started || finished) return;
    time += CONFIG.step;
    noteTime = Math.max(0, noteTime - CONFIG.step);
    const touch = finger && { x: finger.x + cam + lean, y: finger.y };
    // tocar lejos de la tolva no vierte nada: se avisa
    if (touch && tool !== 'wood' && tool !== 'steam' && game.room.pour.length && !game.room.pour.some(([x0, y0, x1, y1]) => touch.x >= x0 - 2 && touch.x < x1 + 2 && touch.y >= y0 - 2 && touch.y < y1 + 2)) {
      note = 'Aquí solo cae desde la tolva'; noteTime = 1.5;
    }
    game.step(touch, tool);
    sound.step(game);
    lostFor = game.lost ? lostFor + CONFIG.step : 0;
    if (lostFor > 0.9) retry();
    if (game.won) {
      const day = dayOf(index), dayDone = index + 1 === rooms.length || dayOf(index + 1) !== day;
      const best = dayDone && finishDay(day);
      if (index + 1 < rooms.length) {
        const { contacts, ...carried } = game.melon;
        previous = game; from = cam - W; slide = 0; cam = from; peek = 0; // sin salto: la vista no se mueve
        // la cámara sale a la velocidad del melón, así no lo pierde
        push = Math.min(Math.max(carried.vx, camSpeed, 20) * SLIDE, -3 * from);
        if (dayDone) { // nuevo día: el reloj vuelve a cero
          note = `¡Día ${day + 1} completado en ${clock(time)}!${best ? ' Récord' : ''}`;
          noteTime = 4; time = 0; whole = true;
        }
        enter(index + 1, carried);
      } else {
        finished = true;
        $('state').textContent = best ? `¡Día ${day + 1} completado! Nuevo récord` : `¡Día ${day + 1} completado!`;
      }
    }
    // al cambiar de habitación la cámara se desliza hasta la nueva
    slide = Math.min(1, slide + CONFIG.step / SLIDE);
    if (!finger) { // con el dedo puesto la vista no se mueve
      const close = Math.max(0, Math.min(1, (game.melon.x - NEAR) / (W - NEAR)));
      const target = slide >= 1 && next && !blocked(game) ? PEEK * close * close * (1.5 - 0.5 * close) : 0;
      const before = peek;
      peek += (target - peek) * (1 - Math.exp(-5 * CONFIG.step));
      camSpeed = (peek - before) / CONFIG.step;
    }
    cam = slide < 1 ? travel(slide) : peek;
    if (!finger) {
      const side = Math.max(-1, Math.min(1, game.melon.x / W * 2 - 1));
      lean += (side * LEAN - lean) * (1 - Math.exp(-2 * CONFIG.step));
    }
  }

  function draw() {
    if (!game) return;
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const hour = hourOf(index);
    // lo andado en total: así el fondo no salta al cambiar de habitación
    const walk = index * W + game.melon.x;
    // mientras la cámara se desliza, el cielo pasa poco a poco de una hora a la siguiente
    if (cam < 0 && previous) {
      const before = hourOf(index - 1), mix = Math.max(0, Math.min(1, 1 + cam / W));
      const sun = sunBetween(before, hour, mix); // un solo sol, que viaja
      drawBackdrop(ctx, game.cfg, walk, before, 1, sun);
      drawBackdrop(ctx, game.cfg, walk, hour, mix, sun);
    } else drawBackdrop(ctx, game.cfg, walk, hour);
    const view = { ...game.cfg, wall: 0 };
    const room = (g, offset, state) => {
      const x = offset - cam - lean;
      if (x >= W || x + W <= 0) return;
      ctx.save();
      ctx.translate(x, 0);
      let melon = g.melon;
      if (g === game && hop && slide < 1) { // sube a la repisa dando un salto
        const k = slide;
        melon = { ...melon, x: hop.x + (melon.x - hop.x) * k, y: hop.y + (melon.y - hop.y) * k - 120 * k * (1 - k), angle: melon.angle + k * Math.PI * 2 };
      }
      drawScene(ctx, g.room, melon, sprites, view, g.sand, state);
      ctx.restore();
    };
    if (cam < 0) room(previous, -W, { still: true });
    if (next && cam + lean > 0) room(next, W, { still: true }); // la siguiente, quieta pero con su color
    room(game, 0, {}); // encima: el melón asoma sobre la siguiente
    toolBar($('tools'), game.budget, tool, t => tool = t);
    const best = record(dayOf(index));
    $('clock').textContent = `${clock(time)}` + (best === null ? '' : ` · récord ${clock(best)}`);
    if (!finished) $('state').textContent = game.lost ? '¡Pinchado!' : !started ? 'Toca para empezar' : noteTime ? note : '';
  }

  function start(list) {
    rooms = list;
    $('empty').hidden = rooms.length > 0;
    $('play-panel').hidden = !rooms.length;
    if (!rooms.length) return;
    const asked = rooms.findIndex(r => r.id === query.get('desde'));
    // sin pedir ninguna, se empieza por el último día abierto
    first = asked >= 0 ? asked : startOf(Math.min(saved().open, days() - 1));
    sprites = makeSprites(CONFIG.melonSize, CONFIG.melonSize / CONFIG.ratio);
    restart();
  }

  fingerOn(canvas, (kind, p) => { finger = kind === 'up' ? null : p; started = true; }, W);
  $('retry').onclick = retry;
  $('restart').onclick = restart;

  const published = list => list.filter(l => l.mode === 'room');
  if (query.has('borrador')) start(readDrafts().filter(l => l.id === query.get('borrador')));
  else if (getToken()) fetchPublished().then(r => start(published(r.list)), () => start(published(LEVELS)));
  else start(published(LEVELS));
  runLoop(update, draw);
})();
