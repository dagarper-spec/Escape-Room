// Solo dibuja: lee el estado y no lo modifica.
const SCALE = 6;

// Sprite pixel art del melón, generado una vez con la proporción actual.
function makeSprite(a, b) {
  const px = 3; // píxeles de sprite por unidad de mundo
  const w = Math.ceil(a * 2 * px), h = Math.ceil(b * 2 * px);
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + 0.5) / w * 2 - 1, v = (y + 0.5) / h * 2 - 1, q = u * u + v * v;
    if (q > 1) continue;
    const band = v / Math.sqrt(Math.max(0.05, 1 - u * u));
    const stripe = Math.sin(band * 9 + Math.sin(u * 14) * 0.7) > 0.45;
    let color = stripe ? '#14532d' : '#22a04a';
    if (q > 0.84) color = '#0b3a1e';
    else if ((u + 0.35) ** 2 + (v + 0.45) ** 2 < 0.07) color = stripe ? '#3f8f52' : '#86efac';
    if (u > 0.9 && Math.abs(v) < 0.18) color = '#c9a227'; // rabito: se ve qué punta es
    g.fillStyle = color; g.fillRect(x, y, 1, 1);
  }
  return cv;
}

function drawScene(ctx, room, melon, sprite, cfg) {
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
  ctx.save();
  ctx.translate(melon.x, melon.y);
  ctx.rotate(melon.angle);
  ctx.drawImage(sprite, -melon.a, -melon.b, melon.a * 2, melon.b * 2);
  ctx.restore();
}
