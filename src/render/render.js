// Solo dibuja: lee el estado y no lo modifica.
const SCALE = 6;

// El melón se calcula punto a punto en cada fotograma: así gira sin dientes
// de sierra y la luz del sol se queda quieta aunque él ruede.
const MELON_PX = SCALE;                  // un punto por píxel del lienzo: líneas suaves
const SUN = [0.55, -0.62, 0.56];         // de dónde viene la luz: arriba a la derecha
const smooth = (lo, hi, v) => { const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo))); return t * t * (3 - 2 * t); };
const blend = (from, to, t) => [0, 1, 2].map(i => from[i] + (to[i] - from[i]) * t);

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
  const wave = Math.sin(k + Math.sin(u * 14) * 0.55 + Math.sin(u * 31 + Math.cos(k)) * 0.2);
  let color = blend([150, 204, 108], [70, 142, 84], smooth(0.22, 0.46, wave));   // raya
  color = blend(color, [52, 116, 78], smooth(0.66, 0.92, wave));                // su centro
  color = blend(color, [128, 160, 104], smooth(0.955, 0.985, -u));               // la otra punta
  return blend(color, [166, 126, 96], smooth(0.962, 0.978, u + 0.008 * Math.cos(k))); // rabito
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
    // borde: distancia a la silueta (una elipse de semiejes e, b) para suavizarlo
    const e2 = A / (A * (c * c / (a * a) + s * s / (b * b)) - (c * s * (1 / (b * b) - 1 / (a * a))) ** 2);
    const inside = (1 - X * X / e2 - Y * Y / (b * b)) / (2 * Math.hypot(X / e2, Y / (b * b)) || 1e-6);
    const cover = Math.min(1, inside * MELON_PX + 0.5);
    if (cover <= 0) { d[i + 3] = 0; continue; }
    const Z = (-B + Math.sqrt(Math.max(0, B * B - 4 * A * C))) / (2 * A);
    const lx = c * X - s * Z, lz = s * X + c * Z; // punto sobre la piel del melón
    const color = skin(lx / a, Math.atan2(Y, lz));
    // normal de la piel, devuelta a la pantalla para iluminarla
    const ux = lx / (a * a), uy = Y / (b * b), uz = lz / (b * b);
    const vx = c * ux + s * uz, vz = -s * ux + c * uz;
    const wx = vx * cr - uy * sr, wy = vx * sr + uy * cr, len = Math.hypot(wx, wy, vz);
    const facing = Math.max(0, (wx * SUN[0] + wy * SUN[1] + vz * SUN[2]) / len);
    // volumen: del lado en sombra (lavanda, como los montes) al brillo cálido
    let out = blend([color[0] * 0.52, color[1] * 0.58, color[2] * 0.7], [color[0] * 1.08, color[1] * 1.07, color[2]], smooth(0, 0.85, facing));
    out = blend(out, [244, 246, 214], 0.55 * smooth(0.82, 1, facing));
    if (wx > 0) out = blend(out, [246, 196, 164], 0.3 * smooth(0.55, 0.1, vz / len)); // reflejo del cielo
    out = blend(out, [46, 70, 78], 0.55 * smooth(0.75, 0.1, inside));                  // contorno fino y suave
    d[i] = out[0]; d[i + 1] = out[1]; d[i + 2] = out[2]; d[i + 3] = 255 * cover;
  }
  sp.g.putImageData(sp.img, 0, 0);
}

// Paredes y rampa (el suelo y el cielo van en el fondo) se dibujan una vez y se reutilizan.
let scenery, sceneryKey = '';
function drawScenery(ctx, room, cfg) {
  const { width: W, height: H, floor: F, wall: w } = cfg;
  const key = `${cfg.rampDeg} ${room.rampTop} ${w}`;
  if (key !== sceneryKey) {
    sceneryKey = key;
    scenery = document.createElement('canvas');
    scenery.width = W * SCALE; scenery.height = H * SCALE;
    const g = scenery.getContext('2d');
    g.scale(SCALE, SCALE);
    paintSoil(g, room, cfg);
  }
  ctx.drawImage(scenery, 0, 0, W, H);
}

// Azar fijo: el paisaje sale igual cada vez.
const noise = n => { const v = Math.sin(n * 91.7) * 4375.5; return v - Math.floor(v); };

// Los colores de un día: cuatro momentos de dos habitaciones cada uno. Colores planos.
const mood = (top, bottom, sun, disc, far, near, edge, earth, extra) =>
  ({ top, bottom, sun, disc, far, near, edge, earth, cloud: 'rgba(255,244,230,.55)', stars: false, ...extra });
