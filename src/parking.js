import * as THREE from 'three';

// Два блока по 40 м перед входом. В каждой половине два ряда
// обращены к общему проезду, между секциями оставляем поперечный проезд.
const BAY = 2.85, DEPTH = 5.3, EDGE = 7.5, WIDTH = 32;
const coats = [
  0xededeb, 0xadb6bb, 0x253243, 0x871d31, 0xf6f4e9, 0x3b6282,
  0x292c34, 0xc84935, 0x58666a, 0xddd9c9, 0x285346, 0x264888,
];

export function parkingPlan(index) {
  if (index !== -1 && index !== -2) return [];
  // Не затрагиваем случайные числа, от которых зависит игровой трафик.
  let state = 7181 - index * 79;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const spaces = [];
  for (const side of [-1, 1]) for (const [row, z] of [14, 3, -3, -14].entries()) {
    for (let j = 0; j < 8; j++) {
      const x = side * (EDGE + 1 + (j + .5) * BAY + (j >= 4 ? 6.2 : 0));
      const filled = random() < .74;
      spaces.push({
        x, z, side, row, width: BAY, depth: DEPTH,
        car: filled ? {
          tint: coats[Math.floor(random() * coats.length)],
          model: Math.floor(random() * 3),
          dir: (row % 2 ? 1 : -1) * (random() < .38 ? -1 : 1),
          offset: (random() - .5) * .32,
        } : null,
      });
    }
  }
  return spaces;
}

// Небольшие седаны, кроссоверы и хетчбэки. Сужение верхних граней
// даёт скос стёкол и капота, общие заготовки идут в статический меш.
function tapered(topWidth, topLength) {
  const g = new THREE.BoxGeometry();
  const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) if (a.getY(i) > 0) {
    a.setX(i, a.getX(i) * topWidth);
    a.setZ(i, a.getZ(i) * topLength);
  }
  g.computeVertexNormals();
  return g;
}
const cabin = tapered(.82, .67), shell = tapered(.97, .95);
const tireRotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1), Math.PI / 2);

function parkedCar(b, space, pole) {
  const { dir, tint, model, offset } = space.car;
  const x = space.x + offset, z = space.z;
  const suv = model === 1, hatch = model === 2;
  const length = hatch ? 3.84 : suv ? 4.62 : 4.47;
  const width = suv ? 1.94 : 1.83, base = suv ? 1.12 : .94;
  const glass = suv ? .61 : .52, top = base + glass;
  const cabLength = length * (suv || hatch ? .79 : .71);
  const mid = z - dir * (suv || hatch ? .23 : .12);
  const trim = 0x232933;
  b.box(trim, x, .34, z, width * .97, .24, length);
  b.part(shell, tint, x, (base+.36)/2, z, width, base-.36, length);
  b.part(cabin, 0x405867, x, base+glass/2, mid, width*.94, glass, cabLength);
  b.box(tint, x, top, mid, width*.79, .09, cabLength*.68);
  for (const side of [-1,1]) {
    const f = z + side * dir * length/2;
    b.box(trim, x, .54, f, side > 0 ? .84 : .55, .23, .074);
    b.box(0xe6e4d8, x, .51, f + side*dir*.05, .43, .106, .02);
    for (const lateral of [-1,1]) {
      b.box(side > 0 ? 0xfff3ce : 0xc92425, x+lateral*.635, base-.195, f, .408, .167, .078);
      const axle = z + side * length * .322;
      b.part(pole, 0x1c1d22, x+lateral*(width/2-.081), .312, axle, .314, .214, .314, tireRotation);
      b.part(pole, 0xa6acb1, x+lateral*(width/2+.028), .312, axle, .185, .026, .185, tireRotation);
    }
    b.line(trim, [x+side*width*.476, base, mid], [x+side*width*.392, top, mid], .054, .118);
    b.box(tint, x+side*width*.521, base+.051, mid+dir*.83, .19, .118, .18);
    if (suv) b.box(trim, x+side*.61, top+.085, mid, .065, .075, cabLength*.58);
  }
}

