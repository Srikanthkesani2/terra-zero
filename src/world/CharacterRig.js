import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { bendJoint } from '../systems/PoseMath.js';
import residentUrl from '../assets/resident.glb?url';
import distantResidentUrl from '../assets/resident-low.glb?url';

let variants;
const loader=new GLTFLoader();
export async function loadResident(){
  variants=await Promise.all([residentUrl,distantResidentUrl].map(async url=>{
    const gltf=await loader.loadAsync(url);
    gltf.scene.traverse(node=>{
      if(node.isSkinnedMesh){
        node.castShadow=true;
        node.frustumCulled=false;
      }
    });
    return gltf.scene;
  }));
}
const vector = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const identity = new THREE.Quaternion();
const smooth = t=>t*t*(3-2*t);
const clamp = (value,a=0,b=1)=>Math.min(b,Math.max(a,value));

function limb(upper,lower,end) {
  return {upper,lower,end,a:lower.position.length(),b:end.position.length(),
    first:lower.position.clone().normalize(),second:end.position.clone().normalize()};
}

function mesh(parent,geo,color){
  const node=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color,roughness:.83}));
  parent.add(node);
  node.castShadow=true;
  return node;
}
function tools(parent) {
  const stick=(name,color)=>{
    const root=new THREE.Group();
    parent.add(root);
    root.name=name;
    mesh(root,new THREE.CylinderGeometry(.014,.022,.79,9),0x886244).position.y=-.31;
    const head=mesh(root,new THREE.BoxGeometry(.18,.045,.10),color);
    head.position.y=-.71;
    return root;
  };
  const hoe=stick('hoe',0x545a56);
  const sickle=stick('sickle',0x90968b);
  sickle.scale.setScalar(.64);
  const rod=stick('rod',0x544f3e);
  rod.scale.set(.37,1.55,.37);
  const can=new THREE.Group();
  parent.add(can);
  mesh(can,new THREE.CylinderGeometry(.10,.115,.16,16),0x657f76).position.y=-.10;
  const spout=mesh(can,new THREE.CylinderGeometry(.018,.027,.19,10),0x708e7e);
  spout.position.set(0,-.11,.135);
  spout.rotation.x=Math.PI*.34;
  const handle=mesh(can,new THREE.TorusGeometry(.078,.012,6,14),0x526d61);
  handle.position.y=-.055;
  handle.rotation.y=Math.PI/2;
  const crate=mesh(parent,new THREE.BoxGeometry(.45,.265,.30),0x9b734e);
  for(const z of [-.153,.153])for(const y of [-.084,.084]){
    mesh(crate,new THREE.BoxGeometry(.45,.043,.012),0xc49a66).position.set(0,y,z);
  }
  return {hoe,sickle,rod,can,crate};
}

