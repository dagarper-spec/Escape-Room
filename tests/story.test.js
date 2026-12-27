// node tests/story.test.js — habitaciones seguidas y pinchos
const assert = require('assert');
const CFG = require('../src/core/config.js');
const { emptyLevel, parseLevel } = require('../src/world/level.js');
const { createGame } = require('../src/game/game.js');
let seed = 1;
Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const room = extra => ({ ...emptyLevel(), mode: 'room', ...extra });
const run = (g, seconds, finger, tool) => {
  for (let i = 0; i < seconds / CFG.step && !g.won && !g.lost; i++) {
    g.step(finger, tool);
    assert(Number.isFinite(g.melon.x + g.melon.y) && g.melon.x >= 0 && g.melon.y < CFG.floor && g.melon.y > 0, 'melón fuera');
  }
};
const carry = g => { const { contacts, ...m } = g.melon; return m; };

assert.strictEqual(parseLevel(JSON.stringify(room())).mode, 'room');

// una rampa lleva el melón fuera por la derecha, y entra en la siguiente como salió
const ramp = room({ melon: { x: 30, y: 30 }, strokes: [[16, 48, 110, 88]] });
const a = createGame(ramp, CFG);
run(a, 12);
const out = carry(a);
console.log(`sale: x=${out.x.toFixed(1)} y=${out.y.toFixed(1)} vx=${out.vx.toFixed(1)}`);
assert(a.won && out.x >= CFG.width);

const flat = room();
const b = createGame(flat, CFG, { ...out, vx: 40 });
console.log(`entra: x=${b.melon.x.toFixed(1)} y=${b.melon.y.toFixed(1)} vx=${b.melon.vx.toFixed(1)}`);
assert(b.melon.x < 2 && b.melon.y === out.y && b.melon.vx === 40);
run(b, 10);
console.log(`dentro: x=${b.melon.x.toFixed(1)} ${b.melon.asleep ? 'quieto' : 'moviéndose'}`);
assert(b.melon.x > b.melon.a && !b.won);

// la pared izquierda queda cerrada: la arena no lo devuelve a la anterior
b.budget.sand = 3000;
for (let i = 0; i < 8 / CFG.step; i++) b.step({ x: Math.min(130, b.melon.x + 9), y: b.melon.y - 8 }, 'sand');
assert(b.melon.x >= b.melon.b - 0.5, 'se ha salido por la izquierda: ' + b.melon.x);

// los pinchos terminan la partida y reintentar vuelve a la entrada
const spiky = room({ spikes: [[40, 92, 80, 92]] });
const c = createGame(spiky, CFG, { ...out, y: 86, vx: 90 });
run(c, 6);
console.log(`pinchos: x=${c.melon.x.toFixed(1)} ${c.lost ? 'pinchado' : 'a salvo'}`);
assert(c.lost);
const again = createGame(spiky, CFG, c.entry);
assert(!again.lost && again.melon.x === Math.max(0, c.entry.x - CFG.width) && again.melon.y === c.entry.y);
console.log('OK');
