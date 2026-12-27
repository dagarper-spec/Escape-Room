// node tests/belt.test.js — cintas transportadoras
const assert = require('assert');
const CFG = require('../src/core/config.js');
const { emptyLevel } = require('../src/world/level.js');
const { createGame } = require('../src/game/game.js');
let seed = 1;
Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const level = extra => ({ ...emptyLevel(), exit: { x: 130, y: 5 }, ...extra });
const run = (g, seconds, finger, tool) => { for (let i = 0; i < seconds / CFG.step; i++) g.step(finger, tool); };

// lleva el melón hacia donde se dibujó, a la velocidad de la cinta, y lo suelta al final
for (const [from, to, x] of [[20, 100, 30], [100, 20, 90]]) {
  const g = createGame(level({ melon: { x, y: 70 }, belts: [[from, 80, to, 80]] }), CFG), m = g.melon;
  run(g, 1.5);
  console.log(`cinta ${from}→${to}: x=${m.x.toFixed(1)} vx=${m.vx.toFixed(1)} y=${m.y.toFixed(1)}`);
  assert(Math.abs(m.vx - Math.sign(to - from) * CFG.beltSpeed) < 2 && m.y < 74);
  run(g, 8);
  console.log(`  al final: x=${m.x.toFixed(1)} y=${m.y.toFixed(1)}`);
  assert(Math.sign(to - from) * (m.x - to) > 0 && m.y > 80, 'no llega al final');
}

// contra una puerta cerrada se queda empujando y, al abrirse, sigue
const d = createGame(level({ melon: { x: 30, y: 70 }, belts: [[16, 80, 120, 80]], doors: [[80, 50, 88, 78]], buttons: [[6, 92]] }), CFG);
run(d, 8);
console.log(`puerta cerrada: x=${d.melon.x.toFixed(1)} ${d.melon.asleep ? 'DORMIDO' : 'despierto'}`);
assert(d.melon.x < 80 && d.melon.x > 65);
run(d, 4, { x: 6, y: 80 }, 'sand');
run(d, 4);
console.log(`puerta abierta: x=${d.melon.x.toFixed(1)}`);
assert(d.melon.x > 100);

// la arena viaja en la cinta y cae por el extremo, donde pulsa un botón
const s = createGame(level({ melon: { x: 130, y: 86 }, belts: [[20, 70, 80, 70]], buttons: [[86, 92]] }), CFG);
run(s, 1.5, { x: 40, y: 55 }, 'sand');
const before = s.sand.cells.filter(c => c > 0 && c < 4).length;
run(s, 10);
const after = s.sand.cells.filter(c => c > 0 && c < 4).length;
console.log(`arena: ${before} → ${after} granos, abajo a la derecha ${s.sand.weight(78, 74, 100, 92)}, botón ${s.room.buttons[0].down}`);
assert(before === after && s.sand.weight(78, 74, 100, 92) > 50 && s.room.buttons[0].down);
