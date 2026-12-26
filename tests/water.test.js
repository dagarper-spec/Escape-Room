// node tests/water.test.js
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

{ // se nivela y no se pierde agua
  const w = world(120);
  w.run(2, () => w.sand.paint(30, 30, 3, w.m, halfLength(w.m), 'water'));
  const n = w.count(c => c === 4);
  w.run(10);
  const rows = new Set(); for (let x = 4; x < 100; x++) { let y = 0; while (y < 92 && !w.sand.cells[y * 140 + x]) y++; rows.add(y); }
  console.log(`charco: ${n} gotas → ${w.count(c => c === 4)}, alturas distintas ${rows.size}`);
  assert(w.count(c => c === 4) === n && rows.size <= 3);
}
{ // cae en una piscina: flota, se calma y sigue a flote
  const w = world(70, 30);
  w.fill(72);
  const n = w.count(c => c === 4);
  w.run(8);
  const r = w.wobble(4);
  show('piscina', w, `balanceo ${r.dy.toFixed(2)} deriva ${r.dx.toFixed(2)}`);
  assert(w.m.y + w.m.b < 88 && w.m.wet > 0.4 && w.m.wet < 0.8 && r.dy < 0.6 && r.dx < 1, 'debe flotar tranquilo');
  assert(w.count(c => c === 4) === n, 'agua perdida');
}
{ // el agua sube bajo un melón dormido: despierta y flota
  const w = world(70);
  w.run(1);
  const y0 = w.m.y;
  for (const x of [20, 40, 100, 120]) w.run(2, () => w.sand.paint(x, 40, 4, w.m, halfLength(w.m), 'water'));
  w.run(8);
  show('subida', w, `subió ${(y0 - w.m.y).toFixed(1)}, agua ${w.count(c => c === 4)}`);
  assert(y0 - w.m.y > 1, 'debe levantarlo');
  w.sand.erase(70, 80, 90); // se vacía: baja
  w.run(3);
  show('vaciado', w);
  assert(Math.abs(w.m.y - y0) < 1);
}
{ // la arena se hunde en el agua y no se pierde nada
  const w = world(120);
  w.fill(80);
  const n = w.count(c => c === 4);
  w.run(2, () => w.sand.paint(30, 40, 3, w.m, halfLength(w.m)));
  const s = w.count(c => c > 0 && c < 4);
  w.run(8);
  let bottom = 0; for (let x = 4; x < 136; x++) if (w.sand.cells[91 * 140 + x] < 4 && w.sand.cells[91 * 140 + x]) bottom++;
  console.log(`arena en agua: ${s} granos → ${w.count(c => c > 0 && c < 4)}, gotas ${n} → ${w.count(c => c === 4)}, arena en el fondo ${bottom} columnas`);
  assert(w.count(c => c > 0 && c < 4) === s && w.count(c => c === 4) === n && bottom > 5);
}
console.log('OK');