export function makeResident(scene,{scale=1,tint,toolProps=false,skin,distant=false}={}) {
  if(!variants)throw new Error('Resident assets must load before the world starts');
  const root=new THREE.Group();
  root.scale.setScalar(scale);
  scene.add(root);
  const skeleton=clone(variants[distant?1:0]);
  if(distant)skeleton.traverse(node=>{if(node.isSkinnedMesh)node.castShadow=false;});
  root.add(skeleton);
  const bones={};
  skeleton.traverse(node=>{
    if(node.isBone)bones[node.name]=node;
    if(node.isSkinnedMesh&&tint){
      node.material=node.material.clone();
      node.material.onBeforeCompile=shader=>{
        shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',
          `#include <color_vertex>
           if (vColor.g > vColor.r * 1.5 && vColor.g > vColor.b * 1.15) {
             vColor.rgb *= vec3(${tint.map(value=>value.toFixed(3)).join(',')});
           } else if (vColor.r > vColor.g * 1.5 && vColor.g > vColor.b * 1.4) {
             vColor.rgb *= vec3(${(skin||[1,1,1]).map(value=>value.toFixed(3)).join(',')});
           }`);
      };
      node.material.customProgramCacheKey=()=>[...tint,...(skin||[])].join(',');
    }
  });
  const get=name=>bones[name]||bones[name.replace('.','')];
  const hips=get('hips'), spine=get('spine'), head=get('head');
  const arms=['L','R'].map(side=>limb(get('arm.'+side),get('elbow.'+side),get('hand.'+side)));
  const legs=['L','R'].map(side=>limb(get('leg.'+side),get('knee.'+side),get('foot.'+side)));
  const restHips=hips.position.clone();
  const fingers=['L','R'].map(side=>get('fingers.'+side));
  const gripOffset=vector();
  const props=toolProps?tools(root):null;
  const origin=vector(), joint=vector(), tip=vector(), pole=vector(), target=vector();
  const localDirection=vector();
  const rotation=new THREE.Quaternion();
  const inverted=new THREE.Quaternion();
  const frame={hips:vector(), hands:[vector(),vector()],feet:[vector(),vector()]};
  let gait=0, pace=0, lastImpact=0;
  function localPosition(bone,out) {
    return root.worldToLocal(bone.getWorldPosition(out));
  }
  function aim(bone,rest,worldFrom,worldTo) {
    localDirection.copy(worldTo).sub(worldFrom).normalize();
    root.getWorldQuaternion(rotation);
    localDirection.applyQuaternion(rotation);
    bone.parent.getWorldQuaternion(inverted).invert();
    localDirection.applyQuaternion(inverted);
    bone.quaternion.setFromUnitVectors(rest,localDirection);
  }
  function reach(chain,point,guide,terminalAngle=0){
    localPosition(chain.upper,origin);
    bendJoint(origin,point,guide,chain.a,chain.b,joint,tip);
    aim(chain.upper,chain.first,origin,joint);
    aim(chain.lower,chain.second,joint,tip);
    chain.lower.getWorldQuaternion(inverted).invert();
    root.getWorldQuaternion(rotation);
    chain.end.quaternion.copy(inverted.multiply(rotation));
    chain.end.rotateX(terminalAngle);
  }
  function base(hipY,hipZ,pitch,twist,look) {
    hips.position.set(restHips.x,hipY,hipZ);
    hips.quaternion.copy(identity);
    for(const joint of fingers)joint.rotation.set(0,0,0);
    spine.rotation.set(pitch,twist,0);
    head.rotation.set(-pitch*.64,look,0);
  }
  function moveTools(action,holding,t,carry) {
    if(!props)return;
    const spec=action?.type;
    const tool=spec==='hoe'||spec==='water'||spec==='harvest'||spec==='fish'?{hoe:'hoe',water:'can',harvest:'sickle',fish:'rod'}[spec]:null;
    for(const [key,prop] of Object.entries(props))prop.visible=key===tool||(key==='crate'&&holding);
    if(tool){
      const prop=props[tool];
      prop.position.copy(frame.hands[1]);
      prop.rotation.set(tool==='can'?-.8*t:tool==='rod'?-1.25:.58-.7*t,0,-.22);
    }
    if(holding){
      props.crate.position.copy(carry||frame.hands[0]).lerp(frame.hands[1],carry?0:.5);
      props.crate.position.z+=.09;
    }
  }
  function animate({dt=.12,speed=0,time=0,lift=0,crouch=false,holding=false,action,look=0,seated=false}={}) {
    pace=THREE.MathUtils.lerp(pace,speed,1-Math.exp(-dt*11));
    const stride=THREE.MathUtils.lerp(.68,1.46,clamp((pace-2.4)/4.6));
    const previous=gait;
    gait+=pace*dt/stride;
    const walking=clamp(pace/.9);
    const beat=Math.cos(gait*Math.PI*4);
    const phase=action?.progress??0;
    const strike=Math.sin(Math.PI*phase);
    const bending=['pickup','plant','harvest','drop'].includes(action?.type);
    const hipTilt=lift>.04 ? -.055 : 0;
    const h=(seated?.61:restHips.y)-Math.abs(beat)*walking*.027-(crouch?.23:0)-(bending?.35*strike:0)+hipTilt;
    const reachAmount=holding?1:0;
    const effort=action?.type==='hoe'?Math.sin(phase*Math.PI*2):strike;
    const forward=(action?.type==='defend'?.14*strike:0)+(seated?.16:0)+(pace/7)*.19+(crouch?.26:0)+(bending?.58*strike:0)+(action?.type==='hoe'?.21*effort:0);
    base(h,restHips.z,forward,walking*.085*Math.sin(gait*Math.PI*2),look+(walking<.2?Math.sin(time*.73)*.17:0));
    for(let i=0;i<2;i++){
      const side=i===0?1:-1;
      const cycle=(gait+i*.5)%1;
      const planted=cycle<.62;
      const swing=clamp((cycle-.62)/.38);
      const front=(planted?.29-cycle*.96:-.31+smooth(swing)*.60)*walking;
      const height=(planted?0:Math.sin(swing*Math.PI)*.18*walking);
      target.set(side*(.19-crouch*.017),.078+height+(lift>0?.14+side*.065:0),seated?.33:front*(pace>4?1.28:1)+(lift>0?.17:0));
      pole.set(side*.12,.48,.62);
      reach(legs[i],target,pole,planted?0:Math.sin(swing*Math.PI)*.20);
      localPosition(legs[i].end,frame.feet[i]);
      const walkArm=-front*.79;
      target.set(side*.21,seated?.64:.87+Math.abs(walkArm)*.26,seated?.24:walkArm+.05);
      if(holding){
        target.set(side*.216,.98,.39);
        if(action?.type==='load'||action?.type==='unload')target.set(side*.23,1.07+.24*strike,.42+.22*strike);
      }else if(action){
        if(bending)target.set(side*.16,.76-.47*strike,.18+.26*strike);
        else if(action.type==='hoe')target.set(side*.13,.91+.19*effort,.36+.12*strike);
        else if(action.type==='water')target.set(side*.19,1.02,.22+.18*strike);
        else if(action.type==='fish')target.set(side*.16,1.12+.22*strike,.42);
        else if(action.type==='defend')target.set(side*.17,1.29,.19+(i===1?.44:.11)*strike);
        else if(action.type==='block')target.set(side*.105,1.4,.31);
        else if(action.type==='repair'||action.type==='talk'||action.type==='refuel'||action.type==='door')target.set(side*.23,1.03+.11*strike,.31+.12*strike);
      }
      pole.set(side*.38,1.05,-.20);
      reach(arms[i],target,pole,bending?.22:reachAmount*-.26);
      localPosition(arms[i].end,frame.hands[i]);
    }
    localPosition(hips,frame.hips);
    moveTools(action,holding,effort);
    if(Math.floor(gait*2)!==Math.floor(previous*2)&&speed>.45&&lift<.025)lastImpact++;
  }
  function drive(profile,{progress=1,side=1,speed=0,acceleration=0,plantedFoot}={}) {
    const ratio=smooth(clamp(progress));
    const transition=progress<1;
    const swing=transition?Math.sin(Math.PI*clamp((progress-.15)/.85)):0;
    const grounded=profile.openBike&&Math.abs(speed)<.65&&plantedFoot&&!transition;
    const seated=profile.hip;
    const sideShift=profile.openBike?.63:1.30;
    const rotation=(profile.steering||0)*ratio;
    base(THREE.MathUtils.lerp(restHips.y,seated.y-(grounded?.044:0),ratio)+swing*.12,
      seated.z,profile.pitch*ratio+Math.abs(rotation)*.21+clamp(-acceleration*.007,-.046,.061),rotation*.53,rotation*.16);
    hips.position.x=seated.x+side*sideShift*(1-ratio);
    for(let i=0;i<2;i++){
      const left=i===0?1:-1;
      const far=left!==side;
      const rideFoot=profile.feet[i];
      target.copy(rideFoot);
      if(transition){
        const footBlend=far?smooth(clamp((progress-.16)/.84)):smooth(clamp((progress-.59)/.41));
        target.set(seated.x+side*sideShift+left*.16,.078,seated.z+left*.09).lerp(rideFoot,footBlend);
        if(far){
          target.y=Math.max(target.y,swing*(profile.openBike?.94:.52)+.08);
          target.z-=swing*.32;
        }
      }else if(grounded&&left===side){
        target.set(seated.x+side*.38,.077,seated.z-.035);
      }
      pole.set(seated.x+left*.33,seated.y-.23,profile.openBike?.62:.57);
      reach(legs[i],target,pole);
      localPosition(legs[i].end,frame.feet[i]);
      const grip=smooth(clamp((progress-.04)/.57));
      gripOffset.set(left*.031,-.021,.051).multiplyScalar(grip);
      target.copy(profile.hands[i]).sub(gripOffset);
      if(transition){
        target.set(hips.position.x+left*.22,.90,seated.z+.03).lerp(profile.hands[i],grip).sub(gripOffset);
      }
      pole.set(hips.position.x+left*.43,seated.y+.15,seated.z-.18);
      reach(arms[i],target,pole,-.08);
      localPosition(arms[i].end,frame.hands[i]).add(gripOffset);
      fingers[i].rotation.x=grip*.63;
    }
    localPosition(hips,frame.hips);
    moveTools(null,false,0);
    return frame;
  }
  return {root,animate,drive,frame,get footfalls(){return lastImpact;}};
}
