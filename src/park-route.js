// Все локальные координаты парка отсчитываются от фасада. Шаг блоков
// 40 м. Начало поворота, а не ворота, привязано к показаниям одометра.
// На каждом новом спуске две сопряжённые дуги и участок постоянного наклона.
// Все размеры вдоль траектории, включая показания одометра, в метрах.
export const DROP_LENGTH = 120, EASING_LENGTH = 42;
export const DESCENTS = [
  {start: 340, degrees: 45},
  {start: 780, degrees: 50},
].map(({start, degrees}) => {
  const angle = degrees * Math.PI / 180, radius = EASING_LENGTH / angle;
  const straight = DROP_LENGTH - 2 * EASING_LENGTH;
  const height = 2 * radius * (1 - Math.cos(angle)) + straight * Math.sin(angle);
  const run = 2 * radius * Math.sin(angle) + straight * Math.cos(angle);
  return {start, degrees, angle, radius, height, run};
});
export const ENTRY = -180, EXIT = 780 + DESCENTS.length * DROP_LENGTH;
export const TURN_LENGTH = 40;
// Четверть круга вписана в перекрёсток, до и после неё короткие прямые.
export const TURN_RADIUS = 12;
export const TURN_LEAD = (TURN_LENGTH - Math.PI * TURN_RADIUS / 2) / 2;
export const CROSS_CENTER = TURN_RADIUS + TURN_LEAD;
export const RETURN_START = EXIT - TURN_LENGTH;
const entry = {start: ENTRY, direction: 1};
const exit = {start: RETURN_START, direction: -1};

// Логика, отрисовка и подсказки используют один и тот же перекрёсток.
export const junctionAt = at => at < (ENTRY + RETURN_START) / 2 ? entry : exit;

export function firstGate(random = Math.random) {
  return 2000 + Math.floor(random() * 501) - ENTRY;
}

// От ворот до начала левого поворота. Добавляем петлю на ровном стыке
// после первого спуска, без масштабирования самих спусков и развязок.
export const MIN_RIDE = 1000, MAX_RIDE = 1500;
export const LOOP_START = DESCENTS[0].start + DROP_LENGTH;
export function makeRoute(random = Math.random) {
  const length = MIN_RIDE + Math.floor(random() * (MAX_RIDE - MIN_RIDE + 1));
  const extra = length - RETURN_START;
  const count = Math.max(1, Math.round(extra / TURN_LENGTH));
  const sections = new Map();
  for (let i=0; i<count; i++) {
    const start = LOOP_START + Math.round(extra*i/count);
    const end = LOOP_START + Math.round(extra*(i+1)/count);
    sections.set(start, {index:i, span:end-start});
  }
  const cycles = Math.max(1, Math.round(extra/270));
  const period = extra/cycles;
  // Ограничиваем кривизну, чтобы на самых коротких петлях не было
  // резкого руля. Высота и направление в обоих стыках совпадают.
  const bend = {start:LOOP_START, cycles, length:period,
    amplitude:-Math.min(14,period*period/8200)};
  const hill = {...bend, amplitude:Math.min(3,period*period/23000)};
  const base = terrain(LOOP_START);
  const inLoop = at => at >= LOOP_START && at < LOOP_START+extra;
  // Участки за петлёй сохраняют свои координаты на исходной карте.
  const station = at => at - Math.min(extra, Math.max(0,at-LOOP_START));
  return {
    length, extra, exit:length+TURN_LENGTH, sections, station,
    terrainAt(at) {
      if (!inLoop(at)) return terrain(station(at));
      const local = profile(at,hill);
      return {...base, offset:base.offset+local.offset, slope:local.slope};
    },
    bendAt(at) {
      return inLoop(at) ? profile(at,bend) : bendsAt(station(at));
    },
  };
}

// После петли сетка кварталов смещена на extra метров. К моменту выбора
// следующих ворот оставляем запас под отрисовку и свободный въезд.
export const ROUTE_RESET = 200, DRAW_AHEAD = 300;
export function nextGate(previous, route, random = Math.random) {
  const earliest = route.exit + ROUTE_RESET + DRAW_AHEAD - ENTRY + 100;
  const start = Math.max(2000 + route.extra % TURN_LENGTH, earliest);
  const count = 1 + Math.floor((2500-start)/TURN_LENGTH);
  return previous + start + TURN_LENGTH * Math.floor(random()*count);
}

