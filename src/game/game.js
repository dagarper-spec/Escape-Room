// La partida: monta un nivel y avanza paso a paso. No dibuja nada.
if (typeof module !== 'undefined') {
  var { buildRoom, segment } = require('../world/room.js');
  var { createSand } = require('../world/sand.js');
  var { createMelon, stepMelon, push, wake, halfLength } = require('../physics/melon.js');
  var levelData = require('../world/level.js'); // en el navegador ya están cargados
  var { decodeCells } = levelData;
}

const EXIT_REACH = 6; // a esta distancia del centro, el melón ha salido
const SPIKE_REACH = 1.2; // los pinchos asoman esto sobre su línea
const BUTTON_HALF = 5;   // medio ancho de un botón
const BUTTON_SAND = 10;  // granos encima que lo mantienen pulsado
const DOOR_SPEED = 40;   // unidades por segundo
const CATA_SAND = 50;    // granos en el cubo que cargan la catapulta
const CATA_WAIT = 0.35;  // lo que tarda en saltar una vez cargada y con el melón
const FAN_HALF = 6;      // medio ancho del ventilador y de su chorro
const DOOR_STUB = 1.5;   // lo que sigue asomando con la puerta abierta

const line = ([x0, y0, x1, y1]) => segment(x0, y0, x1 === x0 && y1 === y0 ? x1 + 0.1 : x1, y1);

// Una habitación de historia no tiene paredes: suelo y techo siguen más allá
// de la pantalla y la pared izquierda se cierra cuando el melón ya ha entrado.
function buildLevelRoom(level, cfg) {
  const isRoom = level.mode === 'room', { width: W, floor: F } = cfg;
  const room = buildRoom(cfg);
  if (isRoom) room.segments = [segment(-40, F, W + 40, F), segment(W + 40, 0, -40, 0)];
  room.strokes = level.strokes.map(s => Object.assign(line(s), { r: typeof STROKE_R !== 'undefined' ? STROKE_R : levelData.STROKE_R }));
  room.rocks = (level.rocks || []).map(([x0, y0, x1, y1]) => ({ box: true, x0, y0, x1, y1 }));
  room.spikes = (level.spikes || []).map(s => Object.assign(line(s), { r: 1 }));
  room.pads = (level.pads || []).map(s => Object.assign(line(s), { r: 1.5, pad: true, squash: 0 }));
  room.belts = (level.belts || []).map(s => Object.assign(line(s), { r: 2, u: Math.sign(s[2] - s[0]) * cfg.beltSpeed, acc: 0 }));
  room.fans = (level.fans || []).map(([x, y, xf, yf]) => {
    const range = Math.hypot(xf - x, yf - y) || 1, dx = (xf - x) / range, dy = (yf - y) / range;
    const body = Object.assign(line([x - dy * FAN_HALF, y + dx * FAN_HALF, x + dy * FAN_HALF, y - dx * FAN_HALF]), { r: 1.5 });
    return { x, y, dx, dy, range, reach: range, body };
  });
  room.catapults = (level.catapults || []).map(makeCatapult);
  const cataParts = room.catapults.flatMap(c => c.parts);
  room.pour = level.pour || [];
  room.torches = (level.torches || []).map(([x, y]) => [x, y, false]); // el tercero: apagada
  room.buttons = (level.buttons || []).map(([x, y]) => ({ x, y, down: false, plate: line([x - 4, y, x + 4, y]) }));
  room.cracks = (level.cracks || []).map(([x0, y0, x1, y1]) => ({ box: true, x0, y0, x1, y1, full: y1, broken: false }));
  room.doors = (level.doors || []).map(([x0, y0, x1, y1]) => ({ box: true, x0, y0, x1, y1, full: y1, open: 0 }));
  room.segments.push(...room.strokes, ...room.pads, ...room.belts, ...room.fans.map(f => f.body), ...cataParts, ...room.rocks, ...room.doors, ...room.cracks);
  room.exit = isRoom ? null : level.exit;
  return room;
}

// ¿Toca el melón alguna de estas líneas? (pinchos y botones)
function pricked(m, spikes) {
  const off = halfLength(m) - m.b, ax = Math.cos(m.angle) * off, ay = Math.sin(m.angle) * off;
  return spikes.some(g => [-1, 0, 1].some(end => {
    const cx = m.x + ax * end, cy = m.y + ay * end;
    const t = Math.max(0, Math.min(g.len, (cx - g.x0) * g.tx + (cy - g.y0) * g.ty));
    return Math.hypot(cx - g.x0 - g.tx * t, cy - g.y0 - g.ty * t) < m.b + SPIKE_REACH;
  }));
}

