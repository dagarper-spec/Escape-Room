// La partida: monta un nivel y avanza paso a paso. No dibuja nada.
if (typeof module !== 'undefined') {
  var { buildRoom, segment } = require('../world/room.js');
  var { createSand } = require('../world/sand.js');
  var { createMelon, stepMelon, push, halfLength } = require('../physics/melon.js');
  var levelData = require('../world/level.js'); // en el navegador ya están cargados
  var { decodeCells } = levelData;
}

const EXIT_REACH = 6; // a esta distancia del centro, el melón ha salido
const SPIKE_REACH = 1.2; // los pinchos asoman esto sobre su línea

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
  room.segments.push(...room.strokes, ...room.rocks);
  room.exit = isRoom ? null : level.exit;
  return room;
}

// ¿Toca el melón algún pincho?
function pricked(m, spikes) {
  const off = halfLength(m) - m.b, ax = Math.cos(m.angle) * off, ay = Math.sin(m.angle) * off;
  return spikes.some(g => [-1, 0, 1].some(end => {
    const cx = m.x + ax * end, cy = m.y + ay * end;
    const t = Math.max(0, Math.min(g.len, (cx - g.x0) * g.tx + (cy - g.y0) * g.ty));
    return Math.hypot(cx - g.x0 - g.tx * t, cy - g.y0 - g.ty * t) < m.b + SPIKE_REACH;
  }));
}

// "carried": el melón tal como salió de la habitación anterior.
function createGame(level, base, carried) {
  const isRoom = level.mode === 'room';
  // en los niveles las rampas se dibujan; en las habitaciones la arena y el agua no salen
  const cfg = { ...base, rampDeg: 0, wall: isRoom ? 1 : base.wall };
  const room = buildLevelRoom(level, cfg), sand = createSand(cfg);
  sand.reset({ ...room, strokes: room.strokes.concat(room.spikes) });
  const cells = decodeCells(level.cells);
  if (isRoom) for (let y = 0; y < cfg.height; y++) cells.fill(0, y * cfg.width, y * cfg.width + 16);
  sand.load(cells);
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
        budget[tool] -= sand.paint(finger.x, finger.y, cfg.brush, melon, halfLength(melon), tool, budget[tool]);
      }
      sand.step(melon, halfLength(melon), hit);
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
if (typeof module !== 'undefined') module.exports = { createGame, buildLevelRoom };