const DAY = [
  mood('#f6b8a2', '#fbe3c3', [28, 58, 11], '#fff4dc', '#dd9a98', '#a96b8d', '#f2d3bd', '#8a5f78'),
  mood('#f3a99f', '#ffd9b0', [36, 40, 11], '#fff6e0', '#d88f94', '#9d648a', '#f4d8bf', '#835a75'),
  mood('#9fd3d6', '#eef4df', [52, 26, 10], '#fffbe8', '#a9cfc4', '#6a9aa6', '#f4ecd0', '#8a7682', { cloud: 'rgba(255,255,255,.85)' }),
  mood('#90c6da', '#e4f0e4', [74, 18, 10], '#fffdf0', '#9ec6c4', '#618fa2', '#f1ead2', '#837084', { cloud: 'rgba(255,255,255,.85)' }),
  mood('#d9769a', '#f9b982', [96, 36, 11], '#ffe0a3', '#b5668c', '#7d4a7c', '#f0bfa6', '#5f3f66', { cloud: 'rgba(255,215,190,.45)' }),
  mood('#9c5d93', '#f29c7c', [112, 56, 13], '#ffc48a', '#8a4f83', '#5b386b', '#d99a98', '#47305a', { cloud: 'rgba(255,170,160,.35)' }),
  mood('#2b2f63', '#5a5590', [98, 28, 9], '#eef0ff', '#45427a', '#302f5e', '#8d8ac0', '#232244', { cloud: 'rgba(190,200,255,.16)', stars: true }),
  mood('#1c1f48', '#3f3d74', [60, 18, 9], '#f6f7ff', '#333162', '#232248', '#7370a8', '#19182f', { cloud: 'rgba(190,200,255,.12)', stars: true }),
];
const MOMENTS = ['Amanecer', 'Mediodía', 'Atardecer', 'Noche'];
// fuera de la historia: amanecer con el sol a la derecha
const DAWN = { ...DAY[0], sun: [108, 38, 11] };