// ¿Está el melón dentro del hueco que ocuparía la puerta al bajar?
function underDoor(m, d, bottom) {
  const off = halfLength(m) - m.b, ax = Math.cos(m.angle) * off, ay = Math.sin(m.angle) * off;
  return [-1, 0, 1].some(end => {
    const cx = m.x + ax * end, cy = m.y + ay * end;
    return Math.hypot(cx - Math.max(d.x0, Math.min(d.x1, cx)), cy - Math.max(d.y0, Math.min(bottom, cy))) < m.b;
  });
}

// Botones pulsados por el melón o por arena; con alguno pulsado suben las puertas.
// Al soltarlos bajan, pero nunca aplastan al melón.
function stepDoors(room, sand, melon, dt) {
  let pressed = false;
  for (const b of room.buttons) {
    b.down = pricked(melon, [b.plate]) || sand.weight(b.x - BUTTON_HALF, b.y - 4, b.x + BUTTON_HALF, b.y) >= BUTTON_SAND;
    pressed ||= b.down;
  }
  for (const d of room.doors) {
    const travel = Math.max(0, d.full - d.y0 - DOOR_STUB), target = pressed ? 1 : 0;
    if (d.open === target || !travel) continue;
    const move = DOOR_SPEED * dt / travel;
    const open = pressed ? Math.min(1, d.open + move) : Math.max(0, d.open - move);
    if (!pressed && underDoor(melon, d, d.full - open * travel)) continue;
    d.open = open; d.y1 = d.full - open * travel;
    sand.gate(d);
    if (melon.pinned) wake(melon);
  }
}

// El chorro empuja al melón, más cuanto más cerca; lo que se interponga lo corta.
function stepFans(room, sand, melon, cfg) {
  for (const f of room.fans) {
    f.reach = sand.reach(f.x, f.y, f.dx, f.dy, f.range);
    const rx = melon.x - f.x, ry = melon.y - f.y;
    const along = rx * f.dx + ry * f.dy, across = Math.abs(rx * f.dy - ry * f.dx);
    if (along <= 0 || along - melon.b > f.reach || across > FAN_HALF + melon.b / 2) continue;
    const force = (f.dy < -0.5 ? cfg.fanLift : cfg.fanPush) * Math.max(0, 1 - along / f.range);
    const push = force - cfg.fanDrag * (melon.vx * f.dx + melon.vy * f.dy);
    if (force > 25) wake(melon);
    if (melon.asleep) continue;
    melon.vx += f.dx * push * cfg.step; melon.vy += f.dy * push * cfg.step;
  }
}

// Cuchara a ras de su apoyo y, donde se quiera, el cubo que la dispara (cx, cy: centro y base).
function cupSpot([x, y, vx, , cx, cy]) { // sin sitio propio: detrás y en alto
  return [cx ?? x - (Math.sign(vx) || 1) * 17, cy ?? y - 17];
}
function makeCatapult(data) {
  const [x, y, vx, vy] = data, [cx, cy] = cupSpot(data), side = Math.sign(vx) || 1;
  const piece = (s, r) => Object.assign(line(s), { r });
  const spoon = piece([x - 6, y - 0.3, x + 6, y - 0.3], 0.8);
  const cup = { x0: cx - 6, y0: cy - 9, x1: cx + 6, y1: cy };
  const parts = [spoon, piece([cup.x0 - 1, cup.y1, cup.x1 + 1, cup.y1], 1),
    piece([cup.x0 - 1, cup.y0, cup.x0 - 1, cup.y1], 1), piece([cup.x1 + 1, cup.y0, cup.x1 + 1, cup.y1], 1)];
  return { x, y, vx, vy, side, cup, spoon, parts, fill: 0, wait: 0, swing: 0 };
}

// Con el cubo lleno y el melón en la cuchara: lo lanza siempre igual y vacía el cubo.
function stepCatapults(room, sand, melon, dt) {
  for (const c of room.catapults) {
    const { x0, y0, x1, y1 } = c.cup;
    c.fill = Math.min(1, sand.weight(x0, y0, x1, y1) / CATA_SAND);
    c.swing = Math.max(0, c.swing - 1.5 * dt);
    c.wait = c.fill >= 1 && pricked(melon, [c.spoon]) ? c.wait + dt : 0;
    if (c.wait < CATA_WAIT) continue;
    wake(melon);
    melon.x += Math.sign(c.vx) * 0.5; melon.y -= 1;
    melon.vx = c.vx; melon.vy = c.vy; melon.w = 0; melon.count = 0;
    sand.empty(x0, y0, x1, y1);
    c.wait = 0; c.fill = 0; c.swing = 1;
  }
}

