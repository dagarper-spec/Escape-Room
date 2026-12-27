// La partida: monta un nivel y avanza paso a paso. No dibuja nada.
if (typeof module !== 'undefined') {
  var { buildRoom, segment } = require('../world/room.js');
  var { createSand } = require('../world/sand.js');
  var { createMelon, stepMelon, push, halfLength } = require('../physics/melon.js');
  var levelData = require('../world/level.js'); // en el navegador ya están cargados
  var { decodeCells } = levelData;
}

const EXIT_REACH = 6; // a esta distancia del centro, el melón ha salido

function buildLevelRoom(level, cfg) {
  const room = buildRoom(cfg);
  room.strokes = level.strokes.map(([x0, y0, x1, y1]) =>
    Object.assign(segment(x0, y0, x1 === x0 && y1 === y0 ? x1 + 0.1 : x1, y1), { r: typeof STROKE_R !== 'undefined' ? STROKE_R : levelData.STROKE_R }));
  room.rocks = (level.rocks || []).map(([x0, y0, x1, y1]) => ({ box: true, x0, y0, x1, y1 }));
  room.segments.push(...room.strokes, ...room.rocks);
  room.exit = level.exit;
  return room;
}

function createGame(level, base) {
  const cfg = { ...base, rampDeg: 0 }; // en los niveles las rampas se dibujan
  const room = buildLevelRoom(level, cfg), sand = createSand(cfg);
  sand.reset(room);
  sand.load(decodeCells(level.cells));
  const melon = createMelon(level.melon.x, level.melon.y, 0, cfg);
  const budget = { ...level.tools };
  const hit = (nx, ny, wet) => {
    const force = wet ? cfg.waterPush : cfg.grainPush;
    push(melon, melon.x, melon.y, nx * force, ny * force * 0.5);
  };
  const game = {
    cfg, room, sand, melon, budget, won: false,
    // finger: {x, y} mientras el jugador pinta con la herramienta "tool"
    step(finger, tool) {
      if (finger && budget[tool] > 0) {
        budget[tool] -= sand.paint(finger.x, finger.y, cfg.brush, melon, halfLength(melon), tool, budget[tool]);
      }
      sand.step(melon, halfLength(melon), hit);
      stepMelon(melon, room.segments, cfg, sand);
      sand.displace(melon, halfLength(melon));
      if (Math.hypot(melon.x - room.exit.x, melon.y - room.exit.y) < EXIT_REACH) game.won = true;
    },
  };
  return game;
}
if (typeof module !== 'undefined') module.exports = { createGame, buildLevelRoom };
