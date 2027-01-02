// Sonido: solo escucha el estado de la partida; no toca la lógica ni la física.
function createSound() {
  const KEY = 'melon-sonido'; // los golpes del melón van en silencio
  const FILES = { button: ['plate', 3], open: ['door_open', 2],
    close: ['door_close', 4], shot: ['bolt', 2], spike: ['slice', 2], win: ['bell', 3],
    boom: ['boom', 3], rumble: ['rumble', 3], crack: ['mining', 3] };
  const SONGS = ['quiet_horizon', 'twilight_embers'], VOLUME = 0.25, FADE = 3; // se alternan por día
  let on = true, ctx = null, master = null, songs = null, song = 0, game = null, was = null;
  const buffers = {}, last = {};
  try { on = localStorage.getItem(KEY) !== 'no'; } catch (e) {}

  // El navegador solo deja sonar después de tocar la pantalla.
  function unlock() {
    if (!ctx) {
      const Audio2 = window.AudioContext || window.webkitAudioContext;
      if (!Audio2) return;
      ctx = new Audio2();
      master = ctx.createGain(); master.gain.value = on ? 1 : 0; master.connect(ctx.destination);
      for (const [name, [file, count]] of Object.entries(FILES)) {
        buffers[name] = [];
        for (let i = 1; i <= count; i++) {
          fetch(`audio/k_${file}${i}.mp3`).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a))
            .then(b => buffers[name].push(b)).catch(() => {}); // si falta un archivo, no suena
        }
      }
      songs = SONGS.map((file, i) => {
        const el = new Audio(`audio/${file}.mp3`), gain = ctx.createGain();
        el.loop = true; el.preload = i === song ? 'auto' : 'none';
        gain.gain.value = i === song ? VOLUME : 0;
        ctx.createMediaElementSource(el).connect(gain).connect(master);
        return { el, gain };
      });
    }
    if (on) { ctx.resume(); playSong(); }
  }
  const playSong = () => songs[song].el.play().catch(() => {});
  const pauseSongs = () => songs.forEach(s => s.el.pause());
  // Cambia de canción con un fundido; la que sale se para al quedar muda.
  function setSong(day) {
    const next = day % SONGS.length;
    if (next === song) return;
    song = next;
    if (!songs) return; // aún no se ha tocado la pantalla: unlock ya usará esta
    songs.forEach(({ el, gain }, i) => {
      gain.gain.setTargetAtTime(i === song ? VOLUME : 0, ctx.currentTime, FADE / 4);
      if (i !== song) setTimeout(() => { if (i !== song) el.pause(); }, FADE * 1000);
    });
    if (on && !document.hidden) playSong();
  }
  function play(name, volume = 1, gap = 0.15) {
    const list = buffers[name];
    if (!on || !list?.length || ctx.currentTime - (last[name] ?? -9) < gap) return;
    last[name] = ctx.currentTime;
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = list[Math.random() * list.length | 0];
    gain.gain.value = volume;
    source.connect(gain).connect(master); source.start();
  }
  const snapshot = g => ({
    won: g.won, lost: g.lost,
    buttons: g.room.buttons.map(b => b.down), doors: g.room.doors.map(d => d.open),
    moving: g.room.doors.map((d, i) => was ? Math.sign(d.open - was.doors[i]) || 0 : 0),
    swings: g.room.catapults.map(c => c.swing),
    boom: g.room.boom, broken: g.room.cracks.filter(c => c.broken).length,
  });
  // Llamar tras cada paso: compara con el anterior y suena lo que haya cambiado.
  function step(g) {
    if (g !== game) { game = g; was = null; }
    const now = snapshot(g);
    if (was) {
      if (now.swings.some((s, i) => s > was.swings[i])) play('shot');
      if (now.buttons.some((d, i) => d && !was.buttons[i])) play('button', 0.8, 0.4);
      now.moving.forEach((dir, i) => { if (dir && dir !== was.moving[i]) play(dir > 0 ? 'open' : 'close', 0.7, 0.5); });
      if (now.won && !was.won) play('win', 0.8);
      if (now.lost && !was.lost) play('spike');
      // la explosión suena más fuerte cuanta más pólvora; el muro añade su derrumbe
      if (now.boom && now.boom !== was.boom) { // chasquido y, debajo, el retumbo
        const force = Math.min(0.9, 0.35 + now.boom.n / 400);
        play('boom', force, 0.12); play('rumble', force * 0.7, 0.25);
      }
      if (now.broken > was.broken) play('crack', 0.9, 0.2);
    }
    was = now;
  }
  function toggle() {
    on = !on;
    try { localStorage.setItem(KEY, on ? 'si' : 'no'); } catch (e) {}
    if (on) { unlock(); if (master) master.gain.value = 1; } else if (ctx) { master.gain.value = 0; pauseSongs(); }
    return on;
  }
  document.addEventListener('visibilitychange', () => { // en segundo plano, silencio
    if (!ctx) return;
    if (document.hidden) { pauseSongs(); ctx.suspend(); } else if (on) { ctx.resume(); playSong(); }
  });
  return { unlock, step, toggle, setSong, get on() { return on; } };
}