// Explosión: empuja al melón alejándolo de su centro y revienta los muros agrietados cercanos.
const BLAST_REACH = 36, BLAST_MAX = 150, CRACK_GRAINS = 30;
function stepBlast(room, sand, melon) {
  const b = sand.blast;
  if (!b.n) return;
  const x = b.x / b.n, y = b.y / b.n, dx = melon.x - x, dy = melon.y - y, d = Math.hypot(dx, dy);
  const v = Math.min(BLAST_MAX, b.n * 1.25) * Math.max(0, 1 - d / BLAST_REACH);
  if (v > 8) { wake(melon); melon.y -= 1; melon.vx += dx / (d || 1) * v; melon.vy += ((d > 0.5 ? dy / d : -1) - 0.6) * v; melon.count = 0; }
  for (const c of room.cracks) {
    const gap = Math.hypot(x - Math.max(c.x0, Math.min(c.x1, x)), y - Math.max(c.y0, Math.min(c.y1, y)));
    if (c.broken || b.n < CRACK_GRAINS || gap > 7 + Math.sqrt(b.n) / 2) continue;
    c.broken = true; c.y1 = c.y0; sand.gate(c);
    room.segments.splice(room.segments.indexOf(c), 1);
  }
  room.boom = { x, y, n: b.n, age: 0 };
  b.x = b.y = b.n = 0;
}

// "carried": el melón tal como salió de la habitación anterior.
function createGame(level, base, carried) {
  if (level.keepStart) carried = undefined; // salas que empiezan en alto: no heredan la posición
  const isRoom = level.mode === 'room';
  // en los niveles las rampas se dibujan; en las habitaciones la arena y el agua no salen
  const cfg = { ...base, rampDeg: 0, wall: isRoom ? 1 : base.wall };
  const room = buildLevelRoom(level, cfg), sand = createSand(cfg);
  sand.reset({ ...room, strokes: room.strokes.concat(room.spikes, room.pads, room.belts, room.fans.map(f => f.body), room.catapults.flatMap(c => c.parts)) });
  const cells = decodeCells(level.cells);
  if (isRoom) for (let y = 0; y < cfg.height; y++) cells.fill(0, y * cfg.width, y * cfg.width + 16);
  sand.load(cells);
  room.doors.forEach(d => sand.gate(d));
  room.cracks.forEach(c => sand.gate(c));
  const melon = createMelon(level.melon.x, level.melon.y, 0, cfg);
  if (carried) { // entra por la izquierda a la misma altura y con la misma velocidad
    const contacts = melon.contacts;
    Object.assign(melon, carried, {
      contacts, count: 0, x: Math.max(0, carried.x - cfg.width), vx: Math.max(carried.vx, 20),
      asleep: false, pinned: false, still: 0, pinTime: 0, sawLeft: false, sawRight: false, wet: 0, surface: 1e9, puff: 0,
    });
  }
  let sealed = !carried;
  const leftWall = segment(0, 0, 0, cfg.floor);
  if (isRoom && sealed) room.segments.push(leftWall);
  const budget = { ...level.tools };
  const hit = (nx, ny, wet) => {
    const force = wet ? cfg.waterPush : cfg.grainPush;
    push(melon, melon.x, melon.y, nx * force, ny * force * 0.5);
  };
  const game = {
    cfg, room, sand, melon, budget, won: false, lost: false,
    entry: carried ? { ...carried } : null,
    // finger: {x, y} mientras el jugador pinta con la herramienta "tool"
    step(finger, tool) {
      if (game.won || game.lost) return;
      if (finger && budget[tool] > 0) {
        budget[tool] -= sand.paint(finger.x, finger.y, cfg.brush, melon, halfLength(melon), tool, budget[tool], level.rate?.[tool] ?? 1, tool === 'wood' || tool === 'steam' ? null : level.pour); // madera y vapor no caen de la tolva
      }
      if (room.buttons.length) stepDoors(room, sand, melon, cfg.step);
      stepFans(room, sand, melon, cfg);
      stepCatapults(room, sand, melon, cfg.step);
      for (const p of room.pads) p.squash = Math.max(0, p.squash - 5 * cfg.step);
      for (const t of room.torches) if (!t[2]) t[2] = !sand.torch(t[0], t[1]);
      sand.step(melon, halfLength(melon), hit);
      stepBlast(room, sand, melon);
      if (room.boom) room.boom.age += cfg.step;
      for (const b of room.belts) {
        for (b.acc += Math.abs(b.u) * cfg.step; b.acc >= 1; b.acc--) sand.carry(b, melon, halfLength(melon));
      }
      stepMelon(melon, room.segments, cfg, sand);
      sand.displace(melon, halfLength(melon));
      if (isRoom) {
        if (!sealed && melon.x > melon.a + 1) { sealed = true; room.segments.push(leftWall); }
        if (!sealed && melon.x < 0) { melon.x = 0; melon.vx = Math.max(melon.vx, 0); }
        if (melon.x >= cfg.width) game.won = true;
      } else if (Math.hypot(melon.x - room.exit.x, melon.y - room.exit.y) < EXIT_REACH) game.won = true;
      if (!game.won && pricked(melon, room.spikes)) game.lost = true;
    },
  };
  return game;
}
if (typeof module !== 'undefined') module.exports = { createGame, buildLevelRoom, cupSpot };
