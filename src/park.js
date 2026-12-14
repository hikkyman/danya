import * as THREE from 'three';
import { junction } from './junction.js';
import { parking } from './parking.js';

// Постройки, растения и части фигур собираются один раз. Неподвижные
// цветные детали каждого шаблона отправляются в GPU одним мешем.
export function createPark({ canvasTexture, blob, grassChunkMat, segPlane }) {
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const cube = new THREE.BoxGeometry(), ball = new THREE.IcosahedronGeometry(1, 0);
  const oval = new THREE.IcosahedronGeometry(1, 1), cone = new THREE.ConeGeometry(1, 1, 8);
  const pole = new THREE.CylinderGeometry(1, 1, 1, 8);
  const unit = new THREE.Vector3(0, 1, 0);
  const sunlit = paint.clone();
  sunlit.emissive.setHex(0x2b2926);
  const cache = new Map();
  function template(key, build) {
    if (!cache.has(key)) cache.set(key, build());
    return cache.get(key).clone();
  }
  function batch() {
    const positions = [], normals = [], colors = [];
    const vertex = new THREE.Vector3(), n = new THREE.Vector3(), matrix = new THREE.Matrix4();
    const normalMatrix = new THREE.Matrix3(), q = new THREE.Quaternion(), col = new THREE.Color();
    const xyz = new THREE.Vector3(), scale = new THREE.Vector3();
    function part(geo, tint, x, y, z, w, h, d, rotation) {
      matrix.compose(xyz.set(x, y, z), rotation || q.identity(), scale.set(w, h, d));
      normalMatrix.getNormalMatrix(matrix);
      col.set(tint);
      const { position, normal } = geo.attributes;
      for (let i = 0; i < (geo.index?.count ?? position.count); i++) {
        const j = geo.index ? geo.index.getX(i) : i;
        vertex.fromBufferAttribute(position, j).applyMatrix4(matrix);
        n.fromBufferAttribute(normal, j).applyNormalMatrix(normalMatrix);
        positions.push(vertex.x, vertex.y, vertex.z);
        normals.push(n.x, n.y, n.z);
        colors.push(col.r, col.g, col.b);
      }
    }
    function line(color, a, b, r, depth, round = false) {
      const v = new THREE.Vector3(b[0]-a[0], b[1]-a[1], b[2]-a[2]);
      const length = v.length();
      part(round ? pole : cube, color, (a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2,
        r, length, depth ?? r, q.setFromUnitVectors(unit, v.normalize()));
    }
    function finish() {
      const geometry = new THREE.BufferGeometry();
      for (const [key, array] of [['position',positions], ['normal',normals], ['color',colors]])
        geometry.setAttribute(key, new THREE.Float32BufferAttribute(array, 3));
      const m = new THREE.Mesh(geometry, paint);
      m.castShadow = true; m.receiveShadow = true;
      return m;
    }
    return { part, box: (...args) => part(cube, ...args), line, finish };
  }

  function panel(w,h,x,y,z,draw,tw=1024,th=256) {
    const map = canvasTexture(tw, th, draw);
    map.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w,h), new THREE.MeshBasicMaterial({map, transparent:true, alphaTest:.24}));
    m.position.set(x,y,z);
    return m;
  }
  function letters(c, text, x, y, size, color, width) {
    c.fillStyle = color; c.font = 'bold '+size+'px Arial, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text,x,y,width);
  }
  const wood = 0x392e2b, roof = 0x43383b, plaster = 0xf3e9d6, glass = 0x314e56;
  // Фасад со стороны города. Высота и ширина проезда учитывают камеру,
  // три полосы и прыжок на пружине.
  function gate() {
    const g = new THREE.Group(), {box,line,finish,part} = batch();
    function windowAt(x,y,z,w,h) {
      box(wood,x,y,z,w+.22,h+.2,.13);
      box(glass,x,y,z+.08,w,h,.09);
      box(0x65828c,x,y+h*.28,z+.14,w-.09,h*.32,.04);
      box(wood,x,y,z+.17,.065,h,.07);
      box(0x765846,x,y-h/2-.08,z+.12,w+.38,.12,.34);
    }
    box(plaster,0,7.95,0,14.8,3.3,6);
    box(wood,0,6.34,0,14.9,.24,6.18);
    for (const s of [-1,1]) {
      box(plaster,s*6.35,3.15,0,2.1,6.3,6);
      box(wood,s*5.34,3.16,0,.22,6.4,6.35);
      box(0x867468,s*6.4,.4,0,2.1,.8,6.18);
      box(plaster,s*15.35,3.64,-1.4,16,7.28,6.5);
      box(0x84786a,s*15.35,.44,-1.4,16,.88,6.58);
      for (const dir of [-1,1]) {
        const slab = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0), dir*.52);
        const slabAt = (tint,y,z,h,d) => {
          const offset = new THREE.Vector3(0,y,z).applyQuaternion(slab);
          part(cube,tint,s*15.5,offset.y+8.28,offset.z-1.4+dir*1.99,16.9,h,d,slab);
        };
        slabAt(roof,0,0,.24,4.75);
        for(let i=0;i<10;i++) slabAt(0x554547,.13,i*.45-2.1,.035,.055);
      }
      for (let i=0;i<6;i++) {
        const x = s*(8.7+i*2.62);
        box(wood,x-s*1.31,3.62,1.93,.14,7.26,.18);
        windowAt(x,5.48,1.94,1.05,1.84);
        windowAt(x,2.03,1.94,1.65,2.33);
        for (const sign of [-1,1]) line(wood,[x-1.2*sign,3.4,1.98],[x+1.2*sign,4.48,1.98],.105,.11);
      }
      for (const y of [3.35,4.47,7.16]) box(wood,15.4*s,y,1.97,16.3,.15,.2);
      box(wood,s*7.32,4.82,3.06,.21,9.64,.2);
      box(wood,s*3.85,8,3.06,.16,3.25,.18);
      for(const sign of [-1,1]) line(wood,[s*3.94,7.86+1.34*sign,3.09],[s*7.24,7.86-1.34*sign,3.09],.15,.16);
      windowAt(s*2.05,8.15,3.06,1.35,1.87);
      for(const sign of [-1,1]) line(wood,[s*1.2,6.79+.36*sign,3.12],[s*2.9,6.79-.36*sign,3.12],.12,.12);
      box(wood,6.35*s,3.1,3.07,.16,6.14,.14);
      box(0xe1b563,s*5.9,4.65,3.22,.26,.58,.26);
    }
    const shape = new THREE.Shape();
    shape.moveTo(-8,8.85); shape.lineTo(0,16.65); shape.lineTo(8,8.85); shape.closePath();
    const face = new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{bevelEnabled:false,depth:6}),new THREE.MeshLambertMaterial({color:plaster, emissive:0x46433e}));
    face.position.z=-3; face.receiveShadow=true; face.castShadow=true; g.add(face);
    for(let i=-3;i<=3;i++) {
      const x=i*1.94, top=16.65-Math.abs(x)*.975;
      box(wood,x,(top+9.46)/2,3.07,.14,top-9.46,.14);
    }
    for(const y of [6.38,7.26,9.52]) box(wood,0,y,3.11,14.8,.17,.19);
    for(const s of [-1,1]) {
      line(roof,[0,16.8,0],[s*9.5,7.53,0],.36,7.8);
      line(wood,[0,16.78,3.92],[s*9.5,7.51,3.92],.27,.22);
      line(0x9b9391,[0,16.94,4.04],[s*9.5,7.67,4.04],.056,.05);
    }
    // Две островные клумбы и столбики отмечают границы проезда.
    for (const s of [-1,1]) {
      for(const z of [-7,7]){
        box(0xb8aa92,s*12.1,.24,z,9.3,.49,1.77);
        box(0x4c5e31,s*12.1,.48,z,9.1,.25,1.57);
        for(let j=0;j<19;j++) {
          const x=s*(7.97+j*.46);
          part(ball,j%3?0x587932:0x87a341,x,.73,z,.47,.39,.62);
          part(ball,[0xffcf4d,0xe383b3,0xfff8db][j%3],x,.95,z+.21,.2,.166,.17);
        }
        for (let j=0;j<3;j++) {
          const x=6.06*s, zz=z+Math.sign(z)*j*3.95;
          part(pole,0x33443c,x,.48,zz,.124,.96,.124);
          part(pole,0xfaf1c8,x,.81,zz,.13,.17,.13);
        }
      }
      // За последним рядом стоянки деревья огибают оба крыла здания.
      for (let k = 0; k < 14; k++) {
        const x = s * (26 + k * 2.45), z = 11 - (k % 4) * 4.7;
        part(ball, 0x344f32, x, 1.7, z, 4.3, 3.6, 5.6);
        part(pole, wood, x, 4, z, .28, 8, .28);
        part(ball, [0x507139, 0x2a5438, 0x426836][k%3], x, 8+k%5, z, 4.6, 5.5, 4.6);
      }
      for(let i=0;i<9;i++) {
        const x=s*(17.4+(i%3)*3.6),z=-12+(i%5)*6.1;
        part(pole,wood,x,4,z,.28,8,.28);
        for(let j=0;j<3;j++) part(cone,0x305538,x,6.5+j*2.2+(i%2)*2,z,3.7-j*.71,7.3,3.7-j*.71);
      }
    }
    const walls=finish(); walls.material=sunlit; g.add(walls);
    g.add(panel(11.4,2.06,0,10.03,3.32,(c,w)=>{
      c.fillStyle='#fff4d7'; c.beginPath(); c.roundRect(40,147,w-80,94,48); c.fill();
      c.shadowColor='#14291f55'; c.shadowOffsetY=4;
      letters(c,'Спортивный парк отдыха',w/2,89,99,'#00603e',w-12);
      c.shadowOffsetY=0;
      letters(c,'имени Героя России Ларисы Лазутиной',w/2,195,53,'#145a3e',w-110);
    },1536,288));
    g.add(panel(3.14,3.98,0,12.94,3.32,(c,w,h)=>{
      c.translate(w/2,0);
      for(const [y,r,fill] of [[414,225,'#553935'],[310,226,'#006141'],[203,167,'#009963'],[101,100,'#198652'],[28,48,'#64a425']]) {
        c.fillStyle=fill; c.beginPath(); c.moveTo(0,y-r*.51);
        c.lineTo(r*.92,y); c.quadraticCurveTo(r*1.1,y+49,r*.81,y+73);
        c.bezierCurveTo(r*.45,y+65,r*.43,y+142,0,y+189);
        c.bezierCurveTo(-r*.43,y+142,-r*.45,y+65,-r*.81,y+73);
        c.quadraticCurveTo(-r*1.1,y+49,-r*.92,y); c.closePath(); c.fill();
      }
    },512,620));
    return g;
  }
  const pathMaterial = new THREE.MeshLambertMaterial({map:canvasTexture(512,2048,(c,w,h)=>{
    c.fillStyle='#827f78'; c.fillRect(0,0,w,h);
    for(let i=0;i<41000;i++){
      c.fillStyle=i%2?'#38383622':'#fff7e424';
      c.fillRect(Math.random()*w,Math.random()*h,1.6,1.5);
    }
    // Пятна света и полутени от крон на боковых полосах.
    for (let j=0;j<24;j++) {
      const x=j%2?50:462,y=Math.random()*h;
      c.fillStyle='#182e290a';c.beginPath();
      for (let i=0;i<125;i++) {
        const px=x+(Math.random()-.5)*309, py=y+(Math.random()-.5)*123;
        c.moveTo(px+21,py);c.ellipse(px,py,21,10,-.53,0,Math.PI*2);
      }
      c.fill();
    }
    c.fillStyle='#f9f7dc';
    for(const x of [14,492]) c.fillRect(x,0,6,h);
    for(const x of [174,334]) for(let i=0;i<8;i++) c.fillRect(x,i*256+56,4,98);
    c.strokeStyle='#fffce2';c.lineWidth=4;c.lineCap='round';
    for(const x of [96,256,416]){
      c.beginPath();c.moveTo(x,982);c.lineTo(x,905);c.moveTo(x-16,930);c.lineTo(x,905);c.lineTo(x+16,930);c.stroke();
      for(const v of [-1,1]){c.beginPath();c.arc(x+v*21,1050,14,0,Math.PI*2);c.stroke();}
      c.beginPath();c.moveTo(x-21,1050);c.lineTo(x-8,1029);c.lineTo(x+14,1029);c.lineTo(x,1050);c.closePath();
      c.moveTo(x,1050);c.lineTo(x-12,1022);c.moveTo(x-17,1022);c.lineTo(x-6,1022);
      c.moveTo(x+21,1050);c.lineTo(x+11,1019);c.lineTo(x+20,1019);c.stroke();
    }
  })});
  pathMaterial.map.anisotropy = 8;
  const soil = new THREE.MeshLambertMaterial({color:0xb69d73});
  // Чередование просветов и плотных посадок. Сосны, берёзы и подлесок
  // используют один буфер на вариант участка, в том числе на повторном круге.
  function grove(index) {
    const {part,box,line,finish}=batch();
    let n = 459 + index*174;
    const rand = () => (n = Math.imul(n,1664525)+1013904223 >>> 0)/4294967296;
    const choose = a => a[Math.floor(rand()*a.length)];
    for(const s of [-1,1]) {
      // Ещё два яруса за стволами скрывают горизонт в поворотах.
      for (let j=0;j<10;j++) {
        const z=-18+j*4;
        part(ball,choose([0x244735,0x355636,0x2b523a]),s*(23+rand()*4),2,z,6,6+rand()*4,6.4);
        part(ball,choose([0x386134,0x436732,0x507631]),s*(13+rand()*5),1,z,3.5,2+rand()*2,3.7);
      }
      for(let j=0;j<34;j++) {
        const near=j<7, x=s*(near?8.9+rand()*3:12+rand()*29);
        const z=near?-17.5+j*5.75+rand()*2:rand()*40-20;
        const h=(near?9:10)+rand()*9;
        const birch=rand()<.29, pine=!birch && rand()<.46, r=.14+rand()*.15;
        const bark=birch?0xdcd9bb:choose([0x614635,0x594338,0x705444]);
        part(pole,bark,x,h*.36,z,r,h*.74,r);
        if(near && birch) for(let k=0;k<7;k++)
          box(0x49483d,x-s*r*.75,.8+k*.77,z+rand()*.1,r*.68,.06+rand()*.16,r*1.62);
        if (pine) {
          const tint=choose([0x27543c,0x23523c,0x386446,0x2f6546]);
          for(let k=0;k<3;k++) part(cone,tint,x,h*(.55+k*.156),z,3.1-k*.72,h*.47,3.1-k*.72);
        } else {
          const tint=choose([0x497430,0x376133,0x4f7738,0x53853e,0x668c3c]);
          for(let k=0;k<3;k++){
            const xx=x+Math.cos(k*2.1)*2,zz=z+Math.sin(k*2.1)*2;
            if(near) line(bark,[x,h*.32,z],[xx,h*.65,zz],.13);
            part(ball,tint,xx,h*(.65+k*.076),zz,3.3,3.5,3.2);
          }
          part(ball,choose([0x719444,0x67903e,0x567d39]),x,h*.95,z,3.45,3.1,3.45);
        }
      }
      for(let j=0;j<80;j++){
        const r=.27+rand()*1.7;
        part(ball,choose([0x436b2b,0x355e39,0x6c8d38,0x819b46]),s*(8.4+rand()*15),r*.22,rand()*40-20,r*1.17,r*.84,r);
      }
      for(let j=0;j<32;j++){
        const x=s*(5.8+rand()*2.1),z=rand()*40-20;
        part(ball,0x71953d,x,.08,z,.27,.19,.22);
        if(j%2) part(ball,j%3?0xffdc72:0xfff8dd,x,.26,z,.09,.085,.09);
      }
    }
    return finish();
  }

  function furniture(index) {
    const {box,part,line,finish}=batch(), metal=0x394443;
    const s=index%2?1:-1;
    for(const z of [-13,7]){
      const x=6.3*s;
      part(pole,metal,x,2.8,z,.075,5.6,.075);
      part(pole,metal,x,.43,z,.16,.93,.16);
      line(metal,[x,5.54,z],[x-s*1.25,6.07,z],.11);
      box(metal,x-1.53*s,6.07,z,.86,.12,.37);
      box(0xfff1be,x-1.53*s,5.99,z,.75,.06,.32);
    }
    for(const z of index===1?[-10,1,12]:[2]){
      const x=-s*6.75;
      for(const dz of [-.89,.89]){
        box(metal,x,.23,z+dz,.55,.46,.085);
        box(metal,x-.32*s,.66,z+dz,.078,.76,.085);
      }
      for(let i=0;i<4;i++) box(0xb16b39,x+s*(i*.16-.24),.49,z,.135,.07,2.32);
      for(let i=0;i<3;i++) box(0xb16b39,x-.29*s,.67+i*.16,z,.07,.131,2.32);
      part(pole,metal,x,.38,z+1.97,.31,.76,.31);
      part(pole,0x181f20,x,.77,z+1.97,.245,.03,.245);
      for(let i=0;i<8;i++) box(0xab713e,x+Math.cos(i*.785)*.31,.4,z+1.97+Math.sin(i*.785)*.31,.072,.6,.074);
    }
    if(index===2) {
      // площадка для воркаута
      box(0x946458,10,.02,-8,9,.09,16);
      for(let j=0;j<6;j++){
        const z=-14+j*2, h=2.25+j*.11;
        for(const x of [7,10]){
          part(pole,metal,x,h/2,z,.09,h,.09);
          part(pole,0xf6a125,x,h-.1,z,.113,.2,.113);
        }
        line(0xe99d26,[7,h-.15,z],[10,h-.15,z],.065);
        if(j>0) line(0xe99d26,[7,h-.15,z],[7,h-.26,z-2],.06);
      }
    }
    return finish();
  }
  function sign(kind) {
    const g=new THREE.Group(), {box,finish}=batch();
    const spring=kind==='spring', x=spring?-6.8:6.92;
    const y=spring?2.24:3.08;
    const width=spring?2.45:3.65;
    box(wood,x,y*.5,0,.16,y,.15);
    box(wood,x,y,0,width,.99,.19);
    g.add(finish(), panel(width-.09,.9,x,y,.103,(c,w,h)=>{
      c.fillStyle=spring?'#f6cf47':'#104533'; c.fillRect(0,0,w,h);
      c.strokeStyle='#fff3c0';c.lineWidth=7;c.strokeRect(10,10,w-20,h-20);
      letters(c,spring?'← НА РОДНИК':'←  ОДИНЦОВО',w/2,h/2+4,116,spring?'#26391f':'#fff6db',w-66);
    }));
    return g;
  }
  function chunk(index) {
    const g=new THREE.Group();
    g.name='Парк Лазутина / '+index;
    g.userData.mode='park';
    if (index === -4) {
      g.userData.junction = true;
      g.add(template('junction', () => junction({batch, panel, letters, pole, ball, cone, canvasTexture})));
      return g;
    }
    g.add(template('path',()=>{
      const group=new THREE.Group();
      group.add(segPlane(400,40,grassChunkMat,0,-.05,0),segPlane(10.6,40,pathMaterial,0,.012,0));
      return group;
    }));
    const variant=(index+6)%5;
    if(index===0) {
      g.add(template('gate',gate),template('square',()=>segPlane(52,36,soil,0,-.015,0)));
    } else if (index === -2 || index === -1) {
      g.add(template('parking'+index, () => parking(index, {
        batch, panel, letters, canvasTexture, segPlane, pole, ball, cone,
      })));
    } else {
      g.add(template('grove'+variant,()=>grove(variant)));
      const kind=index===6||index===13?2:index===4||index===11?1:variant%2?3:0;
      g.add(template('furn'+kind,()=>furniture(kind)));
    }
    const label=index===9?'spring':index===17?'exit':null;
    if(label) g.add(template(label,()=>sign(label)));
    if(index===9) g.add(template('trail',()=>segPlane(26,2.9,soil,-18.25,-.015,2.8)));
    // На резком вираже шейдер сдвигает геометрию за исходный габарит.
    if(index===0 || label) g.traverse(m=>{ if(m.isMesh) m.frustumCulled=false; });
    return g;
  }
  const tire = new THREE.TorusGeometry(.145,.031,5,14);
  const hood = new THREE.SphereGeometry(1,12,7,0,Math.PI*2,0,Math.PI/2);
  const coats=[0xd2574b,0x448cc4,0xe4a12a,0x7e60b5,0x179990];
  function buildVisitor(pram,v) {
    const g=new THREE.Group(), body=new THREE.Group(), b=batch();
    const color=coats[v], skin=[0xdfa079,0xf0bd91,0xbd8258,0xedb885,0xffcf9e][v];
    const hair=[0x5b3121,0x342f2e,0x492b1c,0xcf8e48,0x642926][v], jeans=0x273448;
    const base=pram?-.57:0;
    body.name='body';body.position.z=base;
    b.part(oval,color,0,1.2,0,.282,.387,.18);
    b.part(pole,skin,0,1.535,0,.09,.17,.09);
    b.part(oval,skin,0,1.7,.012,.168,.214,.182);
    b.part(oval,hair,0,1.796,-.028,.189,.156,.2);
    for(const s of [-1,1]){
      b.part(ball,0x312826,s*.064,1.706,.182,.014,.022,.012);
      b.part(ball,skin,s*.166,1.668,0,.028,.05,.04);
    }
    if(pram || v===1 || v===3) {
      b.part(oval,hair,0,1.67,-.11,.17,.212,.12);
      b.part(oval,hair,0,1.91,-.136,.094,.102,.1);
      b.part(new THREE.CylinderGeometry(.196,.32,.387,10),color,0,.91,0,1,1,.78);
    } else {
      b.box(jeans,0,.935,0,.439,.22,.284);
      b.box(0xf3e9d3,0,1.862,.145,.354,.044,.25);
      b.part(oval,0xf3e9d3,0,1.873,0,.2,.099,.217);
      b.part(oval,0x273640,0,1.212,-.2,.215,.277,.126);
      b.box(0xa87b43,0,1.18,-.31,.233,.06,.055);
    }
    for(const s of [-1,1]) {
      const leg=batch();
      leg.line(jeans,[0,0,0],[0,-.389,.022],.087,.087,true);
      leg.line(jeans,[0,-.38,.022],[0,-.78,-.021],.071,.071,true);
      leg.part(oval,0xf7efe3,0,-.812,.046,.092,.077,.17);
      const l=leg.finish();
      l.position.set(.119*s,.881,0); l.name=s<0?'leftLeg':'rightLeg'; body.add(l);
      if(pram) {
        b.line(color,[s*.22,1.413,0],[s*.32,1.131,.137],.082,.082,true);
        b.line(skin,[s*.32,1.131,.137],[s*.252,1.08,.464],.059,.059,true);
        b.part(oval,skin,s*.25,1.08,.46,.067,.063,.073);
      } else {
        const arm=batch();
        arm.line(color,[0,0,0],[.04*s,-.285,.024],.082,.082,true);
        arm.line(skin,[.04*s,-.28,.024],[.06*s,-.567,.136],.061,.061,true);
        arm.part(ball,skin,.06*s,-.59,.136,.081,.092,.078);
        const a=arm.finish(); a.position.set(s*.245,1.414,0);a.name=s<0?'leftArm':'rightArm';body.add(a);
      }
    }
    const torso=b.finish(); torso.material=sunlit; body.add(torso); g.add(body);
    if(pram) {
      const cart=batch(), frame=0x30353b, fabric=coats[(v+2)%5];
      cart.box(frame,0,1.08,-.11,.695,.055,.055);
      cart.part(oval,frame,0,.342,.548,.355,.1,.49);
      for(const s of [-1,1]){
        const x=s*.32;
        cart.line(frame,[x,.18,.164],[x,.733,.891],.046);
        cart.line(frame,[x,.18,.914],[x,1.08,-.11],.047);
        for(const z of [.165,.918]) {
          const spin=new THREE.Quaternion().setFromAxisAngle(unit,Math.PI/2);
          cart.part(tire,0x21252a,x,.178,z,1,1,1,spin);
          cart.part(oval,0xa0a9a2,x,.178,z,.04,.124,.124);
          cart.part(oval,frame,x*1.1,.178,z,.045,.058,.058);
        }
      }
      cart.part(oval,fabric,0,.706,.58,.417,.263,.574);
      cart.part(oval,0xffede1,0,.841,.562,.421,.092,.56);
      cart.part(hood,fabric,0,.864,.803,.423,.436,.392);
      cart.box(frame,0,.95,.415,.709,.069,.056);
      g.add(cart.finish());
    }
    g.add(blob(pram?1.72:1.2,pram?3.2:1.22,.52,true));
    return g;
  }
  function visitor({pram,variant,toward,lane}) {
    const v=template('person'+pram+variant,()=>buildVisitor(pram,variant));
    v.rotation.y=toward?0:Math.PI;
    v.name=pram?'Прогулка с коляской':'Пешеход';
    Object.assign(v.userData,{type:'ped', park:true, pram, lane, moving:false,
      walkSpeed:(toward?1:-1)*(pram?1.04:1.38), walked:0, phase:variant*1.39,
      body:v.getObjectByName('body'), legs:['leftLeg','rightLeg'].map(k=>v.getObjectByName(k)),
      arms:pram?[]:['leftArm','rightArm'].map(k=>v.getObjectByName(k))});
    return v;
  }
  function walk(t,dt) {
    const d=t.userData;
    if(t.position.z < -105) return;
    // Не даём встречным разойтись по длине так далеко, чтобы закрыть
    // безопасный промежуток между соседними группами.
    if (d.passed) {
      const progress = THREE.MathUtils.smoothstep(t.position.z - d.contactZ, 0, d.pram ? 1.14 : .75);
      t.position.x = (d.lane-1)*3.2 + d.yieldSide * (d.pram ? 1.18 : .97) * progress;
      t.rotation.y = (d.walkSpeed > 0 ? 0 : Math.PI) + d.yieldSide * .19 * Math.sin(progress * Math.PI);
    }
    const delta=Math.min(Math.abs(d.walkSpeed)*dt,6-d.walked);
    d.walked+=delta;
    t.position.z+=Math.sign(d.walkSpeed)*delta;
    d.phase+=delta*(d.pram?5.1:4.25);
    const swing=Math.sin(d.phase)*(d.pram ? .29:.393);
    d.body.position.y=Math.abs(Math.sin(d.phase))*.016;
    d.legs[0].rotation.x=swing; d.legs[1].rotation.x=-swing;
    if(!d.pram) { d.arms[0].rotation.x=-swing*.87; d.arms[1].rotation.x=swing*.87; }
  }
  return {chunk,visitor,walk};
}
