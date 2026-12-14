// Координаты дороги: перед велосипедом z < 0. Зебра занимает 3,2 метра.
export function atCrosswalk(marked, z, step, height) {
  return marked && height < 0.04 && z < -1.6 && z + step >= -1.6;
}

export function hornCandidate(things, targetX, height, speed) {
  if (height > 0.4) return;
  return things.find(({ position: p, userData: d }) => {
    if (d.type !== 'vehicle' || d.halted || d.waiting || d.turn || d.flung || d.gone || d.ramp) return false;
    if ((!d.moving && !d.oncoming) || Math.abs(p.x - targetX) > 1.15) return false;
    const gap = Math.abs(p.z) - d.halfLen;
    return gap > 0.6 && gap < (p.z < 0 ? Math.min(25, speed * 0.78) : 6);
  });
}

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export function trafficMix({ id, position: p, userData: d }, x) {
  if (d.flung || d.gone || d.waiting || Math.abs(p.z) > 36) return null;
  const dx = p.x - x, range = Math.hypot(dx, Math.max(0, Math.abs(p.z) - d.halfLen));
  if (range >= 32) return null;
  const truck = d.halfLen > 3.2 || d.height > 2.3;
  const running = !d.halted && (d.moving || d.oncoming || d.turn);
  const doppler = Math.tanh(-p.z / 6) * (d.oncoming ? 0.11 : 0.064);
  return {
    sound: truck ? 'diesel' : 'motor',
    gain: (running ? 0.095 : 0.023) * (1 - range / 32) ** 2,
    pan: clamp(dx / (5 + Math.abs(p.z) * 0.25), -0.94, 0.94),
    rate: (truck ? 0.78 : 0.95) + ((id * 17) % 29) * 0.008 + doppler - (running ? 0 : 0.16),
  };
}

const files = 'jump1 jump2 coin crash drink shield spring magnet break land horn bell motor diesel chain road air park ignition turbine'.split(' ');
const pitches = [1, 1.122, 1.26, 1.498, 1.682, 1.498, 1.26, 1.122];

