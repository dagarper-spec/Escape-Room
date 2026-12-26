// node tests/melon.test.js
const assert = require('assert');
const CFG = require('../src/core/config.js');
const { buildRoom } = require('../src/world/room.js');
const { createMelon, stepMelon, push } = require('../src/physics/melon.js');

function run(pose, over = {}, seconds = 12) {
  const cfg = { ...CFG, mode: 'tumble', ...over }, room = buildRoom(cfg);
  const a = cfg.melonSize, b = a / cfg.ratio;
  const m = pose === 'ramp' ? createMelon(cfg.wall + a + 6, room.rampTop - a - 2, 0, cfg)
    : pose === 'tip' ? createMelon(100, cfg.floor - a - 0.01, -1.5, cfg)
    : createMelon(100, cfg.floor - b - 0.01, 0, cfg);
  const x0 = m.x, a0 = m.angle;
  let low = -Infinity;
  for (let i = 0; i < seconds / cfg.step; i++) {
    stepMelon(m, room.segments, cfg);
    low = Math.max(low, m.y);
    assert(Number.isFinite(m.x + m.y + m.angle), 'valores no válidos');
  }
  return { m, dx: m.x - x0, turn: m.angle - a0, low };
}

const lying = run('lying');
assert(lying.m.asleep && Math.abs(lying.dx) < 0.01 && Math.abs(lying.turn) < 0.01, 'tumbado debe quedarse quieto');
const tip = run('tip');
assert(tip.m.asleep && Math.abs(Math.sin(tip.m.angle)) < 0.05, 'de punta debe caerse y quedar tumbado');
for (const deg of [0, 6, 12, 18, 24, 30]) for (const ratio of [1.05, 1.25, 1.6]) {
  const r = run('ramp', { rampDeg: deg, ratio }, 25);
  assert(r.low < CFG.floor, 'atraviesa el suelo');
  console.log(`rampa ${deg}° forma ${ratio}: x=${r.m.x.toFixed(1)} giro=${(r.turn * 180 / Math.PI).toFixed(0)}° reposo=${r.m.asleep}`);
}
// De lado: se tumba siguiendo el suelo, no da volteretas y acaba parado.
const side = { mode: 'side' };
const flat = run('lying', side);
assert(flat.m.asleep && Math.abs(flat.dx) < 0.01, 'de lado y tumbado debe quedarse quieto');
const up = run('tip', side);
assert(up.m.asleep && Math.abs(Math.sin(up.m.angle)) < 0.05, 'de lado: de punta debe acabar tumbado');
for (const deg of [0, 3, 6, 12, 18, 30]) {
  const r = run('ramp', { ...side, rampDeg: deg }, 25);
  assert(r.low < CFG.floor && r.m.asleep, 'de lado: atraviesa o no reposa');
  assert(Math.abs(r.turn) < Math.PI / 2, 'de lado: no debe voltear');
  console.log(`de lado ${deg}°: x=${r.m.x.toFixed(1)} inclinación final=${(r.m.angle * 180 / Math.PI).toFixed(1)}°`);
}
// Peonza y girando: siempre terminan quietos y en óvalo.
for (const mode of ['top', 'spin']) {
const spin = { mode };
const calm = run('lying', spin);
assert(calm.m.asleep && Math.abs(calm.dx) < 0.01 && calm.m.yaw === 0, 'girando: tumbado debe quedarse quieto');
for (const deg of [0, 3, 6, 12, 18, 30]) {
  const r = run('ramp', { ...spin, rampDeg: deg }, 25);
  assert(r.low < CFG.floor && r.m.asleep, 'girando: atraviesa o no reposa');
  assert(Math.abs(Math.sin(r.m.yaw)) < 0.02, 'girando: debe acabar en óvalo');
  console.log(`${mode} ${deg}°: x=${r.m.x.toFixed(1)} medias vueltas=${Math.round(r.m.yaw / Math.PI)}`);
}
}

