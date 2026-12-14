// Все локальные координаты парка отсчитываются от фасада. Шаг блоков
// 40 м. Начало поворота, а не ворота, привязано к показаниям одометра.
export const ENTRY = -180, EXIT = 780;
export const TURN_LENGTH = 40;
export const TURN_RADIUS = TURN_LENGTH * 2 / Math.PI;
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
  if (s <= 0) return { x: 0, z: -s, angle: 0 };
  if (s >= TURN_LENGTH) return { x: TURN_RADIUS + s - TURN_LENGTH, z: -TURN_RADIUS, angle: Math.PI / 2 };
  const angle = s / TURN_RADIUS;
  return { x: TURN_RADIUS * (1 - Math.cos(angle)), z: -TURN_RADIUS * Math.sin(angle), angle };
}

export function parkTurn(p) {
  if (p >= 420 && p < 754) return { start: 678 - p, slope: -.91 };
  return null;
}

export function parkRow(block, previous, random = Math.random) {
  const choices = [0, 1, 2].filter(l => Math.abs(previous - l) === 1);
  const free = block === 2 ? 1 : random() < .22 ? previous : choices[Math.floor(random() * choices.length)];
  const busy = [0, 1, 2].filter(l => l !== free);
  if (random() < .5) busy.reverse();
  const count = block >= 5 && block % 4 !== 0 && random() < .64 ? 2 : 1;
  const people = busy.slice(0, count).map((lane, i) => ({
    lane, pram: i === 0 && (block % 3 === 2 || random() < .34),
    toward: i === 0 || random() < .5, variant: Math.floor(random() * 5),
  }));
  return { free, people };
}

export function meetsWalker(dx, z, height, pram) {
  return Math.abs(dx) < (pram ? 1.02 : .83) && Math.abs(z) < (pram ? 1.78 : 1.08) && height < 1.72;
}
