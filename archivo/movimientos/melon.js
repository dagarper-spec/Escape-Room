// Cuerpo rígido elíptico: posición, ángulo y sus velocidades.
function createMelon(x, y, angle, cfg) {
  const a = cfg.melonSize, b = a / cfg.ratio;
  return {
    x, y, angle, vx: 0, vy: 0, w: 0, a, b,
    side: cfg.mode !== 'tumble', roll: 0, // roll: giro sobre el eje largo
    spin: ['mix', 'spin', 'top'].includes(cfg.mode), yaw: 0, // yaw: giro hacia el espectador (0 = perfil)
    wheel: cfg.mode === 'spin' || cfg.mode === 'mix', mix: cfg.mode === 'mix', face: 0, phase: 'oval', target: 0, dir: 1, yawSpeed: 0, // solo en 'girando' y 'mixto'
    from: 0, brakeSpeed: 0, progress: 0,
    slowTime: 0, stuckTime: 0, stuckX: x, stuckY: y,
    invMass: 1, invI: 4 / (a * a + b * b),
    still: 0, asleep: false,
    // contactos reservados de antemano (sin crear objetos en cada paso)
    contacts: Array.from({ length: 8 }, () => ({ rx: 0, ry: 0, nx: 0, ny: 0, depth: 0, jn: 0, jt: 0, bounce: 0 })),
    count: 0,
  };
}

// Punto de la elipse más avanzado en la dirección (dx, dy), relativo al centro.
function support(m, dx, dy, out) {
  const c = Math.cos(m.angle), s = Math.sin(m.angle);
  const lx = c * dx + s * dy, ly = -s * dx + c * dy;
  const k = Math.hypot(m.a * lx, m.b * ly);
  const px = m.a * m.a * lx / k, py = m.b * m.b * ly / k;
  out.rx = c * px - s * py;
  out.ry = s * px + c * py;
}

function findContacts(m, segments) {
  m.count = 0;
  for (const g of segments) {
    if (m.count === m.contacts.length) break;
    const k = m.contacts[m.count];
    support(m, -g.nx, -g.ny, k);
    const px = m.x + k.rx - g.x0, py = m.y + k.ry - g.y0;
    const depth = -(px * g.nx + py * g.ny);
    const along = px * g.tx + py * g.ty;
    if (depth < -0.05 || depth > m.b * 1.5 || along < 0 || along > g.len) continue;
    k.nx = g.nx; k.ny = g.ny; k.depth = depth; k.jn = 0; k.jt = 0;
    m.count++;
  }
}

// Medio largo visible: al girar hacia el espectador el óvalo se acorta.
function halfLength(m) {
  return m.spin ? Math.hypot(m.a * Math.cos(m.yaw), m.b * Math.sin(m.yaw)) : m.a;
}

// De lado y girando: dos círculos a lo largo del eje, para que se tumbe siguiendo el suelo.
function findSideContacts(m, segments) {
  m.count = 0;
  const off = halfLength(m) - m.b, ax = Math.cos(m.angle) * off, ay = Math.sin(m.angle) * off;
  for (const g of segments) {
    for (let end = -1; end <= 1; end += 2) {
      if (m.count === m.contacts.length) return;
      const cx = m.x + ax * end, cy = m.y + ay * end;
      const depth = m.b - ((cx - g.x0) * g.nx + (cy - g.y0) * g.ny);
      const along = (cx - g.x0) * g.tx + (cy - g.y0) * g.ty;
      if (depth < -0.05 || depth > m.b * 1.5 || along < 0 || along > g.len) continue;
      const k = m.contacts[m.count++];
      k.rx = cx - g.nx * m.b - m.x; k.ry = cy - g.ny * m.b - m.y;
      k.nx = g.nx; k.ny = g.ny; k.depth = depth; k.jn = 0; k.jt = 0;
    }
  }
}

