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
  faceOff: 3,             // por debajo se considera parado
  brakeAt: 36,            // velocidad a la que empieza la peonza final
  spinPerUnit: 0.15,      // peonza final: giro por unidad recorrida
  rollResist: 0.05,       // freno al rodar en rampa
  flatResist: 0.12,       // freno en llano
  sandResist: 1.6,        // sobre arena frena este tanto más
  wedgeTime: 1,           // encajado este tiempo sin salir del hueco: se queda quieto
  wedgeRoom: 4,           // tamaño del hueco
  grainPush: 0.7,         // empujón de cada grano que golpea al melón
  padBounce: 0.85,        // colchoneta: parte del golpe que devuelve
  padStop: 30,            // golpes más flojos que esto ya no rebotan en ella
  beltSpeed: 18,          // cinta transportadora: unidades por segundo
  beltGrip: 90,           // lo que tarda el melón en coger su velocidad
  fanLift: 360,           // ventilador hacia arriba: empuje junto a las aspas (gravedad 180)
  fanPush: 130,           // ventilador de lado o hacia abajo
  fanDrag: 2.5,           // el aire frena las sacudidas
  waterPush: 0.2,         // empujón de cada gota que cae sobre el melón
  buoyancy: 1.7,          // flotación: >1 flota; cuanto más, más asoma
  waterDrag: 3,           // el agua frena
  steamLift: 1.4,         // fuerza del vapor: >1 levanta el melón
  steamFull: 14,          // celdas de vapor debajo para el empuje completo
  brush: 3,               // radio del dedo
  rampDeg: 18,
  rampRun: 68,            // ancho horizontal de la rampa
};
if (typeof module !== 'undefined') module.exports = CONFIG;
