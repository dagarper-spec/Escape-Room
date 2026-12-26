// Ajustes de la sala de pruebas. Unidades del mundo, segundos y radianes.
const CONFIG = {
  width: 140, height: 100, floor: 92, wall: 4,
  gravity: 180,
  step: 1 / 120,          // paso fijo: la física no depende de los FPS
  melonSize: 8,           // semieje largo
  ratio: 1.40,            // largo / alto
  friction: 0.7,
  restitution: 0.18,
  mode: 'side',           // 'side': rueda sobre su eje largo · 'tumble': tumbos
  rollResist: 0.05,       // freno al rodar de lado
  rampDeg: 18,
  rampRun: 68,            // ancho horizontal de la rampa
};
if (typeof module !== 'undefined') module.exports = CONFIG;
