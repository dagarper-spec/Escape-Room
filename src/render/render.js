// Solo dibuja: lee el estado y no lo modifica.
const SCALE = 6;

const FRAMES = 32;

// Fotogramas del giro sobre el eje largo, generados una vez por forma.
function makeSprites(a, b) {
  return Array.from({ length: FRAMES }, (_, i) => makeSprite(a, b, i / FRAMES * Math.PI * 2));
}

// Sprite pixel art del melón visto con un giro 'phase' sobre su eje largo.
function makeSprite(a, b, phase) {
  const px = 3; // píxeles de sprite por unidad de mundo
  const w = Math.ceil(a * 2 * px), h = Math.ceil(b * 2 * px);
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + 0.5) / w * 2 - 1, v = (y + 0.5) / h * 2 - 1, q = u * u + v * v;
    if (q > 1) continue;
    const band = v / Math.sqrt(Math.max(0.05, 1 - u * u));
    const lat = Math.asin(Math.max(-1, Math.min(1, band))) - phase; // posición en la piel
    const stripe = Math.sin(lat * 6 + Math.sin(u * 14) * 0.7) > 0.45;
    let color = stripe ? '#14532d' : '#22a04a';
    // mancha amarilla (donde apoyó en el huerto): deja ver el giro
    if (Math.cos(lat - 2) > 0.8 && Math.abs(u + 0.05) < 0.4) color = '#d9c55a';
    if (q > 0.84) color = '#0b3a1e';
    else if ((u + 0.35) ** 2 + (v + 0.45) ** 2 < 0.07) color = stripe ? '#3f8f52' : '#86efac';
    if (u > 0.9 && Math.abs(v) < 0.18) color = '#c9a227'; // rabito: se ve qué punta es
    g.fillStyle = color; g.fillRect(x, y, 1, 1);
  }
  return cv;
}

// Peonza y girando: elipsoide visto desde 32 ángulos, calculado píxel a píxel una sola vez.
// Sin 'lit' no lleva brillo: así puede rodar sin que la luz gire con él.
function makeSpinSprites(a, b, lit = true) {
  return Array.from({ length: FRAMES }, (_, i) => makeSpinSprite(a, b, i / FRAMES * Math.PI * 2, lit));
}

function makeSpinSprite(a, b, yaw, lit) {
  const px = 3, w = Math.ceil(a * 2 * px), h = Math.ceil(b * 2 * px);
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d'), c = Math.cos(yaw), s = Math.sin(yaw);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = ((x + 0.5) / w * 2 - 1) * a, Y = ((y + 0.5) / h * 2 - 1) * b;
    // corte del rayo de visión con el elipsoide girado; z apunta al espectador
    const A = s * s / (a * a) + c * c / (b * b);
    const B = 2 * X * c * s * (1 / (b * b) - 1 / (a * a));
    const C = X * X * (c * c / (a * a) + s * s / (b * b)) + Y * Y / (b * b) - 1;
    const disc = B * B - 4 * A * C;
    if (disc < 0) continue;
    const Z = (-B + Math.sqrt(disc)) / (2 * A);
    const lx = c * X - s * Z, lz = s * X + c * Z; // punto sobre la piel del melón
    const u = lx / a, around = Math.atan2(Y, lz);
    const stripe = Math.sin(around * 9 + Math.sin(u * 14) * 0.7) > 0.45;
    // luz desde arriba a la izquierda
    const gx = lx / (a * a), gz = lz / (b * b);
    const n = [c * gx + s * gz, Y / (b * b), -s * gx + c * gz];
    const light = (-0.4 * n[0] - 0.55 * n[1] + 0.73 * n[2]) / Math.hypot(...n);
    let color = stripe ? '#14532d' : '#22a04a';
    if (lit && light > 0.93) color = stripe ? '#3f8f52' : '#86efac';
    else if (lit && light < 0.3) color = stripe ? '#0b3a1e' : '#177a38';
    // mancha del huerto: al rodar de frente deja ver el giro
    if (!lit && u > 0.15 && u < 0.7 && Math.abs(around - 2.4) < 0.45) color = '#d9c55a';
    if (u > 0.9) color = u > 0.975 ? '#6b4a12' : '#e3b93a'; // rabito
    else if (u < -0.975) color = '#3b3a1a';                 // la otra punta
    g.fillStyle = color; g.fillRect(x, y, 1, 1);
  }
  return cv;
}

function drawScene(ctx, room, melon, sprites, cfg) {
  const { width: W, height: H, floor: F, wall: w } = cfg;
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#111a2e'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, F, W, H - F);
  ctx.fillRect(0, 0, w, F);
  ctx.fillRect(W - w, 0, w, F);
  if (cfg.rampDeg > 0) {
    ctx.beginPath();
    ctx.moveTo(w, room.rampTop); ctx.lineTo(w + cfg.rampRun, F); ctx.lineTo(w, F);
    ctx.fill();
  }
  const turn = (melon.spin ? melon.yaw : melon.roll) / (Math.PI * 2);
  const sprite = sprites[Math.round((turn - Math.floor(turn)) * FRAMES) % FRAMES];
  ctx.save();
  ctx.translate(melon.x, melon.y);
  ctx.rotate(melon.angle + melon.face);
  ctx.drawImage(sprite, -melon.a, -melon.b, melon.a * 2, melon.b * 2);
  ctx.restore();
  if (melon.wheel) { // brillo fijo, siempre arriba a la izquierda
    ctx.fillStyle = 'rgba(187,247,208,.55)';
    ctx.fillRect(melon.x - 3.5, melon.y - melon.b * 0.65, 2.5, 1);
    ctx.fillRect(melon.x - 4, melon.y - melon.b * 0.65 + 1, 1.5, 1);
  }
}