// Girando: en plena velocidad se mantiene de frente, sin alternar.
{
  const cfg = { ...CFG, mode: 'spin' }, room = buildRoom(cfg);
  const m = createMelon(cfg.wall + 14, room.rampTop - 10, 0, cfg);
  let face = 0;
  for (let i = 0; i < 3000; i++) {
    stepMelon(m, room.segments, cfg);
    if (m.phase === 'face' && Math.abs(Math.cos(m.yaw)) < 0.05) face += cfg.step;
  }
  assert(face > 0.8 && m.asleep, 'girando: debe rodar de frente y acabar parado');
  console.log(`girando: ${face.toFixed(1)} s de frente`);
}
// Girando: al dar la vuelta en la rampa no hace la peonza, y nunca se ve un óvalo torcido.
{
  const cfg = { ...CFG, mode: 'spin' }, room = buildRoom(cfg);
  for (const force of [60, 90, 120]) {
    const m = createMelon(100, cfg.floor - 8 / cfg.ratio - 0.01, 0, cfg);
    push(m, m.x, m.y, -force, 0);
    let turns = 0, last = -1, crooked = 0;
    for (let i = 0; i < 4000; i++) {
      stepMelon(m, room.segments, cfg);
      const dir = Math.sign(m.vx);
      if (m.x < 70 && last < 0 && dir > 0) { turns++; assert(m.phase === 'face', `peonza al dar la vuelta (${force}): ${m.phase}`); }
      if (dir) last = dir;
      if (Math.abs(Math.cos(m.yaw)) > 0.7 && Math.abs(Math.sin(m.face / 2)) > 0.05) crooked++;
    }
    assert(turns && m.asleep && m.phase === 'oval', 'debe dar la vuelta y acabar en óvalo');
    assert(crooked === 0, `óvalo torcido: ${crooked} pasos`);
    console.log(`vuelta en rampa con empujón ${force}: bien`);
  }
}
// Girando: al pararse gira solo un cuarto de vuelta (más el balanceo) y ya casi quieto.
for (const force of [30, 60, 120]) {
  const cfg = { ...CFG, mode: 'spin' }, room = buildRoom(cfg);
  const m = createMelon(60, cfg.floor - 8 / cfg.ratio - 0.01, 0, cfg);
  push(m, m.x, m.y, force, 0);
  let from = null, most = 0, speed = 0, slid = 0;
  for (let i = 0; i < 6000 && !m.asleep; i++) {
    const before = m.phase;
    stepMelon(m, room.segments, cfg);
    if (before === 'face' && m.phase === 'top') { from = m.yaw; speed = Math.abs(m.vx); slid = m.x; most = 0; }
    if (from !== null) most = Math.max(most, Math.abs(m.yaw - from));
  }
  assert(m.asleep && from !== null && most < 0.75 * Math.PI, `peonza demasiado larga: ${most}`);
  assert(speed < 16 && Math.abs(m.x - slid) < 4, `patina al pararse: ${speed} ${m.x - slid}`);
  console.log(`parada ${force}: giro máximo ${(most * 180 / Math.PI).toFixed(0)}°, desliza ${Math.abs(m.x - slid).toFixed(1)}`);
}
// Mixto: peonza al arrancar y al frenar, de frente en medio, y casi sin girar parado.
for (const force of [60, 90, 120]) {
  const cfg = { ...CFG, mode: 'mix' }, room = buildRoom(cfg);
  const m = createMelon(100, cfg.floor - 8 / cfg.ratio - 0.01, 0, cfg);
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
  const deg = r => Math.round((r || 0) * 180 / Math.PI);
  console.log(`mixto ${force}: arranque ${deg(turned.intro)}° frenada ${deg(turned.brake)}° parado ${deg(parked)}° torcido ${crooked}`);
  assert(m.asleep && m.phase === 'oval' && turned.intro > 3 && turned.brake > 2 && parked < 2.4 && !crooked, 'mixto');
}
console.log('OK');
