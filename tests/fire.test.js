// node tests/fire.test.js
const assert = require('assert');
const CFG = require('../src/core/config.js');
const { buildRoom } = require('../src/world/room.js');
const { createSand } = require('../src/world/sand.js');
const { createMelon, stepMelon, push, halfLength } = require('../src/physics/melon.js');
let seed = 1;
Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

function world(x, y) {
  const cfg = { ...CFG, rampDeg: 0 }, room = buildRoom(cfg), sand = createSand(cfg);
  sand.reset(room);
  const m = createMelon(x, y ?? cfg.floor - 8 / cfg.ratio - 0.01, 0, cfg);
  const hit = (nx, ny, wet) => { const f = wet ? cfg.waterPush : cfg.grainPush; push(m, m.x, m.y, nx * f, ny * f * 0.5); };
  const run = (seconds, each) => {
    for (let i = 0; i < seconds / cfg.step; i++) {
      if (each) each();
      sand.step(m, halfLength(m), hit);
      stepMelon(m, room.segments, cfg, sand);
      sand.displace(m, halfLength(m));
      assert(Number.isFinite(m.x + m.y + m.angle) && m.y < cfg.floor, 'melón fuera de la sala');
    }
  };
  const fill = (y0, type = 4) => { for (let y = y0; y < 92; y++) for (let x = 4; x < 136; x++) sand.cells[y * 140 + x] = type; };
  const count = f => sand.cells.reduce((n, c) => n + (f(c) ? 1 : 0), 0);
  // recorrido vertical y horizontal durante unos segundos: mide el tembleque
  const wobble = seconds => {
    let lo = 1e9, hi = -1e9, x0 = m.x, dx = 0;
    run(seconds, () => { lo = Math.min(lo, m.y); hi = Math.max(hi, m.y); dx = Math.max(dx, Math.abs(m.x - x0)); });
    return { dy: hi - lo, dx };
  };
  return { cfg, sand, m, run, fill, count, wobble };
}
const show = (name, w, extra = '') => console.log(`${name}: melón (${w.m.x.toFixed(1)}, ${w.m.y.toFixed(1)}) sumergido ${(w.m.wet * 100).toFixed(0)}% ${w.m.asleep ? 'quieto' : 'moviéndose'} ${extra}`);

const isWood = c => c === 5 || c === 6;
const plank = (w, y0, x0 = 40, x1 = 100) => { for (let y = y0; y < y0 + 4; y++) for (let x = x0; x < x1; x++) w.sand.cells[y * 140 + x] = 5; };
const light = (w, x, y) => w.run(0.6, () => w.sand.paint(x, y, 3, w.m, halfLength(w.m), 'fire'));

{ // una tabla en el aire sujeta al melón y a la arena
  const w = world(70, 30);
  plank(w, 50);
  w.run(2, () => w.sand.paint(90, 20, 3, w.m, halfLength(w.m)));
  w.run(6);
  const r = w.wobble(3);
  show('tabla', w, `balanceo ${r.dy.toFixed(2)}`);
  assert(w.m.y < 50 && w.m.y > 40 && r.dy < 0.3 && w.m.asleep, 'debe reposar sobre la tabla');
  const under = w.sand.cells.reduce((n, c, i) => n + (c > 0 && c < 4 && i >= 54 * 140 && i % 140 < 100 && i % 140 > 80 ? 1 : 0), 0);
  // al quemarla, caen melón y arena
  light(w, 42, 52);
  w.run(12);
  show('quemada', w, `madera ${w.count(isWood)}, antes bajo la tabla ${under}`);
  assert(w.count(isWood) === 0 && w.m.y > 80, 'debe arder entera y soltar al melón');
}
{ // el agua apaga el fuego
  const w = world(120);
  plank(w, 60);
  light(w, 45, 62);
  for (const x of [45, 55, 65]) w.run(1, () => w.sand.paint(x, 45, 4, w.m, halfLength(w.m), 'water'));
  w.run(6);
  const left = w.count(isWood);
  console.log(`apagada: quedan ${left} de 240, ardiendo ${w.count(c => c === 6)}`);
  assert(left > 60 && w.count(c => c === 6) === 0);
}
{ // flotando bajo una tapa de madera: no la atraviesa
  const w = world(70);
  plank(w, 66, 4, 136);
  w.fill(70);
  w.run(6);
  const r = w.wobble(3);
  show('tapa', w, `balanceo ${r.dy.toFixed(2)}`);
  assert(w.m.y > 70 && w.m.y < 80 && r.dy < 0.6, 'debe quedar pegado bajo la tapa sin atravesarla');
}
console.log('OK');
