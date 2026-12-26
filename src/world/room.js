// La sala es una lista de segmentos. La normal apunta hacia el aire.
function segment(x0, y0, x1, y1) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const tx = (x1 - x0) / len, ty = (y1 - y0) / len;
  return { x0, y0, x1, y1, len, tx, ty, nx: ty, ny: -tx };
}

// Suelo, techo, dos paredes y una rampa que baja desde la pared izquierda.
function buildRoom(cfg) {
  const { width: W, floor: F, wall: w, rampDeg, rampRun } = cfg;
  const top = F - Math.tan(rampDeg * Math.PI / 180) * rampRun;
  const segments = [
    segment(w, F, W - w, F),     // suelo
    segment(w, 0, w, F),         // pared izquierda
    segment(W - w, F, W - w, 0), // pared derecha
    segment(W - w, 0, w, 0),     // techo
  ];
  if (rampDeg > 0) segments.push(segment(w, top, w + rampRun, F));
  return { segments, rampTop: top };
}
if (typeof module !== 'undefined') module.exports = { segment, buildRoom };