function paving(spaces, canvasTexture) {
  const map = canvasTexture(768, 960, (c, w, h) => {
    c.fillStyle = '#575a5e'; c.fillRect(0,0,w,h);
    c.scale(w/WIDTH,h/40); c.translate(-EDGE,20);
    c.lineWidth = .102; c.strokeStyle = '#f2f0e1';
    for (const {x, z, row, width, depth, car} of spaces) {
      const cx = Math.abs(x), dir = row % 2 ? 1 : -1;
      c.beginPath();
      c.moveTo(cx-width/2, z+dir*depth/2);
      c.lineTo(cx-width/2, z-dir*depth/2);
      c.lineTo(cx+width/2, z-dir*depth/2);
      c.lineTo(cx+width/2, z+dir*depth/2);
      c.stroke();
      if (car) {
        c.save();
        c.translate(cx+car.offset*Math.sign(x), z);
        c.scale(1.36, 2.63);
        const shade = c.createRadialGradient(0,0,.3,0,0,1);
        shade.addColorStop(0,'#11131be6'); shade.addColorStop(1,'#11131b00');
        c.fillStyle = shade; c.fillRect(-1,-1,2,2);
        c.restore();
      }
    }
    for (const z of [-8.5,8.5]) {
      for (const x of [14,32]) {
        c.save(); c.translate(x,z); c.scale(Math.sign(z),1);
        c.fillStyle='#e8e7d8';
        c.beginPath(); c.moveTo(1.55,0); c.lineTo(.16,-.8); c.lineTo(.16,-.23);
        c.lineTo(-1.55,-.23); c.lineTo(-1.55,.23); c.lineTo(.16,.23); c.lineTo(.16,.8);
        c.closePath(); c.fill(); c.restore();
      }
    }
  });
  map.anisotropy = 8;
  return new THREE.MeshLambertMaterial({map});
}

export function parking(index, {batch, panel, letters, canvasTexture, segPlane, pole, ball, cone}) {
  const g = new THREE.Group(), b = batch();
  const spaces = parkingPlan(index);
  g.name = 'Парковка перед входом';
  g.userData.parking = { capacity: spaces.length, cars: spaces.filter(s => s.car).length };
  for (const space of spaces) if (space.car) parkedCar(b, space, pole);
  const accessMaterial = new THREE.MeshLambertMaterial({color:0x575a5e});
  const steel = 0x47545c, stone = 0xc1bcae;
  for (const side of [-1,1]) {
    const mat = paving(spaces.filter(s => s.side===side), canvasTexture);
    const asphalt = segPlane(WIDTH,40,mat,side*(EDGE+WIDTH/2),-.009,0);
    if (side < 0) { mat.map.repeat.x = -1; mat.map.offset.x = 1; }
    g.add(asphalt);
    // Подъезды с внешней стороны, свободный проход от машины к дорожке.
    const access = index === -2 ? 8.5 : -8.5;
    g.add(segPlane(64,5.7,accessMaterial,side*(EDGE+WIDTH+32),-.009,access));
    for (const z of [-8.5,8.5]) {
      b.box(stone, side*6.4, -.026, z, 2.2, .07, 3.25);
      for (let k=0;k<6;k++) b.box(0xfaf4dd,side*8.02,.005,z+(k-2.5)*.5,1.03,.016,.27);
    }
    for (const z of [-15,0,15]) {
      const len = z === 0 ? 13.6 : 9.7;
      for (const x of [5.45,7.4]) b.box(stone, side*x,.057,z,.16,.192,len);
      for (let k=-3;k<=3;k++) {
        const p = z+k*len/8;
        b.part(ball,k%2 ? 0x547e35 : 0x699143,side*6.46,.21,p,.85,.48,.96);
      }
    }
    // Двойные фонари в островках между рядами.
    for (const x of [6.4,37.8]) {
      b.part(pole,steel,side*x,3.43,0,.089,6.9,.089);
      b.part(pole,stone,side*x,.4,0,.285,.8,.285);
      for (const s of [-1,1]) {
        b.line(steel,[side*x,6.78,0],[side*x,7.22,s*1.9],.12);
        b.box(steel,side*x,7.23,s*2.04,.53,.155,1.09);
        b.box(0xfff7d9,side*x,7.14,s*2.04,.43,.04,.98);
      }
    }
    const x = side*6.51;
    b.part(pole,steel,x,1.72,14.6,.068,3.5,.068);
    b.box(steel,x,3.14,14.6,1.59,1.59,.12);
    g.add(panel(1.56,1.56,x,3.14,14.675,(c,w,h)=>{
      c.fillStyle='#f7f8ed'; c.fillRect(0,0,w,h); c.fillStyle='#1255b6'; c.fillRect(9,9,w-18,h-18);
      letters(c,'P',w/2,h*.55,200,'#fff',w-40);
    },256,256));
    // Лес по дальней границе, с разрывом у бокового въезда.
    for (let j=0;j<16;j++) {
      const z = -18.75+j*2.5;
      if (Math.abs(z-access)<4.6) continue;
      const tx = side*(41.5+(j%3)*1.9);
      b.part(ball,0x426034,tx,1.8,z,3,3.8,3.6);
      b.part(pole,0x573f33,tx,4,z,.29,8,.29);
      for (let k=0;k<3;k++) b.part(cone,k===2 ? 0x416439:0x2b513b,tx,6+2.8*k+(j%4),z,4-k*.82,7,4-k*.82);
    }
  }
  g.add(b.finish());
  return g;
}
