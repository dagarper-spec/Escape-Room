// Sonido: solo escucha el estado de la partida; no toca la lógica ni la física.
function createSound() {
  const KEY = 'melon-sonido', HIT = 22, HARD = 70; // cambio de velocidad que suena a golpe
  const FILES = { hit: ['hit_light', 3], hard: ['mining', 3], button: ['plate', 3], open: ['door_open', 2],
    close: ['door_close', 4], shot: ['bolt', 2], spike: ['slice', 2], win: ['bell', 3] };
  let on = true, ctx = null, master = null, music = null, game = null, was = null;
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
      music = new Audio('audio/quiet_horizon.mp3'); music.loop = true;
      const low = ctx.createGain(); low.gain.value = 0.25;
      ctx.createMediaElementSource(music).connect(low).connect(master);
    }
    if (on) { ctx.resume(); music.play().catch(() => {}); }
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
    vx: g.melon.vx, vy: g.melon.vy, won: g.won, lost: g.lost,
    buttons: g.room.buttons.map(b => b.down), doors: g.room.doors.map(d => d.open),
    moving: g.room.doors.map((d, i) => was ? Math.sign(d.open - was.doors[i]) || 0 : 0),
    swings: g.room.catapults.map(c => c.swing),
  });
  // Llamar tras cada paso: compara con el anterior y suena lo que haya cambiado.
  function step(g) {
    if (g !== game) { game = g; was = null; }
    const now = snapshot(g);
    if (was) {
      const shot = now.swings.some((s, i) => s > was.swings[i]);
      const jolt = Math.hypot(now.vx - was.vx, now.vy - was.vy);
      if (shot) play('shot');
      else if (jolt > HIT) play(jolt > HARD ? 'hard' : 'hit', Math.min(1, 0.25 + jolt / 120));
      if (now.buttons.some((d, i) => d && !was.buttons[i])) play('button', 0.8, 0.4);
      now.moving.forEach((dir, i) => { if (dir && dir !== was.moving[i]) play(dir > 0 ? 'open' : 'close', 0.7, 0.5); });
      if (now.won && !was.won) play('win', 0.8);
      if (now.lost && !was.lost) play('spike');
    }
    was = now;
  }
  function toggle() {
    on = !on;
    try { localStorage.setItem(KEY, on ? 'si' : 'no'); } catch (e) {}
    if (on) { unlock(); if (master) master.gain.value = 1; } else if (ctx) { master.gain.value = 0; music.pause(); }
    return on;
  }
  document.addEventListener('visibilitychange', () => { // en segundo plano, silencio
    if (!ctx) return;
    if (document.hidden) { music.pause(); ctx.suspend(); } else if (on) { ctx.resume(); music.play().catch(() => {}); }
  });
  return { unlock, step, toggle, get on() { return on; } };
}
