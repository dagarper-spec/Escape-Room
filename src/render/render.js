// Solo dibuja: lee el estado y no lo modifica.
const SCALE = 6;

const FRAMES = 32;

// El melón visto desde 32 ángulos, calculado píxel a píxel una sola vez.
function makeSprites(a, b) {
  return Array.from({ length: FRAMES }, (_, i) => makeSprite(a, b, i / FRAMES * Math.PI * 2));
}

function makeSprite(a, b, yaw) {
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
    let color = stripe ? '#14532d' : '#22a04a';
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
  const turn = melon.yaw / (Math.PI * 2);
  const sprite = sprites[Math.round((turn - Math.floor(turn)) * FRAMES) % FRAMES];
  ctx.save();
  ctx.translate(melon.x, melon.y);
  ctx.rotate(melon.angle + melon.face);
  ctx.drawImage(sprite, -melon.a, -melon.b, melon.a * 2, melon.b * 2);
  ctx.restore();
  // brillo fijo, siempre arriba a la izquierda
  ctx.fillStyle = 'rgba(187,247,208,.55)';
  ctx.fillRect(melon.x - 3.5, melon.y - melon.b * 0.65, 2.5, 1);
  ctx.fillRect(melon.x - 4, melon.y - melon.b * 0.65 + 1, 1.5, 1);
}
