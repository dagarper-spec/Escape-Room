// Ajustes de la sala de pruebas. Unidades del mundo, segundos y radianes.
const CONFIG = {
  width: 140, height: 100, floor: 92, wall: 4,
  gravity: 180,
  step: 1 / 120,          // paso fijo: la física no depende de los FPS
  melonSize: 8,           // semieje largo
  ratio: 1.40,            // largo / alto
  friction: 0.7,
  restitution: 0.18,
  faceOn: 15,             // velocidad a la que se pone de frente
  faceOff: 3,             // casi parado, se tumba
  brakeAt: 36,            // velocidad a la que empieza la peonza final
  settleSpring: 45,       // fuerza del giro final
  settleDamp: 5.5,        // cuanto más alto, menos balanceo
  rollResist: 0.05,       // freno al rodar en rampa
  flatResist: 0.07,       // freno en llano
  sandResist: 1.6,        // sobre arena frena este tanto más
  wedgeTime: 1,           // encajado este tiempo sin salir del hueco: se queda quieto
  wedgeRoom: 4,           // tamaño del hueco
  grainPush: 0.7,         // empujón de cada grano que golpea al melón
  brush: 3,               // radio del dedo
  rampDeg: 18,
  rampRun: 68,            // ancho horizontal de la rampa
};
if (typeof module !== 'undefined') module.exports = CONFIG;
