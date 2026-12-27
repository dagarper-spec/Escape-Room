// node tests/level.test.js
const assert = require('assert');
const CFG = require('../src/core/config.js');
const { emptyLevel, encodeCells, decodeCells, parseLevel } = require('../src/world/level.js');
const { createGame } = require('../src/game/game.js');
let seed = 1;
Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const run = (game, seconds, finger, tool) => {
  for (let i = 0; i < seconds / CFG.step; i++) {
    game.step(finger, tool);
    const m = game.melon;
    assert(Number.isFinite(m.x + m.y) && m.y > 0 && m.y < CFG.floor && m.x > 4 && m.x < 136, 'melón fuera');
  }
};

{ // guardar y cargar no cambia nada
  const cells = new Uint8Array(14000); cells.fill(5, 100, 900); cells[13999] = 4;
  assert.deepStrictEqual(decodeCells(encodeCells(cells)), cells);
  const level = { ...emptyLevel(), cells: encodeCells(cells) };
  assert.deepStrictEqual(parseLevel(JSON.stringify(level)), level);
  assert.throws(() => parseLevel('{"v":2}'));
}
{ // una rampa de piedra lleva el melón hasta la salida
  const level = { ...emptyLevel(), melon: { x: 20, y: 30 }, exit: { x: 120, y: 86 }, strokes: [[4, 40, 80, 80]] };
  const g = createGame(level, CFG);
  for (let i = 0; i < 10 / CFG.step && !g.won; i++) g.step(null, 'sand');
  console.log(`rampa: melón (${g.melon.x.toFixed(1)}, ${g.melon.y.toFixed(1)}) ${g.won ? 'sale' : 'no sale'}`);
  assert(g.won);
}
{ // reposa sobre un suelo dibujado en el aire, también por encima de la arena
  const level = { ...emptyLevel(), melon: { x: 70, y: 30 }, strokes: [[40, 56, 100, 56]] };
  const g = createGame(level, CFG);
  run(g, 4);
  console.log(`suelo: melón (${g.melon.x.toFixed(1)}, ${g.melon.y.toFixed(1)}) ${g.melon.asleep ? 'quieto' : 'moviéndose'}`);
  assert(g.melon.asleep && Math.abs(g.melon.y - (56 - 1.5 - g.melon.b)) < 0.3);
}
{ // un techo de piedra no se atraviesa al flotar
  const cells = new Uint8Array(14000);
  for (let y = 70; y < 92; y++) for (let x = 4; x < 136; x++) cells[y * 140 + x] = 4;
  const level = { ...emptyLevel(), melon: { x: 70, y: 82 }, strokes: [[4, 68, 136, 68]], cells: encodeCells(cells) };
  const g = createGame(level, CFG);
  run(g, 6);
  console.log(`techo: melón y=${g.melon.y.toFixed(1)}`);
  assert(g.melon.y > 74 && g.melon.y < 79);
}
{ // el jugador no gasta más de lo que tiene, y la arena respeta los trazos
  const level = { ...emptyLevel(), melon: { x: 120, y: 82 }, exit: { x: 20, y: 20 }, strokes: [[20, 60, 60, 60]] };
  level.tools.sand = 150;
  const g = createGame(level, CFG);
  run(g, 3, { x: 40, y: 30 }, 'sand');
  run(g, 4);
  let grains = 0, on = 0;
  g.sand.cells.forEach((c, i) => { if (c > 0 && c < 4) { grains++; if (i < 60 * 140) on++; } });
  console.log(`arena: gastada ${150 - g.budget.sand}, granos ${grains}, sobre el suelo dibujado ${on}`);
  assert(g.budget.sand === 0 && grains === 150 && on === 150);
}
{ // bloque de roca: sostiene melón y arena, y el agua no entra
  const cells = new Uint8Array(14000);
  for (let y = 40; y < 50; y++) for (let x = 40; x < 100; x++) cells[y * 140 + x] = 4; // agua donde habrá roca
  const level = { ...emptyLevel(), melon: { x: 60, y: 30 }, rocks: [[32, 56, 108, 92]], cells: encodeCells(cells) };
  level.tools.sand = 200;
  const g = createGame(level, CFG);
  run(g, 5);
  run(g, 3, { x: 95, y: 30 }, 'sand');
  run(g, 4);
  let inside = 0;
  g.sand.cells.forEach((c, i) => { if (c && i % 140 >= 32 && i % 140 < 108 && i >= 56 * 140) inside++; });
  console.log(`roca: melón (${g.melon.x.toFixed(1)}, ${g.melon.y.toFixed(1)}) ${g.melon.asleep ? 'quieto' : 'moviéndose'}, dentro ${inside}`);
  assert(inside === 0 && g.melon.y + g.melon.b < 57 && g.melon.asleep);
}
{ // medio fuera del borde de la roca: cae y no se queda dentro de ella
  for (const x of [52, 55, 58, 60, 62]) {
    const g = createGame({ ...emptyLevel(), melon: { x, y: 40 }, rocks: [[4, 56, 56, 92]] }, CFG);
    run(g, 8);
    const m = g.melon;
    assert(m.x <= 56 ? m.y < 56 : m.x > 56 + m.b - 1, `borde ${x}: ${m.x.toFixed(1)},${m.y.toFixed(1)}`);
  }
}
console.log('OK');
