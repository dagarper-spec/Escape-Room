// Piezas comunes de los menús: iconos de línea y hojas que suben desde abajo.

// Reparto de salas en días (lo usan la historia y la pantalla de niveles).
const PER_DAY = 8, DAY_SIZES = {}; // excepciones de tamaño por día (índice desde 0)
const sizeOfDay = d => DAY_SIZES[d] || PER_DAY;
const startOfDay = d => { let n = 0; for (let i = 0; i < d; i++) n += sizeOfDay(i); return n; };
const dayOfRoom = i => { let d = 0; while (i >= startOfDay(d + 1)) d++; return d; };
const countDays = n => n ? dayOfRoom(n - 1) + 1 : 0;
const ICONS = {
  back: 'M15 5 L8 12 L15 19', undo: 'M9 7 L4 12 L9 17 M4 12 H14 a5 5 0 0 1 0 10', erase: 'M4 15 L13 6 L20 13 L13 20 H9 Z M9 11 L16 17',
  note: 'M6 3 H18 V21 H6 Z M9 8 H15 M9 12 H15 M9 16 H13', more: 'M5 12 h.1 M12 12 h.1 M19 12 h.1', retry: 'M19 12 a7 7 0 1 1 -2 -5 M17 3 V8 H12',
  melon: 'M3 12 a9 7 0 1 0 18 0 a9 7 0 1 0 -18 0 M9 5.5 q-3 6.5 0 13 M15 5.5 q3 6.5 0 13 M12 5 V19',
  play: 'M8 5 L19 12 L8 19 Z', edit: 'M4 20 l1-5 L16 4 l4 4 L9 19 Z', name: 'M5 6 H19 M12 6 V19', up: 'M12 19 V5 M6 11 L12 5 L18 11',
  down: 'M12 5 V19 M6 13 L12 19 L18 13', trash: 'M5 7 H19 M9 7 V4 H15 V7 M7 7 L8 20 H16 L17 7',
  plus: 'M12 5 V19 M5 12 H19', list: 'M8 6 H20 M8 12 H20 M8 18 H20 M4 6 h.1 M4 12 h.1 M4 18 h.1', copy: 'M9 9 H20 V20 H9 Z M5 15 H4 V4 H15 V5', key: 'M4 14 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 M11 11 L20 4 M17 6 l2 3',
  stone: 'M4 18 L20 6 M5 20 L21 8 M3 16 L19 4', rock: 'M4 8 H20 V19 H4 Z M4 13 H20 M10 8 V13 M14 13 V19', wood: 'M4 8 H20 V16 H4 Z M8 12 H16',
  spikes: 'M3 19 L7 7 L11 19 L15 7 L19 19', sand: 'M3 19 Q9 19 12 8 Q15 19 21 19 Z', water: 'M12 3 Q19 12 19 15 a7 7 0 0 1 -14 0 Q5 12 12 3 Z',
  torch: 'M10 21 L11 13 H13 L14 21 Z M8 13 H16 M12 3 q5 5 2.5 8 h-5 q-2.5-3 2.5-8',
  powder: 'M10 9 a6 6 0 1 0 0.1 0 M14 10 l3-3 M17 7 q1-3 4-3', crack: 'M5 4 H19 V20 H5 Z M12 4 L9 10 L14 13 L10 20',
  oil: 'M12 3 Q19 12 19 15 a7 7 0 0 1 -14 0 Q5 12 12 3 Z M9 15 h6 M10 18 h4',
  fire: 'M12 3 q1 5 5 8 q3 9 -5 10 q-8 -1 -5 -10 q2 2 3 2 q-1 -5 2 -10 Z',
  pad: 'M3 11 Q12 19 21 11 M3 11 V19 M21 11 V19', belt: 'M5 9 H19 a3 3 0 0 1 0 6 H5 a3 3 0 0 1 0-6 M9 10.5 l2 1.5 -2 1.5 M14 10.5 l2 1.5 -2 1.5',
  fan: 'M12 12 q-2-9 4-7 q3 3-4 7 q9-2 7 4 q-3 3-7-4 q2 9-4 7 q-3-3 4-7 q-9 2-7-4 q3-3 7 4', catapult: 'M4 20 H20 M7 20 L16 9 M14 6 H21 L19 11 H16 Z',
  cup: 'M5 7 V19 H19 V7 M8 14 H16',
  sound: 'M4 9 H8 L13 5 V19 L8 15 H4 Z M16 9 q3 3 0 6 M19 6 q5 6 0 12', muted: 'M4 9 H8 L13 5 V19 L8 15 H4 Z M16 9 L22 15 M22 9 L16 15',
  button: 'M4 18 H20 M8 18 V14 a4 3 0 0 1 8 0 V18', door: 'M6 21 V4 H18 V21 M6 8 H18 M6 12 H18 M6 16 H18',
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

// Rellena cada elemento con data-icon (conservando su texto debajo).
function paintIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach(el => {
    const svg = icon(el.dataset.icon);
    el.insertAdjacentHTML('afterbegin', el.classList.contains('item') ? `<i>${svg}</i>` : svg);
  });
}

// Las hojas van escritas en la página (class="veil"); se cierran tocando fuera o una opción.
function sheet(id, open = true) { document.getElementById(id).hidden = !open; }
document.addEventListener('click', e => {
  const veil = e.target.closest?.('.veil');
  if (veil && (e.target === veil || e.target.closest('[data-close]'))) veil.hidden = true;
});
paintIcons();
