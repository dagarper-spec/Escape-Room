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
  const key = `${cfg.rampDeg} ${room.rampTop} ${w}`;
  if (key !== sceneryKey) {
    sceneryKey = key;
    scenery = document.createElement('canvas');
    scenery.width = W * 2; scenery.height = H * 2;
    const g = scenery.getContext('2d');
    g.scale(2, 2);
    paintSoil(g, room, cfg); // solo el suelo: el fondo se mueve aparte
  }
  ctx.drawImage(scenery, 0, 0, W, H);
}

// Azar fijo: el paisaje sale igual cada vez.
const noise = n => { const v = Math.sin(n * 91.7) * 4375.5; return v - Math.floor(v); };

// Los colores de un día: cuatro momentos de dos habitaciones cada uno.
// sky: 8 franjas · sun: [x, y, radio] · land: [monte lejano, tronco, copa, fruta, monte cercano, valla, tierra, hierba, brillo]
const mood = (sky, sun, land, extra) => ({ sky: sky.split(' '), sun, land: land.split(' '), disc: '#f2a65a', halo: '255,175,90',
  cloud: 'rgba(255,160,120,.16)', stars: false, ...extra });
const DAY = [
  // amanecer
  mood('#1d1b3a #2a2148 #3d2752 #572e58 #733858 #8f4553 #a8574f #bd6d4d', [26, 66, 7.5], '#5b3550 #2e1f30 #33263a #8a4a45 #3b2a3b #4d3238 #2f2630 #33402f #3f4c33'),
  mood('#2f3566 #454078 #63497e #86557c #a86672 #c67c66 #de9860 #efb567', [34, 52, 7.5], '#77496a #3a2838 #44354a #a65d4a #52394d #6b4a42 #3f323a #42553a #55693f',
    { disc: '#ffc468' }),
  // día
  mood('#3f7fc4 #4f91d0 #62a3da #78b5e2 #91c5e8 #abd4ec #c6e2ee #deeee8', [48, 30, 7], '#93bcd0 #7a6660 #6d9a98 #e08a70 #8db0a0 #a98560 #8a7048 #a99c48 #cdbd62',
    { disc: '#fff1a8', halo: '255,250,200', cloud: 'rgba(255,255,255,.75)' }),
  mood('#2f73c2 #3f86cf #5299d9 #68ace1 #82bee8 #9fceec #bddded #d8ebe6', [72, 16, 7], '#8cb5cc #75605a #66938f #da8068 #85a999 #a27e5a #836a43 #a29442 #c6b65c',
    { disc: '#fff6c4', halo: '255,252,215', cloud: 'rgba(255,255,255,.75)' }),
  // atardecer
  mood('#32366e #574078 #82467a #ab4e6f #cc5c5c #e3744a #f0923f #f6b04a', [96, 40, 8], '#8a4560 #3d2430 #4f3040 #c4553a #5d3442 #70443a #43302f #4d4a30 #66603a',
    { disc: '#ffb347', halo: '255,140,70' }),
  mood('#1f1a3e #38204e #5a2458 #7e2a54 #a2344a #bf463f #d25f38 #dd7c3a', [110, 60, 9], '#5e2c48 #2c1a28 #38223a #963c38 #3f2238 #52303a #32232c #373828 #484630',
    { disc: '#f4713f', halo: '255,105,60', cloud: 'rgba(255,120,110,.2)' }),
  // noche
  mood('#0c1030 #11163c #161d48 #1b2554 #212d5f #28366a #304074 #39497c', [96, 34, 6], '#242b52 #14162a #1a2038 #3c3652 #1b2038 #2c2c46 #1c1c2e #1f3032 #2b3f3b',
    { disc: '#e8ecf8', halo: '190,205,255', cloud: 'rgba(160,180,255,.10)', stars: true }),
  mood('#05071a #080b24 #0b102e #0f1538 #131b42 #17214c #1c2855 #222f5c', [54, 18, 6], '#181d3c #0d0f20 #12172c #2c2a42 #13172c #222238 #151524 #172628 #213331',
    { disc: '#f4f6ff', halo: '190,205,255', cloud: 'rgba(160,180,255,.08)', stars: true })
];
const MOMENTS = ['Amanecer', 'Mediodía', 'Atardecer', 'Noche'];
// el escenario de siempre (niveles sueltos y fábrica): amanecer con el sol a la derecha
const DAWN = { ...DAY[0], sun: [108, 58, 7.5] };