const disc = (g, x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
const poly = (g, color, pts) => {
  g.fillStyle = color; g.beginPath();
  pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
  g.closePath(); g.fill();
};

function paintSky(g, wide, pal) {
  const gradient = g.createLinearGradient(0, 0, 0, 90);
  gradient.addColorStop(0, pal.top); gradient.addColorStop(1, pal.bottom);
  g.fillStyle = gradient; g.fillRect(0, 0, wide, 100);
  if (pal.stars) {
    for (let i = 0; i < 34; i++) disc(g, noise(i * 7) * wide, noise(i * 13 + 1) * 56, 0.25 + noise(i * 3) * 0.25, 'rgba(255,255,255,.65)');
  }
}

// El sol va aparte del cielo guardado para poder moverlo de una hora a otra.
function drawSun(g, color, [x, y, r], alpha) {
  g.save();
  g.globalAlpha = alpha * 0.22; disc(g, x, y, r * 1.45, color);
  g.globalAlpha = alpha; disc(g, x, y, r, color);
  g.restore();
}
// Dónde está el sol entre dos horas (mix de 0 a 1).
const sunBetween = (a, b, mix) => DAY[a].sun.map((v, i) => v + (DAY[b].sun[i] - v) * mix);

// Nubes: barras redondeadas que cruzan el cielo despacio, cada una a su paso.
function drawClouds(ctx, color, wide) {
  const t = performance.now() / 1000;
  ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineWidth = 2.4;
  [[18, 20, 22, 1.4], [62, 34, 14, 0.9], [96, 12, 18, 1.1], [40, 48, 11, 0.7]].forEach(([x, y, len, speed]) => {
    const cx = (x + t * speed + len + 4) % (wide + len + 8) - len - 4;
    ctx.beginPath(); ctx.moveTo(cx, y); ctx.lineTo(cx + len, y); ctx.moveTo(cx + len * 0.25, y - 2); ctx.lineTo(cx + len * 0.7, y - 2); ctx.stroke();
  });
}

// Montes lejanos, o los cipreses con su loma.
function paintHills(g, cfg, pal, part) {
  const { width: W, floor: F } = cfg;
  if (part === 'far') {
    poly(g, pal.far, [[0, 68], [22, 46], [40, 66], [64, 42], [92, 70], [112, 54], [140, 68], [140, F], [0, F]]);
    return;
  }
  for (const [x, h] of [[9, 24], [15, 16], [52, 20], [88, 15], [120, 27], [128, 17]]) {
    g.fillStyle = pal.near;
    g.fillRect(x - 0.3, 80 - h * 0.3, 0.6, h * 0.3 + 2);
    g.beginPath(); g.ellipse(x, 82 - h * 0.62, h * 0.17, h * 0.4, 0, 0, Math.PI * 2); g.fill();
  }
  poly(g, pal.near, [[0, 82], [30, 79], [70, 83], [108, 80], [140, 82], [140, F], [0, F]]);
}

// Fondo en capas. "walk" es lo que lleva andado el melón: cuanto más cerca está una
// capa, más se desplaza en sentido contrario. Cielo y suelo no se mueven.
// "hour" es la habitación dentro del día (0-7) o null fuera de la historia.
const PARALLAX = { far: 0.05, trees: 0.16 };
const hours = new Map();
function drawBackdrop(ctx, cfg, walk, hour = null, alpha = 1, sun = null) {
  const { width: W, height: H, floor: F } = cfg;
  const pal = hour === null ? DAWN : DAY[hour];
  let layers = hours.get(hour);
  if (!layers) {
    const layer = paint => {
      const cv = document.createElement('canvas');
      cv.width = W * SCALE; cv.height = H * SCALE;
      const g = cv.getContext('2d');
      g.scale(SCALE, SCALE); paint(g);
      return cv;
    };
    layers = [layer(g => paintSky(g, W, pal)), layer(g => paintHills(g, cfg, pal, 'far')), layer(g => paintHills(g, cfg, pal, 'trees'))];
    if (hours.size > 2) hours.delete(hours.keys().next().value); // poca memoria en el móvil
    hours.set(hour, layers);
  }
  const [sky, far, trees] = layers;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = alpha;
  ctx.drawImage(sky, 0, 0, W, H);
  drawSun(ctx, pal.disc, sun || pal.sun, alpha);
  drawClouds(ctx, pal.cloud, W);
  // las capas que se mueven se repiten en espejo para que no se note la unión
  for (const [image, speed] of [[far, PARALLAX.far], [trees, PARALLAX.trees]]) {
    const shift = walk * speed;
    for (let i = Math.floor(shift / W); i * W - shift < W; i++) {
      ctx.save();
      ctx.translate(i * W - shift, 0);
      if (i & 1) { ctx.translate(W, 0); ctx.scale(-1, 1); }
      ctx.drawImage(image, 0, 0, W, H);
      ctx.restore();
    }
  }
  ctx.fillStyle = pal.earth; ctx.fillRect(0, F, W, H - F);
  ctx.fillStyle = pal.edge; ctx.fillRect(0, F, W, 1.4);
  // de noche, luciérnagas
  if (pal.stars) {
    const t = performance.now() / 1000;
    for (let i = 0; i < 9; i++) {
      const x = (noise(i * 5) * W + Math.sin(t * 0.4 + i) * 7 + W) % W, y = 64 + noise(i * 11) * 22 + Math.sin(t * 0.7 + i * 2) * 3;
      ctx.globalAlpha = alpha * Math.max(0, Math.sin(t * 1.6 + i * 2.3));
      disc(ctx, x, y, 0.5, '#e7ff8a');
    }
  }
  ctx.restore();
}

// Pinchos: una fila de puntas que miran hacia arriba; en vertical, al lado según se trace.
function drawSpikes(ctx, spikes) {
  if (!spikes) return;
  for (const g of spikes) {
    const flip = g.tx < 0 ? -1 : 1; // en vertical manda el sentido del trazo
    const nx = g.ty * flip, ny = -g.tx * flip;
    const count = Math.max(1, Math.round(g.len / 3)), w = g.len / count;
    for (let i = 0; i < count; i++) {
      const x = g.x0 + g.tx * w * i, y = g.y0 + g.ty * w * i;
      const tip = [x + g.tx * w / 2 + nx * 3.4, y + g.ty * w / 2 + ny * 3.4];
      poly(ctx, '#e8806a', [[x, y], tip, [x + g.tx * w / 2, y + g.ty * w / 2]]);
      poly(ctx, '#b84a45', [[x + g.tx * w / 2, y + g.ty * w / 2], tip, [x + g.tx * w, y + g.ty * w]]);
    }
    ctx.strokeStyle = '#3d3a5c'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(g.x0, g.y0); ctx.lineTo(g.x1, g.y1); ctx.stroke();
  }
}

// Paredes y rampa de las salas de prueba, en plano.
function paintSoil(g, room, cfg) {
  const { width: W, height: H, floor: F, wall: w } = cfg;
  g.fillStyle = DAWN.earth;
  if (w) { g.fillRect(0, 0, w, H); g.fillRect(W - w, 0, w, H); }
  if (cfg.rampDeg > 0) {
    const low = room.rampTop + cfg.rampRun * (F - room.rampTop) / cfg.rampRun;
    poly(g, DAWN.earth, [[w, room.rampTop], [w + cfg.rampRun, low], [w, low]]);
    g.strokeStyle = DAWN.edge; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(w, room.rampTop + 0.7); g.lineTo(w + cfg.rampRun, low + 0.7); g.stroke();
  }
}

// Los materiales se pintan en una imagen reutilizada, con 2×2 píxeles por celda.
const CELL_PX = 2;
const SAND_TONES = [null, [232, 186, 116], [238, 194, 125], [244, 204, 138]];
const GRAIN = Float32Array.from({ length: 1024 }, (_, i) => noise(i + 7)); // azar fijo ya calculado
let cellCanvas, cellCtx, cellImage, glowCanvas, glowCtx, glowImage;

function makeLayer(w, h) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  return [cv, g, g.createImageData(w, h)];
}

