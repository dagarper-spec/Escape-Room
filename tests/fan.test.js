// node tests/fan.test.js — ventiladores
const assert = require('assert');
const CFG = require('../src/core/config.js');
const { emptyLevel } = require('../src/world/level.js');
const { createGame } = require('../src/game/game.js');
let seed = 1;
Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const level = extra => ({ ...emptyLevel(), exit: { x: 130, y: 5 }, ...extra });
const run = (g, seconds, finger, tool) => { for (let i = 0; i < seconds / CFG.step; i++) g.step(finger, tool); };
const at = m => `x=${m.x.toFixed(1)} y=${m.y.toFixed(1)}`;

// hacia arriba: levanta el melón dormido sobre él y lo deja flotando a media altura
const up = createGame(level({ melon: { x: 70, y: 82 }, fans: [[70, 90, 70, 30]] }), CFG);
run(up, 8);
const y1 = up.melon.y;
run(up, 1);
console.log(`arriba: ${at(up.melon)} (un segundo antes y=${y1.toFixed(1)})`);
assert(up.melon.y < 70 && up.melon.y > 45 && Math.abs(up.melon.y - y1) < 4, 'no flota estable');

// de lado: empuja un melón parado, a ambos lados
for (const dir of [1, -1]) {
  const g = createGame(level({ melon: { x: 70, y: 86 }, fans: [[70 - dir * 14, 86, 70 + dir * 56, 86]] }), CFG);
  run(g, 6);
  console.log(`de lado ${dir > 0 ? '→' : '←'}: ${at(g.melon)}`);
  assert(dir * (g.melon.x - 70) > 20, 'no empuja');
}

// la arena posada delante lo corta
const b = createGame(level({ melon: { x: 100, y: 86 }, fans: [[40, 86, 128, 86]] }), CFG);
run(b, 2, { x: 52, y: 80 }, 'sand');
run(b, 2);
const x0 = b.melon.x;
console.log(`tapado: alcance ${b.room.fans[0].reach.toFixed(0)} de 88`);
assert(b.room.fans[0].reach < 25);
run(b, 3);
assert(Math.abs(b.melon.x - x0) < 1, 'sigue empujando tapado');
