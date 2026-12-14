import * as THREE from 'three';
import { cornerPose, TURN_LENGTH, TURN_RADIUS as R } from './park-route.js';

// Логика остаётся в координатах «полоса, дистанция». Перед отрисовкой
// ставим шоссе и аллею перпендикулярно, а предметы между ними — по дуге.
// Матрицы учитываются и тенями, и отсечением камеры. Локальные координаты
// и поворот игровых объектов, используемые физикой, не меняются.
export function createJunctionView() {
  const local = new THREE.Matrix4(), view = new THREE.Matrix4();
  const incoming = new THREE.Matrix4(), outgoing = new THREE.Matrix4();
  const rotated = [];
  function roadFrame(out, s) {
    const {x, z, angle} = cornerPose(s);
    return out.makeRotationY(-angle).setPosition(x, 0, z);
  }
  function atStation(out, s, progress) {
    roadFrame(out, s);
    // Исходный объект уже сдвинут игровым циклом на progress - s.
    out.multiply(local.makeTranslation(0, 0, s-progress)).premultiply(view);
  }
  function apply(object, matrix) {
    object.updateMatrix();
    object.matrix.premultiply(matrix);
    object.matrixAutoUpdate = false;
    rotated.push(object);
  }
  const middle = new THREE.Matrix4();
  return {
    project(progress, chunks, things) {
      if (progress < -310 || progress > 165) return;
      roadFrame(view, progress).invert();
      atStation(incoming, 0, progress);
      atStation(outgoing, TURN_LENGTH, progress);
      for (const c of chunks) {
        // Центральный блок построен в системе координат шоссе.
        const s = progress - c.position.z;
        if (s < TURN_LENGTH) apply(c, incoming);
        else apply(c, outgoing);
      }
      for (const t of things) {
        const s = progress - t.position.z;
        if (s <= 0) apply(t, incoming);
        else if (s >= TURN_LENGTH) apply(t, outgoing);
        else {
          atStation(middle, s, progress);
          apply(t, middle);
        }
      }
    },
    restore() {
      for (const object of rotated) {
        object.matrixAutoUpdate = true;
        object.updateMatrix();
      }
      rotated.length = 0;
    },
  };
}

// Разметку наносим в метрах на общую плоскость обеих улиц,
// чтобы на повороте не было зазоров и мерцания асфальта.
function junctionSurface(canvasTexture) {
  const width = 80, depth = 80;
  const map = canvasTexture(2048, 2048, (c,w,h) => {
    c.scale(w/width,h/depth);
    c.translate(width-R,depth);
    const white = '#fff9e4', asphalt = '#545459';
    c.fillStyle = '#779052'; c.fillRect(R-width,-depth,width,depth);
    c.fillStyle = '#afa89b';
    c.fillRect(-8,-depth,16,depth); c.fillRect(R-width,-R-8,width,16);
    function arc(radius, weight, color) {
      c.beginPath(); c.arc(R,0,radius,Math.PI,1.5*Math.PI);
      c.lineWidth=weight; c.strokeStyle=color; c.stroke();
    }
    arc(R,15,'#afa89b');
    c.fillStyle=asphalt;
    c.fillRect(-5.3,-depth,10.6,depth); c.fillRect(R-width,-R-5.3,width,10.6);
    arc(R,10.6,asphalt);
    for (const side of [-1,1]) {
      c.fillStyle=white;
      c.fillRect(side*5.1,-depth,.13,depth-R-6);
      c.fillRect(R-width,-R+side*5.1,width-R-6,.13);
      for(let k=0;k<6;k++) {
        c.fillRect(side*1.6,-R-15-8*k,.15,4.5);
        c.fillRect(-15-8*k,-R+side*1.6,4.5,.15);
      }
      for(let k=-5;k<=5;k++) {
        c.fillRect(k*.87-.24,-R-10,.48,2.65);
        c.fillRect(-10,-R+k*.87-.24,2.65,.48);
      }
      c.setLineDash([2.4,2]); arc(R+side*1.6,.17,white); c.setLineDash([]);
    }
    arc(R-5.08,.17,white);
    // Указатели на внешней кромке не закрывают рубли в центре.
    for (let d=3;d<TURN_LENGTH;d+=5) {
      const p=cornerPose(d);
      c.save(); c.translate(p.x,p.z); c.rotate(p.angle);
      for(const x of [-4.45,4.45]) {
        c.fillStyle='#ffdd60'; c.beginPath();
        c.moveTo(x-.45,.95);c.lineTo(x-.45,.07);c.lineTo(x,-.93);
        c.lineTo(x+.45,.07);c.lineTo(x+.45,.95);c.lineTo(x,.08);c.closePath();c.fill();
      }
      c.restore();
    }
  });
  map.anisotropy=8;
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(width,depth),new THREE.MeshLambertMaterial({map}));
  surface.rotation.x=-Math.PI/2;
  surface.position.set(R-width/2,.012,-depth/2);
  surface.receiveShadow=true;
  return surface;
}