function drawCells(ctx, sand, t, quiet) {
  const { W, H, cells } = sand;
  if (!cellCanvas) {
    [cellCanvas, cellCtx, cellImage] = makeLayer(W * CELL_PX, H * CELL_PX);
    [glowCanvas, glowCtx, glowImage] = makeLayer(W / 2, H / 2);
  }
  const d = cellImage.data, glow = glowImage.data, row = W * CELL_PX * 4;
  d.fill(0); glow.fill(0);
  let fire = false;
  const put = (o, r, g, b, a) => { d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = a; };
  for (let x = 0; x < W; x++) {
    let depth = 0; // cuánta agua hay encima
    for (let y = 0; y < H; y++) {
      const i = y * W + x, v = cells[i];
      depth = v === 4 ? depth + 1 : 0;
      if (!v) continue;
      const above = y ? cells[i - W] : 0;
      for (let q = 0; q < 4; q++) {
        const qx = q & 1, qy = q >> 1, o = (y * CELL_PX + qy) * row + (x * CELL_PX + qx) * 4;
        if (v <= 3) { // arena: tonos muy próximos y el borde alto iluminado
          const c = SAND_TONES[v], n = !above && !qy ? 16 : 0;
          put(o, c[0] + n, c[1] + n, c[2] + n, 255);
        } else if (v === 4) { // agua: plana, algo más oscura con la hondura
          const k = Math.min(1, depth / 24);
          if (!above && !qy && y) put(o, 222, 246, 246, 235); // la línea de la superficie
          else {
            const shine = Math.sin(x * 0.35 + t * 1.8) * Math.sin(y * 0.9 - t) > 0.93 && depth < 10 ? 28 : 0;
            put(o, 104 - 34 * k + shine, 184 - 56 * k + shine, 210 - 36 * k + shine, 200 + 30 * k);
          }
        } else if (v === 11) { // pólvora: gris oscuro con algún grano claro
          const s = GRAIN[(i * 4 + q) & 1023] > 0.8 ? 70 : !above && !qy ? 28 : 0;
          put(o, 72 + s, 66 + s, 84 + s, 255);
        } else if (v === 9) { // aceite: ámbar, con la línea de arriba dorada
          if (above !== 9 && above !== 10 && !qy && y) put(o, 255, 226, 140, 240);
          else {
            const shine = Math.sin(x * 0.28 - t * 1.2) * Math.sin(y * 0.8 + t) > 0.9 ? 24 : 0;
            put(o, 190 + shine, 142 + shine, 46, 232);
          }
        } else if (v === 10) { // aceite ardiendo: ámbar oscuro bajo lenguas de fuego
          const hot = GRAIN[(i * 4 + q) & 1023] + GRAIN[(x * 7 + (y >> 1) * 53 + (t * 10 | 0) * 31) & 1023];
          if (hot > 1.2) put(o, 255, 196, 66, 255); else if (hot > 0.6) put(o, 234, 98, 30, 255); else put(o, 122, 70, 30, 240);
        } else if (v === 5) { // madera: dos tonos en tablas
          let n = (y % 3 === 2 && qy) ? -22 : 0;
          if (above !== 5 && !qy) n += 40;
          if (cells[i + W] !== 5 && qy) n -= 30;
          put(o, 169 + n, 116 + n * 0.8, 79 + n * 0.6, 255);
        } else if (v === 6) { // brasa: carbón con vetas encendidas
          // manchas al azar que cambian varias veces por segundo
          const hot = GRAIN[(i * 4 + q) & 1023] * 0.7 + GRAIN[((x >> 1) * 7 + (y >> 1) * 53 + (t * 8 | 0) * 31) & 1023] * 1.3;
          if (hot > 1.4) put(o, 255, 190, 60, 255); else if (hot > 0.7) put(o, 214, 72, 24, 255); else put(o, 74, 34, 26, 255);
        } else if (v === 7) { // llama: parpadea del amarillo al rojo
          const n = Math.random();
          if (n > 0.2) put(o, 255, n > 0.75 ? 226 : n > 0.45 ? 150 : 84, n > 0.75 ? 120 : 36, 255);
        } else { // vapor: nube tenue
          const n = GRAIN[(i * 4 + q + (t * 6 | 0) * 13) & 1023];
          put(o, 214, 220, 236, n > 0.3 ? 70 + n * 90 : 30);
        }
      }
      if (v === 6 || v === 7 || v === 10) {
        fire = true;
        const g = ((y >> 1) * (W / 2) + (x >> 1)) * 4;
        glow[g] = 255; glow[g + 1] = 120; glow[g + 2] = 30; glow[g + 3] = Math.min(255, glow[g + 3] + 90);
        if (!quiet && Math.random() < 0.004) spark(x + 0.5, y, Math.random() * 8 - 4, -10 - Math.random() * 16, 0.5 + Math.random() * 0.7, 0);
      }
    }
  }
  cellCtx.putImageData(cellImage, 0, 0);
  ctx.drawImage(cellCanvas, 0, 0, W, H);
  if (fire) { // resplandor: la luz del fuego, ampliada y suavizada, se suma a la escena
    glowCtx.putImageData(glowImage, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.22;
    for (const grow of [2, 6, 12]) ctx.drawImage(glowCanvas, -grow, -grow * H / W, W + grow * 2, H + grow * 2 * H / W);
    ctx.restore();
  }
}

// Chispas y gotas: un depósito fijo de partículas que se reutilizan.
const PARTICLES = Array.from({ length: 120 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, water: 0 }));
let nextParticle = 0, lastTime = 0, lastWet = 0;
function spark(x, y, vx, vy, life, water) {
  const p = PARTICLES[nextParticle = (nextParticle + 1) % PARTICLES.length];
  p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = life; p.water = water;
}

