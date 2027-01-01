// Arena, agua, madera, fuego y vapor: una celda por unidad del mundo, con las reglas de Noita.
// Arena: abajo y, si no, en diagonal. Agua: igual y, si no puede, a los lados hasta nivelarse.
// Madera: no cae y sujeta lo que tenga encima. Fuego: sube, dura poco y prende la madera.
// Vapor: como el agua pero hacia arriba; al rato se condensa en una gota o desaparece.
// Aceite: corre como el agua y flota sobre ella; arde, y el agua no lo apaga.
const WATER = 4, WOOD = 5, BURNING = 6, FIRE = 7, STEAM = 8, OIL = 9, OILFIRE = 10, POWDER = 11; // 1..3 son tonos de arena
const isWood = c => c === WOOD || c === BURNING;
const isSand = c => (c > 0 && c < WATER) || c === POWDER; // la pólvora se comporta como arena
const isOil = c => c === OIL || c === OILFIRE;
const isLiquid = c => c === WATER || isOil(c);
// Memoria reservada una sola vez: no se crean granos como objetos.
function createSand(cfg) {
  const W = cfg.width, H = cfg.height, N = W * H;
  const cells = new Uint8Array(N);    // 0 vacío, 1..3 arena, 4 agua, 5 madera, 6 ardiendo, 7 llama, 8 vapor
  const solid = new Uint8Array(N);    // terreno de la sala y puertas
  const base = new Uint8Array(N);     // terreno sin las puertas
  const moving = new Uint8Array(N);   // grano en movimiento: puede empujar
  const anchored = new Uint8Array(N); // apoyado en el suelo: puede sostener al melón
  const done = new Uint8Array(N);     // ya actualizado en este paso
  const life = new Uint16Array(N);    // pasos que le quedan al fuego
  // forma del melón en este paso: un segmento (su eje) con radio b
  const body = { x: 0, y: 0, ax: 1, ay: 0, off: 0, r: 0, px: 0, py: 0 };

  // Pólvora: al prenderse estalla de golpe toda la que esté unida. blast acumula el estallido del paso.
  const blast = { x: 0, y: 0, n: 0 }, stack = new Int32Array(N);
  function explode(start) {
    let top = 0;
    const take = i => { cells[i] = FIRE; life[i] = 14 + (Math.random() * 30 | 0); anchored[i] = moving[i] = 0; done[i] = 1; stack[top++] = i; };
    take(start);
    while (top) {
      const i = stack[--top];
      blast.x += i % W + 0.5; blast.y += (i / W | 0) + 0.5; blast.n++;
      for (const d of AROUND) if (cells[i + d] === POWDER) take(i + d);
    }
  }

  function reset(room) {
    blast.x = blast.y = blast.n = 0;
    cells.fill(0); moving.fill(0); anchored.fill(0);
    const slope = (cfg.floor - room.rampTop) / cfg.rampRun;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const cx = x + 0.5, cy = y + 0.5;
      const ramp = cfg.rampDeg > 0 && cx < cfg.wall + cfg.rampRun && cy > room.rampTop + (cx - cfg.wall) * slope;
      const stroke = (room.strokes || []).some(g => {
        const t = Math.max(0, Math.min(g.len, (cx - g.x0) * g.tx + (cy - g.y0) * g.ty));
        return Math.hypot(cx - g.x0 - g.tx * t, cy - g.y0 - g.ty * t) <= g.r;
      });
      const rock = (room.rocks || []).some(g => cx > g.x0 && cx < g.x1 && cy > g.y0 && cy < g.y1);
      solid[y * W + x] = rock || cy > cfg.floor || cx < cfg.wall || cx > W - cfg.wall || ramp || stroke ? 1 : 0;
    }
    base.set(solid);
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

  const free = i => (!cells[i] || cells[i] === FIRE) && !solid[i]; // una llama no estorba

  const flow = new Int8Array(N); // hacia dónde venía corriendo cada gota

  function move(from, to, kind = 1) {
    if (cells[to] === FIRE && cells[from] === OIL) igniteOil(from); // una llama lo prende al tocarlo
    cells[to] = cells[from]; cells[from] = 0; life[to] = life[from];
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
        if (cells[i] === WATER) { stepLiquid(i, x, y, hit); continue; }
        if (cells[i] === OIL) { stepLiquid(i, x, y, hit); continue; }
        if (cells[i] === OILFIRE) { if (stepOilFire(i, y)) stepLiquid(i, x, y, hit); continue; }
        if (cells[i] === WOOD) { anchored[i] = 1; continue; }
        if (cells[i] === BURNING) { stepBurning(i, y); continue; }
        if (cells[i] === FIRE) { stepFlame(i, y); continue; }
        if (cells[i] === STEAM) { stepSteam(i, x, y); continue; }
        const side = Math.random() < 0.5 ? 1 : -1;
        let moved = false;
        for (let t = 0; t < 3 && !moved; t++) {
          const dx = t === 0 ? 0 : t === 1 ? side : -side;
          const to = i + W + dx;
          const sinks = isLiquid(cells[to]); // la arena pesa más que el agua y el aceite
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

  function ignite(i) {
    cells[i] = BURNING; life[i] = 150 + (Math.random() * 150 | 0); anchored[i] = 1; done[i] = 1;
  }

  function flame(i) {
    cells[i] = FIRE; life[i] = 30 + (Math.random() * 50 | 0); anchored[i] = moving[i] = 0; done[i] = 1;
  }

  // Uno de los 8 vecinos, al azar.
  function neighbour(i) {
    const n = Math.random() * 8 | 0, k = n < 4 ? n : n + 1;
    return i + (k % 3 - 1) + ((k / 3 | 0) - 1) * W;
  }

  function boil(i) {
    cells[i] = STEAM; life[i] = 360 + (Math.random() * 360 | 0); anchored[i] = moving[i] = flow[i] = 0; done[i] = 1;
  }

  // Vapor: sube; si no, en diagonal o de lado. Burbujea a través del agua y, poco, de la arena.
  function stepSteam(i, x, y) {
    if (!--life[i]) { // se condensa: una de cada cuatro vuelve como gota
      cells[i] = Math.random() < 0.25 ? WATER : 0; moving[i] = 1; flow[i] = 0; return;
    }
    if (Math.random() < 0.4) return; // flota más despacio que cae el agua
    const side = Math.random() < 0.5 ? 1 : -1, inside = distance(x + 0.5, y + 0.5) < body.r;
    for (let t = 0; t < 5; t++) {
      const dx = t === 0 ? 0 : t === 3 ? side : t === 4 ? -side : t === 1 ? side : -side;
      const dy = t < 3 ? -1 : 0, to = i + dy * W + dx, c = cells[to];
      if (y + dy < 0 || solid[to] || isWood(c) || c === STEAM) continue;
      if (dy === 0 && c) continue;
      if (isSand(c) && Math.random() > 0.1) continue;
      if (!inside && distance(x + dx + 0.5, y + dy + 0.5) < body.r) continue; // el melón lo retiene
      cells[to] = STEAM; life[to] = life[i]; cells[i] = c === FIRE ? 0 : c;
      moving[to] = moving[i] = anchored[to] = anchored[i] = 0; done[to] = done[i] = 1;
      return;
    }
  }

  // Madera mojada: con agua al lado, debajo o empapando desde arriba (hasta 4 celdas).
  function wet(i) {
    if (cells[i - 1] === WATER) return i - 1;
    if (cells[i + 1] === WATER) return i + 1;
    if (cells[i + W] === WATER) return i + W;
    for (let k = 1; k <= 4; k++) {
      const c = cells[i - k * W];
      if (c === WATER) return i - k * W;
      if (!isWood(c)) break;
    }
    return -1;
  }

  const AROUND = [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1];
  // Al consumirse un trozo, las astillas que se quedan sueltas se deshacen.
  function crumble(i) {
    for (const d of AROUND) if (cells[i + d] === WOOD && !AROUND.some(e => isWood(cells[i + d + e]))) cells[i + d] = anchored[i + d] = 0;
  }

  // Madera en llamas: el agua la apaga; si no, contagia a un vecino y se consume.
  function stepBurning(i, y) {
    const water = wet(i);
    if (water >= 0) { cells[i] = WOOD; if (Math.random() < 0.6) boil(water); return; }
    if (!--life[i]) { cells[i] = 0; anchored[i] = 0; crumble(i); return; }
    const to = neighbour(i);
    if (cells[to] === POWDER) explode(to);
    if (cells[to] === WOOD && Math.random() < 0.12 && wet(to) < 0) ignite(to);
    if (cells[to] === OIL && Math.random() < 0.5) igniteOil(to);
    if (y > 0 && !cells[i - W] && !solid[i - W] && Math.random() < 0.08) flame(i - W);
  }

  // Llama suelta: sube temblando, prende madera y se apaga sola (o con agua).
  function stepFlame(i, y) {
    const to = neighbour(i);
    if (cells[to] === WATER) { boil(to); cells[i] = 0; return; }
    if (!--life[i]) { cells[i] = 0; return; }
    if (cells[to] === POWDER) explode(to);
    if (cells[to] === WOOD && Math.random() < 0.25 && wet(to) < 0) ignite(to);
    if (cells[to] === OIL && Math.random() < 0.5) igniteOil(to);
    const up = i - W + (Math.random() * 3 | 0) - 1;
    if (y > 0 && Math.random() < 0.3 && !cells[up] && !solid[up]) {
      cells[up] = FIRE; cells[i] = 0; life[up] = life[i]; done[up] = 1;
    }
  }

  function igniteOil(i) { cells[i] = OILFIRE; life[i] = 220 + (Math.random() * 180 | 0); done[i] = 1; }

  // Aceite en llamas: contagia, prende madera seca y se gasta. Devuelve si sigue ahí.
  function stepOilFire(i, y) {
    if (!--life[i]) { cells[i] = 0; moving[i] = 0; return false; }
    for (let n = 0; n < 2; n++) {
      const to = neighbour(i);
      if (cells[to] === POWDER) explode(to);
      else if (cells[to] === OIL && Math.random() < 0.3) igniteOil(to);
      else if (cells[to] === WOOD && Math.random() < 0.12 && wet(to) < 0) ignite(to);
    }
    if (y > 0 && !cells[i - W] && !solid[i - W] && Math.random() < 0.05) flame(i - W);
    return true;
  }

  // Intercambia dos celdas: lo más pesado baja (la vida del fuego viaja con él).
  function swap(from, to) {
    const grain = cells[from], left = life[from];
    cells[from] = cells[to]; life[from] = life[to]; cells[to] = grain; life[to] = left;
    moving[to] = 1; moving[from] = 0; anchored[from] = 0; anchored[to] = 0; done[to] = done[from] = 1;
  }

  // Gota de agua o aceite: cae (abajo o en diagonal) y, si no puede, corre hasta 3 celdas de lado.
  function stepLiquid(i, x, y, hit) {
    anchored[i] = 0;
    const side = flow[i] || (Math.random() < 0.5 ? 1 : -1);
    for (let t = 0; t < 3; t++) {
      const dx = t === 0 ? 0 : t === 1 ? side : -side, to = i + W + dx;
      const sinks = cells[i] === WATER && isOil(cells[to]); // el aceite flota: el agua lo atraviesa
      if (!free(to) && !(sinks && Math.random() < 0.6)) continue;
      const d = distance(x + dx + 0.5, y + 1.5);
      // bajo la superficie el agua puede quedar "detrás" del melón: así no la bombea
      if (d < body.r && y + 1 < surface - 1 && distance(x + 0.5, y + 0.5) >= body.r) {
        if (moving[i] === 2 && d > 0.01) { hit((body.px - x - 0.5) / d, (body.py - y - 0.5) / d, true); moving[i] = 0; }
        continue;
      }
      if (sinks) swap(i, to); else move(i, to, 2);
      flow[to] = side;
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

  // Antorcha fija: prende el aceite y la madera seca que toque. Si el agua cubre la
  // llama se apaga (devuelve false) y ya no vuelve hasta reintentar.
  function torch(x, y) {
    let drops = 0;
    for (let cy = Math.floor(y) - 3; cy < Math.floor(y); cy++) for (let cx = Math.floor(x) - 2; cx <= Math.floor(x) + 2; cx++) {
      if (cells[cy * W + cx] === WATER) drops++;
    }
    if (drops >= 5) return false;
    for (let cy = Math.floor(y - 2.5); cy <= y + 2; cy++) for (let cx = Math.floor(x - 2.5); cx <= x + 2; cx++) {
      if (cx < 0 || cx >= W || cy < 0 || cy >= H || Math.hypot(cx + 0.5 - x, cy + 0.5 - y) > 2.6) continue;
      const i = cy * W + cx;
      if (cells[i] === OIL) igniteOil(i);
      else if (cells[i] === POWDER) explode(i);
      else if (cells[i] === WOOD && Math.random() < 0.02 && wet(i) < 0) ignite(i);
      else if (!cells[i] && !solid[i] && cy + 0.5 < y && Math.random() < 0.03) flame(i);
    }
    return true;
  }

  // Cuánto del melón está bajo el agua (0 a 1), mirando la superficie a sus lados.
  function water(m, half) {
    const top = Math.max(0, Math.floor(m.y - m.b - 6)), bottom = Math.min(H - 1, Math.ceil(m.y + m.b + 1));
    let sum = 0, found = 0, left = 0, right = 0, walls = 0;
    const mid = Math.max(0, Math.min(H - 1, Math.floor(m.y))) * W;
    for (let side = -1; side <= 1; side += 2) {
      const next = Math.round(m.x + side * (half + 1) - 0.5);
      // una pared pegada no es un lado "seco": ahí no cabe el agua
      if (next < 0 || next >= W || solid[mid + next]) walls |= side < 0 ? 1 : 2;
      for (let k = 1; k <= 4; k++) {
        const x = Math.round(m.x + side * (half + k) - 0.5);
        if (x < 0 || x >= W) continue;
        for (let y = top; y <= bottom; y++) {
          const i = y * W + x;
          if (cells[i] === STEAM || ((isWood(cells[i]) || solid[i]) && y < m.y)) continue; // bajo una tapa sigue habiendo agua
          if (solid[i] || isSand(cells[i]) || isWood(cells[i])) break;
          if (isLiquid(cells[i]) && !free(i + W)) { // una gota suelta en el aire no cuenta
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
    return under * ((left || walls & 1) && (right || walls & 2) ? 1 : 0.6);
  }

  // Empuje del vapor retenido bajo el melón: cantidad (0 a 1) y hacia qué lado está.
  const jet = { lift: 0, side: 0 };
  function steam(m, half) {
    place(m, half);
    const reach = half + 3;
    let n = 0, sx = 0;
    for (let y = Math.max(0, Math.floor(m.y)); y <= Math.min(H - 1, m.y + reach); y++) {
      for (let x = Math.max(0, Math.floor(m.x - reach)); x <= Math.min(W - 1, m.x + reach); x++) {
        if (cells[y * W + x] !== STEAM || distance(x + 0.5, y + 0.5) > body.r + 2.5) continue;
        n++; sx += x + 0.5 - m.x;
      }
    }
    jet.lift = Math.min(1, n / cfg.steamFull); jet.side = n ? sx / n / half : 0;
    return jet;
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
      if (solid[to] || isWood(cells[to])) return false; // no atraviesa paredes ni madera
      if (free(to) && distance(tx + 0.5, ty + 0.5) >= body.r) { move(i, to); return true; }
    }
    return false;
  }

  // Apoyos de arena asentada: un contacto por cada extremo del melón.
  function contacts(m, half) {
    const off = half - m.b, reach = m.b + 0.5;
    for (let end = -1; end <= 1; end++) {
      const cx = m.x + Math.cos(m.angle) * off * end, cy = m.y + Math.sin(m.angle) * off * end;
      woodContacts(m, cx, cy);
      if (end === 0) continue; // la arena solo se mira en los extremos
      let sx = 0, sy = 0, deep = 0;
      for (let y = Math.max(0, Math.floor(cy - reach)); y <= Math.min(H - 1, cy + reach); y++) {
        for (let x = Math.max(0, Math.floor(cx - reach)); x <= Math.min(W - 1, cx + reach); x++) {
          const i = y * W + x;
          if (!anchored[i] || isWood(cells[i])) continue;
          const dx = cx - x - 0.5, dy = cy - y - 0.5, d = Math.hypot(dx, dy), pen = reach - d;
          if (pen < -0.05 || d < 0.01 || dy / d > 0.5) continue; // lo que está encima no sostiene
          const weight = Math.max(0.02, pen);
          sx += dx / d * weight; sy += dy / d * weight; deep = Math.max(deep, pen);
        }
      }
      const len = Math.hypot(sx, sy);
      if (len) addContact(m, cx, cy, sx / len, sy / len, Math.min(deep, 1), true);
    }
  }

  function addContact(m, cx, cy, nx, ny, depth, sandy) {
    if (m.count === m.contacts.length) return;
    const k = m.contacts[m.count++];
    k.nx = nx; k.ny = ny; k.depth = depth;
    k.rx = cx - nx * m.b - m.x; k.ry = cy - ny * m.b - m.y; k.jn = 0; k.jt = 0; k.sand = sandy; k.edge = !sandy; k.pad = null; k.belt = 0;
  }

  // La madera es rígida, como la piedra: cuenta el punto más cercano de cada tabla,
  // por cualquier lado, y un segundo apoyo si hay un rincón.
  const best = [{ d: 0, nx: 0, ny: 0 }, { d: 0, nx: 0, ny: 0 }];
  function woodContacts(m, cx, cy) {
    const reach = m.b + 0.05;
    best[0].d = best[1].d = Infinity;
    for (let y = Math.max(0, Math.floor(cy - reach)); y <= Math.min(H - 1, cy + reach); y++) {
      for (let x = Math.max(0, Math.floor(cx - reach)); x <= Math.min(W - 1, cx + reach); x++) {
        if (!isWood(cells[y * W + x])) continue;
        const dx = cx - Math.max(x, Math.min(x + 1, cx)), dy = cy - Math.max(y, Math.min(y + 1, cy));
        const d = Math.hypot(dx, dy);
        if (d > reach || d < 0.01) continue;
        const nx = dx / d, ny = dy / d, same = nx * best[0].nx + ny * best[0].ny > 0.7;
        if (d < best[0].d) {
          if (!same) Object.assign(best[1], best[0]);
          best[0].d = d; best[0].nx = nx; best[0].ny = ny;
        } else if (!same && d < best[1].d) { best[1].d = d; best[1].nx = nx; best[1].ny = ny; }
      }
    }
    for (const c of best) if (c.d <= reach) addContact(m, cx, cy, c.nx, c.ny, m.b - c.d, false);
  }

  // Cuánta arena y madera rodean al melón: si baja, le han quitado apoyo.
  function around(m, half) {
    place(m, half);
    const reach = half + 2;
    let n = 0;
    for (let y = Math.max(0, Math.floor(m.y - reach)); y <= Math.min(H - 1, m.y + reach); y++) {
      for (let x = Math.max(0, Math.floor(m.x - reach)); x <= Math.min(W - 1, m.x + reach); x++) {
        const c = cells[y * W + x];
        if ((isSand(c) || isWood(c)) && distance(x + 0.5, y + 0.5) < body.r + 1.5) n++;
      }
    }
    return n;
  }

  const DENSITY = { sand: 0.12, water: 0.25, wood: 1, fire: 0.08, steam: 0.12, oil: 0.25, powder: 0.12 };
  // Coloca de golpe el material dibujado en un nivel.
  function load(data) {
    for (let i = 0; i < N; i++) {
      const c = solid[i] ? 0 : data[i];
      cells[i] = c; moving[i] = flow[i] = 0; anchored[i] = isWood(c) ? 1 : 0;
      if (c === BURNING) ignite(i);
      if (c === FIRE) flame(i);
      if (c === STEAM) boil(i);
      if (c === OILFIRE) igniteOil(i);
    }
  }

  // Pinta con el dedo; como mucho "max" celdas. Devuelve cuántas ha gastado.
  function paint(px, py, radius, m, half, type = 'sand', max = Infinity, rate = 1, zones = null) {
    place(m, half);
    let used = 0;
    for (let y = Math.floor(py - radius); y <= py + radius; y++) {
      for (let x = Math.floor(px - radius); x <= px + radius; x++) {
        if (used >= max) return used;
        if (x < 0 || x >= W || y < 0 || y >= H || Math.hypot(x + 0.5 - px, y + 0.5 - py) > radius) continue;
        const i = y * W + x;
        if (type === 'fire' && cells[i] === POWDER) { explode(i); used++; continue; }
        if (type === 'fire' && cells[i] === WOOD) { if (Math.random() < 0.05) { ignite(i); used++; } continue; }
        if (type === 'fire' && cells[i] === OIL) { if (Math.random() < 0.1) { igniteOil(i); used++; } continue; }
        if (type === 'fire' && cells[i] === WATER) { if (Math.random() < 0.03) { boil(i); used++; } continue; } // hervir
        if (!free(i) || Math.random() > DENSITY[type] * rate) continue;
        if (zones && !zones.some(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1)) continue;
        // el vapor es un chorro: también entra por debajo del melón
        if (type === 'steam') { if (y + 0.5 > m.y || distance(x + 0.5, y + 0.5) >= body.r) { boil(i); used++; } continue; }
        if (type === 'fire') { flame(i); used++; continue; }
        if (distance(x + 0.5, y + 0.5) < body.r + (type === 'wood' ? 0.5 : 0)) continue;
        flow[i] = 0;
                used++;
        if (type === 'wood') { cells[i] = WOOD; anchored[i] = 1; moving[i] = 0; continue; }
        cells[i] = type === 'water' ? WATER : type === 'oil' ? OIL : type === 'powder' ? POWDER : 1 + (Math.random() * 3 | 0); moving[i] = 1; anchored[i] = 0;
      }
    }
    return used;
  }

  // Puerta: maciza de y0 a y1; el hueco que deja hasta "full" vuelve a ser el terreno.
  function gate({ x0, y0, x1, y1, full }) {
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, full); y++) {
      for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, x1); x++) {
        const i = y * W + x, shut = y + 0.5 < y1;
        solid[i] = shut ? 1 : base[i];
        if (shut) { cells[i] = 0; anchored[i] = moving[i] = 0; }
      }
    }
  }

  // Arena ya posada dentro de un rectángulo: lo que pesa sobre un botón.
  function weight(x0, y0, x1, y1) {
    let n = 0;
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, y1); y++) {
      for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, x1); x++) {
        if (isSand(cells[y * W + x]) && !moving[y * W + x]) n++;
      }
    }
    return n;
  }

  // Cinta: cada columna de arena que descansa en ella avanza una celda entera.
  function carry({ x0, x1, y0, r, u }, m, half) {
    place(m, half);
    const dir = Math.sign(u), row = Math.ceil(y0 - r - 0.5) - 1;
    const from = Math.max(1, Math.floor(Math.min(x0, x1))), to = Math.min(W - 2, Math.floor(Math.max(x0, x1)));
    // se empieza por delante, para que cada grano avance una sola vez
    for (let x = dir > 0 ? to : from; x >= from && x <= to; x -= dir) {
      for (let y = row; y > 0 && isSand(cells[y * W + x]); y--) {
        const i = y * W + x;
        if (!free(i + dir) || distance(x + dir + 0.5, y + 0.5) < body.r) continue;
        move(i, i + dir, 0); anchored[i + dir] = 1;
      }
    }
  }

  // Hasta dónde llega el aire: lo cortan paredes, piezas, madera y arena posada.
  function reach(x, y, dx, dy, max) {
    for (let d = 2.5; d < max; d++) {
      const cx = Math.floor(x + dx * d), cy = Math.floor(y + dy * d);
      if (cx < 0 || cx >= W || cy >= H) return d;
      if (cy < 0) continue;
      const i = cy * W + cx, c = cells[i];
      if (solid[i] || c === 5 || c === 6 || (isSand(c) && !moving[i])) return d;
    }
    return max;
  }

  // Vacía de arena un rectángulo (el cubo de la catapulta al disparar).
  function empty(x0, y0, x1, y1) {
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, y1); y++) {
      for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, x1); x++) {
        const i = y * W + x;
        if (isSand(cells[i])) cells[i] = anchored[i] = moving[i] = 0;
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

  return { W, H, cells, reset, step, displace, contacts, around, water, steam, load, paint, erase, gate, weight, carry, reach, empty, torch, blast };
}
if (typeof module !== 'undefined') module.exports = { createSand };