function paintSky(g, wide, pal = DAWN) {
  const box = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  // cielo en franjas
  pal.sky.forEach((color, i) => box(color, 0, i * 9.5, wide, 10));
  if (pal.stars) {
    for (let i = 0; i < 70; i++) box(`rgba(230,235,255,${0.3 + noise(i * 3) * 0.6})`, noise(i * 7) * wide, noise(i * 13 + 1) * 58, 0.5, 0.5);
  }
  // sol (o luna) y nubes
  const [sx, sy, sr] = pal.sun;
  for (const [r, color] of [[sr * 2, `rgba(${pal.halo},.14)`], [sr * 1.47, `rgba(${pal.halo},.22)`], [sr, pal.disc]]) {
    for (let y = -r; y <= r; y += 0.5) {
      const half = Math.round(Math.sqrt(r * r - y * y) * 2) / 2;
      box(color, sx - half, sy + y, half * 2, 0.5);
    }
  }
  if (pal.stars) for (const [x, y] of [[-2, -1], [1.5, 2], [2, -2.5]]) box('rgba(120,130,170,.45)', sx + x, sy + y, 1.5, 1.5); // cráteres
}

// Nubes que cruzan el cielo despacio, cada una a su paso.
function drawClouds(ctx, color, wide) {
  const t = performance.now() / 1000;
  ctx.fillStyle = color;
  [[18, 22, 26, 1.4], [62, 34, 18, 0.9], [96, 14, 22, 1.1], [40, 50, 14, 0.7]].forEach(([x, y, len, speed]) => {
    const cx = (x + t * speed + len) % (wide + len) - len;
    ctx.fillRect(cx, y, len, 1.5);
    ctx.fillRect(cx + 4, y - 1.5, len * 0.55, 1.5);
  });
}

function paintHills(g, cfg, pal = DAWN, part = 'all') {
  const { width: W, floor: F } = cfg;
  const [far, trunk, leaf, fruit, near] = pal.land;
  const box = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  // colinas
  const hill = (color, base, amp, freq, shift) => {
    for (let x = 0; x < W; x++) {
      const y = Math.round(base + Math.sin(x * freq + shift) * amp + Math.sin(x * freq * 2.7) * amp * 0.3);
      box(color, x, y, 1, F - y);
    }
  };
  if (part !== 'trees') hill(far, 68, 5, 0.055, 1);
  if (part === 'far') return;
  // árboles frutales
  for (const [x, y, r] of [[16, 70, 8], [34, 74, 6], [78, 72, 7], [126, 70, 9]]) {
    box(trunk, x - 1, y, 2, 12);
    for (let dy = -r; dy <= r; dy++) {
      const half = Math.round(Math.sqrt(r * r - dy * dy) * 1.2 + noise(x + dy) * 2);
      box(leaf, x - half, y - 4 + dy * 0.8, half * 2, 1);
    }
    for (let i = 0; i < 6; i++) box(fruit, x - r + noise(x + i) * r * 2, y - 8 + noise(y + i) * 8, 1, 1);
  }
  hill(near, 80, 2.5, 0.09, 4);
}

function paintField(g, cfg, pal = DAWN) {
  const { width: W, floor: F } = cfg;
  const [fence, earth, grass, tip] = pal.land.slice(5);
  const box = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  // valla y surcos
  for (let x = 6; x < W - 4; x += 9) box(fence, x, 77 + noise(x), 1.5, 9);
  box(fence, 4, 79.5, W - 8, 1); box(fence, 4, 83, W - 8, 1);
  box(earth, 0, 85, W, F - 85);
  for (let x = 5; x < W - 4; x += 4) {
    const h = 1.5 + noise(x) * 2.5;
    box(grass, x, F - h, 2, h); box(tip, x + 0.5, F - h - 1, 1, 1);
  }
}

