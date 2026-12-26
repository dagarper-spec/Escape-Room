// Ajustes de la sala de pruebas. Unidades del mundo, segundos y radianes.
const CONFIG = {
  width: 140, height: 100, floor: 92, wall: 4,
  gravity: 180,
  step: 1 / 120,          // paso fijo: la física no depende de los FPS
  melonSize: 8,           // semieje largo
  ratio: 1.40,            // largo / alto
  friction: 0.7,
  restitution: 0.18,
  mode: 'mix',            // 'mix': mixto · 'spin': girando · 'top': peonza · 'side': de lado · 'tumble': tumbos
  spinRadius: 9,          // girando: distancia por radián de giro hacia el espectador
  faceOn: 15,             // girando: velocidad a la que se pone de frente
  faceOff: 3,             // girando: casi parado, se tumba
  brakeAt: 30,            // mixto: velocidad a la que empieza la peonza final
  settleSpring: 45,       // girando: fuerza del último cuarto de vuelta
  settleDamp: 5.5,        // girando: cuanto más alto, menos balanceo
  rollResist: 0.05,       // freno al rodar de lado
  rampDeg: 18,
  rampRun: 68,            // ancho horizontal de la rampa
};
if (typeof module !== 'undefined') module.exports = CONFIG;
