// Pólvora: estalla al prenderse, lanza el melón y rompe el muro agrietado.
const assert = require('assert');
const CFG = require('../src/core/config.js');
const { emptyLevel } = require('../src/world/level.js');
const { createGame } = require('../src/game/game.js');
const g = createGame({ ...emptyLevel(), mode: 'room', melon: { x: 40, y: 85 }, cracks: [[70, 72, 75, 92]], tools: { powder: 400, fire: 100 } }, CFG);
const run = (secs, finger, tool) => { for (let i = 0; i < secs / CFG.step; i++) g.step(finger, tool); };
run(0.4, { x: 24, y: 80 }, 'powder');
run(1);
const x0 = g.melon.x;
run(0.3, { x: 24, y: 89 }, 'fire');
run(2);
assert(g.melon.x > x0 + 10, 'el melón no sale lanzado: ' + g.melon.x);
run(1.5, { x: 66, y: 80 }, 'powder');
run(1);
if (process.env.DBG) console.log(g.melon.x, g.melon.y, g.budget.powder);
run(0.3, { x: 66, y: 89 }, 'fire');
assert(g.room.cracks[0].broken, 'el muro sigue en pie');
console.log('OK');
