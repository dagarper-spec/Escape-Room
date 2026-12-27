// node tests/pad.test.js — colchonetas
const assert = require('assert');
const CFG = require('../src/core/config.js');
const { emptyLevel } = require('../src/world/level.js');
const { createGame } = require('../src/game/game.js');
let seed = 1;
Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const level = extra => ({ ...emptyLevel(), exit: { x: 130, y: 5 }, ...extra });

// cae, rebota cada vez menos y acaba quieto
function drop(extra, seconds = 20) {
  const g = createGame(level(extra), CFG), m = g.melon, tops = [];
  let vy = 0, low = m.y, far = m.x;
  for (let i = 0; i < seconds / CFG.step; i++) {
    g.step();
    if (vy < 0 && m.vy >= 0) tops.push(Math.round(m.y));
    vy = m.vy; far = Math.max(far, m.x);
    assert(Number.isFinite(m.x + m.y) && m.y > 0 && m.y < CFG.floor, 'melón fuera');
  }
  return { m, tops, far };
}
const flat = { melon: { x: 70, y: 25 }, pads: [[52, 80, 88, 80]] };
const a = drop(flat), b = drop({ melon: flat.melon, strokes: flat.pads });
console.log('colchoneta, alturas (y):', a.tops.join(' '), a.m.asleep ? '→ quieto' : '→ moviéndose');
console.log('tubo, alturas (y):     ', b.tops.join(' '));
assert(a.tops[0] < 45 && a.tops[0] < (b.tops[0] ?? 74) - 15, 'no rebota');
assert(a.tops.every((t, i) => !i || t >= a.tops[i - 1] - 2) && a.m.asleep, 'no se calma');

// inclinada lanza hacia un lado
const c = drop({ melon: { x: 40, y: 20 }, pads: [[28, 66, 56, 82]] });
console.log(`inclinada: llega a x=${c.far.toFixed(1)}, acaba en x=${c.m.x.toFixed(1)}`);
assert(c.far > 80);
