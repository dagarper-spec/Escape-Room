// Cuerpo rígido elíptico: posición, ángulo y sus velocidades.
function createMelon(x, y, angle, cfg) {
  const a = cfg.melonSize, b = a / cfg.ratio;
  return {
    x, y, angle, vx: 0, vy: 0, w: 0, a, b,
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
  findContacts(m, segments);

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

      const max = cfg.friction * k.jn;
      j = -speedAt(m, k, tx, ty) * effectiveMass(m, k, tx, ty);
      const jt = Math.max(-max, Math.min(max, k.jt + j));
      j = jt - k.jt; k.jt = jt;
      applyImpulse(m, k, tx * j, ty * j);
    }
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
  if (m.count) { m.w *= Math.abs(m.w) < 2.5 ? 0.985 : 0.997; m.vx *= 0.999; }

  // Reposo: tras medio segundo casi sin moverse, se queda clavado.
  const slow = isBalanced(m) && Math.hypot(m.vx, m.vy) < 1.5 && Math.abs(m.w) < 0.12;
  m.still = slow ? m.still + dt : 0;
  if (m.still > 0.5) { m.asleep = true; m.vx = m.vy = m.w = 0; }
}
if (typeof module !== 'undefined') module.exports = { createMelon, stepMelon, push, wake, findContacts };
