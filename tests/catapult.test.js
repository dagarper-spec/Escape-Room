// node tests/catapult.test.js — catapultas
const assert = require('assert');
const CFG = require('../src/core/config.js');
const { emptyLevel } = require('../src/world/level.js');
const { createGame } = require('../src/game/game.js');
let seed = 1;
Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const level = extra => ({ ...emptyLevel(), exit: { x: 130, y: 5 }, ...extra });
const run = (g, seconds, finger, tool) => { for (let i = 0; i < seconds / CFG.step; i++) g.step(finger, tool); };

// sin arena, el melón reposa en la cuchara
const g = createGame(level({ melon: { x: 40, y: 82 }, catapults: [[40, 92, 80, -140]] }), CFG), c = g.room.catapults[0];
run(g, 3);
assert(Math.abs(g.melon.x - 40) < 2 && c.fill === 0, 'no reposa');

// se echa arena en el cubo: salta, vuela hacia delante y el cubo queda vacío
let fired = null, top = 99;
for (let i = 0; i < 6 / CFG.step; i++) {
  g.step(!fired && i % 2 === 0 ? { x: 23, y: 66 } : null, 'sand');
  if (!fired && c.swing > 0) fired = i * CFG.step;
  if (fired) top = Math.min(top, g.melon.y);
}
console.log(`disparo a los ${fired && fired.toFixed(2)} s, altura máxima y=${top.toFixed(0)}, acaba x=${g.melon.x.toFixed(0)}, arena gastada ${300 - g.budget.sand}, queda en el cubo ${g.sand.weight(17, 66, 29, 75)}`);
assert(fired && top < 50 && g.melon.x > 90, 'no lanza');

// cubo cargado sin melón: espera; al llegar el melón, salta
const w = createGame(level({ melon: { x: 100, y: 86 }, catapults: [[50, 92, 60, -140]] }), CFG), d = w.room.catapults[0];
run(w, 1.2, { x: 33, y: 66 }, 'sand');
run(w, 1);
console.log(`cargada sin melón: ${d.fill} ${d.swing}`);
assert(d.fill === 1 && d.swing === 0);
w.melon.x = 50; w.melon.y = 80; w.melon.asleep = false; w.melon.count = 0;
run(w, 1.2);
console.log(`llega el melón: x=${w.melon.x.toFixed(0)}`);
assert(w.melon.x > 65);

// cubo en sitio propio (lejos de la cuchara): la arena de ese cubo la dispara igual
const f = createGame(level({ melon: { x: 60, y: 82 }, catapults: [[60, 92, 60, -120, 25, 45]] }), CFG), e = f.room.catapults[0];
run(f, 2);
assert(e.cup.x0 === 19 && e.cup.y1 === 45, 'cubo mal colocado');
let shot = false;
for (let i = 0; i < 5 / CFG.step; i++) { f.step(!shot && i % 2 === 0 ? { x: 25, y: 30 } : null, 'sand'); shot ||= e.swing > 0; }
assert(shot && f.melon.x > 75, 'el cubo aparte no dispara');
console.log('cubo aparte: ok');
