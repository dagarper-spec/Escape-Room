// Solo dibuja: lee el estado y no lo modifica.
const SCALE = 6;

// El melón se calcula píxel a píxel en cada fotograma: así gira sin dientes
// de sierra y la luz del sol se queda quieta aunque él ruede.
const MELON_PX = 3;                      // píxeles por unidad (3 veces más fino que el terreno)
const SUN = [0.55, -0.62, 0.56];         // de dónde viene la luz: arriba a la derecha
const DITHER = [0, 0.5, 0.75, 0.25];     // trama 2×2 para degradar como en pixel art

function makeSprites(a, b) {
  const n = Math.ceil(a * 2 * MELON_PX) + 2;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d');
  return { a, b, n, cv, g, img: g.createImageData(n, n), key: '' };
}

// Color de la piel. Todo se repite 9 veces alrededor, como exige la rodadura de frente.
function skin(u, around) {
  const k = around * 9;
  if (u > 0.985 || (u > 0.965 && Math.cos(k) > 0.3)) return [122, 84, 38];  // rabito en estrella
  if (u > 0.965) return [160, 160, 66];
  if (u < -0.975) return [92, 80, 40];                                       // la otra punta
  const wave = Math.sin(k + Math.sin(u * 14) * 0.7 + Math.sin(u * 37 + Math.cos(k)) * 0.35);
  const speck = Math.sin(u * 61 + Math.sin(k) * 3) * Math.sin(u * 23 - Math.cos(k * 2) * 4);
  if (wave > 0.62) return speck > 0.55 ? [30, 92, 44] : [18, 68, 36];        // raya oscura
  if (wave > 0.4) return speck > 0 ? [18, 68, 36] : [46, 122, 50];           // borde dentado
  return speck > 0.5 ? [132, 190, 72] : speck < -0.55 ? [62, 138, 52] : [92, 164, 60];
}

// yaw: giro hacia el espectador; roll: inclinación en la pantalla.
function paintMelon(sp, yaw, roll) {
  const key = yaw.toFixed(3) + ' ' + roll.toFixed(3);
  if (key === sp.key) return;
  sp.key = key;
  const { a, b, n } = sp, d = sp.img.data;
  const c = Math.cos(yaw), s = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll);
  const A = s * s / (a * a) + c * c / (b * b);
  for (let py = 0; py < n; py++) for (let px = 0; px < n; px++) {
    const i = (py * n + px) * 4;
    const dx = (px + 0.5 - n / 2) / MELON_PX, dy = (py + 0.5 - n / 2) / MELON_PX;
    const X = dx * cr + dy * sr, Y = -dx * sr + dy * cr;
    // corte del rayo de visión con el elipsoide girado; z apunta al espectador
    const B = 2 * X * c * s * (1 / (b * b) - 1 / (a * a));
    const C = X * X * (c * c / (a * a) + s * s / (b * b)) + Y * Y / (b * b) - 1;
    const disc = B * B - 4 * A * C;
    if (disc < 0) { d[i + 3] = 0; continue; }
    const Z = (-B + Math.sqrt(disc)) / (2 * A);
    const lx = c * X - s * Z, lz = s * X + c * Z; // punto sobre la piel del melón
    const color = skin(lx / a, Math.atan2(Y, lz));
    // normal de la piel, devuelta a la pantalla para iluminarla
    const ux = lx / (a * a), uy = Y / (b * b), uz = lz / (b * b);
    const vx = c * ux + s * uz, vz = -s * ux + c * uz;
    const wx = vx * cr - uy * sr, wy = vx * sr + uy * cr, len = Math.hypot(wx, wy, vz);
    const facing = (wx * SUN[0] + wy * SUN[1] + vz * SUN[2]) / len;
    const step = Math.floor(Math.max(0, facing) * 5 + DITHER[(py & 1) * 2 + (px & 1)]) / 5;
    const light = 0.42 + step * 0.78;
    const shine = facing > 0.965 ? 90 : facing > 0.93 && (px + py) & 1 ? 55 : 0;
    const rim = vz / len < 0.45 && wx > 0 && wy > -0.2 * len ? 40 : 0; // reflejo cálido del atardecer
    d[i] = color[0] * light * 1.05 + shine + rim;
    d[i + 1] = color[1] * light + shine + rim * 0.45;
    d[i + 2] = color[2] * light * (step < 0.3 ? 1.35 : 0.9) + shine * 0.7; // sombra algo azulada
    d[i + 3] = 255;
  }
  // contorno oscuro para que destaque sobre cualquier fondo
  for (let py = 0; py < n; py++) for (let px = 0; px < n; px++) {
    const i = (py * n + px) * 4;
    if (!d[i + 3]) continue;
    if (!d[i - 1] || !d[i + 7] || !d[i - n * 4 + 3] || !d[i + n * 4 + 3]) {
      d[i] *= 0.4; d[i + 1] *= 0.4; d[i + 2] *= 0.45;
    }
  }
  sp.g.putImageData(sp.img, 0, 0);
}

// El huerto al atardecer y la tierra se dibujan una vez y se reutilizan.
let scenery, sceneryKey = '';
function drawScenery(ctx, room, cfg) {
  const { width: W, height: H, floor: F, wall: w } = cfg;
  const key = `${cfg.rampDeg} ${room.rampTop}`;
  if (key !== sceneryKey) {
    sceneryKey = key;
    scenery = document.createElement('canvas');
    scenery.width = W * 2; scenery.height = H * 2;
    const g = scenery.getContext('2d');
    g.scale(2, 2);
    paintOrchard(g, cfg);
    paintSoil(g, room, cfg);
  }
  ctx.drawImage(scenery, 0, 0, W, H);
}