function drawParticles(ctx, melon, t) {
  const dt = Math.min(0.05, t - lastTime);
  lastTime = t;
  // al entrar en el agua de golpe, salpica
  if (melon.wet - lastWet > 0.03 && melon.wet < 0.7) {
    for (let i = 0; i < 24; i++) {
      const side = Math.random() * 2 - 1;
      spark(melon.x + side * melon.a, melon.surface, side * 30, -20 - Math.random() * 45, 0.3 + Math.random() * 0.4, 1);
    }
  }
  lastWet = melon.wet;
  for (const p of PARTICLES) {
    if (p.life <= 0) continue;
    p.life -= dt; p.vy += (p.water ? 180 : -6) * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    ctx.fillStyle = p.water ? '#cdeaff' : p.life > 0.4 ? '#ffe08a' : '#ff7a2a';
    ctx.fillRect(p.x, p.y, p.water ? 1 : 0.6, p.water ? 1 : 0.6);
  }
}

// Tubo: barra redondeada con una línea de luz en la cara de arriba.
function drawStrokes(ctx, strokes) {
  if (!strokes) return;
  ctx.lineCap = 'round';
  const line = (g, color, width, side) => { // side: desplazamiento hacia la cara iluminada
    const up = g.tx >= 0 ? 1 : -1, ox = g.ty * up * side, oy = -g.tx * up * side;
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(g.x0 + ox, g.y0 + oy); ctx.lineTo(g.x1 + ox, g.y1 + oy); ctx.stroke();
  };
  for (const g of strokes) line(g, '#55527a', g.r * 2 + 0.3, 0);
  for (const g of strokes) line(g, '#c3bfdd', 0.8, 0.8);
}

// Roca: bloque plano con cara de arriba clara y costado en sombra. Se dibuja una vez.
const rockLayers = new Map();
function drawRocks(ctx, rocks, cfg) {
  if (!rocks || !rocks.length) return;
  const { width: W, height: H } = cfg, key = JSON.stringify(rocks), res = 3;
  let layer = rockLayers.get(key);
  if (!layer) {
    if (rockLayers.size > 8) rockLayers.clear();
    rockLayers.set(key, layer = document.createElement('canvas'));
    layer.width = W * res; layer.height = H * res;
    const g = layer.getContext('2d');
    g.scale(res, res);
    const inRock = (x, y) => rocks.some(r => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1);
    for (let py = 0; py < H * res; py++) for (let px = 0; px < W * res; px++) {
      const x = (px + 0.5) / res, y = (py + 0.5) / res;
      if (!inRock(x, y)) continue;
      g.fillStyle = !inRock(x, y - 2.2) ? '#f3e9de' : !inRock(x + 2.6, y) ? '#8f7f93' : '#cdbdb8';
      g.fillRect(px / res, py / res, 1 / res, 1 / res);
    }
  }
  ctx.drawImage(layer, 0, 0, W, H);
}

// Muro agrietado: ladrillo claro con grietas; roto, quedan cascotes en el suelo.
function drawCracks(ctx, cracks) {
  for (const c of cracks || []) {
    const { x0, y0, x1, full } = c, w = x1 - x0;
    ctx.fillStyle = '#b98d7c';
    if (c.broken) { for (let k = 0; k < 4; k++) ctx.fillRect(x0 - 2 + k * (w + 2) / 3, full - 1 - (k % 2) * 0.6, 1.8, 1.4); continue; }
    ctx.fillRect(x0, y0, w, full - y0);
    ctx.fillStyle = '#d9b7a4'; for (let y = y0; y < full; y += 4) ctx.fillRect(x0, y, w, 0.5);
    ctx.strokeStyle = '#4a3a4e'; ctx.lineWidth = 0.55; ctx.beginPath();
    for (let y = y0 + 2; y < full - 6; y += 13) {
      ctx.moveTo(x0 + w * 0.2, y); ctx.lineTo(x0 + w * 0.7, y + 3); ctx.lineTo(x0 + w * 0.35, y + 6); ctx.lineTo(x0 + w * 0.8, y + 9);
    }
    ctx.stroke();
  }
}

// Efectos de explosión. Piezas reservadas de antemano (pool): al detonar no se crea nada.
const FX = Array.from({ length: 260 }, () => ({ life: 0, max: 1, x: 0, y: 0, vx: 0, vy: 0, size: 1, kind: 0 }));
const SPARK = 0, FLAME = 1, SMOKE = 2, RUBBLE = 3;
let fxNext = 0, fxRoom = null, fxBoom = null, fxBroken = 0, fxLast = 0;

function spawn(kind, x, y, vx, vy, life, size) {
  const p = FX[fxNext]; fxNext = (fxNext + 1) % FX.length;
  p.kind = kind; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = p.max = life; p.size = size;
}

// Lanza n piezas en abanico, sobre todo hacia arriba.
function burst(kind, n, x, y, speed, life, size, spread = 2) {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * spread, v = speed * (0.3 + Math.random() * 0.7);
    spawn(kind, x + (Math.random() - 0.5) * spread * 3, y - Math.random() * 2, Math.cos(a) * v, Math.sin(a) * v,
      life * (0.5 + Math.random() * 0.5), size * (0.6 + Math.random() * 0.8));
  }
}

