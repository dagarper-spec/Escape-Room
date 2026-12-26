// node tests/steam.test.js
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

const count = (w, v) => w.count(c => c === v);

{ // el vapor sube, atraviesa el agua y al rato desaparece
  const w = world(120);
  w.fill(70);
  w.run(0.3, () => w.sand.paint(30, 85, 3, w.m, halfLength(w.m), 'fire')); // hierve
  const born = count(w, 8), water = count(w, 4);
  w.run(2);
  let above = 0; for (let i = 0; i < 70 * 140; i++) if (w.sand.cells[i] === 8) above++;
  w.run(14);
  console.log(`hervir: ${born} de vapor, ${above} salieron del agua, quedan ${count(w, 8)}, agua ${water} → ${count(w, 4)}`);
  assert(born > 10 && above > born * 0.8 && count(w, 8) === 0 && count(w, 4) > water);
}
{ // el agua que apaga el fuego se vuelve vapor
  const w = world(120);
  for (let y = 60; y < 64; y++) for (let x = 40; x < 100; x++) w.sand.cells[y * 140 + x] = 5;
  w.run(1.5, () => w.sand.paint(45, 62, 3, w.m, halfLength(w.m), 'fire'));
  let peak = 0;
  w.run(2, () => { w.sand.paint(50, 45, 4, w.m, halfLength(w.m), 'water'); peak = Math.max(peak, count(w, 8)); });
  w.run(4);
  console.log(`apagar: pico de vapor ${peak}, ardiendo ${count(w, 6)}`);
  assert(peak > 10 && count(w, 6) === 0);
}
{ // un chorro de vapor levanta al melón y luego vuelve al suelo
  const w = world(70);
  w.run(1);
  const y0 = w.m.y;
  let top = y0;
  w.run(2, () => { w.sand.paint(w.m.x, 88, 6, w.m, halfLength(w.m), 'steam'); top = Math.min(top, w.m.y); });
  w.run(14);
  show('chorro', w, `subió ${(y0 - top).toFixed(1)}`);
  assert(y0 - top > 8 && y0 - top < 45, 'debe levantarlo sin dispararlo');
  assert(Math.abs(w.m.y - y0) < 1.5 && w.m.asleep, 'debe volver a posarse');
}
console.log('OK');