// Fondo en capas. "walk" es lo que lleva andado el melón: cuanto más cerca está una
// capa, más se desplaza en sentido contrario. Cielo y valla no se mueven.
// "hour" es la habitación dentro del día (0-7) o null fuera de la historia.
const PARALLAX = { far: 0.05, trees: 0.16 };
const hours = new Map();
function drawBackdrop(ctx, cfg, walk, hour = null, alpha = 1) {
  const { width: W, height: H } = cfg;
  const pal = hour === null ? DAWN : DAY[hour];
  let layers = hours.get(hour);
  if (!layers) {
    const layer = paint => {
      const cv = document.createElement('canvas');
      cv.width = W * 2; cv.height = H * 2;
      const g = cv.getContext('2d');
      g.scale(2, 2); paint(g);
      return cv;
    };
    layers = [layer(g => paintSky(g, W, pal)), layer(g => paintHills(g, cfg, pal, 'far')),
      layer(g => paintHills(g, cfg, pal, 'trees')), layer(g => paintField(g, cfg, pal))];
    hours.set(hour, layers);
  }
  const [sky, far, trees, field] = layers;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(sky, 0, 0, W, H);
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
  ctx.drawImage(field, 0, 0, W, H);
  // de noche, luciérnagas
  if (pal.stars) {
    const t = performance.now() / 1000;
    for (let i = 0; i < 9; i++) {
      const x = (noise(i * 5) * W + Math.sin(t * 0.4 + i) * 7 + W) % W, y = 64 + noise(i * 11) * 22 + Math.sin(t * 0.7 + i * 2) * 3;
      ctx.globalAlpha = alpha * Math.max(0, Math.sin(t * 1.6 + i * 2.3));
      ctx.fillStyle = '#e7ff8a'; ctx.fillRect(x, y, 0.8, 0.8);
    }
  }
  ctx.restore();
}

// El suelo de una habitación, sin paredes, para que una empalme con la otra.
let soilLayer;
function drawSoil(ctx, cfg) {
  const { width: W, height: H } = cfg;
  if (!soilLayer) {
    soilLayer = document.createElement('canvas');
    soilLayer.width = W * 2; soilLayer.height = H * 2;
    const g = soilLayer.getContext('2d');
    g.scale(2, 2);
    paintSoil(g, { rampTop: 0 }, { ...cfg, wall: 0, rampDeg: 0 });
  }
  ctx.drawImage(soilLayer, 0, 0, W, H);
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
      ctx.fillStyle = '#dbe4f0';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + g.tx * w / 2 + nx * 3.2, y + g.ty * w / 2 + ny * 3.2);
      ctx.lineTo(x + g.tx * w, y + g.ty * w); ctx.fill();
    }
    ctx.strokeStyle = '#7f1d1d'; ctx.lineWidth = 1.6; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(g.x0, g.y0); ctx.lineTo(g.x1, g.y1); ctx.stroke();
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