export function junction({batch, panel, letters, pole, ball, cone, canvasTexture}) {
  const group = new THREE.Group(), b = batch();
  group.name = 'Перекрёсток • Парк Лазутина';
  group.add(junctionSurface(canvasTexture));
  const steel=0x35414a, grey=0x6a7072;
  // Шоссе уходит прямо за светофоры, поперечная улица — налево.
  b.box(0x647c43,-80,-.21,-114,210,.21,228);
  b.box(0x4f5157,0,-.09,-150,10.6,.19,140);
  b.box(0x4f5157,R-145,-.09,-R,130,.19,10.6);
  for(let i=0;i<14;i++) for(const s of [-1,1]) {
    b.box(0xfff8de,s*1.6,.014,-83-8*i,.15,.018,4.6);
    b.box(0xfff8de,R-83-8*i,.014,-R+s*1.6,4.6,.018,.15);
  }
  const lamps = batch();
  function light(x,z) {
    b.part(pole,steel,x,1.83,z,.083,3.7,.083);
    b.box(0x151e21,x,3.63,z,.67,1.72,.38);
    for(let k=0;k<3;k++) {
      (k===2 ? lamps : b).part(ball, k===2 ? 0x1bff82 : 0x283335,
        x,4.14-k*.51,z+.20,.218,.218,.093);
      b.box(steel,x,4.39-k*.51,z+.21,.54,.055,.34);
    }
  }
  for (const side of [-1,1]) {
    light(side*6.25,-3.6);
    light(side*6.5,-R-7.2);
  }
  const green = lamps.finish();
  green.material = new THREE.MeshBasicMaterial({vertexColors:true});
  green.castShadow = green.receiveShadow = false;
  group.add(green);
  // За проездом остаётся фон города. Объекты не попадают в список препятствий.
  for (const side of [-1,1]) {
    for(let i=0;i<7;i++) {
      const x=side*(16.8+(i%3)), z=-R-21-i*18, height=13+(i%4)*4;
      b.box([0xc6c5bb,0xaa9585,0xcdbba2][i%3],x,height/2,z,12.7,height,15);
      b.box(0x696b70,x,height,z,13,.42,15.35);
      for(let floor=3;floor<height-1;floor+=3.1) {
        for(let k=-2;k<=2;k++) {
          b.box(0x415868,x+k*2.42,floor,z+7.55,1.43,1.44,.13);
          b.box(0x405563,x-side*6.38,floor,z+k*2.65,.16,1.51,1.44);
        }
      }
    }
    for(let i=0;i<6;i++) {
      const z=-R-12-i*15;
      b.part(pole,grey,side*7,3.7,z,.094,7.4,.094);
      b.line(grey,[side*7,7.33,z],[side*4.9,8,z],.13);
      b.box(steel,side*4.7,8,z,1,.14,.4);
    }
    for(let j=0;j<17;j++) {
      const x=-16-j*3.7, z=-R+side*(12+(j%3)*2.4);
      b.part(pole,0x674832,x,3,z,.22,6,.22);
      b.part(ball,0x4b7434,x,6+j%3,z,3.95,4.6,3.95);
    }
  }
  for(let j=0;j<5;j++) {
    const x=-13-j*3.9;
    b.part(cone,0x2c5838,x,4.4,-4,2.85,9+j%3,2.85);
  }
  // Зелёный указатель с белой стрелкой обращён к подъезжающему Дане.
  const x=11.55, z=-6.1;
  for(const dx of [-2.3,2.3]) b.part(pole,grey,x+dx,1.9,z,.096,3.8,.096);
  b.box(steel,x,3.48,z,7.72,1.83,.16);
  group.add(b.finish(),panel(7.6,1.75,x,3.48,z+.093,(c,w,h)=>{
    c.fillStyle='#0c593d'; c.fillRect(0,0,w,h);
    c.strokeStyle='#fffbde'; c.lineWidth=6; c.strokeRect(9,9,w-18,h-18);
    letters(c,'ПАРК ЛАЗУТИНА',w*.411,h*.52,94,'#fffde9',w*.731);
    c.lineJoin='round';c.lineCap='round';c.lineWidth=19;
    c.beginPath();c.moveTo(830,128);c.lineTo(973,128);c.lineTo(916,74);
    c.moveTo(973,128);c.lineTo(916,182);c.stroke();
  }));
  // Внешняя группа хранит центр блока, а модель начинается у касательной.
  group.position.z=TURN_LENGTH/2;
  return group;
}
