import * as THREE from 'three';

export const speedFactor = (jet, boost) => jet ? 2 : (boost || 1);

// Длина свободного коридора измеряется по асфальту. Убираем только то,
// что пересекает эту полосу, считая расстояние до ближайшего бампера.
export function clearForJet(t, laneX, left) {
  const d = t.userData, p = t.position;
  if (left <= 0 || d.flung || Math.abs(p.x - laneX) > 1.5) return false;
  if (!['vehicle', 'gate', 'barrier', 'ped'].includes(d.type)) return false;
  const half = d.type === 'vehicle' ? d.halfLen : d.pram || d.cyclist ? 1.1 : 0.25;
  return p.z - half < 1 && p.z + half >= -left;
}

const bounds = new THREE.Box3(), endPose = new THREE.Quaternion();
const up = new THREE.Vector3(0,1,0), tipped = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0), Math.PI/2);
export function advancePack(pack, fall, dt, step, vehicles) {
  fall.age += dt;
  // Переворот на спину. После касания ранец движется вместе с дорогой.
  const t = Math.min(1, fall.age / .34);
  endPose.setFromAxisAngle(up, fall.spin * .55).multiply(tipped);
  pack.quaternion.slerpQuaternions(fall.base, endPose, t * (2-t));
  pack.position.z += step + (t<1 ? dt * 1.8 : 0);
  fall.vy -= 22*dt;
  pack.position.y += fall.vy*dt;
  bounds.setFromObject(pack);
  for (const v of vehicles) {
    const d=v.userData, p=v.position;
    if (d.type !== 'vehicle' || d.flung || d.gone || bounds.min.y > d.height ||
        bounds.min.x > p.x+1.35 || bounds.max.x < p.x-1.35) continue;
    const back=p.z+d.halfLen, front=p.z-d.halfLen;
    if (bounds.min.z >= back || bounds.max.z <= front) continue;
    const dz = p.z > pack.position.z ? front-bounds.max.z-.015 : back-bounds.min.z+.015;
    pack.position.z += dz;
    bounds.min.z += dz; bounds.max.z += dz;
  }
  // У повёрнутых сопел нижняя точка меняется. Корректируем её, а не центр.
  if (bounds.min.y <= .032) {
    pack.position.y += .032-bounds.min.y;
    fall.vy = fall.vy < -2 ? -fall.vy*.23 : 0;
  }
}

function buildPack() {
  const root=new THREE.Group();
  const paint = color => new THREE.MeshStandardMaterial({color, roughness:.38, metalness:.23});
  const navy=paint(0x1e3149), trim=paint(0xffb737), white=paint(0xfbf7de), red=paint(0xe84d26);
  const glow=new THREE.MeshBasicMaterial({color:0x7efaff});
  const part=(geo,mat,x,y,z=0)=>{
    const m=new THREE.Mesh(geo,mat);
    m.position.set(x,y,z); root.add(m);
    return m;
  };
  const cylinder=(a,b,h)=>new THREE.CylinderGeometry(a,b,h,12);
  part(new THREE.BoxGeometry(.38,.43,.19),navy,0,0);
  part(new THREE.BoxGeometry(.18,.24,.065),trim,0,.018,.113);
  for (const s of [-1,1]) {
    const x=.202*s;
    part(cylinder(.118,.118,.41),white,x,.013);
    part(new THREE.SphereGeometry(.118,12,8),red,x,.21);
    for (const y of [-.15,.15]) part(cylinder(.125,.125,.048),red,x,y);
    part(cylinder(.09,.132,.11),navy,x,-.246);
    part(cylinder(.134,.133,.032),trim,x,-.299);
    part(cylinder(.105,.096,.02),glow,x,-.322);
    part(new THREE.BoxGeometry(.055,.19,.09),trim,x+s*.122,-.115).rotation.z=.23*s;
  }
  for (let i=-1;i<=1;i++) part(new THREE.BoxGeometry(.105,.022,.03),glow,0,.014+i*.053,.156);
  return root;
}

