import * as THREE from 'three';
import { junctionSign } from './junction.js';
import { PARK_LANES, ENTRY, RETURN_START, TURN_LENGTH, descentAt, originalStation } from './park-route.js';
import { parking } from './parking.js';

// Постройки, растения и части фигур собираются один раз. Неподвижные
// цветные детали каждого шаблона отправляются в GPU одним мешем.
export function createPark({ canvasTexture, blob, grassChunkMat, segPlane, asphaltMat }) {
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
  // Фасад со стороны города. Под аркой помещается камера даже при прыжке.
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
    c.fillStyle='#676865'; c.fillRect(0,0,w,h);
    for(let i=0;i<41000;i++){
      c.fillStyle=i%2?'#33332f36':'#fff7e432';
      c.fillRect(Math.random()*w,Math.random()*h,1.6,1.5);
    }
    for (let j=0;j<24;j++) {
      const x=j%2?50:462,y=Math.random()*h;
      c.fillStyle='#182e2912';c.beginPath();
      for (let i=0;i<125;i++) {
        const px=x+(Math.random()-.5)*309, py=y+(Math.random()-.5)*123;
        c.moveTo(px+21,py);c.ellipse(px,py,21,10,-.53,0,Math.PI*2);
      }
      c.fill();
    }
    c.fillStyle='#fffcee';
    for (const x of [10,494]) c.fillRect(x,0,8,h);
    for (let i=0;i<10;i++) c.fillRect(252,i*h/10+10,8,114);
    // Правостороннее движение. Встречный трафарет читается с другой стороны.
    function stencil(x,y,angle) {
      c.save(); c.translate(x,y); c.rotate(angle);
      c.fillStyle=c.strokeStyle='#fffdf1'; c.lineWidth=8;
      c.lineJoin='round';c.lineCap='round';
      c.beginPath();
      for(const [u,v] of [[0,-145],[48,-84],[22,-84],[9,-102],[9,-32],[-9,-32],[-9,-102],[-22,-84],[-48,-84]]) c.lineTo(u,v);
      c.closePath();c.fill();
      c.scale(1,1.42);
      for (const v of [-1,1]) {c.beginPath();c.arc(v*41,59,25,0,Math.PI*2);c.stroke();}
      c.beginPath();c.moveTo(-41,59);c.lineTo(-19,23);c.lineTo(28,23);c.lineTo(-2,59);c.closePath();
      c.moveTo(-2,59);c.lineTo(-23,14);c.moveTo(-32,14);c.lineTo(-13,14);
      c.moveTo(41,59);c.lineTo(25,5);c.lineTo(42,5);c.stroke();
      c.restore();
    }
    for(const y of [352,1376]) {
      stencil(134,y,Math.PI); stencil(378,y,0);
    }
  })});
  pathMaterial.map.anisotropy = 8;
  const soil = new THREE.MeshLambertMaterial({color:0xb69d73});
  // Чередование просветов и плотных посадок. Сосны, берёзы и подлесок
  // используют один буфер на вариант участка, в том числе на повторном круге.
  function grove(index, corner) {
    const {part,box,line,finish}=batch();
    let n = 459 + index*174;
    const rand = () => (n = Math.imul(n,1664525)+1013904223 >>> 0)/4294967296;
    const choose = a => a[Math.floor(rand()*a.length)];
    for(const s of [-1,1]) {
      // Ещё два яруса за стволами скрывают горизонт в поворотах.
      for (let j=0;j<10;j++) {
        const z=-18+j*4;
        part(ball,choose([0x244735,0x355636,0x2b523a]),s*((corner?16:23)+rand()*4),2,z,corner?3:6,6+rand()*4,6.4);
        part(ball,choose([0x386134,0x436732,0x507631]),s*(13+rand()*5),1,z,3.5,2+rand()*2,3.7);
      }
      for(let j=0;j<34;j++) {
        const near=j<7, x=s*(near?8.9+rand()*3:12+rand()*(corner?7:29));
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
        part(ball,choose([0x436b2b,0x355e39,0x6c8d38,0x819b46]),s*(8.4+rand()*(corner?11:15)),r*.22,rand()*40-20,r*1.17,r*.84,r);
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
  function springSign() {
    const g=new THREE.Group(), {box,finish}=batch();
    const x=-6.8, y=2.24, width=2.45;
    box(wood,x,y*.5,0,.16,y,.15);
    box(wood,x,y,0,width,.99,.19);
    g.add(finish(), panel(width-.09,.9,x,y,.103,(c,w,h)=>{
      c.fillStyle='#f6cf47'; c.fillRect(0,0,w,h);
      c.strokeStyle='#fff3c0';c.lineWidth=7;c.strokeRect(10,10,w-20,h-20);
      letters(c,'← НА РОДНИК',w/2,h/2+4,116,'#26391f',w-66);
    }));
    return g;
  }
  function slopeSign(degrees) {
    const g=new THREE.Group(), b=batch(), x=5.22;
    b.part(pole,0x455054,x,.86,0,.085,1.72,.085);
    b.box(0x263538,x,2.37,0,2.1,1.4,.13);
    g.add(b.finish(),panel(2.04,1.34,x,2.37,.073,(c,w,h)=>{
      c.fillStyle='#ffc542';c.fillRect(0,0,w,h);
      c.strokeStyle='#263538';c.lineWidth=10;c.strokeRect(12,12,w-24,h-24);
      c.lineWidth=20;c.lineJoin='round';c.lineCap='round';
      c.beginPath();c.moveTo(54,86);c.lineTo(173,211);c.lineTo(173,134);
      c.moveTo(173,211);c.lineTo(96,211);c.stroke();
      letters(c,degrees+'°',w*.688,h*.53,158,'#132624',w*.48);
    },512,336));
    g.position.z=18;
    return g;
  }

  function downhillRails() {
    const b=batch();
    for(const side of [-1,1]) {
      const x=side*4.52;
      for(let z=-18;z<20;z+=4) {
        b.box(0x674029,x,.54,z,.15,1.18,.17);
        b.box(0xffe5a2,x,1.1,z,.167,.075,.19);
      }
      // Короткие секции повторяют переходные дуги даже у основания склона.
      for(let z=-19;z<20;z+=2) for(const y of [.48,.96])
        b.box(0xad693a,x-side*.098,y,z,.126,.14,2.02);
    }
    return b.finish();
  }

  function chunk(index, extra = false) {
    const g=new THREE.Group();
    g.name='Парк Лазутина / '+index;
    g.userData.mode='park';
    const start=(index-.5)*TURN_LENGTH;
    if (start===ENTRY || start===RETURN_START) {
      const direction = index < 0 ? 1 : -1;
      g.userData.direction = direction;
      g.userData.junction = true;
      g.add(template('junction'+direction, () => junctionSign({batch, panel, letters, pole}, direction)));
      return g;
    }
    const exit = start === RETURN_START - TURN_LENGTH;
    g.add(template(exit?'return':'path',()=>{
      const group=new THREE.Group();
      group.add(segPlane(400,40,grassChunkMat,0,-.057,0,2));
      const surface=segPlane(exit?10.6:7.6,40,exit?asphaltMat:pathMaterial,0,.012,0,2);
      group.add(surface);
      if(exit) {
        const b=batch(), pos=surface.geometry.attributes.position;
        for (let i=0;i<pos.count;i++) {
          const width=3.8+1.5*THREE.MathUtils.smoothstep(pos.getY(i),-20,4);
          pos.setX(i, Math.sign(pos.getX(i))*width);
        }
        for(const side of [-1,1]) {
          for(const z of [-8,-16]) b.box(0xf7f4ef,side*1.6,.038,z,.15,.025,3);
          for(let z=-20;z<20;z+=2) {
            const edge=z=>[side*(3.56+1.44*THREE.MathUtils.smoothstep(-z,-20,4)),.039,z];
            b.line(0xf7f4ef,edge(z),edge(z+2),.14,.02);
          }
        }
        for(const z of [18,12,6,0]) b.box(0xf7f4ef,0,.038,z,.13,.025,2.25);
        group.add(b.finish());
      }
      return group;
    }));
    const drop=!extra && descentAt(start);
    const block=extra ? index : originalStation(index*TURN_LENGTH)/TURN_LENGTH;
    const variant=(index+6)%5;
    if(index===0) {
      g.add(template('gate',gate),template('square',()=>segPlane(52,36,soil,0,-.015,0)));
    } else if (index === -2 || index === -1) {
      g.add(template('parking'+index, () => parking(index, {
        batch, panel, letters, canvasTexture, segPlane, pole, ball, cone,
      })));
    } else {
      // У перекрёстка оставляем место для домов за дальней кромкой рощи.
      // Ближние посадки остаются на том же расстоянии от оси дороги.
      const corner = index===-3 || exit;
      g.add(template((corner?'edge':'grove')+variant,()=>grove(variant,corner)));
      if (drop) {
        g.add(template('rails',downhillRails));
        if (start===drop.start) g.add(template('slope'+drop.degrees,()=>slopeSign(drop.degrees)));
      } else {
        const kind=block===6||block===13?2:block===4||block===11?1:variant%2?3:0;
        g.add(template('furn'+kind,()=>furniture(kind)));
      }
    }
    if(!extra && !drop && block===9) g.add(template('spring',springSign),template('trail',()=>segPlane(26,2.9,soil,-18.25,-.015,2.8)));
    // На резком вираже шейдер сдвигает геометрию за исходный габарит.
    if(index>=0 && !exit) g.traverse(m=>{ if(m.isMesh) m.frustumCulled=false; });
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
  const rim = new THREE.TorusGeometry(.331,.034,6,24);
  const axisX = new THREE.Quaternion().setFromAxisAngle(unit, Math.PI/2);
  const kit = [0xf06a32,0x40b8bf,0xffc337,0xc2416b,0x497ee5];
  // Местная модель смотрит вдоль +Z. Колёса и ноги вращаются независимо.
  function buildCyclist(variant) {
    const g = new THREE.Group(), b = batch(), color = kit[variant];
    const dark = 0x212d39, skin = 0xe9ae83;
    for (const z of [-.55,.55]) {
      const w=batch();
      w.part(rim,dark,0,0,0,1,1,1,axisX);
      w.part(rim,0xa1b2b6,0,0,0,.92,.92,.92,axisX);
      for(let i=0;i<6;i++) {
        const a=i*Math.PI/6,y=Math.cos(a)*.31,d=Math.sin(a)*.31;
        w.line(0xb5b5a7,[0,-y,-d],[0,y,d],.009);
      }
      w.part(oval,0x151e25,0,0,0,.088,.045,.045);
      const mesh=w.finish();
      mesh.name=z<0?'rear':'front';mesh.position.set(0,.366,z);g.add(mesh);
    }
    const seat=[0,.935,-.174], fork=[0,.895,.36], crank=[0,.355,0];
    for(const s of [-1,1]) {
      b.line(color,[.065*s,.366,-.55],seat,.035);
      b.line(color,[.065*s,.366,-.55],crank,.042);
      b.line(dark,[.062*s,.366,.55],fork,.056);
    }
    b.line(color,seat,fork,.056);
    b.line(color,crank,fork,.067);
    b.line(color,crank,seat,.055);
    b.line(dark,fork,[0,1.078,.495],.045);
    b.line(dark,[-.30,1.078,.495],[.30,1.078,.495],.036);
    b.part(oval,dark,0,.963,-.174,.135,.06,.19);
    b.part(oval,dark,0,1.074,-.15,.174,.138,.16);
    const lean=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),.73);
    b.part(oval,color,0,1.31,.046,.236,.385,.166,lean);
    b.part(oval,0xffffff,0,1.238,-.019,.242,.069,.17,lean);
    for(const s of [-1,1]) {
      const elbow=[s*.274,1.246,.284];
      b.line(color,[s*.158,1.457,.19],elbow,.114,.107,true);
      b.line(skin,elbow,[s*.235,1.078,.495],.084,.082,true);
      b.part(oval,dark,s*.235,1.08,.495,.069,.069,.069);
    }
    b.part(oval,skin,0,1.616,.324,.14,.17,.14);
    b.part(oval,dark,0,1.644,.394,.152,.057,.095);
    b.part(oval,0xf1ede0,0,1.741,.313,.177,.126,.209);
    for(const x of [-.074,.074]) b.part(oval,dark,x,1.818,.32,.029,.045,.135);
    const frame=b.finish(); frame.material=sunlit; g.add(frame,blob(1.45,2.6,.48,true));
    for(let leg=0;leg<2;leg++) for(const part of ['thigh','shin','shoe']){
      const mesh=new THREE.Mesh(part==='shoe'?oval:pole,part==='thigh'?shorts:part==='shoe'?shoes:calves);
      mesh.name=part+leg;g.add(mesh);
    }
    return g;
  }
  const shorts=new THREE.MeshLambertMaterial({color:0x252d40});
  const calves=new THREE.MeshLambertMaterial({color:0xe9ae83});
  const shoes=new THREE.MeshLambertMaterial({color:0xf5f4eb});
  function pedal(d,dt) {
    d.phase+=dt*5.25;
    for(const w of d.wheels) w.rotation.x+=dt*4.2/.366;
    for(let i=0;i<2;i++){
      const angle=d.phase+i*Math.PI, x=(i?1:-1)*.128;
      const footY=.392+Math.sin(angle)*.169, footZ=Math.cos(angle)*.169;
      const y=footY-1.054,z=footZ+.145;
      const h=Math.sqrt(Math.max(0,.44**2/(y*y+z*z)-.25));
      const kneeY=1.054+y*.5+z*h,kneeZ=-.145+z*.5-y*h;
      const {thigh,shin,shoe}=d.legs[i];
      thigh.position.set(x,(1.054+kneeY)*.5,(kneeZ-.145)*.5);
      thigh.rotation.x=Math.atan2(kneeZ+.145,kneeY-1.054);
      thigh.scale.set(.085,.457,.085);
      shin.position.set(x,(kneeY+footY)*.5,(kneeZ+footZ)*.5);
      shin.rotation.x=Math.atan2(footZ-kneeZ,footY-kneeY);
      shin.scale.set(.058,.45,.058);
      shoe.position.set(x,footY,footZ+.038); shoe.scale.set(.069,.053,.134);
    }
  }
  function cyclist(variant,toward,lane) {
    const v=template('cyclist'+variant,()=>buildCyclist(variant));
    v.rotation.y=toward?0:Math.PI;
    v.name=toward?'Встречный велосипедист':'Попутный велосипедист';
    Object.assign(v.userData,{type:'ped',park:true,cyclist:true,lane,moving:false,
      walkSpeed:toward?4.2:-4.2,walked:0,phase:variant,
      wheels:['front','rear'].map(k=>v.getObjectByName(k)),
      legs:[0,1].map(i=>({thigh:v.getObjectByName('thigh'+i),shin:v.getObjectByName('shin'+i),shoe:v.getObjectByName('shoe'+i)}))});
    pedal(v.userData,0);
    return v;
  }
  function visitor({pram,variant,toward,lane,cyclist: riding}) {
    if(riding) return cyclist(variant,toward,lane);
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
      t.position.x = PARK_LANES[d.lane] + d.yieldSide * (d.pram ? 1.18 : .97) * progress;
      t.rotation.y = (d.walkSpeed > 0 ? 0 : Math.PI) + d.yieldSide * .19 * Math.sin(progress * Math.PI);
    }
    if (d.cyclist) {
      // Вдали смещение мало. К месту встречи скорость достигает 4,2 м/с.
      t.position.z+=d.walkSpeed*dt*THREE.MathUtils.smoothstep(t.position.z,-60,-15);
      pedal(d,dt);
      return;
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
