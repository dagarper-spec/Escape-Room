// Los días y sus habitaciones: jugar y, con la llave puesta, gestionarlas.
(() => {
  const $ = id => document.getElementById(id);
  const PER_DAY = 8, SAVE_KEY = 'melon-dias';
  // cielo, montes, suelo y sol de cada momento del día
  const SKIES = [['#f6b8a2', '#d98c93', '#a96b8d', '#fff4dc'], ['#9fd3d6', '#8dbfb5', '#5f9a98', '#fffbe8'],
    ['#d9769a', '#a65a85', '#6f4579', '#ffe0a3'], ['#3a3d73', '#3f3d74', '#2a2852', '#eef0ff']];
  let published = LEVELS, busy = false;
  const say = text => $('msg').textContent = text;
  const rooms = () => published.filter(l => l.mode === 'room');
  // Dos habitaciones son la misma si coincide todo menos el identificador.
  const same = (a, b) => JSON.stringify({ ...a, id: 0 }) === JSON.stringify({ ...b, id: 0 });

  function saved() {
    try { return { open: 0, records: {}, ...JSON.parse(localStorage.getItem(SAVE_KEY)) }; }
    catch (e) { return { open: 0, records: {} }; }
  }
  const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

  function art(moment) {
    const [sky, far, near, sun] = SKIES[moment];
    return `<svg viewBox="0 0 75 60" preserveAspectRatio="xMidYMid slice"><rect width="75" height="60" fill="${sky}"/>` +
      `<circle cx="54" cy="21" r="7" fill="${sun}"/><path fill="${far}" d="M0 46L17 29 30 42 47 27 75 46V60H0z"/>` +
      `<path fill="${near}" d="M0 46H75V60H0z"/><g fill="${near}"><ellipse cx="6" cy="40" rx="2.5" ry="7"/><ellipse cx="39" cy="41" rx="2" ry="5"/><ellipse cx="68" cy="39" rx="2.5" ry="8"/></g></svg>`;
  }

  // Hoja con las opciones: [icono, texto, acción, peligrosa]
  function options(title, list) {
    $('options-title').textContent = title;
    $('options-list').replaceChildren(...list.map(([name, text, action, danger]) => {
      const b = document.createElement('button');
      b.className = danger ? 'option danger' : 'option';
      b.innerHTML = icon(name);
      b.append(text);
      b.onclick = () => { sheet('options', false); action(); };
      return b;
    }));
    sheet('options');
  }

  // Guarda un cambio en GitHub y vuelve a pintar.
  async function apply(change, message) {
    if (busy) return;
    busy = true; say('Guardando…');
    try { published = await changePublished(change, message); say('Guardado. La web tarda un par de minutos en actualizarse.'); }
    catch (e) { say('No se ha guardado. ' + e.message); }
    busy = false; list();
  }
  // Cambia una habitación de sitio con la anterior o la siguiente.
  const move = (id, step) => apply(all => {
    const i = all.findIndex(l => l.id === id);
    if (i < 0) return all;
    let j = i + step;
    while (all[j] && all[j].mode !== 'room') j += step;
    if (all[j]) [all[i], all[j]] = [all[j], all[i]];
    return all;
  }, 'Ordenar habitaciones');

  function rename(level) {
    const name = prompt('Nombre nuevo', level.name)?.trim().slice(0, 40);
    if (!name || name === level.name) return;
    const draft = readDrafts().find(l => l.id === level.id);
    if (draft) saveDraft({ ...draft, name });
    apply(all => all.map(l => l.id === level.id ? { ...l, name } : l), `Renombrar habitación: ${name}`);
  }
  const remove = level => confirm(`¿Borrar "${level.name}" para todos?`) &&
    apply(all => all.filter(l => l.id !== level.id), `Borrar habitación: ${level.name}`);

  const play = query => location.href = 'historia.html' + query;
  const edit = level => location.href = 'fabrica.html?id=' + encodeURIComponent(level.id);

  function list() {
    let drafts = readDrafts(); // un borrador idéntico a uno publicado sobra
    drafts.filter(d => published.some(p => same(p, d))).forEach(d => removeDraft(d.id));
    drafts = readDrafts();
    const all = rooms(), owner = !!getToken(), progress = saved();

    $('days').replaceChildren(...Array.from({ length: Math.ceil(all.length / PER_DAY) }, (_, d) => {
      const group = all.slice(d * PER_DAY, (d + 1) * PER_DAY), locked = d > progress.open && !owner;
      const record = progress.records[d], valid = record && record.day === group.map(r => r.id).join();
      const box = document.createElement('section');
      box.className = 'day';
      box.innerHTML = `<header><span class="caps">Día ${d + 1}</span><span></span></header><div class="grid"></div>`;
      box.querySelector('header span + span').textContent = locked ? 'bloqueado' : valid ? `récord ${clock(record.time)}` : '';
      box.lastElementChild.append(...group.map((level, n) => {
        const moment = Math.floor(n / 2), pending = drafts.some(x => x.id === level.id);
        const b = document.createElement('button');
        b.className = 'tile' + (moment === 3 ? ' night' : '') + (locked ? ' locked' : '') + (pending ? ' pending' : '');
        b.disabled = locked;
        b.innerHTML = art(moment) + `<b>${n + 1}</b>`;
        b.setAttribute('aria-label', `Habitación ${n + 1}: ${level.name}`);
        const query = '?desde=' + encodeURIComponent(level.id);
        b.onclick = () => owner ? options(`${n + 1} · ${level.name}${pending ? ' (cambios sin publicar)' : ''}`, [
          ['play', 'Jugar desde aquí', () => play(query)],
          ['edit', 'Editar en la fábrica', () => edit(level)],
          ['name', 'Cambiar nombre', () => rename(level)],
          ['up', 'Mover antes', () => move(level.id, -1)],
          ['down', 'Mover después', () => move(level.id, 1)],
          ['trash', 'Borrar', () => remove(level), true],
        ]) : play(query);
        return b;
      }));
      return box;
    }));

    // borradores de habitaciones que aún no están publicadas
    const own = drafts.filter(d => !published.some(p => p.id === d.id));
    $('drafts').replaceChildren(...own.map(level => {
      const b = document.createElement('button');
      b.className = 'option';
      b.textContent = level.name || 'Sin nombre';
      b.onclick = () => options(level.name || 'Sin nombre', [
        ['play', 'Probar', () => play('?borrador=' + encodeURIComponent(level.id))],
        ['edit', 'Editar en la fábrica', () => edit(level)],
        ['trash', 'Borrar borrador', () => { if (confirm('¿Borrar este borrador?')) { removeDraft(level.id); list(); } }, true],
      ]);
      return b;
    }));
    $('drafts-box').hidden = !own.length;
    $('empty').hidden = all.length + own.length > 0;
  }

  list();
  // Con llave se lee directamente de GitHub, sin esperar a que la web se actualice.
  if (getToken()) fetchPublished().then(r => { published = r.list; list(); }, e => say(e.message));
})();