export const inPark = p => p >= ENTRY && p < EXIT;
export const noTraffic = p => p >= ENTRY - 100 && p < EXIT + 55;

// Четверть окружности между двумя прямыми. Для камеры и объектов
// используется одна касательная, чтобы при въезде не менялась полоса.
export function cornerPose(s, direction = 1) {
  if (s <= TURN_LEAD) return { x: 0, z: -s, angle: 0 };
  if (s >= TURN_LENGTH - TURN_LEAD)
    return { x: direction * (CROSS_CENTER + (s - TURN_LENGTH)), z: -CROSS_CENTER, angle: direction * Math.PI / 2 };
  const angle = (s - TURN_LEAD) / TURN_RADIUS;
  return { x: direction * TURN_RADIUS * (1 - Math.cos(angle)), z: -TURN_LEAD - TURN_RADIUS * Math.sin(angle), angle: direction * angle };
}

export const CITY_LANES = [-3.2, 0, 3.2];
export const PARK_LANES = [-1.8, 1.8];
export const MERGE = ENTRY + TURN_LENGTH - TURN_LEAD;
export const SPLIT = RETURN_START - 16;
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

// Повороты и высота считаются от одометра. Для рельефа и камеры
// используются одни и те же косинусные дуги с горизонтальными стыками.
export const BENDS = {start: 20, length: 320, amplitude: 15, cycles: 2};
export const HILLS = [
  {start: 40,  length: 180, amplitude: 2.75}, // +5,5 м
  {start: 220, length: 120, amplitude: 6},    // +12 м
  {start: 340 + DROP_LENGTH, length: 160, amplitude: 2.5},  // +5 м
  {start: 500 + DROP_LENGTH, length: 140, amplitude: 7},    // +14 м
];
const level = {offset: 0, slope: 0, curvature: 0};
export function profile(at, wave) {
  const d = at - wave.start;
  if (d <= 0 || d >= wave.length * (wave.cycles ?? 1)) return level;
  const k = 2 * Math.PI / wave.length;
  return {
    offset: wave.amplitude * (1 - Math.cos(k*d)),
    slope: wave.amplitude * k * Math.sin(k*d),
    curvature: wave.amplitude * k*k * Math.cos(k*d),
  };
}

// Вставленные прямые спуски не сдвигают монеты, пешеходов и виражи
// относительно старых холмов. Возвращаем исходную дистанцию вне вставок.
export function originalStation(at) {
  let station = at;
  for (const drop of DESCENTS) station -= Math.max(0,Math.min(DROP_LENGTH,at-drop.start));
  return station;
}

export const descentAt = at => DESCENTS.find(d => at >= d.start && at < d.start+DROP_LENGTH);
export function bendsAt(at) {
  return descentAt(at) ? level : profile(originalStation(at), BENDS);
}

export function terrain(at) {
  let offset = 0, shortening = 0;
  for (const {start, angle, radius, height, run} of DESCENTS) {
    const d = at - start;
    if (d < 0) break;
    if (d >= DROP_LENGTH) {
      offset -= height;
      shortening += DROP_LENGTH - run;
      continue;
    }
    // Нижняя дуга симметрична верхней. В средней части угол удерживается
    // точно, а не только в одной точке на вершине синусоиды.
    const lower = d > DROP_LENGTH - EASING_LENGTH;
    const along = lower ? DROP_LENGTH-d : d;
    const pitch = -Math.min(angle, along/radius);
    const straight = Math.max(0,along-EASING_LENGTH);
    const x = -radius*Math.sin(pitch) + straight*Math.cos(pitch);
    const y = radius*(1-Math.cos(pitch)) - straight*Math.sin(pitch);
    return {
      offset: offset - (lower ? height-y : y),
      shortening: shortening + d - (lower ? run-x : x),
      slope: Math.tan(pitch), pitch,
    };
  }
  const hill = HILLS.find(h => at >= h.start && at < h.start+h.length);
  const local = hill ? profile(at,hill) : level;
  return {offset: offset+local.offset, shortening, slope: local.slope, pitch: 0};
}

// Проезжаем вираж с небольшой плавной потерей скорости. Чем ниже
// исходный темп, тем меньше приходится сбрасывать. Множители идут после.
export function speedAtTurn(cruising, initial, progress) {
  const weight = ease((progress+40)/40) * ease((TURN_LENGTH+36-progress)/36);
  return cruising - .30 * (cruising-initial) * weight;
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
