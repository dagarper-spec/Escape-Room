// node tests/sand.test.js
const assert = require('assert');
const CFG = require('../src/core/config.js');
const { buildRoom } = require('../src/world/room.js');
const { createSand } = require('../src/world/sand.js');
const { createMelon, stepMelon, push, halfLength } = require('../src/physics/melon.js');
let seed = 1;
Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

function world(x = 90, y) {
  const cfg = { ...CFG, rampDeg: 0 }, room = buildRoom(cfg), sand = createSand(cfg);
  sand.reset(room);
  const m = createMelon(x, y ?? cfg.floor - 8 / cfg.ratio - 0.01, 0, cfg);
  const hit = (nx, ny) => push(m, m.x, m.y, nx * cfg.grainPush, ny * cfg.grainPush * 0.5);
  const run = (seconds, each) => {
    for (let i = 0; i < seconds / cfg.step; i++) {
      if (each) each(m);
      sand.step(m, halfLength(m), hit);
      stepMelon(m, room.segments, cfg, sand);
      sand.displace(m, halfLength(m));
      assert(Number.isFinite(m.x + m.y + m.angle) && m.y < cfg.floor, 'melón fuera de la sala');
    }
  };
  const pour = (px, py) => () => sand.paint(px, py, cfg.brush, m, halfLength(m));
  const grains = () => sand.cells.reduce((n, c) => n + (c ? 1 : 0), 0);
  return { cfg, sand, m, run, pour, grains };
}

{ // arena lejos: cae, se apila y el melón ni se entera
  const w = world();
  w.run(2, w.pour(30, 30));
  const n = w.grains();
  w.run(3);
  console.log(`montón lejos: ${n} granos, melón x=${w.m.x.toFixed(2)}`);
  assert(w.grains() === n && Math.abs(w.m.x - 90) < 0.01, 'no se pierden granos ni se mueve');
}
for (const side of [-1, 1]) { // arena cayendo a un lado: lo empuja al contrario
  const w = world(70);
  w.run(2.5, w.pour(70 + side * 9, 50));
  const x = w.m.x, n = w.grains();
  w.run(6);
  console.log(`chorro ${side < 0 ? 'izquierda' : 'derecha'}: melón ${(x - 70).toFixed(1)} → ${(w.m.x - 70).toFixed(1)}, reposo=${w.m.asleep}, granos ${n}/${w.grains()}`);
  assert((w.m.x - 70) * side < -5 && w.m.asleep, 'debe apartarse y pararse');
}
{ // cae sobre un lecho de arena: se apoya, no se hunde ni vibra
  const w = world(70, 40);
  for (let y = 84; y < 92; y++) for (let x = 4; x < 136; x++) w.sand.cells[y * 140 + x] = 2;
  w.run(5);
  const y = w.m.y, x = w.m.x;
  w.run(3);
  console.log(`sobre lecho: fondo del melón=${(w.m.y + w.m.b).toFixed(2)} (arena en 84), reposo=${w.m.asleep}, inclinación=${(w.m.angle * 57.3).toFixed(1)}°`);
  assert(w.m.asleep && w.m.y === y && w.m.x === x && Math.abs(w.m.y + w.m.b - 84) < 1.5, 'apoyo estable');
  w.sand.erase(w.m.x, 90, 14); // le quitan el apoyo
  w.run(2);
  console.log(`sin apoyo: baja ${(w.m.y - y).toFixed(1)}`);
  assert(w.m.y - y > 3, 'debe caer');
}
{ // arena encima: no lo lanza ni lo hunde
  const w = world(70);
  w.run(3, w.pour(70, 40));
  w.run(5);
  console.log(`arena encima: desplazamiento ${(w.m.x - 70).toFixed(1)}, reposo=${w.m.asleep}, y=${w.m.y.toFixed(2)}`);
}
console.log('OK');
