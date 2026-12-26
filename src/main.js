// Bucle principal: acumula tiempo real y avanza la física a paso fijo.
(() => {
  const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
  const state = document.getElementById('state');
  canvas.width = CONFIG.width * SCALE;
  canvas.height = CONFIG.height * SCALE;

  const sand = createSand(CONFIG);
  const app = {
    pose: 'ramp', sand, tool: 'sand', pointer: null,
    reset(pose) {
      app.pose = pose;
      app.room = buildRoom(CONFIG);
      sand.reset(app.room);
      const a = CONFIG.melonSize, b = a / CONFIG.ratio;
      const F = CONFIG.floor;
      let x = 100, y = F - b - 0.01, angle = 0;
      if (pose === 'tip') { angle = -1.5; y = F - a - 0.01; }
      if (pose === 'ramp') {
        x = CONFIG.wall + a + 6;
        y = app.room.rampTop - a - 2;
      }
      app.melon = createMelon(x, y, angle, CONFIG);
      app.sprites = makeSprites(app.melon.a, app.melon.b);
    },
  };
  app.reset('ramp');
  bindControls(canvas, app);

  // Lógica de un paso: dedo, arena y melón.
  function update() {
    const m = app.melon, p = app.pointer;
    if (p && (app.tool === 'sand' || app.tool === 'water')) sand.paint(p.x, p.y, CONFIG.brush, m, halfLength(m), app.tool);
    if (p && app.tool === 'erase') sand.erase(p.x, p.y, CONFIG.brush + 1);
    sand.step(m, halfLength(m), hit);
    stepMelon(m, app.room.segments, CONFIG, sand);
    sand.displace(m, halfLength(m));
  }
  // Un grano en movimiento golpea al melón; desde arriba apenas empuja de lado.
  function hit(nx, ny, isWater) {
    const force = isWater ? CONFIG.waterPush : CONFIG.grainPush;
    push(app.melon, app.melon.x, app.melon.y, nx * force, ny * force * 0.5);
  }

  let last = null, acc = 0;
  function loop(now) {
    if (last !== null) acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    for (; acc >= CONFIG.step; acc -= CONFIG.step) update();
    drawScene(ctx, app.room, app.melon, app.sprites, CONFIG, sand);
    state.textContent = app.melon.asleep ? 'En reposo' : 'Moviéndose';
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
