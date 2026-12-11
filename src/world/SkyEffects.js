import * as THREE from 'three';
import { season } from '../systems/SeasonSystem.js';

export function makeSkyEffects(scene){
  const canvas=document.createElement('canvas');
  canvas.width=192;canvas.height=96;
  const ctx=canvas.getContext('2d');
  for(let n=0;n<17;n++){
    const x=27+n*8.2,y=50+Math.sin(n*.98)*13,r=19+(n%5)*2.6;
    const gradient=ctx.createRadialGradient(x,y,4,x,y,r);
    gradient.addColorStop(0,'rgba(255,255,255,.6)');
    gradient.addColorStop(.63,'rgba(255,255,255,.32)');
    gradient.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=gradient;
    ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  const cloudTexture=new THREE.CanvasTexture(canvas);
  const high=new THREE.SpriteMaterial({map:cloudTexture,depthWrite:false,opacity:.6,toneMapped:false,fog:false,transparent:true});
  const clouds=Array.from({length:10},(_,i)=>{
    const sprite=new THREE.Sprite(high);
    sprite.scale.set(52+(i%4)*11,21+(i%4)*3,1);
    scene.add(sprite);
    return sprite;
  });
  const sparkle=new THREE.MeshBasicMaterial({color:0xffcd75,side:THREE.DoubleSide});
  const wings=new THREE.Group();
  for(const side of [-1,1]){
    const m=new THREE.Mesh(new THREE.CircleGeometry(.050,8),sparkle);
    m.position.x=side*.037;
    wings.add(m);
  }
  scene.add(wings);
  return function update(world,conditions,time,focus,night){
    const rainy=conditions.rain>.55;
    high.color.setHex(night?0xa8b4c5:rainy?0x60717f:0xffe9d0);
    high.opacity=night?.25:rainy?.79:.53;
    clouds.forEach((obj,i)=>{
      const angle=i*Math.PI*.2+time*(rainy?.009:.004);
      const r=97+(i%3)*20;
      obj.position.set(focus.x+Math.cos(angle)*r,23+(i%5)*6,focus.z+Math.sin(angle)*r);
    });
    wings.visible=!night&&!rainy&&season(world).name==='Spring'&&Math.hypot(focus.x+16,focus.z-22)<13;
    wings.position.set(-16+Math.sin(time*.7)*2,1.1+Math.sin(time*2.4)*.23,22+Math.cos(time*.83)*2);
    wings.rotation.y=time*.8;
    wings.children.forEach((wing,i)=>{wing.rotation.y=Math.cos(time*31)*(i===0?1:-1);});
  };
}