export function createAudio(button) {
  let ctx, bus, playing = false, muted = false, nextBell = 0, nextHorn = 0, lastCoin = -1, note = 0;
  const buffers = new Map(), loops = new Map(), hits = new Set();
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) button.hidden = true;
  try { muted = localStorage.getItem('velo-muted') === '1'; } catch { /* private tab */ }
  // Скачиваем до первого нажатия. Контекст и воспроизведение — только по жесту.
  const urls = files.map(name => fetch('./audio/' + name + '.mp3').then(r => {
    if (r.ok) return r.arrayBuffer();
  }).catch(() => null));
  function sync() {
    const off = muted || document.hidden;
    button.setAttribute('aria-label', muted ? 'Включить звук' : 'Выключить звук');
    button.setAttribute('aria-pressed', String(!muted));
    if (ctx) (off ? ctx.suspend() : ctx.resume()).catch(() => {});
  }
  function unlock() {
    if (!Audio || muted || document.hidden) return;
    if (!ctx) {
      try { ctx = new Audio(); } catch { button.hidden = true; return; }
      bus = ctx.createGain();
      bus.gain.value = 0.82;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -12;
      limiter.ratio.value = 5;
      bus.connect(limiter).connect(ctx.destination);
      urls.forEach(async (pending, i) => {
        const bytes = await pending;
        if (bytes) try { buffers.set(files[i], await ctx.decodeAudioData(bytes)); }
        catch { console.warn('Не удалось декодировать звук', files[i]); }
      });
    }
    sync();
  }
  button.addEventListener('pointerdown', e => e.stopPropagation());
  button.addEventListener('keydown', e => e.stopPropagation());
  button.addEventListener('click', () => {
    muted = !muted;
    try { localStorage.setItem('velo-muted', muted ? '1' : '0'); } catch { /* private tab */ }
    if (!muted) unlock();
    sync();
    button.blur();
  });
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', () => ctx?.suspend().catch(() => {}));
  window.addEventListener('pageshow', sync);
  sync();

  function play(name, gain, rate = 1, pan = 0, loop = false) {
    const buffer = buffers.get(name);
    if (!buffer || muted || !ctx || document.hidden) return;
    const src = ctx.createBufferSource(), vol = ctx.createGain();
    const stereo = ctx.createStereoPanner?.();
    src.buffer = buffer;
    src.loop = loop;
    src.playbackRate.value = rate;
    vol.gain.value = loop ? 0 : gain;
    src.connect(vol);
    if (stereo) {
      stereo.pan.value = pan;
      vol.connect(stereo).connect(bus);
    } else vol.connect(bus);
    const v = { src, vol, stereo };
    src.onended = () => { hits.delete(v); src.disconnect(); vol.disconnect(); stereo?.disconnect(); };
    if (!loop) hits.add(v);
    src.start(0, loop ? Math.random() * buffer.duration : 0);
    return v;
  }
  function fade(v) {
    v.vol.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    v.src.stop(ctx.currentTime + 0.13);
  }
  function bed(key, sound, gain, rate = 1, pan = 0) {
    const v = loops.get(key) || play(sound, gain, rate, pan, true);
    if (!v) return;
    loops.set(key, v);
    v.vol.gain.setTargetAtTime(gain, ctx.currentTime, 0.055);
    v.src.playbackRate.setTargetAtTime(rate, ctx.currentTime, 0.07);
    v.stereo?.pan.setTargetAtTime(pan, ctx.currentTime, 0.06);
  }
  function stop() {
    playing = false;
    loops.forEach(fade);
    loops.clear();
  }
  return {
    start() {
      stop();
      hits.forEach(fade);
      unlock();
      playing = true;
      lastCoin = -1;
      nextBell = nextHorn = 0;
    },
    stop,
    jump() { play(Math.random() < .5 ? 'jump1' : 'jump2', .46, .93 + Math.random() * .14); },
    coin(time) {
      if (time - lastCoin < .032) return;
      note = time - lastCoin < .42 ? (note + 1) % pitches.length : 0;
      lastCoin = time;
      play('coin', .19, pitches[note]);
    },
    bonus(kind) { play(({ bar:'drink', helmet:'shield', magnet:'magnet', spring:'spring', jet:'ignition' })[kind], .42); },
    eject() { play('crash', .40, 1.26); play('break', .33, .75); },
    hit(shielded) { play(shielded ? 'break' : 'crash', shielded ? .38 : .64, .94 + Math.random() * .12); },
    land(force) { play('land', clamp(force * .21, .07, .34), .92 + Math.random() * .16); },
    crossing(time) {
      if (playing && time >= nextBell && Math.random() < .36) {
        nextBell = time + 9;
        play('bell', .22, .96 + Math.random() * .08);
      }
    },
    cutIn(things, x, game) {
      if (!playing || game.time < nextHorn) return;
      const v = hornCandidate(things, x, game.y, game.speed);
      if (!v || Math.random() > .62) return;
      nextHorn = game.time + 3.8;
      play('horn', .29, v.userData.halfLen > 3 ? .75 : .94 + v.id % 5 * .045, clamp(x / 6, -.8, .8));
    },
    ride(speed, air, x, vehicles, jet, forest = 0) {
      if (!playing || !ctx || muted || document.hidden) return;
      const pace = clamp(speed / 32, .35, 1.7);
      if (jet) bed('turbine', 'turbine', .147, .81 + pace * .21);
      else if (loops.has('turbine')) { fade(loops.get('turbine')); loops.delete('turbine'); }
      bed('park', 'park', .107 + forest * .112);
      bed('air', 'air', .045 + pace * .063, .68 + pace * .38);
      bed('road', 'road', air ? 0 : (.064 + pace * .032) * (1 - .4 * forest), .58 + pace * .6);
      bed('chain', 'chain', air ? 0 : .062, .55 + pace * .65);
      // Любое число машин на дороге, но одновременно слышны пять ближайших.
      const cars = new Map();
      for (const v of vehicles) {
        const mix = trafficMix(v, x);
        if (mix && forest < 1) { mix.gain *= 1 - forest; cars.set(v.id, mix); }
      }
      const ids = [...cars.keys()].sort((a,b) => cars.get(b).gain - cars.get(a).gain).slice(0,5);
      for (const [key, v] of loops) if (typeof key === 'number' && !ids.includes(key)) {
        fade(v); loops.delete(key);
      }
      for (const id of ids) {
        const { sound, gain, rate, pan } = cars.get(id);
        bed(id, sound, gain, rate, pan);
      }
    },
  };
}
