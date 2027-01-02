// Sonido: solo escucha el estado de la partida; no toca la lógica ni la física.
function createSound() {
  const KEY = 'melon-sonido'; // los golpes del melón van en silencio
  const FILES = { button: ['plate', 3], open: ['door_open', 2],
    close: ['door_close', 4], shot: ['bolt', 2], spike: ['slice', 2], win: ['bell', 3],
    boom: ['boom', 3], rumble: ['rumble', 3], crack: ['mining', 3] };
  const SONGS = ['quiet_horizon', 'twilight_embers', 'midnight_haze', 'nocturnal_drift'], VOLUME = 0.25;
  const SONG_KEY = 'melon-cancion'; // suenan en orden y en bucle; al volver se sigue por la misma
  let on = true, ctx = null, master = null, music = null, song = 0, game = null, was = null;
  const buffers = {}, last = {};
  try { on = localStorage.getItem(KEY) !== 'no'; song = (+localStorage.getItem(SONG_KEY) || 0) % SONGS.length; } catch (e) {}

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
      // un solo reproductor: al acabar una canción pasa a la siguiente
      music = new Audio(`audio/${SONGS[song]}.mp3`);
      const gain = ctx.createGain(); gain.gain.value = VOLUME;
      ctx.createMediaElementSource(music).connect(gain).connect(master);
      music.addEventListener('ended', nextSong);
    }
    if (on) { ctx.resume(); playSong(); }
  }
  const playSong = () => music.play().catch(() => {});
  const pauseSongs = () => music.pause();
  function nextSong() {
    song = (song + 1) % SONGS.length;
    try { localStorage.setItem(SONG_KEY, song); } catch (e) {}
    music.src = `audio/${SONGS[song]}.mp3`;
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
  return { unlock, step, toggle, get on() { return on; } };
}
