import * as THREE from 'three';
import { groundHeight } from '../systems/CollisionSystem.js';

export function makeWorkEffects(scene){
  const count=104, data=new Float32Array(count*3), colors=new Float32Array(count*3);
  const life=new Float32Array(count), vx=new Float32Array(count),vy=new Float32Array(count),vz=new Float32Array(count);
  for(let i=0;i<count;i++)data[i*3+1]=-5;
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(data,3));
  g.setAttribute('color',new THREE.BufferAttribute(colors,3));
  const cloud=new THREE.Points(g,new THREE.PointsMaterial({vertexColors:true,size:.066,transparent:true,opacity:.72,depthWrite:false}));
  cloud.frustumCulled=false;
  scene.add(cloud);
  const paints={
    water:new THREE.Color(0xafd8ed),soil:new THREE.Color(0x9d7954),spray:new THREE.Color(0xb8ccd0),exhaust:new THREE.Color(0xa1a8a0)
  };
  let cursor=0;
  function emit(point,type,direction,size=1){
    const i=cursor;
    cursor=(cursor+1)%count;
    const o=i*3;
    data[o]=point.x;
    data[o+1]=point.y;
    data[o+2]=point.z;
    paints[type].toArray(colors,o);
    vx[i]=(Math.random()-.5)*size+direction.x*size*.59;
    vy[i]=type==='water'?-.24:Math.random()*.82+.11;
    vz[i]=(Math.random()-.5)*size+direction.z*size*.59;
    life[i]=type==='exhaust'?.68:.42+Math.random()*.18;
  }
  function update(dt,world){
    for(let i=0;i<count;i++){
      if(life[i]<=0)continue;
      const o=i*3;
      data[o]+=vx[i]*dt;
      data[o+1]+=vy[i]*dt;
      data[o+2]+=vz[i]*dt;
      vy[i]-=dt*5.8;
      life[i]-=dt;
      if(life[i]<=0||data[o+1]<groundHeight(data[o],data[o+2],world)+.025){
        life[i]=0;
        data[o+1]=-5;
      }
    }
    cloud.geometry.attributes.position.needsUpdate=true;
    cloud.geometry.attributes.color.needsUpdate=true;
  }
  return {emit,update};
}