// Mira si ha estallado algo o caído un muro, mueve las piezas (Delta Time) y las pinta.
function drawEffects(ctx, room) {
  const now = performance.now() / 1000, dt = Math.min(0.05, now - fxLast);
  fxLast = now;
  const broken = (room.cracks || []).filter(c => c.broken);
  if (room !== fxRoom) { fxRoom = room; fxBoom = room.boom; fxBroken = broken.length; for (const p of FX) p.life = 0; }
  const boom = room.boom;
  if (boom && boom !== fxBoom) {
    fxBoom = boom;
    const k = Math.min(1, boom.n / 200);
    burst(SMOKE, 8 + k * 12 | 0, boom.x, boom.y, 22, 1.1, 2.6);
    burst(FLAME, 20 + k * 30 | 0, boom.x, boom.y, 42, 0.5, 2.2);
    burst(SPARK, 30 + k * 40 | 0, boom.x, boom.y, 110, 0.8, 0.7, 1.4);
  }
  if (broken.length > fxBroken) for (const c of broken.slice(fxBroken)) {
    for (let y = c.y0; y < c.full; y += 5) {
      burst(RUBBLE, 5, (c.x0 + c.x1) / 2, Math.min(y + 3, c.full - 1), 65, 1.2, 1.5);
      burst(SPARK, 3, (c.x0 + c.x1) / 2, y, 80, 0.5, 0.6);
    }
  }
  fxBroken = broken.length;

  if (boom && boom.age < 0.3) { // fogonazo
    const k = boom.age / 0.3, r = (6 + Math.sqrt(boom.n)) * (0.6 + k);
    const g = ctx.createRadialGradient(boom.x, boom.y, 0, boom.x, boom.y, r);
    g.addColorStop(0, `rgba(255,250,220,${0.95 * (1 - k)})`);
    g.addColorStop(0.45, `rgba(255,170,60,${0.7 * (1 - k)})`);
    g.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(boom.x, boom.y, r, 0, Math.PI * 2); ctx.fill();
  }
  for (const p of FX) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) continue;
    const heavy = p.kind === SPARK || p.kind === RUBBLE;
    p.vy += (heavy ? 130 : -14) * dt;
    if (!heavy) { p.vx *= 1 - 3 * dt; p.vy *= 1 - 2 * dt; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.kind === RUBBLE && p.y > 91) { p.y = 91; p.vy *= -0.3; p.vx *= 0.6; }
    const k = p.life / p.max;
    if (p.kind === SMOKE) {
      ctx.fillStyle = `rgba(86,74,96,${0.35 * k})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (2 - k), 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === RUBBLE) {
      ctx.fillStyle = `rgba(185,141,124,${Math.min(1, k * 3)})`;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    } else { // fuego y chispas suman luz: se ven incandescentes
      ctx.globalCompositeOperation = 'lighter';
      if (p.kind === FLAME) {
        ctx.fillStyle = `rgba(255,${80 + 160 * k | 0},40,${0.6 * k})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + k), 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.strokeStyle = `rgba(255,${150 + 100 * k | 0},${60 + 100 * k | 0},${Math.min(1, k * 2)})`;
        ctx.lineWidth = p.size; ctx.beginPath(); ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }
}

// Puerta: persiana metálica que sube hacia su dintel; el piloto se pone verde al abrir.
function drawDoors(ctx, doors) {
  for (const d of doors || []) {
    const { x0, y0, x1, y1 } = d, w = x1 - x0, h = y1 - y0;
    ctx.fillStyle = '#d5745e'; ctx.fillRect(x0, y0, w, h);
    ctx.fillStyle = '#a9535a'; ctx.fillRect(x1 - 1.6, y0, 1.6, h);
    for (let y = y1 - 3; y > y0; y -= 3) { // lamas, ancladas al borde que sube
      ctx.fillStyle = '#eda48c'; ctx.fillRect(x0, y, w - 1.6, 0.6);
    }
    ctx.fillStyle = '#3d3a5c'; ctx.fillRect(x0 - 0.5, y0 - 0.5, w + 1, 2);
    ctx.fillStyle = d.open > 0 ? '#7fd6c2' : '#ffb4a2'; ctx.fillRect(x0 + w / 2 - 0.75, y0, 1.5, 1);
  }
}

// Colchoneta: lona elástica sobre patas; se comba al rebotar.
function drawPads(ctx, pads) {
  for (const g of pads || []) {
    const sag = g.squash * 2.2, mx = (g.x0 + g.x1) / 2 - g.nx * sag, my = (g.y0 + g.y1) / 2 - g.ny * sag;
    const mat = (color, width) => {
      ctx.strokeStyle = color; ctx.lineWidth = width;
      ctx.beginPath(); ctx.moveTo(g.x0, g.y0); ctx.quadraticCurveTo(mx, my, g.x1, g.y1); ctx.stroke();
    };
    ctx.lineCap = 'round';
    mat('#3f9c98', 2.8); mat('#a6e0d6', 0.7);
    for (const [x, y] of [[g.x0, g.y0], [g.x1, g.y1]]) {
      disc(ctx, x, y, 1.8, '#3d3a5c'); disc(ctx, x, y, 0.8, '#f6efe6');
    }
  }
}