// Rodar sobre el eje largo: solo dos tercios de la gravedad aceleran (como un cilindro).
function rollSideways(m, cfg) {
  let nx = 0, ny = 0;
  for (let i = 0; i < m.count; i++) { nx += m.contacts[i].nx; ny += m.contacts[i].ny; }
  const len = Math.hypot(nx, ny);
  if (!len) return;
  nx /= len; ny /= len;
  const tx = -ny, ty = nx, dt = cfg.step;
  let v = m.vx * tx + m.vy * ty;
  const pull = cfg.gravity * ty;
  // con poco rozamiento no llega a rodar del todo y resbala más
  v -= Math.sign(pull) * Math.min(Math.abs(pull) / 3, cfg.friction * cfg.gravity * Math.abs(ny)) * dt;
  v -= Math.sign(v) * Math.min(Math.abs(v), cfg.rollResist * cfg.gravity * dt);
  const d = v - (m.vx * tx + m.vy * ty);
  m.vx += tx * d; m.vy += ty * d;
}

// Peonza: el melón rota según avanza y, al frenar, su peso lo vuelve a tumbar en óvalo.
function spinMelon(m, cfg) {
  const tx = Math.cos(m.angle), ty = Math.sin(m.angle);
  const v = m.vx * tx + m.vy * ty;
  if (Math.abs(v) > 6) m.yaw += v / cfg.spinRadius * cfg.step;
  else {
    const rest = Math.round(m.yaw / Math.PI) * Math.PI, max = 4 * cfg.step;
    m.yaw += Math.max(-max, Math.min(max, rest - m.yaw));
  }
  alignToGround(m);
}

// Girando: ¿de verdad se va a parar? Al dar la vuelta en una cuesta la velocidad
// pasa por cero, pero la pendiente lo va a mover otra vez: eso no cuenta.
function isStopping(m, speed, cfg) {
  if (Math.hypot(m.x - m.stuckX, m.y - m.stuckY) > 0.15) { m.stuckX = m.x; m.stuckY = m.y; m.stuckTime = 0; }
  else m.stuckTime += cfg.step;
  const flat = Math.abs(Math.sin(m.angle)) * 2 / 3 <= cfg.rollResist;
  m.slowTime = m.count && flat && speed < cfg.faceOff ? m.slowTime + cfg.step : 0;
  return m.slowTime > 0.1 || m.stuckTime > 0.5; // en llano, o atascado contra algo
}

// Mixto: la cara más cercana (rabito de frente) tras una vuelta larga hacia donde va.
function introTurn(m) {
  const turn = 2 * Math.PI, ahead = m.yaw + m.dir * Math.PI;
  return -Math.PI / 2 + (m.dir > 0 ? Math.ceil : Math.floor)((ahead + Math.PI / 2) / turn) * turn;
}

// Endereza las rayas sin salto visible: de frente se repiten cada 1/9 de vuelta.
function trimFace(m) {
  const period = 2 * Math.PI / STRIPES;
  m.face -= Math.round(m.face / period) * period;
}

