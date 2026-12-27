// Lista de niveles (publicados y borradores), su gestión y la partida.
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('game'), ctx = canvas.getContext('2d');
  canvas.width = CONFIG.width * SCALE; canvas.height = CONFIG.height * SCALE;

  let all = [], officialCount = 0, game = null, current = 0, finger = null, tool = 'sand', started = false;

  function open(n) {
    current = n; finger = null; started = false;
    game = createGame(all[n], CONFIG);
    game.sprites = makeSprites(game.melon.a, game.melon.b);
    tool = Object.keys(game.budget).find(t => game.budget[t] > 0) || 'sand';
    $('list').hidden = true; $('play-panel').hidden = false;
    $('tools').dataset.tools = '';
    $('title').textContent = n < officialCount ? `${n + 1}. ${all[n].name}` : all[n].name;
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

  let published = LEVELS, managing = false, busy = false;
  const say = text => $('msg').textContent = text;
  // Dos niveles son el mismo si coincide todo menos el identificador.
  const same = (a, b) => ['name', 'cells'].every(k => a[k] === b[k]) &&
    ['rocks', 'spikes'].every(k => JSON.stringify(a[k] || []) === JSON.stringify(b[k] || [])) && a.mode === b.mode &&
    ['melon', 'exit', 'strokes', 'tools'].every(k => JSON.stringify(a[k]) === JSON.stringify(b[k]));

  function button(text, action, className) {
    const b = document.createElement('button');
    b.textContent = text; b.onclick = action;
    if (className) b.className = className;
    return b;
  }

  // Guarda un cambio en GitHub y vuelve a pintar la lista.
  async function apply(change, message) {
    if (busy) return;
    busy = true; say('Guardando…');
    try { published = await changePublished(change, message); say('Guardado. La web tarda un par de minutos en actualizarse.'); }
    catch (e) { say('No se ha guardado. ' + e.message); }
    busy = false; list();
  }

  // Sube o baja entre los de su mismo tipo (niveles o habitaciones).
  const move = (id, step) => apply(all => {
    const i = all.findIndex(l => l.id === id);
    if (i < 0) return all;
    let j = i + step;
    while (all[j] && all[j].mode !== all[i].mode) j += step;
    if (all[j]) [all[i], all[j]] = [all[j], all[i]];
    return all;
  }, 'Ordenar niveles');

  function rename(level) {
    const name = prompt('Nombre nuevo', level.name)?.trim().slice(0, 40);
    if (!name || name === level.name) return;
    const draft = readDrafts().find(l => l.id === level.id);
    if (draft) saveDraft({ ...draft, name });
    apply(all => all.map(l => l.id === level.id ? { ...l, name } : l), `Renombrar nivel: ${name}`);
  }

  function item(label, play, actions) {
    const box = document.createElement('div');
    box.className = 'level';
    box.append(button(label, play, 'big'));
    if (actions.length) {
      const row = document.createElement('div');
      row.className = 'buttons';
      row.append(...actions.map(([text, action]) => button(text, action)));
      box.append(row);
    }
    return box;
  }
  const edit = level => () => location.href = 'fabrica.html?id=' + encodeURIComponent(level.id);

  function list() {
    // un borrador idéntico a uno publicado sobra
    let drafts = readDrafts();
    drafts.filter(d => published.some(p => same(p, d))).forEach(d => removeDraft(d.id));
    drafts = readDrafts();
    const levels = published.filter(l => l.mode !== 'room'), rooms = published.filter(l => l.mode === 'room');
    all = [...levels, ...drafts.filter(l => l.mode !== 'room')];
    officialCount = levels.length;
    const owner = !!getToken();
    const rows = (items, play) => items.map((level, n) => {
      const pending = drafts.some(d => d.id === level.id) ? ' (con cambios sin publicar)' : '';
      return item(`${n + 1}. ${level.name}${pending}`, play(level, n), managing ? [
        ['▲ Subir', () => move(level.id, -1)], ['▼ Bajar', () => move(level.id, 1)],
        ['Nombre', () => rename(level)], ['Editar', edit(level)],
        ['Borrar', () => confirm(`¿Borrar "${level.name}" para todos?`) &&
          apply(a => a.filter(l => l.id !== level.id), `Borrar nivel: ${level.name}`)],
      ] : []);
    });
    const story = query => () => location.href = 'historia.html' + query;
    $('levels').replaceChildren(...rows(levels, (level, n) => () => open(n)));
    $('rooms').replaceChildren(...rows(rooms, level => story('?desde=' + encodeURIComponent(level.id))));
    $('story').hidden = !rooms.length;
    let other = 0; // posición de cada borrador de nivel en "all"
    $('drafts').replaceChildren(...drafts.map(level => {
      const isRoom = level.mode === 'room', n = isRoom ? 0 : officialCount + other++;
      return item((isRoom ? '🚪 ' : '') + (level.name || 'Sin nombre'),
        isRoom ? story('?borrador=' + encodeURIComponent(level.id)) : () => open(n), [
          ['Editar', edit(level)],
          ['Borrar', () => { if (confirm(`¿Borrar el borrador "${level.name}"?`)) { removeDraft(level.id); list(); } }],
        ]);
    }));
    $('drafts-title').hidden = !drafts.length;
    $('manage').textContent = managing ? 'Terminar de gestionar' : 'Gestionar niveles';
    $('hint').hidden = owner || !drafts.length;
    $('empty').hidden = published.length + drafts.length > 0;
  }

  $('manage').onclick = () => {
    if (!getToken()) {
      say('En este navegador no está la llave. Ábrela en la Fábrica, en "Conexión con GitHub", y vuelve aquí.');
      return;
    }
    managing = !managing; list();
  };
  $('add').onclick = () => {
    try {
      const level = parseLevel($('code').value.trim());
      level.id ||= newId();
      if (!saveDraft(level)) { say('Este navegador no deja guardar.'); return; }
      $('code').value = ''; say(`Añadido a borradores: ${level.name}`); list();
    } catch (e) { say('Ese código no es un nivel válido.'); }
  };
  list();
  // Con llave se lee directamente de GitHub, sin esperar a que la web se actualice.
  if (getToken()) fetchPublished().then(r => { published = r.list; if (!game) list(); }, e => say(e.message));

  let lostFor = 0; // tras pincharse, un momento para verlo y se reintenta
  runLoop(() => {
    if (!game || !started) return;
    game.step(finger, tool);
    lostFor = game.lost ? lostFor + CONFIG.step : 0;
    if (lostFor > 0.9) { lostFor = 0; open(current); started = true; }
  }, () => {
    if (!game) return;
    drawScene(ctx, game.room, game.melon, game.sprites, game.cfg, game.sand);
    toolBar($('tools'), game.budget, tool, t => tool = t);
    $('state').textContent = game.won ? '¡Conseguido!' : game.lost ? '¡Pinchado!' : started ? '' : 'Toca para empezar';
    $('next').hidden = !game.won || current + 1 >= all.length;
  });
})();
