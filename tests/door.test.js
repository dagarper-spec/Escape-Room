// node tests/door.test.js — botones y puertas
const assert = require('assert');
const CFG = require('../src/core/config.js');
const { emptyLevel } = require('../src/world/level.js');
const { createGame } = require('../src/game/game.js');
let seed = 1;
Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const level = extra => ({ ...emptyLevel(), exit: { x: 130, y: 10 }, ...extra });
const run = (g, seconds, finger, tool) => { for (let i = 0; i < seconds / CFG.step; i++) g.step(finger, tool); };
const rampa = { melon: { x: 30, y: 40 }, strokes: [[8, 56, 60, 88]], doors: [[84, 60, 88, 92]] };

// sin botón, la puerta para al melón
const a = createGame(level(rampa), CFG);
run(a, 8);
console.log(`cerrada: x=${a.melon.x.toFixed(1)}`);
assert(a.melon.x < 84 && a.room.doors[0].open === 0);

// la arena pulsa el botón, la puerta sube; al quitar la arena vuelve a bajar
const b = createGame(level({ ...rampa, melon: { x: 20, y: 86 }, strokes: [], buttons: [[120, 92]] }), CFG);
run(b, 2, { x: 120, y: 75 }, 'sand');
run(b, 2);
console.log(`con arena: abierta ${b.room.doors[0].open}, borde ${b.room.doors[0].y1}`);
assert(b.room.buttons[0].down && b.room.doors[0].open === 1 && b.room.doors[0].y1 < 62);
b.sand.erase(120, 88, 25);
run(b, 2);
assert(!b.room.buttons[0].down && b.room.doors[0].open === 0 && b.room.doors[0].y1 === 92);

// si el melón está debajo, la puerta no lo aplasta
const c = createGame(level({ melon: { x: 86, y: 86 }, doors: [[84, 60, 88, 92]], buttons: [[20, 92]] }), CFG);
const d = c.room.doors[0];
d.open = 1; d.y1 = 61.5; c.sand.gate(d);
run(c, 3);
console.log(`melón debajo: puerta abierta ${d.open.toFixed(2)}, melón x=${c.melon.x.toFixed(1)} y=${c.melon.y.toFixed(1)}`);
assert(d.open > 0.3 && c.melon.y > 80 && Math.abs(c.melon.x - 86) < 1);

// el melón pulsa el botón al pisarlo y pasa por la puerta abierta
const e = createGame(level({ ...rampa, buttons: [[70, 92]] }), CFG);
let opened = 0, far = 0;
for (let i = 0; i < 8 / CFG.step; i++) { e.step(); opened = Math.max(opened, e.room.doors[0].open); far = Math.max(far, e.melon.x); }
console.log(`botón pisado: abrió ${opened.toFixed(2)}, llegó a x=${far.toFixed(1)}`);
assert(opened > 0.3);
