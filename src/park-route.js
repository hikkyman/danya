// Все локальные координаты парка отсчитываются от фасада. Шаг блоков
// 40 м. Начало поворота, а не ворота, привязано к показаниям одометра.
export const ENTRY = -180, EXIT = 780;
export const TURN_LENGTH = 40;
// Четверть круга вписана в перекрёсток, до и после неё короткие прямые.
export const TURN_RADIUS = 12;
export const TURN_LEAD = (TURN_LENGTH - Math.PI * TURN_RADIUS / 2) / 2;
export const CROSS_CENTER = TURN_RADIUS + TURN_LEAD;
export const SHORT_TURN = 80;

export function firstGate(shortcut, random = Math.random) {
  const approach = shortcut ? SHORT_TURN : 2000 + Math.floor(random() * 501);
  return approach - ENTRY;
}

// На следующем круге линия уже разбита на блоки. Сохраняем её сетку.
export function nextGate(previous, random = Math.random) {
  return previous + 2000 + TURN_LENGTH * Math.floor(random() * 13);
}

export const inPark = p => p >= ENTRY && p < EXIT;
export const noTraffic = p => p >= ENTRY - 100 && p < EXIT + 55;

// Четверть окружности между двумя прямыми. Для камеры и объектов
// используется одна касательная, чтобы при въезде не менялась полоса.
export function cornerPose(s) {
  if (s <= TURN_LEAD) return { x: 0, z: -s, angle: 0 };
  if (s >= TURN_LENGTH - TURN_LEAD)
    return { x: CROSS_CENTER + s - TURN_LENGTH, z: -CROSS_CENTER, angle: Math.PI / 2 };
  const angle = (s - TURN_LEAD) / TURN_RADIUS;
  return { x: TURN_RADIUS * (1 - Math.cos(angle)), z: -TURN_LEAD - TURN_RADIUS * Math.sin(angle), angle };
}

export const CITY_LANES = [-3.2, 0, 3.2];
export const PARK_LANES = [-1.8, 1.8];
export const MERGE = ENTRY + TURN_LENGTH - TURN_LEAD;
export const SPLIT = EXIT - 16;
export const onCycleway = at => at >= MERGE && at < SPLIT;

function ease(t) {
  const u = Math.max(0, Math.min(1, t));
  return u*u*(3 - 2*u);
}

// Центральная и правая полосы шоссе сходятся в правую велополосу.
// Переход следует за прогрессом вдоль дороги, в том числе для монет.
export function laneX(lane, at) {
  if (!onCycleway(at)) return CITY_LANES[lane];
  const mix = ease((at - MERGE) / TURN_LEAD) * ease((SPLIT - at) / 24);
  return CITY_LANES[lane] + (PARK_LANES[Math.min(1,lane)] - CITY_LANES[lane]) * mix;
}

// Одна и та же функция профиля для камеры и шейдера.
// Два пологих холма по 10 м и две S-образные связки за воротами.
export const WAVES = [
  { start: 20, length: 320, amplitude: 15 },
  { start: 46, length: 300, amplitude: 5 },
];
export function profile(at, wave) {
  const k = 2 * Math.PI / wave.length;
  const d = at - wave.start;
  if (d <= 0 || d >= wave.length*2) return { offset: 0, slope: 0, curvature: 0 };
  return {
    offset: wave.amplitude * (1 - Math.cos(k*d)),
    slope: wave.amplitude * k * Math.sin(k*d),
    curvature: wave.amplitude * k*k * Math.cos(k*d),
  };
}

export function parkTurn(p) {
  if (p >= 420 && p < 754) return { start: 678 - p, slope: -.91 };
  return null;
}

export function parkRow(block, previous, random = Math.random) {
  // Одна встреча на 40 м. Велосипеды слева едут навстречу, справа — попутно.
  const incoming = block === 4 || block === 11;
  const outgoing = block === 7 || block === 14;
  const cyclist = incoming || outgoing;
  const free = block === 2 || incoming ? 1 : outgoing ? 0 : random() < .32 ? previous : 1 - previous;
  const lane = 1 - free;
  const pram = !cyclist && (block % 3 === 2 || random() < .34);
  const toward = cyclist ? lane === 0 : random() < .55;
  return { free, people: [{lane, cyclist, pram, toward, variant: Math.floor(random() * 5)}] };
}

export function meetsWalker(dx, z, height, pram) {
  return Math.abs(dx) < (pram ? 1.02 : .83) && Math.abs(z) < (pram ? 1.78 : 1.08) && height < 1.72;
}