// Azar fijo: el paisaje sale igual cada vez.
const noise = n => { const v = Math.sin(n * 91.7) * 4375.5; return v - Math.floor(v); };

function paintOrchard(g, cfg) {
  const { width: W, floor: F } = cfg;
  const box = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  // cielo en franjas
  ['#1d1b3a', '#2a2148', '#3d2752', '#572e58', '#733858', '#8f4553', '#a8574f', '#bd6d4d']
    .forEach((color, i) => box(color, 0, i * 9.5, W, 10));
  // sol poniéndose y nubes
  for (const [r, color] of [[15, 'rgba(255,170,90,.14)'], [11, 'rgba(255,180,90,.22)'], [7.5, '#f2a65a']]) {
    for (let y = -r; y <= r; y += 0.5) {
      const half = Math.round(Math.sqrt(r * r - y * y) * 2) / 2;
      box(color, 108 - half, 58 + y, half * 2, 0.5);
    }
  }
  for (const [x, y, len] of [[18, 22, 26], [62, 34, 18], [96, 14, 22], [40, 50, 14]]) {
    box('rgba(255,160,120,.16)', x, y, len, 1.5);
    box('rgba(255,160,120,.16)', x + 4, y - 1.5, len * 0.55, 1.5);
  }
  // colinas
  const hill = (color, base, amp, freq, shift) => {
    for (let x = 0; x < W; x++) {
      const y = Math.round(base + Math.sin(x * freq + shift) * amp + Math.sin(x * freq * 2.7) * amp * 0.3);
      box(color, x, y, 1, F - y);
    }
  };
  hill('#5b3550', 68, 5, 0.055, 1);
  // árboles frutales
  for (const [x, y, r] of [[16, 70, 8], [34, 74, 6], [78, 72, 7], [126, 70, 9]]) {
    box('#2e1f30', x - 1, y, 2, 12);
    for (let dy = -r; dy <= r; dy++) {
      const half = Math.round(Math.sqrt(r * r - dy * dy) * 1.2 + noise(x + dy) * 2);
      box('#33263a', x - half, y - 4 + dy * 0.8, half * 2, 1);
    }
    for (let i = 0; i < 6; i++) box('#8a4a45', x - r + noise(x + i) * r * 2, y - 8 + noise(y + i) * 8, 1, 1);
  }
  hill('#3b2a3b', 80, 2.5, 0.09, 4);
  // valla y surcos
  for (let x = 6; x < W - 4; x += 9) box('#4d3238', x, 77 + noise(x), 1.5, 9);
  box('#4d3238', 4, 79.5, W - 8, 1); box('#4d3238', 4, 83, W - 8, 1);
  box('#2f2630', 0, 85, W, F - 85);
  for (let x = 5; x < W - 4; x += 4) {
    const h = 1.5 + noise(x) * 2.5;
    box('#33402f', x, F - h, 2, h); box('#3f4c33', x + 0.5, F - h - 1, 1, 1);
  }
}

// Suelo, paredes y rampa de tierra con hierba encima.
function paintSoil(g, room, cfg) {
  const { width: W, height: H, floor: F, wall: w } = cfg;
  const slope = (F - room.rampTop) / cfg.rampRun;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const cx = x + 0.5, cy = y + 0.5;
    const ramp = cfg.rampDeg > 0 && cx < w + cfg.rampRun && cy > room.rampTop + (cx - w) * slope;
    if (!(cy > F || cx < w || cx > W - w || ramp)) continue;
    const grain = noise(x * 13 + y * 71);
    g.fillStyle = grain > 0.93 ? '#8d6a55' : grain > 0.55 ? '#5d4037' : grain > 0.2 ? '#533830' : '#482f2b';
    g.fillRect(x, y, 1, 1);
    const top = y === F || (ramp && cy - 1.5 <= room.rampTop + (cx - w) * slope);
    if (top && x >= w && x < W - w) {
      g.fillStyle = grain > 0.5 ? '#6b8f3a' : '#557a33'; g.fillRect(x, y, 1, 1.5);
    }
  }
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

// Sombra bajo el melón cuando está apoyado.
function drawShadow(ctx, melon) {
  for (let i = 0; i < melon.count; i++) {
    const k = melon.contacts[i];
    if (k.ny >= -0.5) continue;
    ctx.fillStyle = 'rgba(12,8,20,.35)';
    ctx.beginPath(); ctx.ellipse(melon.x + 0.5 - 1, melon.y + k.ry, melon.b * 1.1, 0.9, 0, 0, Math.PI * 2); ctx.fill();
    return;
  }
}

function drawScene(ctx, room, melon, sprites, cfg, sand) {
  const { width: W, height: H, floor: F, wall: w } = cfg;
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.imageSmoothingEnabled = false;
  drawScenery(ctx, room, cfg);
  drawStrokes(ctx, room.strokes);
  if (room.exit) drawExit(ctx, room.exit);
  drawSand(ctx, sand);
  drawShadow(ctx, melon);
  paintMelon(sprites, melon.yaw, melon.angle + melon.face);
  const size = sprites.n / MELON_PX, snap = v => Math.round(v * MELON_PX) / MELON_PX;
  ctx.drawImage(sprites.cv, snap(melon.x - size / 2), snap(melon.y - size / 2), size, size);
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
}
