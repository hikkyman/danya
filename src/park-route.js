// Координаты по длине трассы относительно фасада. Ноль всегда совпадает
// с центром 40-метрового блока, даже при старте с короткого подъезда.
export const GATE = 640, LAP = 1920, SHORTCUT = GATE - 200;
export const ENTRY = -140, EXIT = 780;
export const parkAt = metres => metres % LAP - GATE;
export const inPark = p => p >= ENTRY && p < EXIT;
export const noTraffic = p => p >= ENTRY - 100 && p < EXIT + 55;

// Поворот на подъезде и обратный на выезде. Единая функция для шейдера,
// крена Дани и табличек на обочине.
export function parkTurn(p) {
  if (p >= -380 && p < -38) return { start: -114 - p, slope: .91 };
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