// Girando y mixto: con velocidad rueda de frente; casi parado, un cuarto de vuelta y un balanceo.
const STRIPES = 9; // de frente, girar 1/9 de vuelta se ve idéntico
function wheelMelon(m, cfg) {
  const dt = cfg.step, v = m.vx * Math.cos(m.angle) + m.vy * Math.sin(m.angle), speed = Math.abs(v);
  const stopping = isStopping(m, speed, cfg);
  const flat = Math.abs(Math.sin(m.angle)) * 2 / 3 <= cfg.rollResist;
  const still = m.phase === 'oval' || m.phase === 'top';
  if (still && speed > cfg.faceOn) {
    if (speed > 1) m.dir = Math.sign(v);
    m.phase = m.mix ? 'intro' : 'face';
    if (m.mix) m.target = introTurn(m);
  } else if (m.mix && m.phase === 'face' && m.count && flat && speed < cfg.brakeAt && speed > cfg.faceOff) {
    m.phase = 'brake';
    m.from = m.yaw;
    m.brakeSpeed = speed;
    m.progress = 0;
    m.target = Math.round((m.yaw + m.dir * 1.5 * Math.PI) / Math.PI) * Math.PI;
    trimFace(m);
  } else if (m.phase === 'brake' && speed > m.brakeSpeed + 5) {
    m.phase = 'face'; // lo han vuelto a lanzar
  } else if (!still && stopping) {
    if (m.phase !== 'brake') {
      m.target = Math.round((m.yaw + m.dir * Math.PI / 2) / Math.PI) * Math.PI;
      trimFace(m);
    }
    m.phase = 'top';
    m.yawSpeed = 0;
  }

  if (m.phase === 'face') {
    if (speed > 1) m.dir = Math.sign(v);
    // rabito hacia el espectador (yaw = -90°), por el camino más corto
    const front = Math.atan2(Math.sin(-Math.PI / 2 - m.yaw), Math.cos(-Math.PI / 2 - m.yaw));
    m.yaw += Math.max(-8 * dt, Math.min(8 * dt, front));
    if (Math.abs(front) < 0.05) m.face += v / m.b * dt; // solo rueda cuando ya es redondo
  } else if (m.phase === 'intro') { // peonza de arranque
    const left = m.target - m.yaw, max = Math.max(4, Math.min(11, Math.abs(left) * 4)) * dt;
    m.yaw += Math.max(-max, Math.min(max, left));
    m.face -= Math.max(-4 * dt, Math.min(4 * dt, m.face));
    if (Math.abs(left) < 0.01) { m.yaw = m.target; m.phase = 'face'; }
  } else {
    if (m.phase === 'brake') { // peonza final: avanza a medida que pierde velocidad
      m.progress = Math.max(m.progress, Math.min(1, (m.brakeSpeed - speed) / (m.brakeSpeed - cfg.faceOff)));
      const left = m.from + (m.target - m.from) * m.progress - m.yaw;
      m.yaw += Math.max(-8 * dt, Math.min(8 * dt, left));
    }
    m.face -= Math.max(-4 * dt, Math.min(4 * dt, m.face)); // endereza las rayas
    if (m.phase === 'top') { // muelle amortiguado: llega, se pasa un poco y se asienta
      const pull = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, m.target - m.yaw));
      m.yawSpeed += (cfg.settleSpring * pull - cfg.settleDamp * m.yawSpeed) * dt;
      m.yawSpeed = Math.max(-9, Math.min(9, m.yawSpeed));
      m.yaw += m.yawSpeed * dt;
      if (Math.abs(m.target - m.yaw) < 0.01 && Math.abs(m.yawSpeed) < 0.08) { m.yaw = m.target; m.phase = 'oval'; }
    }
    // en llano y sin impulso suficiente para rodar, no se queda patinando en óvalo
    if (m.phase !== 'brake' && m.count && flat) m.vx *= 0.97;
  }
  alignToGround(m);
}

// Casi de frente apenas hay apoyo que lo alinee: sigue la pendiente.
function alignToGround(m) {
  let nx = 0, ny = 0;
  for (let i = 0; i < m.count; i++) { nx += m.contacts[i].nx; ny += m.contacts[i].ny; }
  if (!nx && !ny) return;
  const diff = 2 * (Math.atan2(nx, -ny) - m.angle);
  m.w = Math.atan2(Math.sin(diff), Math.cos(diff)) / 2 * 10;
}

function applyImpulse(m, k, ix, iy) {
  m.vx += ix * m.invMass;
  m.vy += iy * m.invMass;
  m.w += (k.rx * iy - k.ry * ix) * m.invI;
}

// Velocidad del punto de contacto proyectada sobre (dx, dy).
function speedAt(m, k, dx, dy) {
  return (m.vx - m.w * k.ry) * dx + (m.vy + m.w * k.rx) * dy;
}

function effectiveMass(m, k, dx, dy) {
  const r = k.rx * dy - k.ry * dx;
  return 1 / (m.invMass + r * r * m.invI);
}