function dustCloud() {
  const el=document.createElement('canvas');
  el.id='jet-dust'; el.hidden=true;
  el.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
  document.body.insertBefore(el, document.getElementById('hud'));
  const c=el.getContext('2d');
  el.style.display='none';
  const sprites=['#b1987e','#d2b99c','#eee0c5','#ffefd8'].map(color=>{
    const texture=document.createElement('canvas');
    texture.width=texture.height=160;
    const g=texture.getContext('2d'), gradient=g.createRadialGradient(80,80,5,80,80,80);
    gradient.addColorStop(0,color);gradient.addColorStop(.55,color+'ef');gradient.addColorStop(1,color+'00');
    g.fillStyle=gradient;g.fillRect(0,0,160,160);
    return texture;
  });
  const puffs=Array.from({length:48},(_,i)=>({
    x:Math.cos(i*2.4)*Math.sqrt(i/48),y:Math.sin(i*2.4)*Math.sqrt(i/48),
    r:.25+Math.random()*.17, texture:sprites[(i*7+Math.floor(i/4))%4]
  }));
  return age=>{
    if (age>=.49) { el.hidden=true; el.style.display='none'; return; }
    if (el.hidden) {
      el.width = Math.round(650*Math.min(1,innerWidth/innerHeight));
      el.height = Math.round(el.width*innerHeight/innerWidth);
      el.hidden=false; el.style.display='block';
    }
    const w=el.width,h=el.height,t=age/.49;
    c.clearRect(0,0,w,h);
    c.globalAlpha=Math.min(1,(1-t)**2*1.6);
    for (const p of puffs) {
      const reach=.56+t*.85, r=p.r*Math.max(w,h)*(.85+.5*t);
      c.drawImage(p.texture,w*(.5+p.x*reach)-r,h*(.57+p.y*reach-t*.15)-r,r*2,r*2);
    }
    // Мелкая крошка расходится быстрее облака, гаснет перед возвращением обзора.
    c.globalAlpha=.64*(1-t);
    for (let i=0;i<puffs.length;i++) {
      const p=puffs[i], size=(i%5+2)*.62, radial=.3+1.21*t;
      c.fillStyle=i%3===0?'#fff1c9':'#86674e';
      c.beginPath();
      c.ellipse(w*(.5+p.x*radial),h*(.61+p.y*radial-.2*t+.13*t*t),size,size*.52,i+t*9,0,2*Math.PI);
      c.fill();
    }
    el.style.opacity=String(Math.min(1,(1-t)*1.55));
  };
}

export function createJet(scene,bike,shadow,merge) {
  const model=buildPack();
  merge(model);
  // Детали живут всю игру и разделяют геометрию с предметом на дороге.
  delete model.userData.mergedMeshes;
  const mounted=model.clone(), dropped=model.clone(), dust=dustCloud();
  dropped.name='jet-fallen'; mounted.name='jet-worn';
  const flames=new THREE.Group();
  for (const x of [-.202,.202]) for (const [length,width,color] of [[.48,.10,0xff902b],[.31,.081,0xfff3a1]]) {
    const flame=new THREE.Mesh(new THREE.ConeGeometry(width,length,9),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.87,depthWrite:false}));
    flame.rotation.z=Math.PI; flame.position.set(x,-length/2,0); flames.add(flame);
  }
  flames.position.y=-.32; mounted.add(flames);
  mounted.visible=dropped.visible=shadow.visible=false;
  scene.add(dropped,shadow);
  bike.add(mounted); mounted.position.set(0,1.54,.11); mounted.rotation.x=-.75;
  let fall=null;
  return {
    pickup() { const item=model.clone();item.scale.setScalar(1.22);return item; },
    bind(chest,scale) {
      chest.add(mounted);
      mounted.scale.setScalar(1/scale);
      mounted.rotation.set(0,Math.PI,0);
      mounted.position.set(0,.02/scale,-.247/scale);
    },
    reset() {
      mounted.visible=dropped.visible=shadow.visible=false; fall=null; dust(1);
    },
    equip() { mounted.visible=true; },
    detach(distance) {
      mounted.getWorldPosition(dropped.position);
      mounted.getWorldQuaternion(dropped.quaternion);
      dropped.position.z=Math.max(.22,dropped.position.z);
      dropped.visible=shadow.visible=true;
      mounted.visible=false;
      fall={age:0,distance,vy:.8,base:dropped.quaternion.clone(),spin:bike.position.x>0?-1:1};
      dust(0);
    },
    // Даём увидеть падение и не проезжаем вслепую всю очищенную полосу.
    timeScale() { return !fall || fall.age>=.58 ? 1 : .1+.9*Math.max(0,(fall.age-.36)/.22); },
    update(dt,distance,things,time) {
      if (mounted.visible) flames.scale.y=.94+.12*Math.sin(time*52)+.09*Math.sin(time*83);
      if (!fall) return;
      advancePack(dropped,fall,dt,distance-fall.distance,things);
      fall.distance=distance;
      shadow.position.set(dropped.position.x,.052,dropped.position.z);
      dust(fall.age);
      if (dropped.position.z>11 || fall.age>2.4) {
        dropped.visible=shadow.visible=false; fall=null; dust(1);
      }
    },
  };
}