// Cinta transportadora: banda de goma con flechas que avanzan y un rodillo en cada punta.
function drawBelts(ctx, belts) {
  if (!belts || !belts.length) return;
  const t = performance.now() / 1000;
  for (const g of belts) {
    const from = Math.min(g.x0, g.x1), to = Math.max(g.x0, g.x1), y = g.y0, dir = Math.sign(g.u);
    ctx.fillStyle = '#3d3a5c'; ctx.fillRect(from, y - 2, to - from, 4);
    ctx.save();
    ctx.beginPath(); ctx.rect(from, y - 2, to - from, 4); ctx.clip();
    ctx.strokeStyle = '#eec27d'; ctx.lineWidth = 0.7;
    for (let x = from - 6 + ((t * g.u) % 6 + 6) % 6; x < to + 6; x += 6) {
      ctx.beginPath(); ctx.moveTo(x - dir, y - 0.9); ctx.lineTo(x + dir, y + 0.2); ctx.lineTo(x - dir, y + 1.3); ctx.stroke();
    }
    ctx.restore();
    for (const x of [from, to]) {
      disc(ctx, x, y, 2.3, '#3d3a5c'); disc(ctx, x, y, 1.3, '#f6efe6');
      const a = t * g.u / 2;
      ctx.strokeStyle = '#8d879f'; ctx.lineWidth = 0.5;
      ctx.beginPath(); ctx.moveTo(x - Math.cos(a), y - Math.sin(a)); ctx.lineTo(x + Math.cos(a), y + Math.sin(a)); ctx.stroke();
    }
  }
}