// Impulso externo en un punto del mundo (hoy el dedo; mañana arena o agua).
function push(m, px, py, ix, iy) {
  applyImpulse(m, { rx: px - m.x, ry: py - m.y }, ix, iy);
  wake(m);
}

function wake(m) { m.asleep = false; m.still = 0; }

// ¿Puede quedarse así? El peso debe caer sobre el apoyo y la postura ser estable.
function isBalanced(m) {
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < m.count; i++) {
    min = Math.min(min, m.contacts[i].rx);
    max = Math.max(max, m.contacts[i].rx);
  }
  if (min > 0.15 || max < -0.15) return false; // el centro queda fuera del apoyo
  if (m.count > 1) return true;
  const k = m.contacts[0], height = -(k.rx * k.nx + k.ry * k.ny);
  return height * height < m.a * m.b; // de punta es inestable; tumbado, estable
}

// Un paso fijo: gravedad, choques con rozamiento, avance y reposo.
function stepMelon(m, segments, cfg) {
  if (m.asleep) return;
  const dt = cfg.step;
  m.vy += cfg.gravity * dt;
  if (m.side) findSideContacts(m, segments); else findContacts(m, segments);

  for (let i = 0; i < m.count; i++) {
    const k = m.contacts[i], vn = speedAt(m, k, k.nx, k.ny);
    k.bounce = vn < -20 ? -vn * cfg.restitution : 0; // solo rebota en golpes reales
  }
  for (let it = 0; it < 12; it++) {
    for (let i = 0; i < m.count; i++) {
      const k = m.contacts[i], tx = -k.ny, ty = k.nx;
      let j = (k.bounce - speedAt(m, k, k.nx, k.ny)) * effectiveMass(m, k, k.nx, k.ny);
      const jn = Math.max(0, k.jn + j);
      j = jn - k.jn; k.jn = jn;
      applyImpulse(m, k, k.nx * j, k.ny * j);

      if (m.side) continue; // el agarre lo resuelve rollSideways
      const max = cfg.friction * k.jn;
      j = -speedAt(m, k, tx, ty) * effectiveMass(m, k, tx, ty);
      const jt = Math.max(-max, Math.min(max, k.jt + j));
      j = jt - k.jt; k.jt = jt;
      applyImpulse(m, k, tx * j, ty * j);
    }
  }

  if (m.side) {
    rollSideways(m, cfg);
    if (m.wheel) wheelMelon(m, cfg);
    else if (m.spin) spinMelon(m, cfg);
    else m.roll += (m.vx * Math.cos(m.angle) + m.vy * Math.sin(m.angle)) / m.b * dt;
  }

  m.x += m.vx * dt;
  m.y += m.vy * dt;
  m.angle += m.w * dt;

  // corrige el hundimiento sin añadir velocidad
  for (let i = 0; i < m.count; i++) {
    const k = m.contacts[i], fix = Math.max(0, k.depth - 0.02) * 0.4;
    m.x += k.nx * fix;
    m.y += k.ny * fix;
  }

  // cuanto más despacio, más frena: así el balanceo se apaga pronto
  if (m.count) {
    m.w *= m.side ? 0.97 : Math.abs(m.w) < 2.5 ? 0.985 : 0.997;
    if (!m.side) m.vx *= 0.999;
  }

  // Reposo: tras medio segundo casi sin moverse, se queda clavado.
  const oval = !m.spin || Math.abs(Math.sin(m.yaw)) < 0.01 &&
    (!m.wheel || m.phase === 'oval' && Math.abs(Math.sin(m.face / 2)) < 0.01);
  const slow = oval && isBalanced(m) && Math.hypot(m.vx, m.vy) < 1.5 && Math.abs(m.w) < 0.12;
  m.still = slow ? m.still + dt : 0;
  if (m.still > 0.5) { m.asleep = true; m.vx = m.vy = m.w = 0; }
}
if (typeof module !== 'undefined') module.exports = { createMelon, stepMelon, push, wake, findContacts };
