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

// La arena se pinta en una imagen pequeña reutilizada y se amplía sin suavizar.
const SAND_COLORS = [null, [222, 184, 90], [234, 197, 96], [246, 214, 128], [56, 150, 235], [139, 92, 50]];
const STEAM_COLOR = [205, 215, 230];
const WOOD_DARK = [112, 72, 38], EMBERS = [[214, 74, 24], [245, 128, 32]], FLAMES = [[255, 150, 40], [255, 214, 90]];
let sandCanvas, sandCtx, sandImage;
function drawSand(ctx, sand) {
  if (!sandCanvas) {
    sandCanvas = document.createElement('canvas');
    sandCanvas.width = sand.W; sandCanvas.height = sand.H;
    sandCtx = sandCanvas.getContext('2d');
    sandImage = sandCtx.createImageData(sand.W, sand.H);
  }
  const d = sandImage.data;
  // el vapor es translúcido
  for (let i = 0; i < sand.cells.length; i++) {
    const v = sand.cells[i], p = i * 4;
    let c = SAND_COLORS[v];
    if (v === 5 && ((i / sand.W | 0) % 3 === 0)) c = WOOD_DARK; // vetas
    else if (v === 8) c = STEAM_COLOR;
    else if (v > 5) c = (v === 6 ? EMBERS : FLAMES)[Math.random() * 2 | 0]; // parpadeo
    if (c) { d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2]; }
    d[p + 3] = c ? (v === 8 ? 150 : 255) : 0;
  }
  sandCtx.putImageData(sandImage, 0, 0);
  ctx.drawImage(sandCanvas, 0, 0);
}

function drawStrokes(ctx, strokes) {
  if (!strokes) return;
  ctx.strokeStyle = '#64748b'; ctx.lineCap = 'round';
  for (const g of strokes) {
    ctx.lineWidth = g.r * 2;
    ctx.beginPath(); ctx.moveTo(g.x0, g.y0); ctx.lineTo(g.x1, g.y1); ctx.stroke();
  }
}

// La salida: un aro que late.
function drawExit(ctx, exit) {
  const beat = Math.sin(Date.now() / 250);
  ctx.lineWidth = 1.2; ctx.strokeStyle = '#facc15'; ctx.fillStyle = 'rgba(250,204,21,.18)';
  ctx.beginPath(); ctx.arc(exit.x, exit.y, 7 + beat * 0.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

function drawScene(ctx, room, melon, sprites, cfg, sand) {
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
  drawStrokes(ctx, room.strokes);
  if (room.exit) drawExit(ctx, room.exit);
  drawSand(ctx, sand);
  const turn = melon.yaw / (Math.PI * 2);
  const sprite = sprites[Math.round((turn - Math.floor(turn)) * FRAMES) % FRAMES];
  ctx.save();
  ctx.translate(melon.x, melon.y);
  ctx.rotate(melon.angle + melon.face);
  ctx.drawImage(sprite, -melon.a, -melon.b, melon.a * 2, melon.b * 2);
  ctx.restore();
  // lo sumergido se ve a través del agua
  if (melon.wet > 0.05) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(melon.x, melon.y, Math.hypot(melon.a * Math.cos(melon.yaw), melon.b * Math.sin(melon.yaw)), melon.b, melon.angle, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(56,150,235,.45)';
    ctx.fillRect(0, melon.surface, cfg.width, cfg.height);
    ctx.restore();
  }
  // brillo fijo, siempre arriba a la izquierda
  ctx.fillStyle = 'rgba(187,247,208,.55)';
  ctx.fillRect(melon.x - 3.5, melon.y - melon.b * 0.65, 2.5, 1);
  ctx.fillRect(melon.x - 4, melon.y - melon.b * 0.65 + 1, 1.5, 1);
}
