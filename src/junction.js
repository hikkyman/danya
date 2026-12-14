import * as THREE from 'three';
import { cornerPose, TURN_LENGTH, CROSS_CENTER } from './park-route.js';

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

// На перекрёстке тот же асфальт, разметка и светофоры, что в городе.
// Укороченный правый рукав стыкуется с началом велодорожки.
export function cityJunction(root, previous, kit) {
  const { roadKit, curbSegment, segPlane, asphaltMat, grassChunkMat, laneArrow, mergeStatic, box } = kit;
  const crossing = new THREE.Group();
  const end = CROSS_CENTER;
  roadKit(crossing, 'oneway', { gapL:true, gapR:true, parkArm:end });
  crossing.add(segPlane(10.6, end-20, asphaltMat, 0, .012, (end+20)/2));
  for (const side of [-1,1]) {
    curbSegment(crossing, side, 20, end);
    for(let x=-4.4; x<4.5; x+=1.1)
      crossing.add(box(.6,.016,3.2,0xe8e8e8,x,.028,side*9));
  }
  crossing.add(box(10,.016,.38,0xeeeeee,0,.028,12.1));
  for (const side of [-1,0,1]) {
    const arrow=laneArrow(side===1?'right':'straight');
    arrow.position.set(side*3.2,.035,16.45);
    crossing.add(arrow);
  }
  // Закрываем грунтом только пространство до велодорожки.
  crossing.add(segPlane(200+end, end+20, grassChunkMat, (end-200)/2, -.05, (end-20)/2));
  crossing.position.z = TURN_LENGTH/2-end;
  mergeStatic(crossing);
  root.add(crossing);
  root.userData.mergedMeshes = crossing.userData.mergedMeshes;

  // На прямом продолжении шоссе повторяем оба реальных квартала вместе
  // с тротуарами и фонарями. Буферы этих мешей общие до удаления перекрёстка.
  const sources = previous.map(block => {
    const meshes = block.userData.mergedMeshes;
    root.userData.mergedMeshes.push(...meshes);
    block.userData.mergedMeshes = [];
    return meshes;
  });
  const ahead = new THREE.Group();
  ahead.name = 'Продолжение шоссе';
  for (let i=0; i<4; i++) {
    for (const mesh of sources[i%2]) {
      const copy = mesh.clone();
      copy.position.z -= end - TURN_LENGTH/2 + (i+1)*40;
      copy.castShadow = false;
      ahead.add(copy);
    }
  }
  root.add(ahead);
}

export function junctionSign({batch, panel, letters, pole}) {
  const group = new THREE.Group(), b = batch();
  group.name = 'Перекрёсток • Парк Лазутина';
  const steel=0x35414a, grey=0x6a7072;
  // Зелёный указатель с белой стрелкой обращён к подъезжающему Дане.
  const x=12.55, z=-4.8;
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
