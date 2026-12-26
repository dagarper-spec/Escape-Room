// node tests/melon.test.js
const assert = require('assert');
const CFG = require('../src/core/config.js');
const { buildRoom } = require('../src/world/room.js');
const { createMelon, stepMelon, push } = require('../src/physics/melon.js');

function setup(pose, over = {}) {
  const cfg = { ...CFG, ...over }, room = buildRoom(cfg);
  const a = cfg.melonSize, b = a / cfg.ratio;
  const m = pose === 'ramp' ? createMelon(cfg.wall + a + 6, room.rampTop - a - 2, 0, cfg)
    : pose === 'tip' ? createMelon(100, cfg.floor - a - 0.01, -1.5, cfg)
    : createMelon(100, cfg.floor - b - 0.01, 0, cfg);
  return { cfg, room, m };
}

// Quieto si nada lo toca; de punta se cae y acaba tumbado.
for (const pose of ['lying', 'tip']) {
  const { cfg, room, m } = setup(pose);
  for (let i = 0; i < 1440; i++) stepMelon(m, room.segments, cfg);
  assert(m.asleep && Math.abs(Math.sin(m.angle)) < 0.05, pose);
  if (pose === 'lying') assert(Math.abs(m.x - 100) < 0.01 && m.yaw === 0, 'debe quedarse quieto');
}

// En cualquier rampa: no atraviesa el suelo y termina quieto y en óvalo.
for (const rampDeg of [0, 3, 6, 12, 18, 30]) {
  const { cfg, room, m } = setup('ramp', { rampDeg });
  for (let i = 0; i < 3000; i++) {
    stepMelon(m, room.segments, cfg);
    assert(m.y < cfg.floor, 'atraviesa el suelo');
  }
  assert(m.asleep && Math.abs(Math.sin(m.yaw)) < 0.02, `rampa ${rampDeg}°`);
}

// Empujado rampa arriba: peonza al arrancar y al frenar, sin girar apenas parado.
for (const force of [60, 90, 120]) {
  const { cfg, room, m } = setup('lying');
  push(m, m.x, m.y, -force, 0);
  const turned = {};
  let parked = 0, crooked = 0;
  for (let i = 0; i < 6000 && !m.asleep; i++) {
    const yaw = m.yaw;
    stepMelon(m, room.segments, cfg);
    turned[m.phase] = (turned[m.phase] || 0) + Math.abs(m.yaw - yaw);
    if (Math.abs(m.vx) < 3 && m.phase === 'top') parked += Math.abs(m.yaw - yaw);
    if (Math.abs(Math.cos(m.yaw)) > 0.7 && Math.abs(Math.sin(m.face / 2)) > 0.1) crooked++;
  }
  assert(m.asleep && m.phase === 'oval' && turned.intro > 3 && turned.brake > 2, `empujón ${force}`);
  assert(parked < 2.4 && !crooked, 'gira parado o se ve torcido');
}
console.log('OK');