// Los materiales se pintan en una imagen reutilizada, con 2×2 píxeles por celda.
const CELL_PX = 2;
const SAND_TONES = [null, [214, 168, 82], [230, 190, 96], [244, 210, 122]];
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
        if (v <= 3) { // arena: grano que viaja con su tono, borde alto iluminado
          const c = SAND_TONES[v], n = GRAIN[v * 97 + q * 31] * 34 - 17 + (!above && !qy ? 28 : 0);
          put(o, c[0] + n, c[1] + n, c[2] + n * 0.6, 255);
        } else if (v === 4) { // agua: más oscura cuanto más honda, con reflejos que se mueven
          const k = Math.min(1, depth / 18);
          if (!above && !qy && y) put(o, 196, 232, 255, 235); // espuma de la superficie
          else {
            const wave = Math.sin(x * 0.55 + qx * 0.27 + t * 2.2 + Math.sin(y * 0.8 + t)) *
              Math.sin(y * 1.3 + qy - t * 1.4);
            const shine = wave > 0.82 && depth < 14 ? 55 : 0;
            put(o, 70 - 45 * k + shine, 168 - 90 * k + shine, 232 - 70 * k + shine, 185 + 45 * k);
          }
        } else if (v === 5) { // madera: vetas, canto claro arriba y sombra abajo
          const streak = GRAIN[(((x + (y % 2) * 5) >> 2) + y * 37) & 1023];
          let n = streak * 40 - 20 + (qy && y % 3 === 2 ? -28 : 0);
          if (above !== 5 && !qy) n += 45;
          if (cells[i + W] !== 5 && qy) n -= 35;
          if (GRAIN[(x * 7 + y * 131) & 1023] > 0.975) n -= 40; // nudo
          put(o, 146 + n, 96 + n * 0.75, 52 + n * 0.5, 255);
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
      if (v === 6 || v === 7) {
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

// Tubo de metal: cuerpo redondeado con brillo y bridas cada tramo.
function drawStrokes(ctx, strokes) {
  if (!strokes) return;
  ctx.lineCap = 'round';
  const line = (g, color, width, side) => { // side: desplazamiento hacia la cara iluminada
    const up = g.tx >= 0 ? 1 : -1, ox = g.ty * up * side, oy = -g.tx * up * side;
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(g.x0 + ox, g.y0 + oy); ctx.lineTo(g.x1 + ox, g.y1 + oy); ctx.stroke();
  };
  for (const g of strokes) line(g, '#1c2230', g.r * 2 + 0.7, 0);
  for (const g of strokes) {
    line(g, '#64748b', g.r * 2 - 0.2, 0);
    line(g, '#94a3b8', g.r, 0.45);
    line(g, '#e2e8f0', 0.45, 0.8);
    ctx.lineCap = 'butt';
    for (let d = 5; d < g.len - 2; d += 10) {
      const x = g.x0 + g.tx * d, y = g.y0 + g.ty * d;
      ctx.strokeStyle = '#475569'; ctx.lineWidth = g.r * 2 + 0.5;
      ctx.beginPath(); ctx.moveTo(x - g.tx * 0.6, y - g.ty * 0.6); ctx.lineTo(x + g.tx * 0.6, y + g.ty * 0.6); ctx.stroke();
      ctx.fillStyle = '#cbd5e1'; ctx.fillRect(x - 0.3, y - 0.3, 0.6, 0.6);
    }
    ctx.lineCap = 'round';
  }
}

// Roca: se dibuja una vez en una capa aparte y solo se rehace si cambian los bloques.
const rockLayers = new Map();
function drawRocks(ctx, rocks, cfg) {
  if (!rocks || !rocks.length) return;
  const { width: W, height: H } = cfg, key = JSON.stringify(rocks);
  let rockLayer = rockLayers.get(key);
  if (!rockLayer) {
    if (rockLayers.size > 8) rockLayers.clear();
    rockLayers.set(key, rockLayer = document.createElement('canvas'));
    rockLayer.width = W * 2; rockLayer.height = H * 2;
    const g = rockLayer.getContext('2d');
    g.scale(2, 2);
    const inRock = (x, y) => rocks.some(r => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1);
    const tones = ['#58586a', '#646478', '#6e6c80', '#5e5a6c'];
    for (let y = 0; y < H * 2; y++) for (let x = 0; x < W * 2; x++) {
      const cx = x / 2 + 0.25, cy = y / 2 + 0.25;
      if (!inRock(cx, cy)) continue;
      // sillares irregulares en hiladas, con juntas oscuras
      const row = Math.floor(cy / 5), shifted = cx + (row % 2) * 4 + noise(row) * 3;
      const stone = Math.floor(shifted / 9), n = noise(x * 17 + y * 113);
      let color = tones[noise(stone * 7 + row * 31) * 4 | 0];
      if (cy % 5 < 0.6 || shifted % 9 < 0.6) color = '#3d3b4c';
      else if (n > 0.93) color = '#85839a';
      else if (n < 0.07) color = '#4a485a';
      // canto iluminado arriba y sombra abajo
      if (!inRock(cx, cy - 1.2)) color = n > 0.5 ? '#aaa7ba' : '#9996aa';
      else if (!inRock(cx, cy + 1) || !inRock(cx - 0.8, cy) || !inRock(cx + 0.8, cy)) color = '#312f3e';
      g.fillStyle = color;
      g.fillRect(x / 2, y / 2, 0.5, 0.5);
    }
  }
  ctx.drawImage(rockLayer, 0, 0, W, H);
}

// Puerta: persiana metálica que sube hacia su dintel; el piloto se pone verde al abrir.
function drawDoors(ctx, doors) {
  for (const d of doors || []) {
    const { x0, y0, x1, y1 } = d, w = x1 - x0, h = y1 - y0;
    ctx.fillStyle = '#2b1d1a'; ctx.fillRect(x0, y0, w, h);
    ctx.fillStyle = '#9a4a34'; ctx.fillRect(x0 + 0.5, y0, w - 1, Math.max(0, h - 0.5));
    for (let y = y1 - 3; y > y0; y -= 3) { // lamas, ancladas al borde que sube
      ctx.fillStyle = '#c46a45'; ctx.fillRect(x0 + 0.5, y, w - 1, 0.6);
      ctx.fillStyle = '#5c2a20'; ctx.fillRect(x0 + 0.5, y + 0.6, w - 1, 0.5);
    }
    ctx.fillStyle = '#3a3f4f'; ctx.fillRect(x0 - 0.5, y0 - 0.5, w + 1, 2);
    ctx.fillStyle = d.open > 0 ? '#4ade80' : '#f87171'; ctx.fillRect(x0 + w / 2 - 0.75, y0, 1.5, 1);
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
    mat('#12243f', 3.6); mat('#2f7de1', 2.6); mat('#8fd0ff', 0.7);
    for (const [x, y] of [[g.x0, g.y0], [g.x1, g.y1]]) {
      ctx.fillStyle = '#1c2230'; ctx.fillRect(x - 1.4, y - 1.4, 2.8, 2.8);
      ctx.fillStyle = '#facc15'; ctx.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);
    }
  }
}

// Cinta transportadora: banda de goma con flechas que avanzan y un rodillo en cada punta.
function drawBelts(ctx, belts) {
  if (!belts || !belts.length) return;
  const t = performance.now() / 1000;
  for (const g of belts) {
    const from = Math.min(g.x0, g.x1), to = Math.max(g.x0, g.x1), y = g.y0, dir = Math.sign(g.u);
    ctx.fillStyle = '#14161f'; ctx.fillRect(from, y - 2, to - from, 4);
    ctx.fillStyle = '#4b5166'; ctx.fillRect(from, y - 2, to - from, 0.8);
    ctx.save();
    ctx.beginPath(); ctx.rect(from, y - 2, to - from, 4); ctx.clip();
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 0.6;
    for (let x = from - 6 + ((t * g.u) % 6 + 6) % 6; x < to + 6; x += 6) {
      ctx.beginPath(); ctx.moveTo(x - dir, y - 0.9); ctx.lineTo(x + dir, y + 0.2); ctx.lineTo(x - dir, y + 1.3); ctx.stroke();
    }
    ctx.restore();
    for (const x of [from, to]) {
      ctx.fillStyle = '#14161f'; ctx.beginPath(); ctx.arc(x, y, 2.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#94a3b8'; ctx.beginPath(); ctx.arc(x, y, 1.3, 0, Math.PI * 2); ctx.fill();
      const a = t * g.u / 2;
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 0.5;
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
    ctx.fillStyle = 'rgba(220,245,255,.85)';
    for (let i = 0; i < 9; i++) {
      const d = 3 + (t * 34 + i * 17.3) % Math.max(1, f.range - 3), lane = ((i * 5) % 9) - 4;
      const len = Math.min(5, f.reach - d);
      if (len > 0) { ctx.globalAlpha = 1 - d / f.range; ctx.fillRect(d, lane * 1.3, len, 0.5); }
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#1c2230'; ctx.fillRect(-2.5, -7, 4.5, 14);
    ctx.fillStyle = '#7b879c'; ctx.fillRect(-2.5, -7, 1, 14);
    ctx.fillStyle = '#c7d2e0';
    for (let i = 0; i < 2; i++) { // aspas vistas de canto
      const h = Math.sin(t * 22 + i * Math.PI / 2) * 5.5;
      ctx.fillRect(-0.8 + i * 1.2, Math.min(0, h), 0.9, Math.abs(h));
    }
    ctx.fillStyle = '#38bdf8'; ctx.fillRect(1.4, -7, 0.6, 14);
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
    stroke('rgba(90,56,30,.75)', 1.2, mid, y1, hinge, c.y - 1); // tirante
    const lift = c.swing * 10;
    stroke('#3b2314', 2.4, hinge, c.y - 0.5, c.x + c.side * 6, c.y - 0.3 - lift);
    stroke('#c8873f', 1.2, hinge, c.y - 0.5, c.x + c.side * 6, c.y - 0.3 - lift);
    stroke('#3b2314', 3, x0 - 1, y0, x0 - 1, y1, x1 + 1, y1, x1 + 1, y0);
    stroke('#a8662f', 1.6, x0 - 1, y0, x0 - 1, y1, x1 + 1, y1, x1 + 1, y0);
    ctx.fillStyle = '#1c2230'; ctx.fillRect(x0 - 1, y1 + 2, x1 - x0 + 2, 1.6);
    ctx.fillStyle = c.fill >= 1 ? '#4ade80' : '#facc15'; ctx.fillRect(x0 - 0.6, y1 + 2.4, (x1 - x0 + 1.2) * c.fill, 0.8);
    ctx.fillStyle = '#94a3b8'; ctx.beginPath(); ctx.arc(hinge, c.y - 1, 1.6, 0, Math.PI * 2); ctx.fill();
  }
}

// Botón: placa a ras de su apoyo; se hunde y cambia de color al pulsarlo.
function drawButtons(ctx, buttons) {
  for (const b of buttons || []) {
    const top = b.down ? 0.7 : 2;
    ctx.fillStyle = '#2a2e3b'; ctx.fillRect(b.x - 5, b.y - 0.8, 10, 1.6);
    ctx.fillStyle = b.down ? '#16a34a' : '#dc2626'; ctx.fillRect(b.x - 4, b.y - top, 8, top);
    ctx.fillStyle = b.down ? '#86efac' : '#fca5a5'; ctx.fillRect(b.x - 4, b.y - top, 8, 0.5);
  }
}

// La salida: una meta con bandera de cuadros y un aro que late.
function drawExit(ctx, exit) {
  const t = Date.now() / 1000, beat = Math.sin(t * 4), { x, y } = exit;
  ctx.fillStyle = 'rgba(250,204,21,.16)';
  ctx.beginPath(); ctx.arc(x, y, 8 + beat, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 0.8; ctx.strokeStyle = '#ffd95e';
  ctx.beginPath(); ctx.arc(x, y, 6.5 + beat * 0.5, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#e8dcc0'; ctx.fillRect(x - 3.5, y - 7, 0.8, 12);
  for (let i = 0; i < 5; i++) {
    const wave = Math.round(Math.sin(t * 6 - i) * 2) / 4;
    for (let j = 0; j < 3; j++) {
      ctx.fillStyle = (i + j) % 2 ? '#1f1b2e' : '#fff6df';
      ctx.fillRect(x - 2.7 + i * 1.4, y - 7 + j * 1.4 + wave, 1.4, 1.4);
    }
  }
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
function drawScene(ctx, room, melon, sprites, cfg, sand, view) {
  const { width: W, height: H, floor: F, wall: w } = cfg;
  if (view) drawSoil(ctx, cfg);
  else {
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
  drawButtons(ctx, room.buttons);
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
    ctx.fillStyle = 'rgba(40,130,215,.42)';
    ctx.fillRect(0, melon.surface, cfg.width, cfg.height);
    ctx.restore();
  }
  drawParticles(ctx, melon, t);
}
