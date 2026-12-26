// Arena y agua: una celda por unidad del mundo, con las reglas de Noita.
// Arena: abajo y, si no, en diagonal. Agua: igual y, si no puede, a los lados hasta nivelarse.
const WATER = 4; // 1..3 son tonos de arena
const isSand = c => c > 0 && c < WATER;
// Memoria reservada una sola vez: no se crean granos como objetos.
function createSand(cfg) {
  const W = cfg.width, H = cfg.height, N = W * H;
  const cells = new Uint8Array(N);    // 0 vacío, 1..3 arena (tono), 4 agua
  const solid = new Uint8Array(N);    // terreno fijo de la sala
  const moving = new Uint8Array(N);   // grano en movimiento: puede empujar
  const anchored = new Uint8Array(N); // apoyado en el suelo: puede sostener al melón
  const done = new Uint8Array(N);     // ya actualizado en este paso
  // forma del melón en este paso: un segmento (su eje) con radio b
  const body = { x: 0, y: 0, ax: 1, ay: 0, off: 0, r: 0, px: 0, py: 0 };

  function reset(room) {
    cells.fill(0); moving.fill(0); anchored.fill(0);
    const slope = (cfg.floor - room.rampTop) / cfg.rampRun;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const cx = x + 0.5, cy = y + 0.5;
      const ramp = cfg.rampDeg > 0 && cx < cfg.wall + cfg.rampRun && cy > room.rampTop + (cx - cfg.wall) * slope;
      solid[y * W + x] = cy > cfg.floor || cx < cfg.wall || cx > W - cfg.wall || ramp ? 1 : 0;
    }
  }

  function place(m, half) {
    body.x = m.x; body.y = m.y; body.r = m.b;
    body.ax = Math.cos(m.angle); body.ay = Math.sin(m.angle); body.off = half - m.b;
  }

  // Distancia al eje del melón; deja en body.px/py el punto del eje más cercano.
  function distance(cx, cy) {
    let t = (cx - body.x) * body.ax + (cy - body.y) * body.ay;
    t = Math.max(-body.off, Math.min(body.off, t));
    body.px = body.x + body.ax * t; body.py = body.y + body.ay * t;
    return Math.hypot(cx - body.px, cy - body.py);
  }

  const free = i => !cells[i] && !solid[i];

  const flow = new Int8Array(N); // hacia dónde venía corriendo cada gota

  function move(from, to, kind = 1) {
    cells[to] = cells[from]; cells[from] = 0;
    moving[to] = kind; moving[from] = 0; anchored[from] = 0; anchored[to] = 0; done[to] = 1;
  }

  // De abajo arriba para que las columnas caigan juntas. hit(nx, ny) avisa de un golpe al melón.
  let surface = H; // altura del agua junto al melón

  function step(m, half, hit) {
    surface = m.wet > 0.02 ? m.surface : H;
    place(m, half);
    done.fill(0);
    for (let y = H - 2; y >= 0; y--) {
      const leftFirst = Math.random() < 0.5;
      for (let n = 0; n < W; n++) {
        const x = leftFirst ? n : W - 1 - n, i = y * W + x;
        if (!cells[i] || done[i]) continue;
        if (cells[i] === WATER) { stepWater(i, x, y, hit); continue; }
        const side = Math.random() < 0.5 ? 1 : -1;
        let moved = false;
        for (let t = 0; t < 3 && !moved; t++) {
          const dx = t === 0 ? 0 : t === 1 ? side : -side;
          const to = i + W + dx;
          const sinks = cells[to] === WATER; // la arena pesa más que el agua
          if (!free(to) && !sinks) continue;
          if (sinks && Math.random() < 0.5) continue; // y se hunde despacio
          const d = distance(x + dx + 0.5, y + 1.5);
          if (d < body.r) { // el melón está en medio
            if (moving[i] && d > 0.01) { hit((body.px - x - 0.5) / d, (body.py - y - 0.5) / d); moving[i] = 0; }
            continue;
          }
          if (sinks) swap(i, to); else move(i, to);
          moved = true;
        }
        if (moved) continue;
        moving[i] = 0;
        const below = i + W;
        anchored[i] = solid[below] || anchored[below] || anchored[below - 1] || anchored[below + 1] ? 1 : 0;
      }
    }
  }

  function swap(from, to) {
    const grain = cells[from];
    cells[from] = WATER; cells[to] = grain;
    moving[to] = 1; moving[from] = 0; anchored[from] = 0; anchored[to] = 0; done[to] = done[from] = 1;
  }

  // Gota: cae (abajo o en diagonal) y, si no puede, corre hasta 3 celdas de lado.
  function stepWater(i, x, y, hit) {
    anchored[i] = 0;
    const side = flow[i] || (Math.random() < 0.5 ? 1 : -1);
    for (let t = 0; t < 3; t++) {
      const dx = t === 0 ? 0 : t === 1 ? side : -side, to = i + W + dx;
      if (!free(to)) continue;
      const d = distance(x + dx + 0.5, y + 1.5);
      // bajo la superficie el agua puede quedar "detrás" del melón: así no la bombea
      if (d < body.r && y + 1 < surface - 1 && distance(x + 0.5, y + 0.5) >= body.r) {
        if (moving[i] === 2 && d > 0.01) { hit((body.px - x - 0.5) / d, (body.py - y - 0.5) / d, true); moving[i] = 0; }
        continue;
      }
      move(i, to, 2); flow[to] = side;
      return;
    }
    for (let t = 0; t < 2; t++) {
      const dir = t === 0 ? side : -side;
      let to = i;
      for (let s = 1; s <= 3; s++) {
        const next = i + dir * s;
        if (!free(next) || (y < surface - 1 && distance(x + dir * s + 0.5, y + 0.5) < body.r &&
          distance(x + 0.5, y + 0.5) >= body.r)) break;
        to = next;
        if (free(next + W)) break; // hay hueco debajo: caerá ahí
      }
      if (to !== i) { move(i, to); flow[to] = dir; return; }
    }
    moving[i] = 0; flow[i] = 0;
  }

  // Cuánto del melón está bajo el agua (0 a 1), mirando la superficie a sus lados.
  function water(m, half) {
    const top = Math.max(0, Math.floor(m.y - m.b - 6)), bottom = Math.min(H - 1, Math.ceil(m.y + m.b + 1));
    let sum = 0, found = 0, left = 0, right = 0;
    for (let side = -1; side <= 1; side += 2) {
      for (let k = 1; k <= 4; k++) {
        const x = Math.round(m.x + side * (half + k) - 0.5);
        if (x < 0 || x >= W) continue;
        for (let y = top; y <= bottom; y++) {
          const i = y * W + x;
          if (solid[i] || isSand(cells[i])) break;
          if (cells[i] === WATER && !free(i + W)) { // una gota suelta en el aire no cuenta
            sum += y; found++;
            if (side < 0) left++; else right++;
            break;
          }
        }
      }
    }
    if (!found) { m.surface = H; return 0; }
    m.surface = sum / found;
    const depth = Math.max(-1, Math.min(1, (m.y - m.surface) / m.b)); // -1 fuera, 1 cubierto
    const under = 0.5 + (Math.asin(depth) + depth * Math.sqrt(1 - depth * depth)) / Math.PI;
    return under * (left && right ? 1 : 0.6);
  }

  // El melón aparta la arena que queda dentro de él (no se pierde ningún grano).
  function displace(m, half) {
    place(m, half);
    const reach = half + 1;
    for (let y = Math.max(1, Math.floor(m.y - reach)); y <= Math.min(H - 2, m.y + reach); y++) {
      for (let x = Math.max(1, Math.floor(m.x - reach)); x <= Math.min(W - 2, m.x + reach); x++) {
        const i = y * W + x;
        if (!isSand(cells[i])) continue;
        const d = distance(x + 0.5, y + 0.5);
        if (d > body.r - 0.8) continue;
        const nx = d > 0.01 ? (x + 0.5 - body.px) / d : 0, ny = d > 0.01 ? (y + 0.5 - body.py) / d : -1;
        if (!throwOut(i, x, y, nx, ny)) throwOut(i, x, y, 0, -1);
      }
    }
  }

  function throwOut(i, x, y, nx, ny) {
    for (let s = 1; s < 40; s++) {
      const tx = Math.round(x + nx * s), ty = Math.round(y + ny * s);
      if (tx < 0 || tx >= W || ty < 0 || ty >= H) return false;
      const to = ty * W + tx;
      if (solid[to]) return false; // no atraviesa paredes
      if (free(to) && distance(tx + 0.5, ty + 0.5) >= body.r) { move(i, to); return true; }
    }
    return false;
  }

  // Apoyos de arena asentada: un contacto por cada extremo del melón.
  function contacts(m, half) {
    const off = half - m.b, reach = m.b + 0.5;
    for (let end = -1; end <= 1; end += 2) {
      const cx = m.x + Math.cos(m.angle) * off * end, cy = m.y + Math.sin(m.angle) * off * end;
      let sx = 0, sy = 0, deep = 0;
      for (let y = Math.max(0, Math.floor(cy - reach)); y <= Math.min(H - 1, cy + reach); y++) {
        for (let x = Math.max(0, Math.floor(cx - reach)); x <= Math.min(W - 1, cx + reach); x++) {
          if (!anchored[y * W + x]) continue;
          const dx = cx - x - 0.5, dy = cy - y - 0.5, d = Math.hypot(dx, dy), pen = reach - d;
          if (pen < -0.05 || d < 0.01 || dy / d > 0.5) continue; // lo que está encima no sostiene
          const weight = Math.max(0.02, pen);
          sx += dx / d * weight; sy += dy / d * weight; deep = Math.max(deep, pen);
        }
      }
      const len = Math.hypot(sx, sy);
      if (!len || m.count === m.contacts.length) continue;
      const k = m.contacts[m.count++];
      k.nx = sx / len; k.ny = sy / len; k.depth = Math.min(deep, 1);
      k.rx = cx - k.nx * m.b - m.x; k.ry = cy - k.ny * m.b - m.y; k.jn = 0; k.jt = 0; k.sand = true;
    }
  }

  // Cuánta arena rodea al melón: si baja, le han quitado apoyo.
  function around(m, half) {
    place(m, half);
    const reach = half + 2;
    let n = 0;
    for (let y = Math.max(0, Math.floor(m.y - reach)); y <= Math.min(H - 1, m.y + reach); y++) {
      for (let x = Math.max(0, Math.floor(m.x - reach)); x <= Math.min(W - 1, m.x + reach); x++) {
        if (isSand(cells[y * W + x]) && distance(x + 0.5, y + 0.5) < body.r + 1.5) n++;
      }
    }
    return n;
  }

  function paint(px, py, radius, m, half, type = 'sand') {
    place(m, half);
    for (let y = Math.floor(py - radius); y <= py + radius; y++) {
      for (let x = Math.floor(px - radius); x <= px + radius; x++) {
        if (x < 0 || x >= W || y < 0 || y >= H || Math.hypot(x + 0.5 - px, y + 0.5 - py) > radius) continue;
        const i = y * W + x;
        if (!free(i) || Math.random() > (type === 'water' ? 0.25 : 0.12) || distance(x + 0.5, y + 0.5) < body.r) continue;
        cells[i] = type === 'water' ? WATER : 1 + (Math.random() * 3 | 0); moving[i] = 1; flow[i] = 0; anchored[i] = 0;
      }
    }
  }

  function erase(px, py, radius) {
    for (let y = Math.max(0, Math.floor(py - radius)); y <= Math.min(H - 1, py + radius); y++) {
      for (let x = Math.max(0, Math.floor(px - radius)); x <= Math.min(W - 1, px + radius); x++) {
        const i = y * W + x;
        if (Math.hypot(x + 0.5 - px, y + 0.5 - py) <= radius) { cells[i] = 0; anchored[i] = 0; moving[i] = 0; }
      }
    }
  }

  return { W, H, cells, reset, step, displace, contacts, around, water, paint, erase };
}
if (typeof module !== 'undefined') module.exports = { createSand };
