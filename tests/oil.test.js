// node tests/oil.test.js — el aceite flota, arde sobre el agua y hace de mecha
const assert = require('assert');
const CFG = require('../src/core/config.js');
const { emptyLevel, encodeCells } = require('../src/world/level.js');
const { createGame } = require('../src/game/game.js');
let s = 7; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647;
function game(fills, extra = {}) {
  const cells = new Uint8Array(140 * 100);
  for (const [x0, y0, x1, y1, v] of fills) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) cells[y * 140 + x] = v;
  return createGame({ ...emptyLevel(), melon: { x: 20, y: 84 }, rocks: [[56, 60, 60, 92], [100, 60, 104, 92]], ...extra, cells: encodeCells(cells) }, CFG);
}
const run = (g, secs) => { for (let i = 0; i < secs / CFG.step; i++) g.step(null); };
const where = (g, v) => { let n = 0, y = 0; g.sand.cells.forEach((c, i) => { if (c === v) { n++; y += i / 140 | 0; } }); return { n, y: y / (n || 1) }; };

// aceite debajo y agua encima: se dan la vuelta sin perder ni una gota
let g = game([[60, 80, 100, 86, 4], [60, 86, 100, 92, 9]]);
let g2 = game([[60, 80, 100, 86, 9], [60, 86, 100, 92, 4]]);
g = game([[60, 80, 100, 86, 4], [60, 86, 100, 92, 9]]);
run(g, 12);
assert.strictEqual(where(g, 4).n, 240); assert.strictEqual(where(g, 9).n, 240);
assert(where(g, 9).y < where(g, 4).y - 3, 'el aceite debe quedar arriba');
console.log('flota: aceite en y', where(g, 9).y.toFixed(1), 'agua en y', where(g, 4).y.toFixed(1));
// arde sobre el agua y se consume entero
g = g2; g.sand.cells[80 * 140 + 62] = 7; g.sand.load(g.sand.cells.slice()); run(g, 14);
assert.strictEqual(where(g, 9).n + where(g, 10).n, 0);
assert(where(g, 4).n > 100, 'el agua sigue ahí');
console.log('arde sobre agua: quedan', where(g, 4).n, 'gotas y 0 de aceite');
// mecha: un reguero lleva el fuego hasta un muro de madera
g = game([[20, 91, 80, 92, 9], [80, 80, 83, 92, 5], [21, 90, 22, 91, 7]], { rocks: [[18, 80, 20, 92]], melon: { x: 130, y: 84 } });
run(g, 12);
assert(where(g, 5).n < 36, 'la madera debe prender');
console.log('mecha: quedan', where(g, 5).n, 'de 36 tablas\nOK');
// antorcha: el reguero la toca y lleva el fuego al muro; sin aceite, no pasa nada
for (const oil of [true, false]) {
  g = game([...(oil ? [[53, 90, 80, 92, 9]] : []), [50, 70, 53, 92, 5]], { rocks: [], torches: [[78, 89]], melon: { x: 130, y: 84 } });
  run(g, 14);
  assert(oil ? where(g, 5).n < 33 : where(g, 5).n === 66, `antorcha (aceite ${oil}): ${where(g, 5).n} tablas`);
}
console.log('antorcha: solo prende el muro si el aceite la une a él\nOK');
// antorcha bajo el agua: se apaga; con un chorrito lejos, no
for (const deep of [true, false]) {
  g = game(deep ? [[62, 80, 98, 92, 4]] : [[62, 90, 98, 92, 4]], { torches: [[80, 86]] });
  run(g, 2);
  assert.strictEqual(g.room.torches[0][2], deep, `antorcha cubierta ${deep}`);
}
console.log('antorcha: el agua la apaga\nOK');