// Ventilador: rejilla con aspas que giran y rachas de aire hasta donde llega.
function drawFans(ctx, fans) {
  if (!fans || !fans.length) return;
  const t = performance.now() / 1000;
  for (const f of fans) {
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(Math.atan2(f.dy, f.dx)); // el chorro sale hacia +x
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    for (let i = 0; i < 9; i++) {
      const d = 3 + (t * 34 + i * 17.3) % Math.max(1, f.range - 3), lane = ((i * 5) % 9) - 4;
      const len = Math.min(5, f.reach - d);
      if (len > 0) { ctx.globalAlpha = 1 - d / f.range; ctx.fillRect(d, lane * 1.3, len, 0.5); }
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#3d3a5c'; ctx.fillRect(-2.5, -7, 4.5, 14);
    ctx.fillStyle = '#f6efe6';
    for (let i = 0; i < 2; i++) { // aspas vistas de canto
      const h = Math.sin(t * 22 + i * Math.PI / 2) * 5.5;
      ctx.fillRect(-0.8 + i * 1.2, Math.min(0, h), 0.9, Math.abs(h));
    }
    ctx.fillStyle = '#3f9c98'; ctx.fillRect(1.4, -7, 0.9, 14);
    ctx.restore();
  }
}

// Catapulta: cuchara, brazo y cubo de contrapeso, con una barra que marca lo lleno que está.
function drawCatapults(ctx, list) {
  for (const c of list || []) {
    const { x0, y0, x1, y1 } = c.cup, mid = (x0 + x1) / 2, hinge = c.x - c.side * 8;
    const stroke = (color, width, ...p) => {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.stroke();
    };
    ctx.setLineDash([1.5, 1.8]);
    stroke('rgba(61,58,92,.5)', 0.5, mid, y1 + 4, hinge, c.y - 1); // cuerda que une cubo y cuchara
    ctx.setLineDash([]);
    const lift = c.swing * 10;
    stroke('#a9744f', 2, hinge, c.y - 0.5, c.x + c.side * 6, c.y - 0.3 - lift);
    stroke('#a9744f', 2.2, x0 - 1, y0, x0 - 1, y1, x1 + 1, y1, x1 + 1, y0);
    ctx.fillStyle = '#3d3a5c'; ctx.fillRect(x0 - 1, y1 + 2, x1 - x0 + 2, 1.6);
    ctx.fillStyle = c.fill >= 1 ? '#7fd6c2' : '#eec27d'; ctx.fillRect(x0 - 0.6, y1 + 2.4, (x1 - x0 + 1.2) * c.fill, 0.8);
    disc(ctx, hinge, c.y - 1, 1.6, '#3d3a5c');
  }
}

// Botón: placa a ras de su apoyo; se hunde y cambia de color al pulsarlo.
function drawButtons(ctx, buttons) {
  for (const b of buttons || []) {
    const top = b.down ? 0.7 : 2;
    ctx.fillStyle = '#3d3a5c'; ctx.fillRect(b.x - 5, b.y - 0.8, 10, 1.6);
    ctx.fillStyle = b.down ? '#3f9c98' : '#d5644d'; ctx.fillRect(b.x - 4, b.y - top, 8, top);
    ctx.fillStyle = b.down ? '#a6e0d6' : '#f3a58f'; ctx.fillRect(b.x - 4, b.y - top, 8, 0.5);
  }
}

// La salida: un banderín sobre un aro que late.
function drawExit(ctx, exit) {
  const t = Date.now() / 1000, beat = Math.sin(t * 4), { x, y } = exit;
  ctx.lineWidth = 0.7; ctx.strokeStyle = 'rgba(255,250,244,.85)';
  ctx.beginPath(); ctx.arc(x, y, 7 + beat * 0.6, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fffaf4'; ctx.fillRect(x - 3, y - 7, 0.7, 12);
  const wave = Math.sin(t * 6) * 0.7;
  poly(ctx, '#d5644d', [[x - 2.3, y - 7], [x + 5, y - 4.5 + wave], [x - 2.3, y - 2]]);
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

// view (solo en la historia): el fondo y la posición ya vienen puestos;
// view.still = habitación vecina, sin melón ni partículas.
// Tolva: de ella cae lo que se vierte. Un haz de luz marca hasta dónde llega el dedo.
function drawPour(ctx, zones) {
  const t = performance.now() / 1000;
  for (const [x0, y0, x1, y1] of zones) {
    const mid = (x0 + x1) / 2, mouth = y0 + 7;
    ctx.save();
    const beam = ctx.createLinearGradient(0, mouth, 0, y1);
    beam.addColorStop(0, 'rgba(255,248,220,.34)'); beam.addColorStop(1, 'rgba(255,248,220,0)');
    ctx.fillStyle = beam; ctx.fillRect(x0, mouth, x1 - x0, y1 - mouth);
    ctx.lineCap = ctx.lineJoin = 'round';
    // flechas que bajan despacio
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.9;
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.45 + i / 3) % 1, y = mouth + 3 + k * (y1 - mouth - 10);
      ctx.globalAlpha = 0.7 * Math.sin(k * Math.PI);
      ctx.beginPath(); ctx.moveTo(mid - 2.5, y); ctx.lineTo(mid, y + 2); ctx.lineTo(mid + 2.5, y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#55527a'; // barras de las que cuelga
    ctx.fillRect(x0 + 4, 0, 1, y0 + 1); ctx.fillRect(x1 - 5, 0, 1, y0 + 1);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1 - 5, mouth); ctx.lineTo(x0 + 5, mouth); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c9c4e0'; ctx.fillRect(x0 - 0.5, y0 - 0.8, x1 - x0 + 1, 1.6);
    ctx.fillStyle = '#3d3a5c'; ctx.fillRect(x0 + 5, mouth - 0.4, x1 - x0 - 10, 1.4);
    ctx.restore();
  }
}

// Antorcha: mango, cazoleta y una llama que respira.
function drawTorches(ctx, torches) {
  const t = performance.now() / 1000;
  for (const [x, y, out] of torches) {
    ctx.fillStyle = '#4a3550'; ctx.fillRect(x - 0.6, y + 1.5, 1.2, 5);
    ctx.fillStyle = '#8a6a5c'; ctx.fillRect(x - 2, y + 0.8, 4, 1.4);
    if (out) { // apagada: solo un hilo de humo
      ctx.strokeStyle = 'rgba(90,80,100,.45)'; ctx.lineWidth = 0.7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 2 + Math.sin(t * 2) * 1.5, y - 3, x + Math.sin(t * 1.3), y - 7); ctx.stroke();
      continue;
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,140,40,.18)';
    ctx.beginPath(); ctx.arc(x, y - 0.5, 4.5 + Math.sin(t * 9 + x) * 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    for (const [color, w, h] of [['#ff7a2a', 1.7, 4], ['#ffd45c', 1, 2.6]]) {
      const tip = h + Math.sin(t * 13 + x + w) * 0.6;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x - w, y + 1.4, x, y + 1.4);
      ctx.quadraticCurveTo(x + w, y + 1.4, x + w, y); ctx.quadraticCurveTo(x + w * 0.4, y - tip * 0.4, x, y - tip);
      ctx.quadraticCurveTo(x - w * 0.4, y - tip * 0.4, x - w, y); ctx.fill();
    }
  }
}

function drawScene(ctx, room, melon, sprites, cfg, sand, view) {
  if (!view) {
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    drawBackdrop(ctx, cfg, melon.x);
    drawScenery(ctx, room, cfg);
  }
  ctx.imageSmoothingEnabled = false;
  drawRocks(ctx, room.rocks, cfg);
  drawStrokes(ctx, room.strokes);
  drawSpikes(ctx, room.spikes);
  drawBelts(ctx, room.belts);
  drawFans(ctx, room.fans);
  drawCatapults(ctx, room.catapults);
  drawPads(ctx, room.pads);
  drawDoors(ctx, room.doors);
  drawCracks(ctx, room.cracks);
  drawButtons(ctx, room.buttons);
  drawPour(ctx, room.pour || []);
  drawTorches(ctx, room.torches || []);
  if (room.exit) drawExit(ctx, room.exit);
  const t = performance.now() / 1000;
  drawCells(ctx, sand, t, view?.still);
  if (view?.still) return;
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
    ctx.fillStyle = 'rgba(80,165,200,.45)';
    ctx.fillRect(0, melon.surface, cfg.width, cfg.height);
    ctx.restore();
  }
  drawParticles(ctx, melon, t);
  drawEffects(ctx, room);
}
