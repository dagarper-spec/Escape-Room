// Bucle principal: acumula tiempo real y avanza la física a paso fijo.
(() => {
  const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
  const state = document.getElementById('state');
  canvas.width = CONFIG.width * SCALE;
  canvas.height = CONFIG.height * SCALE;

  const app = {
    pose: 'ramp',
    reset(pose) {
      app.pose = pose;
      app.room = buildRoom(CONFIG);
      const a = CONFIG.melonSize, b = a / CONFIG.ratio;
      const F = CONFIG.floor;
      let x = 100, y = F - b - 0.01, angle = 0;
      if (pose === 'tip') { angle = -1.5; y = F - a - 0.01; }
      if (pose === 'ramp') {
        x = CONFIG.wall + a + 6;
        y = app.room.rampTop - a - 2;
      }
      app.melon = createMelon(x, y, angle, CONFIG);
      const { a: ma, b: mb, spin, wheel } = app.melon;
      app.sprites = spin ? makeSpinSprites(ma, mb, !wheel) : makeSprites(ma, mb);
    },
  };
  app.reset('ramp');
  bindControls(canvas, app);

  let last = null, acc = 0;
  function loop(now) {
    if (last !== null) acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    for (; acc >= CONFIG.step; acc -= CONFIG.step) stepMelon(app.melon, app.room.segments, CONFIG);
    drawScene(ctx, app.room, app.melon, app.sprites, CONFIG);
    state.textContent = app.melon.asleep ? 'En reposo' : 'Moviéndose';
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
