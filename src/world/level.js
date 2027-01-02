// Un nivel es solo datos: qué hay y dónde, nunca cómo se ve.
const STROKE_R = 1.5; // medio grosor de los trazos de piedra
const SIZE = 140 * 100;
// Habitación de historia: franja de entrada a la izquierda que se deja libre.
const ENTRY = 16;

function emptyLevel() {
  return {
    v: 1, name: 'Mi nivel',
    melon: { x: 20, y: 20 }, exit: { x: 120, y: 82 },
    strokes: [],                 // tubos de metal: [x0, y0, x1, y1]
    rocks: [],                   // bloques de roca: [x0, y0, x1, y1] (esquinas)
    spikes: [],                  // pinchos: [x0, y0, x1, y1]
    pads: [],                    // colchonetas: [x0, y0, x1, y1]
    belts: [],                   // cintas: [x0, y, x1, y]; avanzan de x0 hacia x1
    fans: [],                    // ventiladores: [x, y, xf, yf]; soplan de (x, y) hasta (xf, yf)
    catapults: [],               // catapultas: [x, y, vx, vy]; (x, y) apoyo de la cuchara, (vx, vy) disparo
    buttons: [],                 // botones: [x, y] (centro, sobre su apoyo)
    doors: [],                   // puertas: [x0, y0, x1, y1]; cualquier botón las abre
    rate: {},                    // ritmo de vertido por material (1 = normal)
    pour: null,                  // zonas [x0, y0, x1, y1] donde se puede verter; null = en todas partes
    keepStart: false,            // true: el melón empieza en su sitio aunque venga de otra sala
    cracks: [],                  // muros agrietados [x0, y0, x1, y1]: solo los rompe una explosión
    torches: [],                 // antorchas fijas: [x, y] (la llama)
    cells: '',                   // materiales comprimidos
    tools: { sand: 300, water: 0, wood: 0, fire: 0, steam: 0, oil: 0, powder: 0 }, // lo que puede gastar el jugador
  };
}

// Compresión por tramos: "valor.veces,valor.veces…"
function encodeCells(data) {
  const out = [];
  for (let i = 0, n = 1; i < data.length; i++, n++) {
    if (data[i] !== data[i + 1]) { out.push(data[i] + '.' + n.toString(36)); n = 0; }
  }
  return out.join(',');
}
function decodeCells(text) {
  const data = new Uint8Array(SIZE);
  let i = 0;
  if (text) for (const run of text.split(',')) {
    const [v, n] = run.split('.');
    const len = parseInt(n, 36);
    data.fill(+v, i, i + len); i += len;
  }
  return data;
}

// Lee un código pegado y rechaza lo que no sea un nivel.
function parseLevel(text) {
  const level = JSON.parse(text);
  const point = p => p && Number.isFinite(p.x) && Number.isFinite(p.y);
  if (level.v !== 1 || !point(level.melon) || !point(level.exit) || !Array.isArray(level.strokes) ||
      typeof level.cells !== 'string' || !level.tools || !Array.isArray(level.rocks || []) || !Array.isArray(level.spikes || []) || !Array.isArray(level.pads || []) || !Array.isArray(level.belts || []) || !Array.isArray(level.fans || []) || !Array.isArray(level.catapults || []) || !Array.isArray(level.buttons || []) || !Array.isArray(level.doors || []) || !Array.isArray(level.torches || [])) throw new Error('No es un nivel');
  return level;
}
if (typeof module !== 'undefined') module.exports = { ENTRY, STROKE_R, emptyLevel, encodeCells, decodeCells, parseLevel };
