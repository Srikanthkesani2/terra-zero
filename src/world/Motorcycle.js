import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import motorcycleUrl from '../assets/motorcycle.glb?url';

let template;
export async function loadMotorcycle(){
  template=(await new GLTFLoader().loadAsync(motorcycleUrl)).scene;
}

export function makeMotorcycle(scene,paint){
  const root=new THREE.Group();
  scene.add(root);
  root.add(template.clone(true));
  const named=name=>root.getObjectByName(name)||root.getObjectByName(name.replace('.',''));
  const chassis=named('Chassis'),steering=named('Steering');
  const front=named('FrontWheel'),rear=named('RearWheel'),stand=named('Kickstand');
  const lights=[named('Headlight.glass'),named('Brake.lens'),named('Indicator.L'),named('Indicator.R')];
  root.traverse(node=>{
    if(!node.isMesh)return;
    node.castShadow=true;
    if(paint||lights.includes(node)){
      const decorate=mat=>{
        if(paint&&mat.name==='Enamel'){
          mat=mat.clone();
          mat.color.setHex(paint);
        }
        return mat;
      };
      node.material=Array.isArray(node.material)?node.material.map(decorate):decorate(node.material);
    }
  });
  for(const lens of lights)lens.material=lens.material.clone();
  const beam=new THREE.SpotLight(0xffe3b7,65,29,.52,.65,1.28);
  beam.position.set(0,.939,.72);
  beam.target.position.set(0,-.16,16);
  chassis.add(beam,beam.target);
  beam.visible=false;
  const cargo=new THREE.Group();
  chassis.add(cargo);
  cargo.position.set(0,.975,-.74);
  const wood=new THREE.MeshStandardMaterial({color:0xa0784c,roughness:.92});
  const strap=new THREE.MeshStandardMaterial({color:0x484839,roughness:.8});
  const crate=new THREE.Mesh(new THREE.BoxGeometry(.37,.21,.30),wood);
  crate.castShadow=true;
  cargo.add(crate);
  for(const x of [-.09,.09]){
    const band=new THREE.Mesh(new THREE.BoxGeometry(.024,.216,.304),strap);
    band.position.x=x;
    cargo.add(band);
  }
  const hip=new THREE.Vector3(0,.952,-.312);
  const hands=[new THREE.Vector3(),new THREE.Vector3()];
  const pegs=[new THREE.Vector3(.205,.421,-.221),new THREE.Vector3(-.205,.421,-.221)];
  const rearY=rear.position.y,frontY=front.position.y;
  const suspension=chassis.position.y;
  const standRest=stand.rotation.z;
  const temp=new THREE.Vector3();
  const steeringAxis=new THREE.Vector3(0,1,0);
  const steeringBase=steering.position.clone();
  let angle=0;
  const pose={openBike:true,hip,pitch:.66,hands,feet:pegs,steering:0};
  return {
    root,chassis,pose,
    get wheels(){return [front.rotation.x,rear.rotation.x];},
    animate(dt,speed,steer,braking,loaded,time,night,{occupied=false,road=true,grade=0,signal=0}={}){
      const moving=Math.abs(speed);
      cargo.visible=loaded;
      beam.visible=Boolean(night&&occupied);
      for(let i=0;i<4;i++){
        const lit=i===0?night&&occupied:i===1?braking:((i===2&&signal>0)||(i===3&&signal<0))&&time%1<.49;
        const lens=lights[i].material;
        lens.emissive.setHex(i===0?0xffdb96:i===1?0xf42d15:0xfca72a);
        lens.emissiveIntensity=lit?2.7:0;
      }
      const lean=occupied?-steer*Math.min(.47,moving*.053):.106;
      chassis.rotation.z=THREE.MathUtils.lerp(chassis.rotation.z,lean,1-Math.exp(-dt*9));
      chassis.rotation.x=THREE.MathUtils.lerp(chassis.rotation.x,-grade+(braking&&occupied?.023:0),1-Math.exp(-dt*8));
      const bounce=moving>0?(road?.005:.014)*Math.sin(time*27)*Math.min(1,moving/6):0;
      chassis.position.y=suspension+bounce;
      front.position.y=frontY-bounce*.48;
      rear.position.y=rearY-bounce*.67;
      angle=THREE.MathUtils.lerp(angle,steer*(moving<2?.56:.33),1-Math.exp(-dt*10));
      steering.rotation.y=angle;
      pose.steering=angle;
      front.rotation.x+=speed*dt/.333;
      rear.rotation.x+=speed*dt/.333;
      stand.rotation.z=THREE.MathUtils.lerp(stand.rotation.z,standRest+(occupied?.98:0),1-Math.exp(-dt*11));
      stand.visible=!occupied||Math.abs(stand.rotation.z-standRest-.98)>.06;
      for(let i=0;i<2;i++){
        temp.set((i===0?1:-1)*.305,1.169,.365);
        hands[i].copy(temp.sub(steeringBase).applyAxisAngle(steeringAxis,angle).add(steeringBase));
      }
    }
  };
}
