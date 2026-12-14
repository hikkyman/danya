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
  let direction = 1;
  function roadFrame(out, s) {
    const {x, z, angle} = cornerPose(s, direction);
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
    project(progress, chunks, things, side) {
      if (progress < -310 || progress > 165) return;
      direction = side;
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
// На въезде направо уходит велодорожка, на выезде налево — шоссе.
export function cityJunction(root, direction, kit) {
  const { roadKit, curbSegment, segPlane, asphaltMat, grassChunkMat, laneArrow, mergeStatic, box } = kit;
  const crossing = new THREE.Group();
  const end = CROSS_CENTER;
  roadKit(crossing, 'oneway', { gapL:true, gapR:true, parkArm:end, direction });
  crossing.add(segPlane(10.6, end-20, asphaltMat, 0, .012, (end+20)/2));
  for (const side of [-1,1]) {
    curbSegment(crossing, side, 20, end);
    for(let x=-4.4; x<4.5; x+=1.1)
      crossing.add(box(.6,.016,3.2,0xe8e8e8,x,.028,side*9));
  }
  crossing.add(box(10,.016,.38,0xeeeeee,0,.028,12.1));
  for (const side of [-1,0,1]) {
    const arrow=laneArrow(side===direction ? (direction===1?'right':'left') : 'straight');
    arrow.position.set(side*3.2,.035,16.45);
    crossing.add(arrow);
  }
  // Подложка заканчивается на стыке с перпендикулярной улицей.
  crossing.add(segPlane(200+end, end+20, grassChunkMat, direction*(end-200)/2, -.05, (end-20)/2));
  crossing.position.z = TURN_LENGTH/2-end;
  mergeStatic(crossing);
  root.add(crossing);
  root.userData.mergedMeshes = crossing.userData.mergedMeshes;
}

// Геометрию кварталов освобождает последний из использующих её блоков.
// На въезде это перекрёсток, на выезде — сами городские кварталы.
export function extendStreet(root, blocks, direction) {
  const sources = blocks.map(block => {
    const meshes = block.userData.mergedMeshes;
    if (direction === 1) {
      root.userData.mergedMeshes.push(...meshes);
      block.userData.mergedMeshes = [];
    }
    return meshes;
  });
  const ahead = new THREE.Group();
  ahead.name = 'Продолжение шоссе';
  for (let i=0; i<4; i++) {
    for (const mesh of sources[i%2]) {
      const copy = mesh.clone();
      copy.position.z -= CROSS_CENTER - TURN_LENGTH/2 + (i+1)*40;
      copy.castShadow = false;
      ahead.add(copy);
    }
  }
  root.add(ahead);
}

export function junctionSign({batch, panel, letters, pole}, direction) {
  const group = new THREE.Group(), b = batch();
  const entering = direction === 1;
  group.name = entering ? 'Перекрёсток • Парк Лазутина' : 'Перекрёсток • Одинцово';
  const steel=0x35414a, grey=0x6a7072;
  // Зелёный указатель с белой стрелкой обращён к подъезжающему Дане.
  const x=entering ? 12.55 : 10.25, z=-4.8;
  for(const dx of [-2.3,2.3]) b.part(pole,grey,x+dx,1.9,z,.096,3.8,.096);
  b.box(steel,x,3.48,z,7.72,1.83,.16);
  group.add(b.finish(),panel(7.6,1.75,x,3.48,z+.093,(c,w,h)=>{
    c.fillStyle='#0c593d'; c.fillRect(0,0,w,h);
    c.strokeStyle='#fffbde'; c.lineWidth=6; c.strokeRect(9,9,w-18,h-18);
    letters(c,entering?'ПАРК ЛАЗУТИНА':'ОДИНЦОВО',w*(entering ? .411 : .59),h*.52,94,'#fffde9',w*.731);
    if (!entering) { c.translate(w,0); c.scale(-1,1); }
    c.lineJoin='round';c.lineCap='round';c.lineWidth=19;
    c.beginPath();c.moveTo(830,128);c.lineTo(973,128);c.lineTo(916,74);
    c.moveTo(973,128);c.lineTo(916,182);c.stroke();
  }));
  // Внешняя группа хранит центр блока, а модель начинается у касательной.
  group.position.z=TURN_LENGTH/2;
  return group;
}
